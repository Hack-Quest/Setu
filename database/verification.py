"""Input validation and compatibility helpers. Evidence scoring lives in ai_processing.scoring."""

HIGH_STAKES_CATEGORIES = {"rescue", "medical"}
HIGH_STAKES_DISASTER_KEYWORDS = {
    "flood",
    "earthquake",
    "collapse",
    "building collapse",
    "landslide",
    "tsunami",
    "cyclone",
    "drowning",
    "fire",
}


def _normalize_text(value: str | None) -> str:
    return str(value or "").strip().lower()


def _is_valid_coordinates(lat, lng) -> bool:
    try:
        lat_f = float(lat)
        lng_f = float(lng)
    except (TypeError, ValueError):
        return False

    if not (-90 <= lat_f <= 90 and -180 <= lng_f <= 180):
        return False

    # 0,0 is used by fallback code when geocoding fails.
    if lat_f == 0.0 and lng_f == 0.0:
        return False

    return True


def _build_common_only_score(base_score: int) -> int:
    # Keeps pass-through reports reviewable without inflating them to auto-dispatch.
    return min(max(35 + int(base_score * 1.5), 0), 100)


def normalize_phone(value: str | None) -> str:
    phone = str(value or "").strip().replace(" ", "").replace("-", "")
    if phone.startswith("+91"):
        phone = phone[3:]
    elif len(phone) == 11 and phone.startswith("0"):
        phone = phone[1:]
    return phone


def run_common_validation(data_dict: dict) -> dict:
    """
    Common checks that run for every report before trust scoring:
    - reporter phone format
    - geocoded location coordinates

    Returns:
        {
            "passed": bool,
            "phone_ok": bool,
            "coords_ok": bool,
            "base_score": int,          # 0..20 (10 per successful common check)
            "score": int,               # pass-through score derived from common checks
            "status": str,              # "Verified" | "Pending Verification"
            "reasons": list[str]
        }
    """
    reasons = []
    base_score = 0

    phone = normalize_phone(data_dict.get("reporter_phone"))
    phone_ok = len(phone) == 10 and phone.isascii() and phone.isdigit() and phone != "0000000000"
    if phone_ok:
        base_score += 10
        reasons.append("+10: Common check passed — valid 10-digit phone number")
    else:
        reasons.append("+0: Common check failed — phone number missing or invalid")

    lat = data_dict.get("lat")
    lng = data_dict.get("lng")
    coords_ok = _is_valid_coordinates(lat, lng)
    if coords_ok:
        base_score += 10
        reasons.append("+10: Common check passed — valid geocoded coordinates")
    else:
        reasons.append("+0: Common check failed — location could not be geocoded")

    passed = phone_ok and coords_ok
    return {
        "passed": passed,
        "phone_ok": phone_ok,
        "coords_ok": coords_ok,
        "base_score": base_score,
        "score": _build_common_only_score(base_score),
        "status": "Verified" if passed else "Pending Verification",
        "reasons": reasons,
    }


def is_high_stakes_disaster(ai_category: str | None, disaster_type: str | None) -> bool:
    category = _normalize_text(ai_category)
    disaster = _normalize_text(disaster_type)
    return category in HIGH_STAKES_CATEGORIES or any(
        keyword in disaster for keyword in HIGH_STAKES_DISASTER_KEYWORDS
    )


def calculate_trust_score(
    data_dict: dict,
    ai_consistency: int,
    corroborating_reports_count: int,
    ai_category: str | None = None,
    base_score: int = 0,
) -> dict:
    """Compatibility adapter. Intake and historical callers share one evidence model."""
    from ai_processing.scoring import score_evidence
    report = dict(data_dict, category=ai_category or data_dict.get("category", "other"))
    return score_evidence(report, ai_consistency, run_common_validation(report),
                          corroborating_reports_count, [])
