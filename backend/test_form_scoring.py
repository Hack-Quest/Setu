import pytest
from unittest.mock import patch

from backend.routes import need
from backend.main import app
from backend.shared import limiter
from fastapi.testclient import TestClient


SCENARIOS = [
    ("Medical", "Ambulance", "medical", "Chest pain here.",
     "A man has collapsed with chest pain at the market and needs an ambulance now.",
     "Two adults with chest pain are unconscious at the market since 14:20. Send an ambulance."),
    ("Food", "Cooked meals", "supplies", "We need food.",
     "Twenty families at the school shelter have had no food since yesterday.",
     "At Riverside school, 20 families have been without food since yesterday. Please bring 60 meals tonight."),
    ("Blankets", "Warm blankets", "supplies", "Blankets needed.",
     "Twelve families at the camp need warm blankets for tonight.",
     "Twelve families are freezing at Pine camp. We need 40 blankets tonight before the temperature falls."),
    ("Animal / local hazard", "Animal control", "other", "Stray dog nearby.",
     "A stray dog is snapping at passing children near the school gate. Nobody is injured.",
     "A stray dog is snapping at three children outside the school gate since 14:30. Send animal control."),
    ("Disaster", "Rescue", "rescue", "Building collapse.",
     "A building collapsed at the market and three people are trapped under rubble.",
     "At 09:15 the market building collapsed. Three people are trapped in rubble near the east gate."),
    ("Other", "Not Specified", "other", "This is a fake prank.",
     "This is a prank. A flying dragon ate the entire moon and I made this up.",
     "I made this prank up. At 09:15 three people saw a flying dragon eat the moon at the market."),
]


@pytest.mark.parametrize("scenario", SCENARIOS, ids=[s[0] for s in SCENARIOS])
@pytest.mark.parametrize("level", range(3), ids=["brief", "standard", "detailed"])
@pytest.mark.parametrize("count", [0, 1, 3])
def test_form_scoring(scenario, level, count, monkeypatch):
    """Hold credibility constant to isolate the effect of detail and support."""
    kind, help_needed, category, *variants = scenario
    description = variants[level]
    fabricated = kind == "Other"
    classification = dict(category=category, severity="medium", consistency=1 if fabricated else 8)
    payload = dict(reporter_name="Demo", reporter_phone="0000000101", lat=28.6, lng=77.2,
                   description=description, disaster_type=kind, help_needed=help_needed)
    nearby = [dict(payload, category=category, status="secondary_review", ai_consistency=8,
                   reporter_phone=str(9000000000 + j), lat=28.601 + j * .001,
                   description=variants[2]) for j in range(count)]
    monkeypatch.setattr(need, "needs_storage", [])
    limiter.reset()
    with patch.object(need, "process_need_text", return_value=classification) as classify, \
         patch.object(need, "nearby_reports", return_value=nearby), \
         patch.object(need, "save_need", return_value="test") as save, \
         patch.object(need, "_auto_match_for_need") as match, \
         patch.object(need, "_rescore_held_reports") as rescore:
        response = TestClient(app).post("/report", json=payload)
    assert response.status_code == 201
    classify.assert_called_once()
    assert kind in classify.call_args.args[0]
    if help_needed != "Not Specified":
        assert help_needed in classify.call_args.args[0]
    row = save.call_args.args[0]
    detail = {
        "Medical": [8, 8, 15], "Food": [8, 15, 15], "Blankets": [8, 12, 15],
        "Animal / local hazard": [8, 11, 15], "Disaster": [8, 13, 15],
    }
    score = 18 if fabricated else 35 + detail[kind][level] + {0: 0, 1: 30, 3: 35}[count]
    action = "rejected" if fabricated else "auto_dispatch" if score > 75 else "secondary_review"
    assert (row["trust_score"], row["dispatch_action"]) == (score, action)
    assert sum(int(reason.split(":")[0]) for reason in row["reasons"] if reason.startswith("+")) == score
    if action == "auto_dispatch":
        match.assert_called_once_with("test")
        assert response.json()["status"] == "received"
    else:
        match.assert_not_called()
        assert response.json()["status"] == "under_review"
    if fabricated:
        rescore.assert_not_called()
