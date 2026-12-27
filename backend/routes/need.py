import traceback
from fastapi import APIRouter, Depends, BackgroundTasks, HTTPException
from backend.models import NeedInput
from backend.auth import require_verified_ngo, verify_token
from ai_processing.gemini_processor import _SAFE_DEFAULT_RESULT, process_need_text
from database.geocoding import get_coordinates
from database.needs_db import (
    save_need, check_corroboration, get_review_needs, review_need,
    nearby_reports, update_held_score,
)
from database.verification import (
    build_common_only_trust_result,
    calculate_trust_score,
    finalize_score,
    is_high_stakes_disaster,
    normalize_phone,
    run_common_validation,
)

router = APIRouter(prefix="/need")

needs_storage = []


def _consistency(classification: dict) -> int:
    # The processor currently returns an unmarked copy of its default on failure.
    if classification.get("error") or classification == _SAFE_DEFAULT_RESULT:
        return 0
    return classification["consistency"]


def _classification_text(report):
    fields = [report.get("description") or ""]
    for key in ("disaster_type", "help_needed"):
        value = (report.get(key) or "").strip()
        if value and value.lower() != "not specified":
            fields.append(f"{key}: {value}")
    return "\n".join(fields)


def _score(report, consistency, validation, nearby):
    if not validation["passed"] or not consistency:
        base = build_common_only_trust_result(validation)
        return finalize_score(base, report["description"], consistency, force_review=not consistency)
    # Basic reports lack disaster-specific evidence. Give consistency the same
    # weight as for rescue, without treating a valid phone as proof of the story.
    if not is_high_stakes_disaster(report["category"], report.get("disaster_type")):
        points = 3 * consistency
        base = {
            "score": validation["base_score"] + points,
            "reasons": [*validation["reasons"], f"+{points}: AI consistency ({consistency}/10)"],
        }
        # Length alone must not rescue an implausible report.
        description = report["description"] if consistency > 2 else ""
        result = finalize_score(base, description, consistency, ceiling=75)
        if consistency > 2 and result["score"] <= 30:
            # Limited detail alone should not discard a plausible request.
            result.update(score=31, dispatch_action="secondary_review")
            result["reasons"].append("Limited detail: retain for manual review")
        return result
    count = check_corroboration(
        report["lat"], report["lng"], report["category"], report["reporter_phone"],
        reports=nearby,
    )
    return calculate_trust_score(
        report, consistency, count, report["category"], validation["base_score"],
    )


def _rescore_held_reports(new_report: dict):
    """Refresh from the database after insertion, including concurrent submissions."""
    for held in nearby_reports(new_report["lat"], new_report["lng"], new_report["category"]):
        if held["status"] != "secondary_review" or held["id"] == new_report["id"]:
            continue
        if normalize_phone(held["reporter_phone"]) == new_report["reporter_phone"]:
            continue
        validation = run_common_validation(held)
        if not validation["passed"]:
            continue
        consistency = held["ai_consistency"]
        if consistency is None:
            # Older rows predate persistence of the original classification score.
            consistency = _consistency(process_need_text(_classification_text(held)))
        nearby = nearby_reports(held["lat"], held["lng"], held["category"])
        result = _score(held, consistency, validation, nearby)
        if update_held_score(held, result, consistency) and result["dispatch_action"] == "auto_dispatch":
            _auto_match_for_need(held["id"])


def _auto_match_for_need(need_id: str) -> bool:
    from database.needs_db import get_need_by_id
    from database.volunteers_db import get_available_volunteers
    from database.assignments_db import AssignmentConflict, save_assignment
    from backend.routes.match import find_best_volunteer, MAX_DISPATCH_KM

    need = get_need_by_id(need_id)
    if not need or need["status"] != "open":
        return False

    volunteers = get_available_volunteers()
    best = find_best_volunteer(need, volunteers)

    if not best or best.get("_distance_km", 999) > MAX_DISPATCH_KM:
        return False

    try:
        return bool(save_assignment(need_id, best["id"]))
    except AssignmentConflict:
        return False


def _record_review(need_id: str, *, approve: bool):
    result = review_need(need_id, approve=approve)
    if result is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if not result:
        raise HTTPException(status_code=409, detail="Report is not awaiting review")


@router.get("/review")
def review_queue(token: dict = Depends(require_verified_ngo)):
    return {"reports": get_review_needs()}


@router.post("/{id}/approve")
def approve_need(id: str, token: dict = Depends(require_verified_ngo)):
    _record_review(id, approve=True)
    if _auto_match_for_need(id):
        return {"id": id, "status": "assigned", "matched": True}
    return {"id": id, "status": "open", "matched": False, "message": "No volunteer found"}


