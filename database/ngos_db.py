from database.postgres_client import get_db_cursor
from datetime import datetime, timezone
import uuid

# =========================
# 🏢 NGO CORE FUNCTIONS
# =========================

def save_ngo(data: dict) -> str:
    """Register and save a new NGO"""
    doc_id = data.get("id") or uuid.uuid4().hex
    
    data.setdefault("verified", False)
    
    reg_at = data.get("registered_at")
    if reg_at:
        if isinstance(reg_at, datetime):
            data["registered_at"] = reg_at
        else:
            try:
                data["registered_at"] = datetime.fromisoformat(reg_at)
            except ValueError:
                data["registered_at"] = datetime.now(timezone.utc)
    else:
        data["registered_at"] = datetime.now(timezone.utc)

    columns = (
        "ngo_name", "reg_number", "legal_structure", "email", "phone", "focus_areas",
        "operation_level", "volunteer_count", "location", "lat", "lng", "verified",
        "verified_at", "registered_at", "password_hash",
    )
    values = [data.get(c) for c in columns]
    values[columns.index("focus_areas")] = data.get("focus_areas") or []

    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT 1 FROM ngos WHERE id = %s", (doc_id,))
        if cur.fetchone():
            # Don't wipe the password when a record is saved again without it
            sets = ", ".join(
                f"{c} = COALESCE(%s, {c})" if c == "password_hash" else f"{c} = %s"
                for c in columns
            )
            cur.execute(f"UPDATE ngos SET {sets} WHERE id = %s", (*values, doc_id))
        else:
            cur.execute(
                f"INSERT INTO ngos (id, {', '.join(columns)}) "
                f"VALUES ({', '.join(['%s'] * (len(columns) + 1))})",
                (doc_id, *values),
            )

    print(f"[OK] NGO registered with ID: {doc_id}")
    return doc_id


def get_ngo(ngo_id: str) -> dict | None:
    """Retrieve an NGO by ID"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM ngos WHERE id = %s", (ngo_id,))
        row = cur.fetchone()
        
    if row:
        row.pop("password_hash", None)
        if row.get("registered_at"):
            row["registered_at"] = row["registered_at"].isoformat()
        if row.get("verified_at"):
            row["verified_at"] = row["verified_at"].isoformat()
        return row
    print(f"[WARN] NGO with ID '{ngo_id}' not found.")
    return None


def verify_ngo(ngo_id: str, verified: bool = True) -> bool:
    """Verify or unverify an NGO"""
    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT 1 FROM ngos WHERE id = %s", (ngo_id,))
        if not cur.fetchone():
            print(f"[WARN] Cannot verify — NGO '{ngo_id}' not found.")
            return False
            
        cur.execute(
            """
            UPDATE ngos SET 
                verified = %s,
                verified_at = %s
            WHERE id = %s
            """,
            (verified, datetime.now(timezone.utc), ngo_id)
        )

        if verified:
            # Only volunteers the NGO added itself. The public volunteer form
            # lets anyone type an NGO's id, so that alone proves nothing.
            cur.execute(
                "UPDATE volunteers SET ngo_verified = TRUE WHERE ngo_id = %s AND source = 'ngo'",
                (ngo_id,),
            )
        else:
            cur.execute(
                "UPDATE volunteers SET ngo_verified = FALSE WHERE ngo_id = %s AND source = 'ngo'",
                (ngo_id,),
            )

    status = "[OK] Verified" if verified else "[INFO] Unverified"
    print(f"{status} NGO: {ngo_id}")
    return True


def get_ngo_by_email(email: str) -> dict | None:
    """Retrieve an NGO by its email address"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM ngos WHERE email = %s", (email.strip().lower(),))
        row = cur.fetchone()
        
    if row:
        if row.get("registered_at"):
            row["registered_at"] = row["registered_at"].isoformat()
        if row.get("verified_at"):
            row["verified_at"] = row["verified_at"].isoformat()
        row.pop('password_hash', None)
        return row
    return None


def get_ngo_login(email: str) -> dict | None:
    """The NGO and its password hash, only for checking a password."""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM ngos WHERE LOWER(email) = %s", (email.strip().lower(),))
        return cur.fetchone()


def get_supplies(ngo_id: str = None) -> list:
    """One NGO's supplies, or every NGO's when no id is given."""
    with get_db_cursor(commit=False) as cur:
        if ngo_id:
            cur.execute("SELECT id, ngo_id, item, quantity FROM ngo_supplies "
                        "WHERE ngo_id = %s ORDER BY LOWER(item)", (ngo_id,))
        else:
            cur.execute("SELECT id, ngo_id, item, quantity FROM ngo_supplies ORDER BY LOWER(item)")
        return [dict(row) for row in cur.fetchall()]


def save_supply(ngo_id: str, item: str, quantity: int) -> None:
    """Add an item, or set the quantity of one already listed."""
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "INSERT INTO ngo_supplies (id, ngo_id, item, quantity) VALUES (%s, %s, %s, %s) "
            "ON CONFLICT (ngo_id, LOWER(item)) DO UPDATE SET "
            "item = EXCLUDED.item, quantity = EXCLUDED.quantity, updated_at = NOW()",
            (uuid.uuid4().hex, ngo_id, item, quantity),
        )


def delete_supply(ngo_id: str, supply_id: str) -> bool:
    with get_db_cursor(commit=True) as cur:
        cur.execute("DELETE FROM ngo_supplies WHERE id = %s AND ngo_id = %s RETURNING id",
                    (supply_id, ngo_id))
        return bool(cur.fetchone())

def get_all_ngos() -> list:
    """Retrieve all registered NGOs"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM ngos")
        rows = cur.fetchall()
        for row in rows:
            row.pop("password_hash", None)
            if row.get("registered_at"):
                row["registered_at"] = row["registered_at"].isoformat()
            if row.get("verified_at"):
                row["verified_at"] = row["verified_at"].isoformat()
        return rows


# =========================
# 📊 STATS FUNCTIONS
# =========================

def get_ngo_stats() -> dict:
    """Get count stats for NGOs"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT COUNT(*) as total FROM ngos")
        total_ngos = cur.fetchone()["total"]
        
        cur.execute("SELECT COUNT(*) as total FROM ngos WHERE verified = TRUE")
        verified_ngos = cur.fetchone()["total"]
        
    return {
        "total_ngos": total_ngos,
        "verified_ngos": verified_ngos
    }


def get_volunteer_stats() -> dict:
    """Get count stats for volunteers"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT COUNT(*) as total FROM volunteers")
        total_volunteers = cur.fetchone()["total"]
        
    return {
        "total_volunteers": total_volunteers
    }


def get_report_stats() -> dict:
    """Get count stats for needs reports"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT COUNT(*) as total FROM needs_reports")
        total_reports = cur.fetchone()["total"]
        
    return {
        "total_reports": total_reports
    }


# =========================
# 🚀 COMBINED DASHBOARD STATS
# =========================

def get_dashboard_stats() -> dict:
    """Get consolidated dashboard stats"""
    ngo_stats = get_ngo_stats()
    volunteer_stats = get_volunteer_stats()
    report_stats = get_report_stats()

    return {
        "total_reports": report_stats["total_reports"],
        "total_volunteers": volunteer_stats["total_volunteers"],
        "total_ngos": ngo_stats["total_ngos"],
        "verified_ngos": ngo_stats["verified_ngos"]
    }