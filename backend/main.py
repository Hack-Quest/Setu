import sys
import io
import traceback
import uuid

# Force UTF-8 stdout/stderr on Windows to prevent UnicodeEncodeError with emojis
if sys.platform == "win32" and type(sys.stdout).__name__ == "TextIOWrapper":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
if sys.platform == "win32" and type(sys.stderr).__name__ == "TextIOWrapper":
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8", errors="replace")

from typing import Dict
import os
from fastapi import (
    FastAPI, Depends, Request, BackgroundTasks, WebSocket, WebSocketDisconnect
)
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from dotenv import load_dotenv

from backend.shared import WebSocketManager, limiter, manager

# Routers
from backend.routes.report import router as report_router
from backend.routes.need import router as need_router, process_and_save_need
from backend.models import NeedInput
from backend.auth import require_forms_secret
from backend.frontend import mount_frontend
from backend.routes.ngo import save_ngo_signup
from database.needs_db import get_need_id_by_submission
from database.volunteers_db import volunteer_exists
from backend.routes.volunteer import router as volunteer_router
from backend.routes.volunteer_auth import router as volunteer_auth_router
from backend.routes.match import router as match_router
from backend.routes.dashboard import router as dashboard_router
from backend.routes.assignment import router as assignment_router
from backend.routes.ngo import router as ngo_router
from backend.routes.stats import router as stats_router

# Helpers
from database.volunteers_db import save_volunteer
from database.geocoding import get_coordinates
from database.ngos_db import get_ngo
from database.postgres_client import get_db_cursor

load_dotenv(dotenv_path="config/.env")

app = FastAPI()

# 🔒 Rate limiter
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# 🔥 CORS - Allows your local frontend to talk to this live backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,  # auth uses Bearer headers, not cookies
    allow_methods=["*"],
    allow_headers=["*"],
)

# 🔌 WebSocket endpoint
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)

# 🏠 Health Checks
from fastapi.responses import FileResponse

@app.get("/")
def home(request: Request):
    if "text/html" in request.headers.get("accept", ""):
        if os.path.exists("frontendnew/landing.html"):
            return FileResponse("frontendnew/landing.html")
    return {"message": "Setu Backend Active", "env": "Cloud Run"}

@app.get("/health")
def health():
    """503 unless the database answers and has our tables."""
    try:
        with get_db_cursor() as cur:
            cur.execute("SELECT 1 FROM needs_reports LIMIT 1")
    except Exception as e:
        # The message can contain the database address, so log only the type
        print(f"[health] database check failed: {type(e).__name__}", flush=True)
        return JSONResponse(status_code=503, content={"status": "error", "database": "unavailable"})
    return {"status": "ok", "database": "connected"}


@app.get("/config/public")
def public_config():
    google_maps_api_key = (
        os.getenv("GOOGLE_MAPS_KEY", "").strip()
        or os.getenv("GOOGLE_MAPS_API_KEY", "").strip()
    )

    if not google_maps_api_key:
        return JSONResponse(
            status_code=503,
            content={"error": "Google Maps API key is not configured"}
        )

    return {"google_maps_api_key": google_maps_api_key}

# ── Google Forms ──────────────────────────────────────────────────────────
# Only our Apps Scripts may post here (X-Forms-Secret). Each form response has
# a submission_id, so a retried send is saved once.

def _record_id(submission_id):
    """The same form response always maps to the same record."""
    return uuid.uuid5(uuid.NAMESPACE_URL, submission_id).hex if submission_id else None


def _safe_float(val):
    try:
        return float(val)
    except (ValueError, TypeError):
        return 0.0


def _text(payload, key):
    return str(payload.get(key) or "").strip()