@router.post("/{id}/reject")
def reject_need(id: str, token: dict = Depends(require_verified_ngo)):
    _record_review(id, approve=False)
    return {"id": id, "status": "rejected"}


# 🧠 CORE FUNCTION
def process_and_save_need(
    data: NeedInput,
    background_tasks: BackgroundTasks,
    source: str = None,
    submission_id: str = None,
):
    try:
        # 1️⃣ BASIC VALIDATION
        if len(data.description.strip()) < 10:
            return {"error": "Description too short"}

        # 2️⃣ AI CLASSIFICATION
        payload = data.model_dump() if hasattr(data, "model_dump") else data.dict()
        ai_result = process_need_text(_classification_text(payload))

        category = ai_result["category"]
        CATEGORY_NORMALIZATION = {
            "collapse": "rescue",
            "building collapse": "rescue",
            "earthquake": "rescue",
            "flood": "logistics",
            "water shortage": "logistics",
            "medical emergency": "medical",
            "fire": "rescue",
        }

        category = CATEGORY_NORMALIZATION.get(category.lower(), category.lower())
        severity = ai_result["severity"]
        consistency = _consistency(ai_result)

        # 3️⃣ GEOLOCATION
        lat = data.lat
        lng = data.lng
        
        # Geocode only if exact coords aren't provided
        if lat == 0.0 and lng == 0.0 and data.location_text.strip() and data.location_text != "Unknown Location":
            coords = get_coordinates(data.location_text)
            
            # 🚨 HARD FAIL (MANDATORY)
            if not coords or coords.get("lat") == 0 or coords.get("lng") == 0:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid or unresolvable location: {data.location_text}"
                )

            lat = coords["lat"]
            lng = coords["lng"]
        # 🚨 FINAL SAFETY CHECK (DO NOT SKIP)
        if lat == 0.0 and lng == 0.0:
            raise HTTPException(
                status_code=400,
                detail="Geocoding failed — coordinates are invalid"
            )
            
        # Fallback string representation if none provided
        if lat != 0.0 and lng != 0.0 and (not data.location_text.strip() or data.location_text == "Unknown Location"):
            data.location_text = f"{lat}, {lng}"

        verification_payload = payload | {
            "lat": lat,
            "lng": lng,
            "category": category,
        }

        phone = normalize_phone(data.reporter_phone)
        verification_payload["reporter_phone"] = phone
        validation = run_common_validation(verification_payload)
        nearby = nearby_reports(lat, lng, None) if validation["passed"] else []
        duplicate = any(normalize_phone(row["reporter_phone"]) == phone for row in nearby)
        supporting = [row for row in nearby if row["category"] == category]
        trust_result = _score(verification_payload, consistency, validation, supporting)
        trust_score = trust_result["score"]
        dispatch_action = trust_result["dispatch_action"]
        if duplicate:
            trust_result["reasons"].append("Possible duplicate from the same reporter")
            if dispatch_action == "auto_dispatch":
                dispatch_action = "secondary_review"

        if severity in ["critical", "very high"]:
            priority = "HIGH"
        elif severity in ["high", "medium"]:
            priority = "MEDIUM"
        else:
            priority = "LOW"

        # 7️⃣ FINAL OBJECT
        final_data = {
            "reporter_name": data.reporter_name,
            "reporter_phone": phone,
            "source": source,
            "submission_id": submission_id,
            "possible_duplicate": duplicate,
            "location_text": data.location_text,
            "disaster_type": data.disaster_type,
            "help_needed": data.help_needed,
            "description": data.description,
            "category": category,
            "severity": severity,
            "lat": lat,
            "lng": lng,
            "trust_score": trust_score,
            "dispatch_action": dispatch_action,
            "priority": priority,
            "status": "secondary_review" if dispatch_action == "secondary_review" else ("rejected" if dispatch_action == "rejected" else "open"),
            "flag": "verified" if trust_score > 50 else "suspicious",
            "reasons": trust_result.get("reasons", []),
        }

        # 💾 SAVE
        doc_id = save_need({**final_data, "ai_consistency": consistency})
        final_data["id"] = doc_id
        final_data["need_id"] = doc_id
        needs_storage.append(final_data)

        # 🚀 AUTO ACTIONS
        if dispatch_action == "auto_dispatch":
            background_tasks.add_task(_auto_match_for_need, doc_id)
        if validation["passed"] and consistency and not duplicate and dispatch_action != "rejected":
            background_tasks.add_task(_rescore_held_reports, final_data)

        return final_data

    except Exception as e:
        traceback.print_exc()
        return {"error": str(e)}


@router.post("")
def create_need(
    data: NeedInput,
    background_tasks: BackgroundTasks,
    token: dict = Depends(verify_token),
):
    return process_and_save_need(data, background_tasks)
