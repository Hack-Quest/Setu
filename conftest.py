"""
Shared pytest setup. Keeps the normal test run away from real services.

    pytest                                 mocked tests only, safe to run anywhere
    SETU_LIVE_TESTS=1 pytest tests/        live tests: need a running backend and
                                           WRITE to the database in config/.env
"""
import os
import socket
from pathlib import Path
from unittest.mock import MagicMock

import pytest

from backend.shared import limiter

LIVE = os.getenv("SETU_LIVE_TESTS") == "1"
LIVE_DIR = Path(__file__).parent / "tests"

if not LIVE:
    # Set before any app module is imported. load_dotenv() does not override
    # existing variables, so real values in config/.env are never used.
    os.environ.update({
        "SECRET_TOKEN": "test-secret-token",
        "FORMS_WEBHOOK_SECRET": "test-forms-secret",
        "JWT_SECRET": "test-jwt-secret-that-is-long-enough-for-hs256",
        "SUPABASE_DB_URL": "postgresql://test:test@127.0.0.1:1/test",
        "GROQ_API_KEY": "",
        "GOOGLE_MAPS_KEY": "",
        "GOOGLE_MAPS_API_KEY": "",
        "WEATHER_API": "",
        "GMAIL_SENDER": "",
        "GMAIL_APP_PASSWORD": "",
        "GMAIL_RECEIVER": "",
        "SETU_BASE_URL": "http://127.0.0.1:1/",
        "SETU_API_BASE_URL": "http://127.0.0.1:1/",
        "DEV_AUTH_BYPASS": "false",
        # A made-up admin for tests that log in with an "admin" role
        "ADMIN_EMAILS": "user@example.com",
    })


def _is_live_test(item) -> bool:
    return LIVE_DIR in item.path.parents


def pytest_collection_modifyitems(items):
    if LIVE:
        return
    skip = pytest.mark.skip(reason="live test: set SETU_LIVE_TESTS=1 to run")
    for item in items:
        if _is_live_test(item):
            item.add_marker(skip)


@pytest.fixture(autouse=True)
def no_real_services(request, monkeypatch):
    """Give every mocked test an empty fake database and block the network."""
    if _is_live_test(request.node):
        return

    # Every query goes through get_pool(), so replacing it here works no matter
    # which module imported get_db_cursor first.
    cursor = MagicMock()
    cursor.fetchone.return_value = None
    cursor.fetchall.return_value = []
    pool = MagicMock()
    pool.getconn.return_value.cursor.return_value = cursor
    monkeypatch.setattr("database.postgres_client.get_pool", lambda: pool)

    # Windows asyncio creates a private loopback socket pair to wake its event loop.
    import sys
    original_connect = socket.socket.connect
    def blocked(self, address, *args):
        if (sys.platform == "win32" and address[0] in ("127.0.0.1", "::1")
                and sys._getframe(1).f_code is getattr(socket.socketpair, "__code__", None)):
            return original_connect(self, address, *args)
        raise RuntimeError(f"Test tried to open a real connection to {address}")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)


@pytest.fixture(autouse=True)
def _fresh_rate_limits():
    """Stop one test's requests counting against the next one's limit."""
    limiter.reset()
