"""Opt-in provider checks. Run python -m scripts.check_live --help from the repo root.

Each scoring check submits fictional text to one provider. OTP sends a random
code that is never stored and cannot log anyone in. Assignment checks send
one labelled test message to the configured test destination per channel.
"""
import argparse
import os
from pathlib import Path
import secrets
from unittest.mock import patch

from dotenv import load_dotenv


def required(name):
    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"Missing {name}")
    return value


def score(provider):
    from ai_processing import gemini_processor as ai
    from database import verification

    scenarios = [
        ("A building collapsed at the demo market and three people are trapped under rubble.",
         "rescue", [(0, "secondary_review"), (1, "auto_dispatch")]),
        ("A man is having a heart attack at the demo station. Please send an ambulance immediately.",
         "medical", [(3, "auto_dispatch")]),
    ]
    passed = True
    for description, expected, cases in scenarios:
        prompt = ai.build_prompt(description)
        if provider == "groq":
            model = os.getenv("TEST_GROQ_MODEL") or ai._GROQ_MODEL
            with patch.object(ai, "_GROQ_MODEL", model):
                classification = ai._call_groq(prompt)
        else:
            response = ai._gemini_model.generate_content(prompt)
            classification = ai._parse_and_validate(ai._extract_gemini_text(response))
        report = {"description": description, "lat": 28.6, "lng": 77.2,
                  "reporter_phone": "+91 00000 00101", "disaster_type": expected}
        validation = verification.run_common_validation(report)
        category = classification["category"]
        for count, action in cases:
            # Only the classification is external. No report or assignment is persisted.
            with patch.object(verification, "get_db_cursor") as cursor:
                cursor.return_value.__enter__.return_value.fetchall.return_value = []
                result = verification.calculate_trust_score(
                    report, classification["consistency"], count, category, validation["base_score"]
                )
            print(provider, expected, category, count, result["score"], result["dispatch_action"])
            passed &= category == expected and result["dispatch_action"] == action
    return passed


def alert(channel):
    from notifications import dispatcher

    volunteer = {}
    if channel == "email":
        required("BREVO_API_KEY")
        required("BREVO_SENDER_EMAIL")
        volunteer["email"] = required("TEST_EMAIL")
    else:
        required("TELEGRAM_BOT_TOKEN")
        chat = int(required("TELEGRAM_TEST_CHAT_ID"))
        if chat <= 0:
            raise ValueError("Use a private Telegram test chat")
        volunteer["telegram_chat_id"] = chat

    # Replace background scheduling only. Use the actual provider transport
    # synchronously so a queued message cannot be mistaken for acceptance.
    post = dispatcher.requests.post
    accepted = []

    def send(url, **kwargs):
        payload = kwargs["json"]
        field = "textContent" if channel == "email" else "text"
        payload[field] = "[TEST ONLY - no action required] " + payload[field]
        if channel == "email":
            payload["subject"] = "[TEST] " + payload["subject"]
        response = post(url, **kwargs)
        accepted.append(response.status_code == 201 if channel == "email" else
                        response.status_code == 200 and response.json().get("ok") is True)
        return response

    with patch.object(dispatcher, "_queue", dispatcher._post), patch.object(dispatcher.requests, "post", send):
        dispatcher.notify_assignment(volunteer, {"category": "supplies", "severity": "low"})
    return accepted == [True]


def check(name):
    if name in ("gemini", "groq"):
        required(name.upper() + "_API_KEY")
        if name == "groq":
            os.environ["GEMINI_API_KEY"] = "disabled-for-groq-check"
        return score(name)
    if name == "otp":
        from backend.email_utils import send_otp_email
        required("BREVO_API_KEY")
        required("BREVO_SENDER_EMAIL")
        with patch.dict(os.environ, OTP_EMAIL_PROVIDER="brevo"), \
             patch("smtplib.SMTP", side_effect=RuntimeError("SMTP disabled for live check")):
            return send_otp_email(required("TEST_EMAIL"), str(secrets.randbelow(900000) + 100000))
    return alert(name)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("provider", choices=["groq", "gemini", "otp", "email", "telegram"])
    parser.add_argument("--send", action="store_true", help="Allow a real test delivery")
    args = parser.parse_args()
    if args.provider in ("otp", "email", "telegram") and not args.send:
        parser.error("Real messages require --send and TEST_EMAIL or TELEGRAM_TEST_CHAT_ID")
    load_dotenv(Path(__file__).resolve().parents[1] / "config/.env")
    os.environ["SUPABASE_DB_URL"] = "postgresql://disabled@127.0.0.1:1/disabled"
    os.environ["WEATHER_API"] = ""
    try:
        passed = check(args.provider)
    except Exception as exc:
        # Never log request URLs, keys, recipients or response bodies.
        status = getattr(getattr(exc, "response", None), "status_code", "")
        print(args.provider, "failed", type(exc).__name__, status)
        return 1
    print(args.provider, "passed" if passed else "failed")
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
