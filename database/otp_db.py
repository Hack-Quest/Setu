"""
One-time login codes.

Codes are stored only as keyed hashes. The resend wait and the guess limit are
kept in the database, so they survive restarts and are shared by every server.
"""
import hashlib
import hmac
import math
import os
from datetime import datetime, timezone, timedelta

from database.postgres_client import get_db_cursor

CODE_LIFETIME = timedelta(minutes=10)
RESEND_WAIT = timedelta(seconds=60)
BLOCK_TIME = timedelta(minutes=15)
MAX_ATTEMPTS = 5


def hash_code(email: str, code: str) -> str:
    """Hash a code together with its email, using the server's secret."""
    key = os.getenv("JWT_SECRET") or os.getenv("SECRET_TOKEN")
    if not key:
        raise RuntimeError("Set JWT_SECRET or SECRET_TOKEN to use login codes.")
    return hmac.new(key.encode(), f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def _seconds_until(when: datetime, now: datetime) -> int:
    return max(1, math.ceil((when - now).total_seconds()))


def plan_send(row: dict, now: datetime) -> tuple[int, int]:
    """
    Decide whether a new code may be sent.
    Returns (seconds to wait, wrong guesses to carry over). 0 seconds means send.
    Asking for a new code does not give fresh guesses.
    """
    blocked_until = row.get("blocked_until")
    last_sent = row.get("last_sent_at")
    attempts = row.get("attempts") or 0

    if blocked_until and blocked_until > now:
        return _seconds_until(blocked_until, now), attempts
    if last_sent and now - last_sent < RESEND_WAIT:
        return _seconds_until(last_sent + RESEND_WAIT, now), attempts

    # Guesses are forgotten after a finished block or a long quiet spell
    if blocked_until or (last_sent and now - last_sent >= BLOCK_TIME):
        attempts = 0
    return 0, attempts


def plan_check(row: dict | None, digest: str, now: datetime) -> tuple[str, int]:
    """
    Decide the result of a guess. Returns one of:
    ("ok", 0), ("expired", 0), ("wrong", guesses left),
    ("locked", seconds) when this guess used up the limit,
    ("blocked", seconds) while already locked.
    """
    if not row:
        return "expired", 0
    blocked_until = row.get("blocked_until")
    if blocked_until and blocked_until > now:
        return "blocked", _seconds_until(blocked_until, now)
    if not row.get("otp") or row["expires_at"] <= now:
        return "expired", 0
    if hmac.compare_digest(row["otp"], digest):
        return "ok", 0

    left = MAX_ATTEMPTS - (row.get("attempts") or 0) - 1
    if left <= 0:
        return "locked", int(BLOCK_TIME.total_seconds())
    return "wrong", left


def issue_otp(email: str, code: str) -> int:
    """Save a new code. Returns 0, or how many seconds to wait before asking."""
    email = email.strip().lower()
    now = datetime.now(timezone.utc)

    with get_db_cursor(commit=True) as cur:
        # Make sure there is a row to lock, so two requests can't both send
        cur.execute(
            "INSERT INTO otps (email, otp, expires_at, created_at) VALUES (%s, '', %s, %s) "
            "ON CONFLICT (email) DO NOTHING",
            (email, now, now),
        )
        cur.execute("SELECT * FROM otps WHERE email = %s FOR UPDATE", (email,))
        wait, attempts = plan_send(cur.fetchone(), now)
        if wait:
            return wait
        cur.execute(
            "UPDATE otps SET otp = %s, expires_at = %s, created_at = %s, "
            "last_sent_at = %s, attempts = %s, blocked_until = NULL WHERE email = %s",
            (hash_code(email, code), now + CODE_LIFETIME, now, now, attempts, email),
        )
    return 0


def allow_resend(email: str) -> None:
    """Lift the resend wait, for when the email could not be delivered."""
    with get_db_cursor(commit=True) as cur:
        cur.execute("UPDATE otps SET last_sent_at = NULL WHERE email = %s",
                    (email.strip().lower(),))


def check_otp(email: str, code: str) -> tuple[str, int]:
    """Check a guess and record it. A correct code works only once."""
    email = email.strip().lower()
    now = datetime.now(timezone.utc)

    with get_db_cursor(commit=True) as cur:
        cur.execute("SELECT * FROM otps WHERE email = %s FOR UPDATE", (email,))
        result, value = plan_check(cur.fetchone(), hash_code(email, code), now)

        if result == "ok":
            cur.execute("DELETE FROM otps WHERE email = %s", (email,))
        elif result == "wrong":
            cur.execute("UPDATE otps SET attempts = attempts + 1 WHERE email = %s", (email,))
        elif result == "locked":
            cur.execute(
                "UPDATE otps SET otp = '', attempts = %s, blocked_until = %s WHERE email = %s",
                (MAX_ATTEMPTS, now + BLOCK_TIME, email),
            )
    return result, value
