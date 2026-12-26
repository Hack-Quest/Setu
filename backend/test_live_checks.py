from unittest.mock import patch

import pytest

from scripts import check_live


@pytest.mark.parametrize("channel", ["otp", "email", "telegram"])
def test_delivery_requires_explicit_send(channel, monkeypatch):
    monkeypatch.setattr("sys.argv", ["check_live", channel])
    with patch.object(check_live, "check") as call, pytest.raises(SystemExit):
        check_live.main()
    call.assert_not_called()


@pytest.mark.parametrize("channel,status,ok", [
    ("email", 201, True), ("email", 429, False),
    ("telegram", 200, True), ("telegram", 403, False),
])
def test_delivery_checks_provider_acceptance(channel, status, ok, monkeypatch):
    for key in ("BREVO_API_KEY", "TELEGRAM_BOT_TOKEN"):
        monkeypatch.setenv(key, "test")
    monkeypatch.setenv("BREVO_SENDER_EMAIL", "sender@example.invalid")
    monkeypatch.setenv("TEST_EMAIL", "test@example.invalid")
    monkeypatch.setenv("TELEGRAM_TEST_CHAT_ID", "123")
    with patch("requests.post") as post:
        post.return_value.status_code = status
        post.return_value.json.return_value = {"ok": ok}
        assert check_live.alert(channel) is ok
        post.assert_called_once()
        assert "TEST ONLY" in str(post.call_args.kwargs["json"])
