"""Report intake through the real scoring and review queries, isolated from services."""
import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN
from backend.main import app
from backend.routes import need
from database import needs_db, verification


@pytest.fixture
def intake(monkeypatch):
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = lambda cur, row: dict(zip((col[0] for col in cur.description), row))
    db.execute("""
        CREATE TABLE needs_reports (
            reported_category TEXT, pincode TEXT,
            id TEXT PRIMARY KEY, reporter_name, reporter_phone, location_text,
            description, lat, lng, severity, category, status, timestamp, updated_at,
            trust_score, summary_en, summary_local, disaster_type, help_needed,
            reasons, priority, dispatch_action, source, submission_id,
            possible_duplicate, ai_consistency
        )
    """)

    class Cursor(sqlite3.Cursor):
        def execute(self, sql, params=()):
            args = [json.dumps(v) if isinstance(v, list) else
                    v.isoformat() if isinstance(v, datetime) else v for v in params]
            return super().execute(sql.replace("%s", "?"), args)

    @contextmanager
    def cursor(commit=False):
        with db:
            yield db.cursor(Cursor)

    monkeypatch.setattr(needs_db, "get_db_cursor", cursor)
    classify = Mock(return_value={"category": "rescue", "severity": "critical", "consistency": 9})
    match = Mock()
    monkeypatch.setattr(need, "process_need_text", classify)
    monkeypatch.setattr(need, "_auto_match_for_need", match)

    client = TestClient(app, headers={"Authorization": f"Bearer {SECRET_TOKEN}"})

    def submit(phone, **changes):
        payload = dict(reporter_phone=phone, lat=28.6, lng=77.2,
                       description="Building collapse with people trapped")
        response = client.post("/need", json={**payload, **changes})
        assert response.status_code == 200 and "error" not in response.json()
        return response.json()

    yield submit, classify, match, db
    db.close()


def test_independent_report_rescores_first_collapse(intake):
    submit, classify, match, db = intake
    first = submit("+91-98765 43210")
    assert first["reporter_phone"] == "9876543210"
    assert first["status"] == "secondary_review"
    assert [r["id"] for r in needs_db.get_review_needs()] == [first["id"]]
    duplicate = submit("09876543210")
    assert duplicate["possible_duplicate"]
    assert duplicate["trust_score"] == first["trust_score"]
    match.assert_not_called()
    second = submit("9876543211", lat=28.61)
    assert second["trust_score"] == 79
    assert second["dispatch_action"] == "auto_dispatch"
    assert classify.call_count == 3
    assert [c.args[0] for c in match.call_args_list] == [second["id"], first["id"]]
    row = db.execute("SELECT status, trust_score FROM needs_reports WHERE id=?", (first["id"],)).fetchone()
    assert row == {"status": "open", "trust_score": 79}
    assert [r["id"] for r in needs_db.get_review_needs()] == [duplicate["id"]]


def test_medical_uses_multiple_supporting_reports(intake):
    submit, classify, match, _ = intake
    classify.return_value = {"category": "medical", "severity": "critical", "consistency": 7}
    for phone in ("9000000001", "9000000002", "9000000003"):
        result = submit(phone, description="Suspected heart attack")
    assert result["trust_score"] == 76
    assert result["dispatch_action"] == "auto_dispatch"
    assert match.call_count == 3


def test_default_answer_stays_held(intake):
    submit, classify, match, _ = intake
    classify.return_value = {"category": "other", "severity": "medium", "consistency": 5}
    original = submit("9000000001", disaster_type="fire")
    classify.return_value = {"category": "other", "severity": "critical", "consistency": 10}
    for phone in ("9000000002", "9000000003"):
        submit(phone, disaster_type="fire")
    assert original["id"] in [r["id"] for r in needs_db.get_review_needs()]
    assert original["id"] not in [c.args[0] for c in match.call_args_list]


@pytest.mark.parametrize("score,action", [(30, "rejected"), (31, "secondary_review"),
                                            (75, "secondary_review"), (76, "auto_dispatch")])
def test_final_dispatch_thresholds(score, action):
    from ai_processing.scoring import dispatch_action
    assert dispatch_action(score) == action


def test_duplicate_with_changed_category_and_distance(intake):
    submit, classify, match, _ = intake
    submit("9876543210")
    classify.return_value = {"category": "medical", "severity": "critical", "consistency": 9}
    repeat = submit("+919876543210", lat=28.61)
    assert repeat["possible_duplicate"] and repeat["status"] == "secondary_review"
    distant = submit("09876543210", lat=29.6)
    assert not distant["possible_duplicate"]
    assert submit("9876543211")["trust_score"] == distant["trust_score"]
    match.assert_not_called()


def test_meals_do_not_confirm_blankets_and_padding_does_not_raise_trust(intake):
    submit, classify, match, _ = intake
    classify.return_value = {"category": "supplies", "severity": "medium", "consistency": 8}
    submit("9000000001", description="We need meals at the school.")
    first = submit("9000000002", description="Blankets needed.")
    repeat = submit("9000000002", description="Blankets needed. " + "please " * 40)
    assert first["trust_score"] == repeat["trust_score"] == 43
    assert repeat["possible_duplicate"]
    match.assert_not_called()


def test_only_independent_valid_reports_earn_proximity_points():
    report = dict(reporter_phone="9000000001", description="Building collapse",
                  lat=28.6, lng=77.2, category="rescue", status="secondary_review", ai_consistency=8)
    valid = dict(report, reporter_phone="9000000002", lat=28.64)
    invalid = [dict(report, reporter_phone="+919000000001"),
               dict(report, reporter_phone="invalid"),
               dict(report, reporter_phone="9000000003", possible_duplicate=True),
               dict(report, reporter_phone="9000000004", ai_consistency=0),
               dict(report, reporter_phone="9000000005", status="rejected")]
    validation = verification.run_common_validation(report)
    remote = need._score(report, 8, validation, [valid, valid, *invalid])
    close = need._score(report, 8, validation, [dict(valid, lat=28.601)])
    assert remote["score"] == 43
    assert close["score"] == 73


def test_different_incidents_from_one_reporter(intake):
    submit, classify, _, _ = intake
    submit("9876543210")
    classify.return_value = {"category":"medical", "severity":"critical", "consistency":8}
    assert not submit("9876543210", description="Patient with chest pain")["possible_duplicate"]
