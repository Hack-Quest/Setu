from database.postgres_client import get_db_cursor
from datetime import datetime, timezone, timedelta
import uuid

from database.verification import normalize_phone

def _reported_category(data: dict):
    """What the reporter picked. Older callers send help_needed or disaster_type."""
    for key in ("reported_category", "help_needed", "disaster_type"):
        if data.get(key) and data[key] != "Not Specified":
            return data[key]
    return None


def _read(row: dict) -> dict:
    """Matching, scoring and the frontend still read the two older names."""
    if "reported_category" in row:
        row["help_needed"] = row["disaster_type"] = row["reported_category"] or "Not Specified"
    for key in ("timestamp", "updated_at"):
        if isinstance(row.get(key), datetime):
            row[key] = row[key].isoformat()
    return row


def save_need(data: dict) -> str:
    """Stores need into Supabase PostgreSQL"""
    doc_id = data.get("id") or uuid.uuid4().hex
    
    data["status"] = data.get("status") or "open"
    
    timestamp = data.get("timestamp")
    if timestamp:
        if isinstance(timestamp, str):
            try:
                timestamp = datetime.fromisoformat(timestamp)
            except ValueError:
                timestamp = datetime.now(timezone.utc)
        elif not isinstance(timestamp, datetime):
            timestamp = datetime.now(timezone.utc)
    else:
        timestamp = datetime.now(timezone.utc)
        
    data["timestamp"] = timestamp

    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO needs_reports (
                id, reporter_name, reporter_phone, location_text, description, lat, lng,
                severity, category, status, timestamp, updated_at, trust_score,
                summary_en, summary_local, reported_category, pincode,
                reasons, priority, dispatch_action, source, submission_id, possible_duplicate, ai_consistency
            ) VALUES (
                %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s, %s, %s
            )
            """,
            (
                doc_id, data.get("reporter_name"), data.get("reporter_phone"), data.get("location_text"),
                data.get("description"), data.get("lat"), data.get("lng"), data.get("severity"),
                data.get("category"), data["status"], data["timestamp"], data.get("updated_at"),
                data.get("trust_score"), data.get("summary_en"), data.get("summary_local"),
                _reported_category(data), data.get("pincode") or None,
                data.get("reasons") or [], data.get("priority"), data.get("dispatch_action"),
                data.get("source"), data.get("submission_id") or None, data.get("possible_duplicate", False),
                data.get("ai_consistency"),
            )
        )

    print(f"[OK] Successfully saved need with ID: {doc_id}")
    return doc_id


def get_need_id_by_submission(submission_id: str) -> str | None:
    """The report already saved for a form response, if there is one."""
    with get_db_cursor() as cur:
        cur.execute("SELECT id FROM needs_reports WHERE submission_id = %s", (submission_id,))
        row = cur.fetchone()
    return row["id"] if row else None


def update_need_status(doc_id: str, new_status: str):
    """
    Updates the status of a need (e.g., from 'open' to 'assigned' or 'resolved').
    """
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE needs_reports SET 
                status = %s,
                updated_at = %s
            WHERE id = %s
            """,
            (new_status, datetime.now(timezone.utc), doc_id)
        )
    print(f"[INFO] Need {doc_id} status updated to {new_status}")


def get_review_needs() -> list:
    """Show only queue fields, with the oldest report first within each severity."""
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT id, status, severity, priority, trust_score, reasons,
                   possible_duplicate, source, category, reported_category, description, location_text,
                   lat, lng, timestamp
            FROM needs_reports
            WHERE status = 'secondary_review'
            ORDER BY CASE LOWER(severity)
                WHEN 'critical' THEN 0
                WHEN 'very high' THEN 1
                WHEN 'high' THEN 2
                WHEN 'medium' THEN 3
                WHEN 'low' THEN 4
                ELSE 5
            END, timestamp ASC NULLS LAST, id
            """
        )
        return cur.fetchall()


def review_need(need_id: str, *, approve: bool, reason=None) -> bool | None:
    """Return True for a new decision, False for a conflict, None if missing."""
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE needs_reports
            SET status = %s, rejection_reason = %s, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND status = 'secondary_review'
            RETURNING id
            """,
            ("open" if approve else "rejected", reason, need_id),
        )
        if cur.fetchone():
            return True
        cur.execute("SELECT id FROM needs_reports WHERE id = %s", (need_id,))
        return False if cur.fetchone() else None


def get_open_needs() -> list:
    """
    Fetches all currently unassigned/open needs for the volunteers to see.
    """
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM needs_reports WHERE status = 'open'")
        return [_read(row) for row in cur.fetchall()]


def get_all_needs() -> list:
    """
    Fetches all needs from PostgreSQL regardless of status.
    """
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM needs_reports")
        rows = cur.fetchall()
        
    print("\n[DB DEBUG] fetching from 'needs_reports' table...")
    
    return [_read(row) for row in rows]


def get_need_by_id(doc_id: str) -> dict | None:
    """Fetches a single need by its ID."""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM needs_reports WHERE id = %s", (str(doc_id),))
        row = cur.fetchone()
        
    return _read(row) if row else None


def nearby_reports(lat: float, lng: float, category: str | None) -> list:
    """Pass None to check for duplicates across classifications."""
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT id, reporter_phone, category, reported_category, description, status,
                   lat, lng, ai_consistency, trust_score, updated_at
            FROM needs_reports
            WHERE (CAST(%s AS TEXT) IS NULL OR category = %s) AND timestamp >= %s
              AND lat BETWEEN %s AND %s AND lng BETWEEN %s AND %s
              AND status IN ('secondary_review', 'open', 'assigned')
              AND NOT possible_duplicate AND ai_consistency IS DISTINCT FROM 0
            """,
            (category, category, datetime.now(timezone.utc) - timedelta(hours=2),
             lat - 0.05, lat + 0.05, lng - 0.05, lng + 0.05),
        )
        rows = cur.fetchall()
    for row in rows:
        row["help_needed"] = row["disaster_type"] = row.get("reported_category") or "Not Specified"
    return rows


def check_corroboration(lat: float, lng: float, category: str, phone=None, *, reports=None) -> int:
    """Count independent reporters, excluding the current phone and invalid numbers."""
    if reports is None:
        reports = nearby_reports(lat, lng, category)
    numbers = {normalize_phone(row.get("reporter_phone")) for row in reports}
    numbers.discard(normalize_phone(phone))
    return sum(len(n) == 10 and n.isascii() and n.isdigit() and n != "0000000000" for n in numbers)


def update_held_score(report: dict, result: dict, consistency: int) -> bool:
    """Do not overwrite a reviewer or a newer score if they won the race."""
    action = result["dispatch_action"]
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE needs_reports
            SET trust_score = %s, dispatch_action = %s, status = %s, reasons = %s,
                ai_consistency = %s, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND status = 'secondary_review'
              AND updated_at IS NOT DISTINCT FROM %s
            RETURNING id
            """,
            (result["score"], action, "open" if action == "auto_dispatch" else action,
             result["reasons"], consistency, report["id"], report["updated_at"]),
        )
        return bool(cur.fetchone())
