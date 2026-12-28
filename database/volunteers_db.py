from database.postgres_client import get_db_cursor
from datetime import datetime, timezone
import bcrypt
import uuid

def hash_password(password: str) -> str:
    """Hash password using bcrypt"""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hash_value: str) -> bool:
    """Verify password against hash"""
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hash_value.encode("utf-8"))
    except Exception:
        return False


def _email_taken(cur, email: str, own_id: str = None) -> bool:
    cur.execute(
        "SELECT id FROM volunteers WHERE LOWER(email) = %s AND id IS DISTINCT FROM %s",
        (email, own_id),
    )
    return cur.fetchone() is not None


def email_registered(email: str) -> bool:
    """True if a volunteer already uses this email."""
    with get_db_cursor(commit=False) as cur:
        return _email_taken(cur, email.strip().lower())


def register_volunteer_auth(
    email: str, password: str, name: str, phone: str, location: str, skills: list,
    availability: str = "yes", ngo_id: str | None = None,
) -> dict:
    """Website sign-up: a volunteer who also has a password."""
    email = email.lower().strip()
    with get_db_cursor(commit=False) as cur:
        if _email_taken(cur, email):
            return {"error": "Email already registered"}

    volunteer_id = save_volunteer({
        "email": email, "password_hash": hash_password(password), "name": name,
        "phone": phone, "location": location,
        "skills": skills if isinstance(skills, list) else [skills],
        "availability": availability, "source": "web",
        # A code the person typed: it links them, it does not verify them
        "ngo_id": ngo_id,
    })
    return {"success": True, "volunteer_id": volunteer_id}


def login_volunteer(email: str, password: str) -> dict:
    """Login volunteer with email and password"""
    email = email.lower().strip()
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM volunteers WHERE LOWER(email) = %s", (email,))
        row = cur.fetchone()

    # Form sign-ups have no password; they sign in with an email code
    if not row or not verify_password(password, row.get("password_hash") or ""):
        return {"error": "Invalid email or password"}

    return {
        "success": True,
        "volunteer_id": row.get("id"),
        "name": row.get("name"),
        "email": row.get("email"),
    }


def normalize_availability(value) -> str:
    """'Yes', 'No' or 'Will be available in a few hours' -> yes, no, few_hours."""
    text = str(value or "").strip().lower()
    if text == "no":
        return "no"
    return "few_hours" if "few" in text else "yes"


