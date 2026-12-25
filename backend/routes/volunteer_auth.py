from fastapi import APIRouter, HTTPException, Request
from backend.models import VolunteerRegisterInput, VolunteerLoginInput, SendOTPInput, VerifyOTPInput
from database.volunteers_db import register_volunteer_auth, login_volunteer
from backend.auth import generate_token, is_admin_email
import secrets
from backend.email_utils import send_otp_email
from database.otp_db import issue_otp, check_otp, allow_resend
from backend.shared import limiter
from database.ngos_db import get_ngo_by_email
from database.postgres_client import get_db_cursor

router = APIRouter()


@router.post("/register")
def register_volunteer(data: VolunteerRegisterInput):
    """Register a new volunteer with email and password"""
    try:
        result = register_volunteer_auth(
            email=data.email,
            password=data.password,
            name=data.name,
            phone=data.phone,
            location=data.location,
            skills=data.skills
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
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/login")
def login_volunteer_endpoint(data: VolunteerLoginInput):
    """Login volunteer with email and password"""
    try:
        result = login_volunteer(data.email, data.password)
        
        if "error" in result:
            raise HTTPException(status_code=401, detail=result["error"])
        
        jwt_token = generate_token(result["volunteer_id"], "volunteer", data.email.strip().lower())
        return {
            "message": "Login successful",
            "volunteer_id": result["volunteer_id"],
            "name": result["name"],
            "email": result["email"],
            "token": jwt_token
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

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
            owner_name = ngo.get("owner_name") or ngo.get("name") or "Owner"
            jwt_token = generate_token(ngo["id"], "ngo", email)
            return {
                "token": jwt_token,
                "role": "ngo",
                "id": ngo["id"],
                "ngo_name": ngo_name,
                "owner_name": owner_name,
                "email": ngo.get("email", email),
                "verified": ngo.get("verified", False),
                "description": ngo.get("description", "")
            }
            
        # Check if Volunteer
        # 🔍 Fetch volunteer from volunteers_auth table
        with get_db_cursor(commit=False) as cur:
            cur.execute("SELECT id FROM volunteers_auth WHERE email = %s", (email,))
            auth_vol = cur.fetchone()

        volunteer_id = None
        if auth_vol:
            volunteer_id = auth_vol.get("id")
            print("VOLUNTEERS_AUTH QUERY RESULT: 1")
        else:
            print("VOLUNTEERS_AUTH QUERY RESULT: 0")
            # 🔁 Fallback: check volunteers table
            with get_db_cursor(commit=False) as cur:
                cur.execute("SELECT id FROM volunteers WHERE email = %s", (email,))
                form_vol = cur.fetchone()
            if form_vol:
                volunteer_id = form_vol.get("id")
                print("VOLUNTEERS (FORM) QUERY RESULT: 1")
            else:
                print("VOLUNTEERS (FORM) QUERY RESULT: 0")

        print("VOLUNTEER ID:", volunteer_id)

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

