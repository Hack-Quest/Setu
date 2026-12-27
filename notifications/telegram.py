"""One-use Telegram deep links for authenticated volunteers."""
import hashlib
import os
import re
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Response

from backend.auth import verify_token
from database.postgres_client import get_db_cursor
from notifications.dispatcher import send_telegram

router = APIRouter(prefix="/telegram")


def _digest(code):
    return hashlib.sha256(code.encode()).hexdigest()


def _bot_username():
    """The bot's name, or None until every Telegram setting is filled in."""
    username = os.getenv("TELEGRAM_BOT_USERNAME", "").lstrip("@")
    if (re.fullmatch(r"[a-zA-Z0-9_]{5,32}", username)
            and os.getenv("TELEGRAM_BOT_TOKEN") and os.getenv("TELEGRAM_WEBHOOK_SECRET")):
        return username
    return None


@router.get("/status")
def status():
    """Lets the website hide the Connect button when there is no bot."""
    return {"enabled": bool(_bot_username())}


@router.post("/connect")
def connect(response: Response, token: dict = Depends(verify_token)):
    if token.get("role") != "volunteer" or not token.get("uid"):
        raise HTTPException(403, "Volunteer login required")
    username = _bot_username()
    if not username:
        raise HTTPException(503, "Telegram is not configured")
    code = secrets.token_urlsafe(32)
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """INSERT INTO telegram_links (volunteer_id, code_hash, expires_at)
               SELECT id, %s, CURRENT_TIMESTAMP + INTERVAL '10 minutes'
               FROM volunteers WHERE id = %s
               ON CONFLICT (volunteer_id) DO UPDATE
               SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at
               RETURNING volunteer_id""",
            (_digest(code), token["uid"]),
        )
        if not cur.fetchone():
            raise HTTPException(404, "Volunteer not found")
    response.headers["Cache-Control"] = "no-store"
    return {"url": f"https://t.me/{username}?start={code}", "expires_in": 600}


@router.post("/webhook")
def webhook(update: dict, x_telegram_bot_api_secret_token: str = Header(default="")):
    secret = os.getenv("TELEGRAM_WEBHOOK_SECRET")
    if not secret or not secrets.compare_digest(secret, x_telegram_bot_api_secret_token):
        raise HTTPException(403, "Invalid webhook secret")
    message = update.get("message") or {}
    chat = message.get("chat") or {}
    chat_id = chat.get("id")
    if chat.get("type") != "private" or not isinstance(chat_id, int) or chat_id <= 0:
        return {"ok": True}
    match = re.fullmatch(r"/start ([A-Za-z0-9_-]{43})", message.get("text") or "")
    if not match:
        return {"ok": True}
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """WITH consumed AS (
                   DELETE FROM telegram_links WHERE code_hash = %s
                   AND expires_at > CURRENT_TIMESTAMP RETURNING volunteer_id
               )
               UPDATE volunteers SET telegram_chat_id = %s
               FROM consumed WHERE volunteers.id = consumed.volunteer_id
               RETURNING volunteers.id""",
            (_digest(match.group(1)), chat_id),
        )
        linked = bool(cur.fetchone())
    send_telegram(chat_id, "Connected to SETU. You will receive assignment alerts here."
                  if linked else "Link expired or already used. Request another link from SETU.")
    return {"ok": True}
