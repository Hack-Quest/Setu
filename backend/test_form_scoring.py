import pytest
from unittest.mock import patch

from backend.routes import need
from backend.main import app
from backend.shared import limiter
from fastapi.testclient import TestClient


CASES = [
    ("Medical", "Ambulance", "A man has collapsed with chest pain at the market and needs an ambulance now."),
    ("Food", "Cooked meals", "Twenty families at the school shelter have had no food since yesterday."),
    ("Blankets", "Warm blankets", "Twelve families at the camp need warm blankets for tonight."),
    ("Animal / local hazard", "Animal control", "A stray dog is snapping at passing children near the school gate. Nobody is injured."),
    ("Disaster", "Rescue", "A building collapsed at the market and three people are trapped under rubble."),
    ("Other", "Not Specified", "This is a prank. A flying dragon ate the entire moon and I made this up."),
]


@pytest.mark.parametrize("form,category,severity,consistency,score,action", [
    (CASES[0], "medical", "critical", 8, 59, "secondary_review"),
    (CASES[1], "supplies", "high", 8, 59, "secondary_review"),
    (CASES[2], "supplies", "medium", 8, 59, "secondary_review"),
    (CASES[3], "other", "high", 8, 59, "secondary_review"),
    (CASES[4], "rescue", "critical", 8, 59, "secondary_review"),
    (CASES[5], "other", "low", 1, 23, "rejected"),
    (("Food", "Meals", "We need food"), "supplies", "medium", 5, 31, "secondary_review"),
])
def test_form_scoring(form, category, severity, consistency, score, action, monkeypatch):
    """Replay the observed model responses without calling providers in CI."""
    kind, help_needed, description = form
    payload = dict(reporter_name="Demo", reporter_phone="0000000101", lat=28.6, lng=77.2,
                   description=description, disaster_type=kind, help_needed=help_needed)
    classification = dict(category=category, severity=severity, consistency=consistency)
    monkeypatch.setattr(need, "needs_storage", [])
    limiter.reset()
    with patch.object(need, "process_need_text", return_value=classification) as classify, \
         patch.object(need, "save_need", return_value="test") as save, \
         patch.object(need, "_auto_match_for_need") as match, \
         patch.object(need, "_rescore_held_reports") as rescore:
        response = TestClient(app).post("/report", json=payload)
    assert response.status_code == 201
    assert response.json() == {"reference": "test", "status": "under_review"}
    classify.assert_called_once()
    assert kind in classify.call_args.args[0]
    if help_needed != "Not Specified":
        assert help_needed in classify.call_args.args[0]
    row = save.call_args.args[0]
    assert (row["category"], row["severity"]) == (category, severity)
    assert (row["trust_score"], row["dispatch_action"], row["status"]) == (score, action, action)
    match.assert_not_called()
    if action == "rejected":
        rescore.assert_not_called()
