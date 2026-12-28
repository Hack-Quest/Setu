import traceback
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from backend.auth import verify_token, require_admin, is_admin, is_admin_email
from backend.routes.match import match_open_needs
from database.volunteers_db import save_volunteer, get_available_volunteers, get_all_volunteers, hash_password, set_volunteer_verified, is_busy
from backend.models import VolunteerInput, NGOVerifyInput
from database.ngos_db import get_ngo, get_ngo_by_email

router = APIRouter()


@router.post("/volunteer")
def create_volunteer(data: VolunteerInput, background_tasks: BackgroundTasks,
                     token: dict = Depends(verify_token)):  # ✅ Auth guard
    try:
        volunteer_dict = data.model_dump() if hasattr(data, "model_dump") else data.dict()

        raw_password = volunteer_dict.pop("password", None)
        if raw_password is not None:
            volunteer_dict["password_hash"] = hash_password(raw_password)
        else:
            if token.get("role") != "ngo" or not token.get("uid"):
                raise HTTPException(403, "Only NGOs can register volunteers without a password")
            # OTP login resolves admin and NGO addresses before volunteer addresses.
            if is_admin_email(data.email) or get_ngo_by_email(data.email):
                raise HTTPException(409, "Email already registered")

        # 🔒 SECURITY: Strip privileged tiered fields — only an authenticated NGO may set these.
        # A volunteer registering themselves must not be able to self-promote their tier.
        if isinstance(token, dict):
            role = token.get("role")
            uid = token.get("uid")
            if role == "ngo":
                # Force volunteer's NGO ID to be the authenticated NGO's ID
                volunteer_dict["ngo_id"] = uid
                # Marks who added them, so verifying the NGO later includes them
                volunteer_dict["source"] = "ngo"
                # Verify if the NGO itself is verified in PostgreSQL
                ngo = get_ngo(uid)
                if raw_password is None and not ngo:
                    raise HTTPException(403, "NGO account not found")
                volunteer_dict["ngo_verified"] = bool(ngo and ngo.get("verified"))
            elif role == "system":
                # For system/tests, preserve the submitted NGO ID if verified
                ngo_id = volunteer_dict.get("ngo_id")
                if ngo_id:
                    volunteer_dict["source"] = "ngo"
                    ngo = get_ngo(ngo_id)
                    volunteer_dict["ngo_verified"] = bool(ngo and ngo.get("verified"))
                else:
                    volunteer_dict["ngo_verified"] = False
            else:
                # Regular volunteer cannot self-verify or self-associate
                volunteer_dict.pop("ngo_id", None)
                volunteer_dict["ngo_verified"] = False
        else:
            volunteer_dict.pop("ngo_id", None)
            volunteer_dict["ngo_verified"] = False

        volunteer_dict.pop("credential_tags", None)

        # Geocoding and location handling is now centralized in save_volunteer()
        try:
            doc_id = save_volunteer(volunteer_dict)
        except ValueError as exc:
            if raw_password is None and str(exc) == "Email already registered":
                raise HTTPException(409, str(exc)) from exc
            raise

        # An NGO's own volunteers are ready at once, so look for waiting reports
        if volunteer_dict.get("ngo_verified"):
            background_tasks.add_task(match_open_needs)

        return {
            "message": "volunteer added",
            "status": "registered",
            "volunteer_id": doc_id,
            "id": doc_id,
            "total_volunteers": len(get_available_volunteers())
        }

    except HTTPException:
        raise
    except Exception as e:
        traceback.print_exc()
        print(f"❌ Route Error: {e}")
        return {"error": str(e)}


@router.get("/volunteers")
def list_volunteers(token: dict = Depends(verify_token)):
    """
    Admins see every volunteer, an NGO sees its own, and a volunteer sees
    only themselves.
    """
    try:
        volunteers = get_all_volunteers()
        if not is_admin(token):
            owner_field = {"ngo": "ngo_id", "volunteer": "id"}.get(token.get("role"))
            uid = token.get("uid")
            volunteers = [v for v in volunteers
                          if owner_field and uid and v.get(owner_field) == uid]
        # Strip sensitive fields before sending to frontend
        safe_fields = ["id", "name", "skills", "available", "location",
                       "active_assignments", "ngo_id", "registered_at",
                       "ngo_verified", "credential_tags"]
        sanitized = [
            {k: v for k, v in vol.items() if k in safe_fields}
            for vol in volunteers
        ]
        return sanitized
    except Exception as e:
        print(f"❌ list_volunteers error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/volunteers/review")
def volunteers_to_review(token: dict = Depends(require_admin)):
    """
    Admin only: volunteers who signed up on their own, with the contact
    details needed to check them. NGO-added volunteers follow their NGO.
    """
    fields = ["id", "name", "email", "phone", "skills", "location", "source", "ngo_verified",
              "availability", "registered_at", "lat", "lng"]
    shown = []
    for v in get_all_volunteers():
        if v.get("source") == "ngo":
            continue
        ngo = get_ngo(v["ngo_id"]) if v.get("ngo_id") else None
        shown.append({**{k: v.get(k) for k in fields}, "busy": is_busy(v),
                      "ngo_name": ngo.get("ngo_name") if ngo else None})
    return shown


@router.patch("/volunteer/{volunteer_id}/verify")
def set_volunteer_verification(volunteer_id: str, data: NGOVerifyInput,
                               background_tasks: BackgroundTasks,
                               token: dict = Depends(require_admin)):
    """Admin only: verify or unverify one volunteer."""
    if not set_volunteer_verified(volunteer_id, data.verified):
        raise HTTPException(status_code=404, detail="Volunteer not found")
    if data.verified:
        background_tasks.add_task(match_open_needs)
    return {"id": volunteer_id, "verified": data.verified}


@router.patch("/volunteer/{volunteer_id}/availability")
def availability(volunteer_id: str, available: bool, background_tasks: BackgroundTasks,
                 token: dict = Depends(verify_token)):
    from database.postgres_client import get_db_cursor
    if token.get("role") != "volunteer" or token.get("uid") != volunteer_id:
        raise HTTPException(403, "Only the volunteer can change availability")
    with get_db_cursor(commit=True) as cur:
        cur.execute("""UPDATE volunteers SET available=%s, availability=%s, available_at=NULL, updated_at=now()
                       WHERE id=%s RETURNING id""", (available, "yes" if available else "no", volunteer_id))
        if not cur.fetchone():
            raise HTTPException(404, "Volunteer not found")
    if available:
        background_tasks.add_task(match_open_needs)
    return {"available": available}
