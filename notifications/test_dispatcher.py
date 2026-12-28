from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import generate_token
from backend.main import app
from database.assignments_db import save_assignment
from notifications import dispatcher


@pytest.fixture
def client(monkeypatch):
    for key in ("BREVO_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_WEBHOOK_SECRET"):
        monkeypatch.setenv(key, "test-value")
    monkeypatch.setenv("BREVO_SENDER_EMAIL", "sender@example.com")
    monkeypatch.setenv("TELEGRAM_BOT_USERNAME", "SetuTestBot")
    token = generate_token("v1", "volunteer", "v@example.com")
    return TestClient(app, headers={"Authorization": f"Bearer {token}"})


def test_provider_failure_does_not_skip_telegram_or_leak_report(client):
    with patch.object(dispatcher._workers, "submit", side_effect=lambda fn, *args: fn(*args)), \
         patch.object(dispatcher.requests, "post", side_effect=[TimeoutError(), MagicMock(status_code=200)]) as post:
        dispatcher.notify_assignment(
            {"email": "v@example.com", "telegram_chat_id": 999},
            {"reporter_phone": "9876543210", "description": "Call 9876543210",
             "location_text": "9876543210", "severity": "critical", "category": "9876543210"},
        )
    email, telegram = post.call_args_list
    assert email.kwargs["json"]["to"] == [{"email": "v@example.com"}]
    assert telegram.kwargs["json"]["chat_id"] == 999
    assert "critical" in telegram.kwargs["json"]["text"]
    assert "9876543210" not in str(post.call_args_list)


def test_dispatcher_failure_after_commit():
    with patch("database.assignments_db.get_db_cursor") as cursor, \
         patch("notifications.delivery.schedule", side_effect=RuntimeError()) as notify:
        cursor.return_value.__enter__.return_value.fetchone.return_value = {
            "id": "v1", "ngo_verified": True, "active_assignments": 0, "available": True, "status": "open"
        }
        assert save_assignment("n1", "v1")
        notify.assert_called_once()


def test_link_requires_volunteer(client):
    token = generate_token("org", "ngo", "org@example.com")
    assert client.post("/assignment/telegram/connect",
                       headers={"Authorization": f"Bearer {token}"}).status_code == 403


def test_private_link_and_replay(client):
    with patch("notifications.telegram.get_db_cursor") as cursor, \
         patch("notifications.telegram.send_telegram") as send:
        cur = cursor.return_value.__enter__.return_value
        cur.fetchone.side_effect = [{"volunteer_id": "v1"}, {"id": "v1"}, None]
        response = client.post("/assignment/telegram/connect")
        assert response.headers["cache-control"] == "no-store"
        code = response.json()["url"].split("?start=")[1]
        digest, uid = cur.execute.call_args.args[1]
        assert uid == "v1" and code != digest
        endpoint = "/assignment/telegram/webhook"
        message = {"message": {"text": "/start " + code, "chat": {"id": 44, "type": "group"}}}
        assert client.post(endpoint, json=message).status_code == 403
        headers = {"X-Telegram-Bot-Api-Secret-Token": "test-value"}
        client.post(endpoint, json=message, headers=headers)
        assert cur.execute.call_count == 1
        message["message"]["chat"]["type"] = "private"
        client.post(endpoint, json=message, headers=headers)
        assert cur.execute.call_args.args[1] == (digest, 44)
        assert "Connected" in send.call_args.args[1]
        client.post(endpoint, json=message, headers=headers)
        assert "expired" in send.call_args.args[1]
