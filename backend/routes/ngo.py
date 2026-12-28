from fastapi import APIRouter, BackgroundTasks, HTTPException, Depends, Request
from backend.models import NGOInput, NGOVerifyInput
from pydantic import BaseModel, ConfigDict, Field
from database.volunteers_db import clean_volunteer, hash_password, email_registered, get_all_volunteers, is_busy
from database.ngos_db import (save_ngo, get_ngo, get_all_ngos, verify_ngo, get_ngo_by_email,
                              get_supplies, save_supply, delete_supply)
from backend.auth import verify_token, require_admin, is_admin, is_admin_email
from backend.shared import limiter
from backend.public_view import public_ngo
from backend.routes.match import match_open_needs
from database.geocoding import get_coordinates
from database.needs_db import get_need_by_id
from database.postgres_client import get_db_cursor

router = APIRouter(prefix="/ngo", tags=["NGO"])


@router.get("/list")
def list_ngos():
    """Public endpoint — returns all registered NGOs, without contact details."""
    try:
        sanitized = []
        for ngo in get_all_ngos():
            shown = public_ngo(ngo)
            # Legacy rows without ngo_name: fill in for display only (no DB writes on GET)
            shown["ngo_name"] = shown["ngo_name"] or "Helping Hands Foundation"
            shown["verified"] = bool(shown["verified"])
            sanitized.append(shown)
        return {"ok": True, "data": sanitized}
    except Exception as e:
        print(f"❌ list_ngos error: {e}")
        raise HTTPException(status_code=500, detail="Could not load NGOs")


def save_ngo_signup(raw_data: dict, doc_id: str = None, password_hash: str = None) -> str:
    """Save an NGO sign-up from the website or the Google Form. Never verified."""
    # Parse with Pydantic model (with our forgiving aliases)
    data = NGOInput(**raw_data)

    coords = get_coordinates(data.location) if data.location else None
    ngo_dict = data.model_dump() if hasattr(data, "model_dump") else data.dict()
    if coords:
        ngo_dict["lat"] = coords.get("lat", ngo_dict.get("lat", 0.0))
        ngo_dict["lng"] = coords.get("lng", ngo_dict.get("lng", 0.0))

    ngo_dict.pop("verified", None)
    if doc_id:
        ngo_dict["id"] = doc_id
    if ngo_dict.get("email"):
        ngo_dict["email"] = ngo_dict["email"].strip().lower()
    if password_hash:
        ngo_dict["password_hash"] = password_hash
    return save_ngo(ngo_dict)


@router.post("/register")
@limiter.limit("5/minute")
async def register_ngo(request: Request):
    """Webhook/Forms endpoint for NGO registration"""
    try:
        # Get raw data first to prevent 422 crash before we can log it
        try:
            raw_data = await request.json()
        except Exception:
            # If Google form sends form data instead of JSON
            form_data = await request.form()
            raw_data = dict(form_data)
            
        password = raw_data.pop("password", None)
        password_hash = None
        if password is not None:
            email = str(raw_data.get("email") or "").strip().lower()
            if len(str(password)) < 6 or len(str(password).encode()) > 72:
                raise HTTPException(400, "Choose a password of 6 to 72 characters.")
            if not email:
                raise HTTPException(400, "Enter the NGO's email address.")
            if is_admin_email(email) or get_ngo_by_email(email) or email_registered(email):
                raise HTTPException(400, "Email already registered")
            password_hash = hash_password(str(password))

        doc_id = save_ngo_signup(raw_data, password_hash=password_hash)
        return {"message": "NGO registered successfully", "id": doc_id}
    except HTTPException:
        raise
    except Exception as e:
        print("❌ NGO Registration Error:", e, flush=True)
        # Returning 200 even on error prevents Google Forms from indefinitely retrying the webhook
        return {"error": str(e), "message": "Failed but intercepted"}


class SupplyInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    item: str = Field(min_length=1, max_length=100)
    quantity: int = Field(ge=0, le=1_000_000)


def _require_ngo_or_admin(ngo_id: str, token: dict) -> None:
    if not is_admin(token) and not (token.get("role") == "ngo" and token.get("uid") == ngo_id):
        raise HTTPException(status_code=403, detail="Access denied: not your NGO")


# Declared before /{ngo_id}, which would otherwise catch it
@router.get("/review")
def ngos_to_review(token: dict = Depends(require_admin)):
    """
    Admin only: everything an NGO gave, with its supplies and the volunteers
    linked to it, so it can be checked before it is verified.
    """
    supplies, people = get_supplies(), get_all_volunteers()
    person = ("id", "name", "email", "phone", "skills", "location", "source", "ngo_verified")
    return [
        {
            **ngo,
            "supplies": [s for s in supplies if s["ngo_id"] == ngo["id"]],
            "volunteers": [{**{k: v.get(k) for k in person}, "busy": is_busy(v)}
                           for v in people if v.get("ngo_id") == ngo["id"]],
        }
        for ngo in get_all_ngos()
    ]


