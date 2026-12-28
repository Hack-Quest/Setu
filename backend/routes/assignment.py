from typing import Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from backend.auth import verify_token, is_admin
from database.postgres_client import get_db_cursor
from database.assignments_db import AssignmentConflict, save_assignment
from database.volunteers_db import is_busy

from notifications.telegram import router as telegram_router

router = APIRouter(prefix="/assignment")
router.include_router(telegram_router)


@router.post("/volunteer/{need_id}")
def accept_need(
    need_id: str,
    volunteer_id: Optional[str] = Query(None),
    token: any = Depends(verify_token),
):
    """
    Endpoint for a volunteer to 'claim' a need.
    - Derives volunteer identity from authenticated token/session when available.
    - Prevents claiming someone else's assignment or duplicate claims.
    - Enforces volunteer existence, capacity/availability, skill compatibility,
      and Tier 1 verification for sensitive cases.
    """
    from backend.routes.match import is_skill_compatible

    # 1. Resolve volunteer identity
    token_uid = None
    if isinstance(token, dict):
        token_uid = (
            token.get("uid")
            or token.get("sub")
            or token.get("id")
            or token.get("volunteer_id")
        )

    if token_uid:
        # If token carries authenticated identity, verify client does not attempt impersonation
        if volunteer_id and volunteer_id != token_uid:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You cannot claim an assignment for another volunteer.",
            )
        resolved_volunteer_id = token_uid
    else:
        # Fallback to client-provided volunteer_id during static token transition
        resolved_volunteer_id = volunteer_id

    if not resolved_volunteer_id:
        raise HTTPException(status_code=400, detail="volunteer_id is required.")

    # 2. Check volunteer existence and availability in database
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM volunteers WHERE id = %s", (resolved_volunteer_id,))
        vol = cur.fetchone()

    if not vol:
        raise HTTPException(
            status_code=404, detail=f"Volunteer '{resolved_volunteer_id}' not found."
        )

    if not vol.get("available", True):
        raise HTTPException(
            status_code=400,
            detail=f"Volunteer '{resolved_volunteer_id}' is currently unavailable.",
        )

    # 3. Check need existence and status
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM needs_reports WHERE id = %s", (need_id,))
        need = cur.fetchone()

    if not need:
        raise HTTPException(status_code=404, detail=f"Need '{need_id}' not found.")

    need_status = str(need.get("status") or "").lower()
    if need_status == "resolved":
        raise HTTPException(
            status_code=409, detail=f"Need '{need_id}' is already resolved."
        )
    if need_status == "rejected":
        raise HTTPException(
            status_code=400, detail=f"Need '{need_id}' was rejected."
        )

    # 4. Check existing assignments for this need
    with get_db_cursor(commit=False) as cur:
        cur.execute(
            """
            SELECT * FROM assignments 
            WHERE need_id = %s AND (status = 'assigned' OR resolved_at IS NULL)
            """,
            (need_id,),
        )
        existing_assignments = cur.fetchall()

    if existing_assignments:
        for ea in existing_assignments:
            if ea.get("volunteer_id") == resolved_volunteer_id:
                raise HTTPException(
                    status_code=409,
                    detail="Assignment already claimed by this volunteer.",
                )
        # Assigned to someone else
        raise HTTPException(
            status_code=403,
            detail="Need is already claimed by or assigned to another volunteer.",
        )

    if need_status != "open":
        raise HTTPException(status_code=409, detail="Report is not open")

    # 5. Check eligibility: free, verified, with the right skills
    if is_busy(vol):
        raise HTTPException(status_code=400, detail="Finish your current task first.")

    if not vol.get("ngo_verified"):
        raise HTTPException(
            status_code=403,
            detail="Your account is awaiting verification.",
        )

    if not is_skill_compatible(need, vol):
        raise HTTPException(
            status_code=400,
            detail="Volunteer skills are incompatible with this emergency.",
        )

    # 6. Save assignment and update statuses
    try:
        assignment_id = save_assignment(need_id, resolved_volunteer_id)
        return {
            "status": "assigned",
            "assignment_id": assignment_id,
            "message": f"Volunteer {resolved_volunteer_id} is now handling Need {need_id}",
        }
    except AssignmentConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


def _check_assignment_access(token: dict, volunteer_id: str):
    uid = token.get("uid") or token.get("sub")
    if is_admin(token) or (uid and token.get("role") == "volunteer" and uid == volunteer_id):
        return None
    if uid and token.get("role") == "ngo":
        with get_db_cursor() as cur:
            cur.execute("SELECT 1 FROM volunteers WHERE id = %s AND ngo_id = %s", (volunteer_id, uid))
            if cur.fetchone():
                return uid
    raise HTTPException(status_code=403, detail="Not your assignment")


@router.get("/volunteer/{volunteer_id}")
def get_volunteer_assignments(
    volunteer_id: str, token: dict = Depends(verify_token)
):
    _check_assignment_access(token, volunteer_id)

    from database.needs_db import get_need_by_id
    from database.assignments_db import get_assignments_by_volunteer_id

    assignments = get_assignments_by_volunteer_id(volunteer_id)

    # Join with need details for frontend display
    result = []
    for a in assignments:
        need_data = get_need_by_id(a["need_id"])
        if need_data:
            # Merge assignment metadata and original need data
            merged = {**need_data, **a}
            merged["assignment_id"] = a["id"]
            merged["id"] = need_data["id"]
            result.append(merged)
        else:
            result.append(a)

    return result


@router.patch("/{assignment_id}/resolve")
def resolve(assignment_id: str, background_tasks: BackgroundTasks,
            token: dict = Depends(verify_token)):
    """
    Volunteer calls this to close a case.
    Marks assignment resolved and frees the volunteer status.
    """
    from database.assignments_db import resolve_assignment, get_assignment_by_id

    doc = get_assignment_by_id(assignment_id)

    if not doc:
        raise HTTPException(
            status_code=404, detail=f"Assignment '{assignment_id}' not found"
        )

    need_id = doc.get("need_id")
    volunteer_id = doc.get("volunteer_id")
    ngo_id = _check_assignment_access(token, volunteer_id)
    if doc.get("resolved_at") is not None or doc.get("status") == "resolved":
        raise HTTPException(status_code=409, detail="Assignment already resolved")

    if not need_id or not volunteer_id:
        raise HTTPException(
            status_code=422,
            detail="Assignment data corrupted: missing need_id or volunteer_id",
        )

    try:
        closed = resolve_assignment(assignment_id, need_id, volunteer_id, ngo_id=ngo_id)
    except AssignmentConflict as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    # This volunteer is free again, so a waiting report may now get someone
    from backend.routes.match import match_open_needs
    background_tasks.add_task(match_open_needs)

    return {
        "status": "resolved",
        "assignment_id": assignment_id,
        "need_resolved": closed,
        "message": "Assignment resolved.",
    }
