"""Best-effort delivery after assignment commit. Never forward report free text."""
import logging
import os
from concurrent.futures import ThreadPoolExecutor

import requests

log = logging.getLogger(__name__)
_workers = ThreadPoolExecutor(max_workers=4, thread_name_prefix="setu-alert")


def _post(channel, url, payload, headers=None):
    try:
        response = requests.post(url, headers=headers, json=payload, timeout=(3, 6),
                                 allow_redirects=False)
        if not 200 <= response.status_code < 300:
            log.warning("%s rejected alert (HTTP %s)", channel, response.status_code)
    except Exception:
        # URL and exception text can contain the Telegram bot token.
        log.warning("%s alert failed", channel)


def _queue(channel, *args):
    try:
        _workers.submit(_post, channel, *args)
    except Exception:
        log.warning("Could not queue %s alert", channel)


def send_telegram(chat_id, text):
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if token and chat_id:
        _queue("Telegram", f"https://api.telegram.org/bot{token}/sendMessage",
               {"chat_id": chat_id, "text": text})


def notify_assignment(volunteer: dict, need: dict):
    category = need.get("category")
    severity = need.get("severity")
    if category not in ("medical", "rescue", "supplies", "logistics", "shelter", "food"):
        category = "community support"
    if severity not in ("critical", "very high", "high", "medium", "low"):
        severity = "unspecified"
    text = (f"SETU assigned you a {category} request. Severity: {severity}. "
            "Open your volunteer dashboard for location and details.")
    key = os.getenv("BREVO_API_KEY")
    sender = os.getenv("BREVO_SENDER_EMAIL")
    if key and sender and volunteer.get("email"):
        _queue("Brevo", "https://api.brevo.com/v3/smtp/email", {
            "sender": {"email": sender, "name": "SETU"},
            "to": [{"email": volunteer["email"]}],
            "subject": "New SETU assignment",
            "textContent": text,
        }, {"api-key": key})
    send_telegram(volunteer.get("telegram_chat_id"), text)