@router.post("/{ngo_id}/supplies")
def put_supply(ngo_id: str, data: SupplyInput, token: dict = Depends(verify_token)):
    _require_ngo_or_admin(ngo_id, token)
    if not get_ngo(ngo_id):
        raise HTTPException(status_code=404, detail="NGO not found")
    save_supply(ngo_id, data.item, data.quantity)
    return {"supplies": get_supplies(ngo_id)}


@router.delete("/{ngo_id}/supplies/{supply_id}")
def remove_supply(ngo_id: str, supply_id: str, token: dict = Depends(verify_token)):
    _require_ngo_or_admin(ngo_id, token)
    if not delete_supply(ngo_id, supply_id):
        raise HTTPException(status_code=404, detail="Supply not found")
    return {"supplies": get_supplies(ngo_id)}


@router.get("/{ngo_id}")
def get_ngo_details(ngo_id: str):
    """Retrieve details of an NGO"""
    ngo = get_ngo(ngo_id)
    if not ngo:
        raise HTTPException(status_code=404, detail="NGO not found")
    return public_ngo(ngo)


@router.patch("/{ngo_id}/verify")
def set_ngo_verification(ngo_id: str, data: NGOVerifyInput, background_tasks: BackgroundTasks,
                         token: dict = Depends(require_admin)):
    """Admin only: verify or unverify an NGO and its volunteers."""
    if not verify_ngo(ngo_id, data.verified):
        raise HTTPException(status_code=404, detail="NGO not found")
    if data.verified:
        background_tasks.add_task(match_open_needs)
    return {"id": ngo_id, "verified": data.verified}


@router.get("/{ngo_id}/dashboard")
def get_ngo_dashboard(ngo_id: str, token: dict = Depends(verify_token)):
    # This lists volunteers' contact details: the NGO itself and admins only
    if not is_admin(token) and not (token.get("role") == "ngo" and token.get("uid") == ngo_id):
        raise HTTPException(status_code=403, detail="Access denied: not your NGO")

    ngo = get_ngo(ngo_id)
    if not ngo:
        raise HTTPException(status_code=404, detail="NGO not found")

    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM volunteers WHERE ngo_id = %s", (ngo_id,))
        volunteer_rows = cur.fetchall()

    managed_volunteers = []
    for v_row in volunteer_rows:
        volunteer = clean_volunteer(dict(v_row))

        volunteer.setdefault(
            "role", "+".join(volunteer.get("skills", [])) or "Volunteer"
        )
        volunteer["status"] = ("Busy" if is_busy(volunteer)
                               else "Free" if volunteer.get("available", True) else "Unavailable")
        volunteer.setdefault("zone", volunteer.get("location") or "Assigned region")
        volunteer.setdefault("skills", volunteer.get("skills") or [])
        managed_volunteers.append(volunteer)

    with get_db_cursor(commit=False) as cur:
        cur.execute(
            "SELECT * FROM assignments WHERE status IN ('assigned','resolved') "
            "AND volunteer_id IN (SELECT id FROM volunteers WHERE ngo_id = %s)",
            (ngo_id,),
        )
        assignment_rows = cur.fetchall()

    active_assignments = []
    for a_row in assignment_rows:
        assignment = dict(a_row)
        if assignment.get("assigned_at"):
            assignment["assigned_at"] = assignment["assigned_at"].isoformat()

        need = get_need_by_id(assignment.get("need_id")) or {}
        volunteer = None
        volunteer_id = assignment.get("volunteer_id")
        if volunteer_id:
            with get_db_cursor(commit=False) as cur:
                cur.execute("SELECT * FROM volunteers WHERE id = %s", (str(volunteer_id),))
                vol_row = cur.fetchone()
            if vol_row:
                volunteer = dict(vol_row)

        active_assignments.append(
            {
                "id": assignment["id"],
                "title": need.get("summary_en")
                or need.get("description")
                or f"Need {assignment.get('need_id')}",
                "location": need.get("location_text")
                or need.get("category")
                or "Unknown",
                "lead": volunteer.get("name") if volunteer else "Unassigned",
                "priority": str(need.get("severity") or "low").lower(),
                "status": "in_progress" if assignment.get("started_at") and assignment["status"] == "assigned" else assignment["status"],
                "assigned_at": assignment.get("assigned_at"),
                "acknowledged_at": assignment.get("acknowledged_at"),
                "resolution_notes": assignment.get("resolution_notes"),
                "eta": "TBD",
            }
        )

    completed = [a for a in active_assignments if a["status"] == "resolved"]
    active_assignments = [a for a in active_assignments if a["status"] != "resolved"]
    verified_professionals = sum(
        1
        for volunteer in managed_volunteers
        if volunteer.get("ngo_verified")
    )

    return {
        "ngo": ngo,
        "supplies": get_supplies(ngo_id),
        "stats": {
            "active_assignments": len(active_assignments),
            "managed_volunteers": len(managed_volunteers),
            "verified_professionals": verified_professionals,
        },
        "active_assignments": active_assignments,
        "completed_assignments": completed,
        "managed_volunteers": managed_volunteers,
    }