def save_volunteer(data) -> str:
    """
    Registers a new volunteer in Supabase PostgreSQL.
    Automatically marks them as available for deployment.
    """
    # Normalize skills
    if isinstance(data, dict) and "skills" in data and isinstance(data["skills"], list):
        data["skills"] = [s.lower().strip() for s in data["skills"]]

    from database.geocoding import get_coordinates

    # Handle both dict and object
    if isinstance(data, dict):
        location_text = data.get("location") or data.get("location_text") or ""
        lat = float(data.get("lat", 0.0))
        lng = float(data.get("lng", 0.0))
    else:
        location_text = getattr(data, "location", None) or getattr(data, "location_text", None) or ""
        lat = float(getattr(data, "lat", 0.0))
        lng = float(getattr(data, "lng", 0.0))

    # Skip geocoding if coordinates are already provided
    if lat != 0.0 and lng != 0.0:
        coords = {"lat": lat, "lng": lng}
        if not location_text.strip():
            location_text = f"{lat}, {lng}"
    else:
        if not location_text.strip():
            from fastapi import HTTPException
            raise HTTPException(
                status_code=400,
                detail="Location is required"
            )

        coords = get_coordinates(location_text)

        if not coords or coords.get("lat") is None or coords.get("lng") is None:
            from fastapi import HTTPException
            raise HTTPException(
                status_code=400,
                detail="We couldn't find that location. Add a landmark, area and city."
            )

    # Normalize incoming format
    if isinstance(data, dict):
        data_dict = dict(data)
    else:
        data_dict = data.dict()

    doc_id = data_dict.get("id") or data_dict.get("volunteer_id") or uuid.uuid4().hex
    
    data_dict["id"] = doc_id
    data_dict["location"] = location_text
    data_dict["lat"] = coords["lat"]
    data_dict["lng"] = coords["lng"]
    data_dict["availability"] = normalize_availability(data_dict.get("availability"))
    data_dict["available"] = data_dict["availability"] == "yes"
    data_dict["email"] = (data_dict.get("email") or "").strip().lower() or None
    data_dict["active_assignments"] = data_dict.get("active_assignments", 0)
    
    reg_at = data_dict.get("registered_at")
    if reg_at:
        if isinstance(reg_at, datetime):
            data_dict["registered_at"] = reg_at
        else:
            try:
                data_dict["registered_at"] = datetime.fromisoformat(reg_at)
            except ValueError:
                data_dict["registered_at"] = datetime.now(timezone.utc)
    else:
        data_dict["registered_at"] = datetime.now(timezone.utc)

    from datetime import timedelta
    data_dict["available_at"] = (datetime.now(timezone.utc) + timedelta(hours=3)
                                 if data_dict["availability"] == "few_hours" else None)
    columns = (
        "name", "email", "phone", "password_hash", "skills", "location", "lat", "lng",
        "availability", "available", "active_assignments", "ngo_id", "ngo_verified",
        "source", "telegram_chat_id", "registered_at", "available_at",
    )
    # Don't wipe these when a record is saved again without them
    keep = ("password_hash", "source", "telegram_chat_id")
    values = [data_dict.get(c) for c in columns]
    values[columns.index("ngo_verified")] = bool(data_dict.get("ngo_verified"))

    with get_db_cursor(commit=True) as cur:
        if data_dict["email"] and _email_taken(cur, data_dict["email"], doc_id):
            raise ValueError("Email already registered")
        cur.execute("SELECT 1 FROM volunteers WHERE id = %s", (doc_id,))
        if cur.fetchone():
            sets = ", ".join(
                f"{c} = COALESCE(%s, {c})" if c in keep else f"{c} = %s" for c in columns
            )
            cur.execute(
                f"UPDATE volunteers SET {sets}, updated_at = %s WHERE id = %s",
                (*values, datetime.now(timezone.utc), doc_id),
            )
        else:
            cur.execute(
                f"INSERT INTO volunteers (id, {', '.join(columns)}) "
                f"VALUES ({', '.join(['%s'] * (len(columns) + 1))})",
                (doc_id, *values),
            )

    print(f"[OK] Volunteer registered: {doc_id}")
    return doc_id


def is_busy(volunteer: dict) -> bool:
    """A volunteer takes one task at a time."""
    return (volunteer.get("active_assignments") or 0) > 0


def clean_volunteer(row: dict) -> dict:
    """A row that is safe to pass around: no password hash, dates as text."""
    row.pop("password_hash", None)
    for key in ("registered_at", "updated_at"):
        if row.get(key):
            row[key] = row[key].isoformat()
    return row


def set_volunteer_verified(doc_id: str, verified: bool) -> bool:
    """Record an admin's decision. False if there is no such volunteer."""
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "UPDATE volunteers SET ngo_verified = %s, updated_at = CURRENT_TIMESTAMP "
            "WHERE id = %s RETURNING id",
            (verified, doc_id),
        )
        return bool(cur.fetchone())


def volunteer_exists(doc_id: str) -> bool:
    with get_db_cursor() as cur:
        cur.execute("SELECT 1 FROM volunteers WHERE id = %s", (doc_id,))
        return cur.fetchone() is not None


def get_available_volunteers(category: str = None) -> list:
    """Fetch available volunteers, optionally filtered by skill category"""
    with get_db_cursor(commit=False) as cur:
        if category:
            cur.execute(
                "SELECT * FROM volunteers WHERE available = TRUE AND %s = ANY(skills)",
                (category.lower().strip(),)
            )
        else:
            cur.execute("SELECT * FROM volunteers WHERE available = TRUE")
        
        return [clean_volunteer(row) for row in cur.fetchall()]


def update_volunteer_status(doc_id: str, is_available: bool):
    """Update availability status of a volunteer"""
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE volunteers SET 
                available = %s,
                updated_at = %s
            WHERE id = %s
            """,
            (is_available, datetime.now(timezone.utc), doc_id)
        )
    status_text = "Available" if is_available else "Deployed"
    print(f"[INFO] Volunteer {doc_id} status updated to: {status_text}")


def get_all_volunteers() -> list:
    """Fetch all volunteers from database"""
    with get_db_cursor(commit=False) as cur:
        cur.execute("SELECT * FROM volunteers")
        return [clean_volunteer(row) for row in cur.fetchall()]
