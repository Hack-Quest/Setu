"""
What anyone may see without logging in.

These are allow-lists: a field is public only if it is named here, so new
database columns stay private until someone decides otherwise.
"""
import re

_REPORT_FIELDS = (
    "id", "disaster_type", "help_needed", "severity", "category", "priority",
    "trust_score", "timestamp", "updated_at",
)
_TEXT_FIELDS = ("description", "summary_en", "summary_local")
_NGO_FIELDS = (
    "id", "ngo_name", "location", "focus_areas", "operation_level",
    "verified", "registered_at",
)

_EMAIL = re.compile(r"[^\s@]+@[^\s@]+\.[^\s@]+")
_PHONE = re.compile(r"\+?\d(?:[\s\-()]*\d){8,}")


def scrub(text):
    """Hide emails and phone numbers typed into free text. Names can't be detected."""
    if not isinstance(text, str):
        return text
    return _PHONE.sub("[number hidden]", _EMAIL.sub("[email hidden]", text))


def public_place(text):
    """Keep roughly the area and city: the last two parts, without house or PIN numbers."""
    parts = [p for p in (text or "").split(",") if p.strip()][-2:]
    cleaned = (" ".join(w for w in p.split() if not re.search(r"\d", w)) for p in parts)
    return scrub(", ".join(p for p in cleaned if p)) or "Area not shown"


def _rounded(value):
    """Two decimal places is about 1 km."""
    return None if value is None else round(float(value), 2)


def public_report(report: dict) -> dict:
    """A report as shown to the public: no reporter, no volunteers, no exact location."""
    shown = {k: report.get(k) for k in _REPORT_FIELDS}
    for k in _TEXT_FIELDS:
        shown[k] = scrub(report.get(k))
    shown["location_text"] = public_place(report.get("location_text"))
    shown["lat"] = _rounded(report.get("lat"))
    shown["lng"] = _rounded(report.get("lng"))

    status = str(report.get("status") or "open").lower()
    shown["status"] = "under_review" if status == "secondary_review" else status
    shown["assigned"] = status == "assigned"
    return shown


def public_ngo(ngo: dict) -> dict:
    """An NGO as shown to the public: no contact details or registration number."""
    return {k: ngo.get(k) for k in _NGO_FIELDS}
