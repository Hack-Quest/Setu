from database.postgres_client import get_db_cursor
import uuid

class AssignmentConflict(Exception):
    """The assignment or capacity changed after the caller selected it."""


def save_assignment(need_id: str, volunteer_id: str, *, additional=False) -> str:
    """Lock need then volunteer in every writer so simultaneous claims serialize."""
    doc_id = uuid.uuid4().hex
    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM needs_reports WHERE id = %s FOR UPDATE", (need_id,))
        need_data = cur.fetchone()
        expected = "assigned" if additional else "open"
        if not need_data or need_data["status"] != expected:
            raise AssignmentConflict("Report is no longer available")

        cur.execute("SELECT * FROM volunteers WHERE id = %s FOR UPDATE", (volunteer_id,))
        vol_data = cur.fetchone()
        if not vol_data or not vol_data["available"]:
            raise AssignmentConflict("Volunteer is unavailable")

        cur.execute(
            """SELECT volunteer_id FROM assignments
               WHERE need_id = %s AND status IS DISTINCT FROM 'resolved'""",
            (need_id,),
        )
        current = {row["volunteer_id"] for row in cur.fetchall()}
        if volunteer_id in current or len(current) >= 3 or (current and not additional):
            raise AssignmentConflict("Report already assigned")

        cur.execute(
            """UPDATE volunteers
               SET active_assignments = COALESCE(active_assignments, 0) + 1,
                   available = COALESCE(active_assignments, 0) + 1 < 3,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = %s AND available AND COALESCE(active_assignments, 0) < 3
               RETURNING id""",
            (volunteer_id,),
        )
        if not cur.fetchone():
            raise AssignmentConflict("Volunteer at capacity")
        cur.execute(
            """INSERT INTO assignments (
                   id, need_id, need_description, need_location, volunteer_id,
                   volunteer_name, volunteer_phone, assigned_at, status
               ) VALUES (%s, %s, %s, %s, %s, %s, %s, CURRENT_TIMESTAMP, 'assigned')""",
            (doc_id, need_id, need_data.get("description"), need_data.get("location_text"),
             volunteer_id, vol_data.get("name"), vol_data.get("phone")),
        )
        cur.execute(
            "UPDATE needs_reports SET status = 'assigned', updated_at = CURRENT_TIMESTAMP WHERE id = %s",
            (need_id,),
        )

    print(f"[INFO] Assignment {doc_id} created: Volunteer {volunteer_id} -> Need {need_id}")
    try:
        from notifications.dispatcher import notify_assignment
        notify_assignment(vol_data, need_data)
    except Exception:
        print("[WARN] Assignment saved but alert scheduling failed")
    return doc_id


def resolve_assignment(doc_id: str, need_id: str, volunteer_id: str, *, ngo_id=None) -> bool:
    """Return whether this resolution closed the last outstanding assignment."""
    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT id FROM needs_reports WHERE id = %s FOR UPDATE", (need_id,))
        if not cur.fetchone():
            raise AssignmentConflict("Report no longer exists")
        cur.execute("SELECT ngo_id FROM volunteers WHERE id = %s FOR UPDATE", (volunteer_id,))
        volunteer = cur.fetchone()
        if not volunteer or (ngo_id is not None and volunteer["ngo_id"] != ngo_id):
            raise AssignmentConflict("Volunteer no longer available to this caller")
        cur.execute(
            """UPDATE assignments SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP
               WHERE id = %s AND need_id = %s AND volunteer_id = %s
                 AND status = 'assigned' AND resolved_at IS NULL RETURNING id""",
            (doc_id, need_id, volunteer_id),
        )
        if not cur.fetchone():
            raise AssignmentConflict("Assignment is no longer active")
        cur.execute(
            """UPDATE volunteers
               SET active_assignments = GREATEST(COALESCE(active_assignments, 0) - 1, 0),
                   available = CASE WHEN active_assignments >= 3 THEN active_assignments - 1 < 3
                                    ELSE available END,
                   updated_at = CURRENT_TIMESTAMP
               WHERE id = %s""",
            (volunteer_id,),
        )
        cur.execute(
            """UPDATE needs_reports SET status = 'resolved', updated_at = CURRENT_TIMESTAMP
               WHERE id = %s AND NOT EXISTS (
                   SELECT 1 FROM assignments WHERE need_id = %s AND status IS DISTINCT FROM 'resolved'
               ) RETURNING id""",
            (need_id, need_id),
        )
        return bool(cur.fetchone())


def volunteers_by_need() -> dict:
    """{report id: names of the volunteers sent to it}"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT need_id, volunteer_name FROM assignments ORDER BY assigned_at")
        sent = {}
        for row in cur.fetchall():
            sent.setdefault(row["need_id"], []).append(row["volunteer_name"] or "Volunteer")
        return sent


def get_assignments_by_volunteer_id(volunteer_id: str):
    """Fetch assignments associated with a volunteer"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM assignments WHERE volunteer_id = %s", (volunteer_id,))
        rows = cur.fetchall()
        for row in rows:
            if row.get("assigned_at") and hasattr(row["assigned_at"], "isoformat"):
                row["assigned_at"] = row["assigned_at"].isoformat()
            if row.get("resolved_at") and hasattr(row["resolved_at"], "isoformat"):
                row["resolved_at"] = row["resolved_at"].isoformat()
        return rows


def get_assignment_by_id(assignment_id: str) -> dict | None:
    """Fetch assignment by its ID"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM assignments WHERE id = %s", (assignment_id,))
        row = cur.fetchone()
    if row:
        if row.get("assigned_at") and hasattr(row["assigned_at"], "isoformat"):
            row["assigned_at"] = row["assigned_at"].isoformat()
        if row.get("resolved_at") and hasattr(row["resolved_at"], "isoformat"):
            row["resolved_at"] = row["resolved_at"].isoformat()
        return row
    return None