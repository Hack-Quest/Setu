from fastapi import APIRouter

from backend.public_view import public_report
from database.needs_db import get_open_needs, get_all_needs
from database.volunteers_db import get_available_volunteers, get_all_volunteers
from database.ngos_db import get_all_ngos

router = APIRouter(prefix="/dashboard")


@router.get("/reports")
def get_reports_endpoint():
    """Public: reports for the live feed and map. Rejected reports are left out."""
    return [
        public_report(r) for r in get_all_needs()
        if str(r.get("status") or "").lower() not in ("rejected","linked")
    ]


@router.get("")
def dashboard():
    needs = get_open_needs()
    vols = get_available_volunteers()
    all_vols = get_all_volunteers()
    all_ngos = get_all_ngos()

    total_needs = len(needs)
    total_volunteers = len(all_vols)
    total_ngos = len(all_ngos)

    critical = sum(1 for n in needs if str(n.get("severity", "")).lower() == "critical")
    high = sum(1 for n in needs if str(n.get("severity", "")).lower() == "high")
    medium = sum(1 for n in needs if str(n.get("severity", "")).lower() == "medium")
    low = sum(1 for n in needs if str(n.get("severity", "")).lower() == "low")

    flagged = sum(1 for n in needs if (n.get("trust_score") if n.get("trust_score") is not None else 100) < 50)
    unmatched = sum(1 for n in needs if n.get("status") == "open")

    recent_need = needs[-1] if needs else None

    return {
        "total_needs": total_needs,
        "total_volunteers": total_volunteers,
        "available_volunteers": sum(1 for v in vols if v.get("ngo_verified") and not v.get("active_assignments")),
        "total_ngos": total_ngos,
        "critical_cases": critical,
        "high_priority_cases": high,
        "medium_priority_cases": medium,
        "low_priority_cases": low,
        "flagged_cases": flagged,
        "unmatched_cases": unmatched,
        "recent_need": public_report(recent_need) if recent_need else None,
        "reports": [public_report(n) for n in needs]
    }
