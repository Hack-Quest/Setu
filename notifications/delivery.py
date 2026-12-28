"""Persistent, at-least-once delivery. A lease allows recovery after a restart."""
import asyncio
import logging
from contextlib import asynccontextmanager
from threading import Event

from database.postgres_client import get_db_cursor
from notifications.dispatcher import _post, notify_assignment

wake = Event()
log = logging.getLogger(__name__)


def schedule():
    wake.set()


def deliver_one():
    with get_db_cursor(commit=True) as cur:
        cur.execute("""SELECT a.id AS task_id, a.alert_attempts, a.notified_channels,
                       v.email, v.telegram_chat_id, n.category, n.severity
                       FROM assignments a JOIN volunteers v ON v.id=a.volunteer_id
                       JOIN needs_reports n ON n.id=a.need_id
                       WHERE a.status='assigned' AND a.acknowledged_at IS NULL
                       AND a.retry_at<=now() ORDER BY a.retry_at
                       LIMIT 1 FOR UPDATE OF a SKIP LOCKED""")
        row = cur.fetchone()
        if not row:
            return False
        cur.execute("UPDATE assignments SET retry_at=now()+interval '2 minutes' WHERE id=%s",
                    (row["task_id"],))
    sent = list(row["notified_channels"] or [])
    failed = []

    def send(channel, *args):
        if channel not in sent:
            (sent if _post(channel, *args) else failed).append(channel)

    notify_assignment(row, row, deliver=send)
    attempt = row["alert_attempts"] + 1
    retry = bool(failed) and attempt < 4
    state = ("retrying" if retry else "partial" if failed and sent else "failed" if failed
             else "accepted by provider" if sent else "no channel")
    with get_db_cursor(commit=True) as cur:
        cur.execute("""UPDATE assignments SET notified_channels=%s, alert_attempts=%s,
                       alert_state=%s, retry_at=CASE WHEN %s THEN now()+%s*interval '1 minute' END
                       WHERE id=%s""", (sent, attempt, state, retry, 2 ** (attempt-1), row["task_id"]))
    return True


def tick():
    from backend.routes.match import match_open_needs
    with get_db_cursor(commit=True) as cur:
        cur.execute("""UPDATE volunteers SET available=true, availability='yes', available_at=NULL, updated_at=now()
                       WHERE availability='few_hours' AND available_at <= now() RETURNING id""")
        newly_free = cur.fetchall()
    if newly_free:
        match_open_needs()
    for _ in range(10):
        if not deliver_one():
            break


async def work():
    while True:
        wake.clear()
        try:
            await asyncio.to_thread(tick)
        except Exception as exc:
            log.warning("Dispatch maintenance failed (%s)", type(exc).__name__)
        for _ in range(30):
            if wake.is_set():
                break
            await asyncio.sleep(1)


@asynccontextmanager
async def lifespan(app):
    task = asyncio.create_task(work())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