# 🔗 NEED WEBHOOK
@app.post("/webhook", dependencies=[Depends(require_forms_secret)])
@limiter.limit("30/minute")
async def webhook(request: Request, payload: Dict, background_tasks: BackgroundTasks):
    try:
        submission_id = _text(payload, "submission_id") or None
        if submission_id:
            saved = get_need_id_by_submission(submission_id)
            if saved:
                return {"message": "Already received", "data": {"id": saved}}

        description = _text(payload, "description")
        if len(description) < 10:
            # Too short to classify: add what they ticked, so the report isn't lost
            ticked = (_text(payload, "disaster_type"), _text(payload, "help_needed"), description)
            description = ". ".join(t for t in ticked if t)

        need_input = NeedInput(
            reporter_name=_text(payload, "reporter_name") or "Unknown",
            reporter_phone=_text(payload, "reporter_phone") or "0000000000",
            description=description,
            location_text=_text(payload, "location") or _text(payload, "address") or "Unknown Location",
            lat=_safe_float(payload.get("lat") or payload.get("Latitude") or payload.get("latitude")),
            lng=_safe_float(payload.get("lng") or payload.get("Longitude") or payload.get("longitude")),
            disaster_type=_text(payload, "disaster_type") or "Not Specified",
            help_needed=_text(payload, "help_needed") or "Not Specified",
        )
        result = process_and_save_need(
            need_input, background_tasks, source="google_form", submission_id=submission_id
        )
        if "error" in result:
            return {"error": result["error"]}

        await manager.broadcast_json({"type": "NEW_NEED"})
        return {"message": "Webhook processed", "data": result}

    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}


# 🔗 VOLUNTEER WEBHOOK
@app.post("/volunteer_webhook", dependencies=[Depends(require_forms_secret)])
@limiter.limit("30/minute")
async def volunteer_webhook(request: Request, payload: Dict):
    try:
        doc_id = _record_id(_text(payload, "submission_id"))
        if doc_id and volunteer_exists(doc_id):
            return {"message": "Already received", "id": doc_id, "volunteer_id": doc_id, "status": "registered"}

        volunteer = {
            "name": _text(payload, "volunteer_name") or "Unknown",
            # Needed for sign-in by code and for email alerts
            "email": _text(payload, "email").lower() or None,
            "phone": _text(payload, "phone") or "0000000000",
            "skills": [s.strip().lower() for s in _text(payload, "skills").split(",") if s.strip()],
            "location": _text(payload, "location"),
            "ngo_id": _text(payload, "ngo_id") or None,
            "available": True,
            "active_assignments": 0,
            "source": "google_form",
            # 🔒 SECURITY: a form sign-up is never auto-verified, even with a valid ngo_id
            "ngo_verified": False,
        }
        if doc_id:
            volunteer["id"] = doc_id

        doc_id = save_volunteer(volunteer)

        # Anyone can listen on this socket, so send no details
        await manager.broadcast_json({"type": "NEW_VOLUNTEER"})

        return {"message": "Volunteer registered", "id": doc_id, "volunteer_id": doc_id, "status": "registered"}

    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}


# 🔗 NGO WEBHOOK
@app.post("/ngo_webhook", dependencies=[Depends(require_forms_secret)])
@limiter.limit("30/minute")
def ngo_webhook(request: Request, payload: Dict):
    try:
        doc_id = _record_id(_text(payload, "submission_id"))
        if doc_id and get_ngo(doc_id):
            return {"message": "Already received", "id": doc_id}

        fields = {k: v for k, v in payload.items() if k != "submission_id"}
        doc_id = save_ngo_signup(fields, doc_id)
        return {"message": "NGO registered successfully", "id": doc_id}

    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}


# 📦 Include all specialized routers
app.include_router(need_router)
app.include_router(report_router)
app.include_router(volunteer_router)
app.include_router(volunteer_auth_router, prefix="/auth")
app.include_router(match_router)
app.include_router(dashboard_router)
app.include_router(assignment_router)
app.include_router(ngo_router)
app.include_router(stats_router)

# DEV ONLY: auth bypass for frontend testing. Off unless DEV_AUTH_BYPASS=true.
if os.getenv("DEV_AUTH_BYPASS", "").lower() == "true":
    from backend.routes.dev import router as dev_router
    app.include_router(dev_router)
    print("WARNING: DEV_AUTH_BYPASS is on; /dev/login is exposed.", flush=True)

# Web pages: must stay last, after every API route
mount_frontend(app)