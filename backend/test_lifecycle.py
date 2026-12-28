from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import generate_token
from backend.main import app
from notifications import delivery


def client(uid="a"):
    token = generate_token(uid, "volunteer", "volunteer@example.org")
    return TestClient(app, headers={"Authorization": f"Bearer {token}"})


def test_availability_owner_only():
    with patch("backend.routes.volunteer.match_open_needs") as match, patch("database.postgres_client.get_db_cursor") as db:
        url = "/volunteer/a/availability?available=true"
        assert client("b").patch(url).status_code == 403
        db.assert_not_called()
        assert client().patch(url).json() == {"available": True}
        match.assert_called_once()


@pytest.mark.parametrize("action", ["accept", "start", "return"])
def test_valid_transitions_and_ownership(action):
    task = {"need_id":"n", "volunteer_id":"a"}
    url = "/assignment/task/action/" + action
    with patch("database.assignments_db.get_assignment_by_id", return_value=task), patch(
        "backend.routes.assignment.get_db_cursor"
    ) as db, patch("backend.routes.match.match_open_needs") as match:
        assert client("other").patch(url, json={}).status_code == 403
        if action == "return":
            assert client().patch(url, json={"notes":" "}).status_code == 422
        db.assert_not_called()
        assert client().patch(url, json={"notes":"Vehicle unavailable"}).status_code == 200
        assert match.call_count == int(action == "return")
        db.return_value.__enter__.return_value.fetchone.return_value = None
        assert client().patch(url, json={"notes":"Already done"}).status_code == 409


def test_retries_only_failed_channels(monkeypatch):
    monkeypatch.setenv("BREVO_API_KEY", "test")
    monkeypatch.setenv("BREVO_SENDER_EMAIL", "test@example.org")
    monkeypatch.setenv("TELEGRAM_BOT_TOKEN", "test")
    with patch.object(delivery, "get_db_cursor") as db, patch.object(delivery, "_post", side_effect=[True,False,True]) as post:
        cur = db.return_value.__enter__.return_value
        row = dict(task_id="t", alert_attempts=0, notified_channels=[], email="v@example.org", telegram_chat_id=1)
        cur.fetchone.return_value = row
        assert delivery.deliver_one()
        assert cur.execute.call_args.args[1][:4] == (["Brevo"],1,"retrying",True)
        row.update(alert_attempts=1, notified_channels=["Brevo"])
        assert delivery.deliver_one()
        assert [call.args[0] for call in post.call_args_list] == ["Brevo","Telegram","Telegram"]
        assert cur.execute.call_args.args[1][2:4] == ("accepted by provider",False)


@pytest.mark.parametrize("started,expected", [(True, "en_route"), (False, "acknowledged")])
def test_public_progress_shares_no_task_details(started, expected):
    with patch("backend.routes.report.get_need_by_id", return_value={"id":"n", "status":"assigned"}), patch(
        "database.postgres_client.get_db_cursor"
    ) as db:
        db.return_value.__enter__.return_value.fetchone.return_value = {
            "started_at": started, "acknowledged_at": True, "volunteer_id":"private"
        }
        assert client().get("/report/n/status").json() == {"status":expected}


def test_linked_reference_tracks_primary():
    with patch("backend.routes.report.get_need_by_id", side_effect=[{"incident_id":"primary"}, {"status":"resolved"}]):
        assert client().get("/report/child/status").json() == {"status":"done"}
