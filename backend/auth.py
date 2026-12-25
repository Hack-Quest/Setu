import hmac
import os
from datetime import datetime, timezone, timedelta
import jwt
from fastapi import HTTPException, Depends, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from database.ngos_db import get_ngo

# Load from shared config folder
load_dotenv(dotenv_path="config/.env")

SECRET_TOKEN = os.getenv("SECRET_TOKEN")
if not SECRET_TOKEN:
    raise RuntimeError("SECRET_TOKEN is not set. Add it to config/.env.")

JWT_SECRET = os.getenv("JWT_SECRET", SECRET_TOKEN)
JWT_ALGORITHM = "HS256"

# Single shared security scheme for all routers
security = HTTPBearer(auto_error=False)


def generate_token(user_id: str, role: str, email: str) -> str:
    """
    Generate a signed JWT token for a user session.
    Expires in 24 hours.
    """
    payload = {
        "sub": user_id,
        "uid": user_id,
        "role": role,
        "email": email,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(hours=24)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def verify_token(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    """
    FastAPI dependency — enforces Bearer token auth on any route.
    Supports standard JWT user sessions and static system SECRET_TOKEN.
    Raises 401 if token is missing or incorrect.
    """
    if not credentials:
        raise HTTPException(status_code=401, detail="Missing authentication credentials.")

    token = credentials.credentials

    # 1. Fallback for testing / system cron matching (using static SECRET_TOKEN)
    if token == SECRET_TOKEN:
        return {
            "uid": "system",
            "role": "system",
            "email": "system@setu.org"
        }

    # 2. Verify and decode standard JWT user session
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token has expired. Please login again.")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token. Access denied.")


def is_admin_email(email: str) -> bool:
    """True if the email is listed in ADMIN_EMAILS (comma-separated)."""
    listed = os.getenv("ADMIN_EMAILS", "").split(",")
    admins = {item.strip().lower() for item in listed if item.strip()}
    return (email or "").strip().lower() in admins


def is_admin(token: dict) -> bool:
    """
    True for the system token, or an admin whose email is still listed. The list
    is checked each time, so removing an email takes effect at once.
    """
    role = token.get("role")
    if role == "system":
        return True
    return role == "admin" and is_admin_email(token.get("email"))


def require_admin(token: dict = Depends(verify_token)) -> dict:
    """
    FastAPI dependency for admin actions, such as verifying NGOs.
    Raises 401 without a valid token and 403 for everyone else.
    """
    if is_admin(token):
        return token
    raise HTTPException(status_code=403, detail="Only admins can do this.")


def require_forms_secret(x_forms_secret: str = Header(default="")) -> None:
    """
    FastAPI dependency for the Google Form routes. Only our Apps Scripts know
    FORMS_WEBHOOK_SECRET. It opens nothing else, unlike SECRET_TOKEN.
    """
    expected = os.getenv("FORMS_WEBHOOK_SECRET", "")
    if not expected:
        raise HTTPException(status_code=503, detail="Form intake is not set up.")
    if not hmac.compare_digest(x_forms_secret.encode(), expected.encode()):
        raise HTTPException(status_code=401, detail="Wrong or missing form secret.")


def require_verified_ngo(token: dict = Depends(verify_token)) -> dict:
    """
    FastAPI dependency for coordinator actions, such as reviewing reports.
    Allows verified NGOs, admins and the system token.
    Raises 401 without a valid token and 403 for everyone else.

    Use it in a route like this:
        token: dict = Depends(require_verified_ngo)
    """
    if is_admin(token):
        return token

    if token.get("role") == "ngo":
        # Read the database each time, so removing verification takes effect
        # at once and not only when the login token expires.
        ngo = get_ngo(token.get("uid"))
        if ngo and ngo.get("verified"):
            return token

    raise HTTPException(status_code=403, detail="Only verified NGOs can do this.")
