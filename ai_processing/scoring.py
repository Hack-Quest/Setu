"""Evidence used at intake and when a new report corroborates an older one."""
import math
import re

from database.verification import normalize_phone, run_common_validation


# Use the description persisted for both intake and rescoring. The broad AI
# category alone cannot distinguish a request for meals from one for blankets.
TOPICS = {
    "medical": {
        "cardiac": r"heart attack|cardiac arrest|chest pain",
        "injury": r"injur(?:y|ed|ies)|bleeding|fracture",
        "breathing": r"breath(?:ing|less)?|choking",
    },
    "supplies": {
        "food": r"food|meals?|rations?|hungry|hunger|rice",
        "blankets": r"blankets?|bedding|quilts?",
        "water": r"(?:drinking |clean )?water",
        "shelter": r"tents?|tarpaulins?",
    },
    "other": {
        "dog": r"dogs?|pupp(?:y|ies)",
        "snake": r"snakes?|cobra",
        "electricity": r"live wire|power line|electric shock|exposed wires?",
        "road": r"open manhole|sinkhole|fallen tree",
    },
    "rescue": {
        "collapse": r"collaps(?:e|ed|ing)|rubble|debris",
        "flood": r"flood(?:ed|ing)?|rising water|drowning",
        "fire": r"fire|burning",
        "quake": r"earthquake|tremor",
    },
    "logistics": {"transport": r"transport|drivers?|trucks?|vehicles?|delivery"},
}


def topics(report):
    text = report.get("description") or ""
    return {name for name, pattern in TOPICS.get(report["category"], {}).items()
            if re.search(rf"\b(?:{pattern})\b", text, re.I)}


def supporting_reports(report, nearby):
    """The DB query already filters by time and proximity. Require a shared topic."""
    own = normalize_phone(report.get("reporter_phone"))
    incident = topics(report)
    if not incident:
        return []
    return [
        row for row in nearby
        if row.get("category") == report["category"]
        and not row.get("possible_duplicate")
        and (row.get("ai_consistency") or 0) > 2
        and row.get("status") in ("open", "assigned", "secondary_review")
        and run_common_validation(row)["passed"]
        and normalize_phone(row.get("reporter_phone")) != own
        and _close_location(report, row) and incident.intersection(topics(row))
    ]


def _close_location(report, row):
    # Approximate distance in km over the existing small search window.
    lat = report["lat"]
    dy = row["lat"] - lat
    dx = (row["lng"] - report["lng"]) * math.cos(math.radians(lat))
    return 111.2 * math.hypot(dx, dy) <= 1.5


def dispatch_action(score):
    if score <= 30:
        return "rejected"
    return "auto_dispatch" if score > 75 else "secondary_review"


def score_evidence(report, consistency, validation, support_count, supporting):
    """Return an auditable trust score. Urgency is handled separately by triage."""
    reasons = []
    score = 0

    def add(points, explanation):
        nonlocal score
        score += points
        reasons.append(f"{points:+d}: {explanation}")

    # No trusted phone-ownership signal is available on the public form.
    add(5 if validation["phone_ok"] else 0, "Phone format only (ownership unverified)")
    add(10 if validation["coords_ok"] else 0, "Coordinate validity")
    if not consistency or not validation["passed"]:
        reasons.append("Manual review required: missing classification or invalid contact/location")
        return {"score": score, "dispatch_action": "secondary_review", "reasons": reasons}

    add((5 * consistency + 1) // 2, f"AI credibility {consistency}/10")
    if consistency <= 2:
        reasons.append("Implausible report: no detail or corroboration bonuses")
        return {"score": score, "dispatch_action": "rejected", "reasons": reasons}

    text = report.get("description") or ""
    if topics(report):
        add(8, "Specific incident or requested item")
    if re.search(r"\b(?:trapped|unconscious|bleeding|stranded|biting|snapping|"
                 r"no food|without food|freezing|no shelter|injured|unable to breathe)\b", text, re.I):
        add(3, "Observed impact")
    if re.search(r"\b(?:[1-9]\d{0,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)"
                 r"\s+(?:people|families|children|patients?|adults?|meals?|blankets?|residents?)\b", text, re.I):
        add(2, "Affected count or requested quantity")
    if re.search(r"\b(?:today|tonight|yesterday|last night|this morning|"
                 r"\d+\s*(?:minutes?|hours?|days?)\s+ago|\d{1,2}:\d{2})\b", text, re.I):
        add(2, "Time reference")

    if support_count and any(_close_location(report, row) for row in supporting):
        add(5, "Location corroborated within 1.5 km")
    add(30 if support_count >= 2 else 25 if support_count else 0,
        f"{support_count} independent nearby reports on the same topic")
    if score < 31:
        add(31 - score, "Keep brief plausible reports in review")
    action = dispatch_action(score)
    return {"score": score, "dispatch_action": action, "reasons": reasons}
