from fastapi import APIRouter, HTTPException, Request
from backend.models import VolunteerRegisterInput, VolunteerLoginInput, SendOTPInput, VerifyOTPInput
from database.volunteers_db import register_volunteer_auth, login_volunteer, verify_password
from backend.auth import generate_token, is_admin_email
import secrets
from backend.email_utils import send_otp_email
from database.otp_db import issue_otp, check_otp, allow_resend
from backend.shared import limiter
from database.ngos_db import get_ngo, get_ngo_by_email, get_ngo_login
from database.postgres_client import get_db_cursor

router = APIRouter()


@router.post("/register")
def register_volunteer(data: VolunteerRegisterInput):
    """Register a new volunteer with email and password"""
    try:
        if len(data.password) < 6 or len(data.password.encode()) > 72:
            raise HTTPException(status_code=400, detail="Choose a password of 6 to 72 characters.")
        # An admin or NGO address would sign in as that account with an email code
        email = data.email.strip().lower()
        if is_admin_email(email) or get_ngo_by_email(email):
            raise HTTPException(status_code=400, detail="Email already registered")

        ngo_id = (data.ngo_id or "").strip() or None
        if ngo_id and not get_ngo(ngo_id):
            raise HTTPException(status_code=400, detail="We don't know that NGO code. Check it or leave it empty.")

        result = register_volunteer_auth(
            email=data.email,
            password=data.password,
            name=data.name,
            phone=data.phone,
            location=data.location,
            skills=data.skills,
            availability=data.availability,
            ngo_id=ngo_id,
        )
        
        if "error" in result:
            raise HTTPException(status_code=400, detail=result["error"])
        
        jwt_token = generate_token(result["volunteer_id"], "volunteer", data.email.strip().lower())
        return {
            "message": "Volunteer registered successfully",
            "volunteer_id": result["volunteer_id"],
            "token": jwt_token
        }
    except HTTPException:
        raise
    except Exception as e:
        print("REGISTER ERROR:", type(e).__name__)
        raise HTTPException(status_code=500, detail="Internal server error")

@router.post("/login")
@limiter.limit("10/minute")
def login_endpoint(request: Request, data: VolunteerLoginInput):
    """Sign in a volunteer or NGO with email and password. Admins use an email code."""
    email = data.email.strip().lower()
    try:
        result = login_volunteer(email, data.password)
        if "error" not in result:
            return {
                "token": generate_token(result["volunteer_id"], "volunteer", email),
                "role": "volunteer",
                "id": result["volunteer_id"],
                "volunteer_id": result["volunteer_id"],
                "name": result["name"],
                "email": email,
            }

        ngo = get_ngo_login(email)
        if ngo and verify_password(data.password, ngo.get("password_hash") or ""):
            return {
                "token": generate_token(ngo["id"], "ngo", email),
                "role": "ngo",
                "id": ngo["id"],
                "ngo_name": ngo.get("ngo_name") or "Unnamed NGO",
                "email": email,
            }
    except Exception as e:
        print("LOGIN ERROR:", type(e).__name__)
        raise HTTPException(status_code=500, detail="Internal server error")

    raise HTTPException(status_code=401, detail="Wrong email or password.")

@router.post("/send-otp")
@limiter.limit("5/minute")
def send_otp_endpoint(request: Request, data: SendOTPInput):
    """Generate and send an OTP to the user's email."""
    email = data.email.strip().lower()
    otp = f"{secrets.randbelow(900000) + 100000}"

    wait_seconds = issue_otp(email, otp)
    if wait_seconds:
        raise HTTPException(
            status_code=429,
            detail=f"Please wait {wait_seconds} seconds before requesting another OTP."
        )

    if not send_otp_email(email, otp):
        allow_resend(email)
        raise HTTPException(status_code=500, detail="Failed to send OTP email")

    return {"message": "OTP sent successfully"}

@router.post("/verify-otp")
@limiter.limit("10/minute")
def verify_otp_endpoint(request: Request, data: VerifyOTPInput):
    """Verify OTP and determine user role for login."""
    try:
        email = data.email.strip().lower()

        result, value = check_otp(email, data.otp.strip())
        if result == "blocked":
            raise HTTPException(
                status_code=429,
                detail=f"Account temporarily locked. Try again in {value} seconds."
            )
        if result == "locked":
            raise HTTPException(
                status_code=429,
                detail=f"Too many failed attempts. Try again in {value // 60} minutes."
            )
        if result == "wrong":
            raise HTTPException(
                status_code=401,
                detail=f"Invalid or expired OTP. {value} attempts remaining."
            )
        if result != "ok":
            raise HTTPException(status_code=401, detail="Invalid or expired OTP. Please request a new one.")

        # Determine role and return signed JWT
        # Admins come first, so an NGO or volunteer record can't hide the role
        if is_admin_email(email):
            return {
                "token": generate_token(email, "admin", email),
                "role": "admin",
                "id": email,
                "email": email
            }

        # Check if NGO
        ngo = get_ngo_by_email(email)
        if ngo:
            ngo_name = ngo.get("ngo_name") or ngo.get("organization_name") or ngo.get("organization") or "Unnamed NGO"
            owner_name = ngo_name  # no contact person is collected; the frontend still reads this
            jwt_token = generate_token(ngo["id"], "ngo", email)
            return {
                "token": jwt_token,
                "role": "ngo",
                "id": ngo["id"],
                "ngo_name": ngo_name,
                "owner_name": owner_name,
                "email": ngo.get("email", email),
                "verified": ngo.get("verified", False)
            }
            
        # Check if Volunteer
        with get_db_cursor(commit=False) as cur:
            cur.execute("SELECT id FROM volunteers WHERE LOWER(email) = %s", (email,))
            volunteer = cur.fetchone()
        volunteer_id = volunteer["id"] if volunteer else None

        if not volunteer_id:
            return {
                "ok": False,
                "role": "new_user",
                "message": "Email not registered as a volunteer. Please register first."
            }

        jwt_token = generate_token(volunteer_id, "volunteer", email)
        return {
            "token": jwt_token,
            "role": "volunteer",
            "id": volunteer_id,
            "volunteer_id": volunteer_id,
            "email": email
        }

    except HTTPException:
        raise
    except Exception as e:
        print("VERIFY OTP ERROR:", str(e))
        raise HTTPException(status_code=500, detail="Internal server error")

