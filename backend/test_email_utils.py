from unittest.mock import patch

import pytest
import requests

from backend.email_utils import send_otp_email


@pytest.fixture(autouse=True)
def providers(monkeypatch):
    for name, value in {
        "BREVO_API_KEY": "test-key", "BREVO_SENDER_EMAIL": "sender@example.invalid",
        "GMAIL_SENDER": "local@example.invalid", "GMAIL_APP_PASSWORD": "test",
        "RENDER": "true", "OTP_EMAIL_PROVIDER": "",
    }.items():
        monkeypatch.setenv(name, value)
    with patch("backend.email_utils.requests.post") as post, patch("backend.email_utils.smtplib.SMTP") as smtp:
        yield post, smtp


def test_render_uses_transactional_http(providers):
    post, smtp = providers
    post.return_value.status_code = 201
    assert send_otp_email("recipient@example.invalid", "123456")
    args = post.call_args.kwargs
    assert args["json"]["to"] == [{"email": "recipient@example.invalid"}]
    assert "123456" in args["json"]["htmlContent"]
    assert args["headers"]["api-key"] == "test-key"
    assert args["timeout"] and not args["allow_redirects"]
    smtp.assert_not_called()


@pytest.mark.parametrize("failure", ["timeout", "rejected", "missing"])
def test_render_failure_never_retries_smtp(providers, monkeypatch, failure, caplog):
    post, smtp = providers
    private = "recipient@example.invalid 123456 test-key sender@example.invalid"
    if failure == "missing":
        monkeypatch.delenv("BREVO_API_KEY")
        expected = "missing configuration"
    elif failure == "timeout":
        post.side_effect = requests.Timeout(private)
        expected = "transport error"
    else:
        post.return_value.status_code = 429
        post.return_value.text = private
        expected = "HTTP 429"
    assert not send_otp_email("recipient@example.invalid", "123456")
    assert expected in caplog.text
    assert all(value not in caplog.text for value in private.split())
    smtp.assert_not_called()


def test_local_smtp(providers, monkeypatch):
    post, smtp = providers
    monkeypatch.delenv("RENDER")
    monkeypatch.setenv("OTP_EMAIL_PROVIDER", "smtp")
    assert send_otp_email("recipient@example.invalid", "123456")
    smtp.return_value.__enter__.return_value.send_message.assert_called_once()
    post.assert_not_called()
