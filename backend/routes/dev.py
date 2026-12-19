"""
DEV-ONLY auth bypass.

Mounted by backend/main.py only when DEV_AUTH_BYPASS=true in config/.env.
Lets the frontend skip the OTP flow and enter as any existing volunteer or NGO,
so the core features can be tested. The real auth code (backend/auth.py and
backend/routes/volunteer_auth.py) is untouched and still enforces tokens on
every other route: the token minted here is a normal signed JWT.

Never enable this in production.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.auth import generate_token
from database.ngos_db import get_all_ngos, get_ngo
from database.volunteers_db import get_all_volunteers

router = APIRouter(prefix="/dev")


class DevLoginInput(BaseModel):
    role: str  # "volunteer" | "ngo"
    id: str


@router.get("/identities")
def identities():
    return {
        "volunteers": [
            {"id": v["id"], "name": v.get("name") or "Volunteer", "ngo_id": v.get("ngo_id")}
            for v in get_all_volunteers()
        ],
        "ngos": [
            {"id": n["id"], "name": n.get("ngo_name") or n.get("name") or "NGO"}
            for n in get_all_ngos()
        ],
    }


@router.post("/login")
def dev_login(data: DevLoginInput):
    if data.role == "ngo":
        ngo = get_ngo(data.id)
        if not ngo:
            raise HTTPException(status_code=404, detail="NGO not found")
        name = ngo.get("ngo_name") or "NGO"
        email = ngo.get("email") or "dev@setu.local"
    elif data.role == "volunteer":
        match = next((v for v in get_all_volunteers() if v["id"] == data.id), None)
        if not match:
            raise HTTPException(status_code=404, detail="Volunteer not found")
        name = match.get("name") or "Volunteer"
        email = match.get("email") or "dev@setu.local"
    else:
        raise HTTPException(status_code=400, detail="role must be 'volunteer' or 'ngo'")

    return {
        "token": generate_token(data.id, data.role, email),
        "role": data.role,
        "id": data.id,
        "name": name,
        "email": email,
    }
