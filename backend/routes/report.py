"""
Public emergency reporting from the website. No login.

It runs the same process_and_save_need() as POST /need and the Google Form
webhook, so every report is scored and dispatched the same way.
"""
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from backend.models import NeedInput
from backend.routes.need import process_and_save_need
from backend.shared import limiter, manager
from database.geocoding import get_coordinates, get_place_name
from database.needs_db import get_need_by_id

router = APIRouter()


class ReportInput(BaseModel):
    """What a member of the public may send. Anything else is ignored."""
    model_config = ConfigDict(str_strip_whitespace=True)

    reporter_name: str = Field(min_length=1, max_length=100)
    reporter_phone: str = Field(max_length=20)
    description: str = Field(min_length=10, max_length=2000)
    location_text: str = Field(default="", max_length=300)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    category: str = Field(default="", max_length=100)
    pincode: str = Field(default="", max_length=10)
    disaster_type: str = Field(default="Not Specified", max_length=100)
    help_needed: str = Field(default="Not Specified", max_length=100)

    @field_validator("reporter_phone")
    @classmethod
    def ten_digit_phone(cls, value: str) -> str:
        """Accept +91 and leading-0 forms, but store 10 digits."""
        digits = value.replace(" ", "").replace("-", "")
        if digits.startswith("+91"):
            digits = digits[3:]
        elif len(digits) == 11 and digits.startswith("0"):
            digits = digits[1:]
        if not (len(digits) == 10 and digits.isascii() and digits.isdigit()):
            raise ValueError("Enter a 10-digit phone number")
        return digits

    @model_validator(mode="after")
    def needs_a_location(self):
        if (self.lat is None) != (self.lng is None):
            raise ValueError("Send both lat and lng, or neither")
        if not self.has_coordinates() and not self.location_text:
            raise ValueError("Enter a location or share your current position")
        return self

    def has_coordinates(self) -> bool:
        # 0,0 is what a failed location lookup looks like, so treat it as missing
        return self.lat is not None and self.lng is not None and (self.lat, self.lng) != (0, 0)


@router.get("/report/place")
@limiter.limit("10/minute")
def place_name(request: Request, lat: float = Query(ge=-90, le=90),
               lng: float = Query(ge=-180, le=180)):
    """The name to show for a reporter's GPS point, so they can check it."""
    name = get_place_name(lat, lng)
    if not name:
        raise HTTPException(status_code=404, detail="No place name found")
    return {"name": name[:300]}



_PROGRESS = {"rejected": "closed", "open": "received", "assigned": "volunteer_sent", "resolved": "done"}


@router.get("/report/{reference}/status")
@limiter.limit("20/minute")
def report_status(request: Request, reference: str):
    """How far a report has got. Nothing about the reporter or the volunteer."""
    need = get_need_by_id(reference.strip().lower())
    if not need:
        raise HTTPException(status_code=404, detail="We couldn't find that reference.")
    if need.get("incident_id"):
        need = get_need_by_id(need["incident_id"]) or need
    if need.get("status") == "assigned":
        from database.postgres_client import get_db_cursor
        with get_db_cursor() as cur:
            cur.execute("""SELECT started_at, acknowledged_at FROM assignments
                           WHERE need_id=%s AND status='assigned'
                           ORDER BY started_at DESC NULLS LAST, acknowledged_at DESC NULLS LAST LIMIT 1""",
                        (need.get("id") or reference.strip().lower(),))
            task = cur.fetchone()
        if task and task.get("started_at"):
            return {"status": "en_route"}
        if task and task.get("acknowledged_at"):
            return {"status": "acknowledged"}
    return {"status": _PROGRESS.get(need.get("status"), "under_review")}


# A plain `def`, so FastAPI runs the slow AI and database calls in a thread
@router.post("/report", status_code=201)
@limiter.limit("5/minute")
def create_report(request: Request, data: ReportInput, background_tasks: BackgroundTasks):
    lat, lng = data.lat, data.lng

    if not data.has_coordinates():
        # Looked up here so a bad address gets a clear 400, not a generic failure
        coords = get_coordinates(data.location_text) if data.location_text else None
        if not coords or not coords.get("lat") or not coords.get("lng"):
            raise HTTPException(
                status_code=400,
                detail="We couldn't find that location. Add a landmark, area and city.",
            )
        lat, lng = coords["lat"], coords["lng"]

    need = NeedInput(**data.model_dump(exclude={"lat", "lng"}), lat=lat, lng=lng)
    result = process_and_save_need(need, background_tasks, source="web")

    if "error" in result:
        # The real cause is already logged. Don't show internals to the public.
        raise HTTPException(status_code=500, detail="We couldn't save your report. Please try again.")

    background_tasks.add_task(manager.broadcast_json, {"type": "NEW_NEED"})

    # No score, rejection rationale or personal data.
    return {
        "reference": result["id"],
        "status": _PROGRESS.get(result["status"], "under_review"),
    }
