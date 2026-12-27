"""Exercise the review SQL and matching logic without external services."""
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from unittest.mock import Mock

import pytest
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN, generate_token
from backend.main import app
from database import assignments_db, needs_db, volunteers_db


@pytest.fixture
def client():
    return TestClient(app, headers={"Authorization": f"Bearer {SECRET_TOKEN}"})


@pytest.fixture
def queue(monkeypatch):
    db = sqlite3.connect(":memory:", check_same_thread=False)

    def row_factory(cur, row):
        result = dict(zip((col[0] for col in cur.description), row))
        for field in ("timestamp", "updated_at"):
            if result.get(field):
                result[field] = datetime.fromisoformat(result[field])
        return result

    db.row_factory = row_factory
    db.execute("""
        CREATE TABLE needs_reports (
            reported_category TEXT, pincode TEXT,
            id TEXT PRIMARY KEY, status TEXT, severity TEXT, priority TEXT,
            trust_score INTEGER, reasons TEXT, possible_duplicate BOOLEAN, source TEXT,
            category TEXT DEFAULT 'rescue', description TEXT DEFAULT 'Building collapse',
            location_text TEXT, lat REAL DEFAULT 28.6, lng REAL DEFAULT 77.2,
            timestamp TEXT, updated_at TEXT, reporter_phone TEXT
        )
    """)
    db.executemany("INSERT INTO needs_reports(id, status, severity) VALUES (?, ?, ?)", [
        ("low", "secondary_review", "low"),
        ("collapse", "secondary_review", "critical"),
        ("other", "open", "critical"),
    ])

    class Cursor(sqlite3.Cursor):
        def execute(self, sql, params=()):
            return super().execute(sql.replace("%s", "?"), params)

    @contextmanager
    def cursor(commit=False):
        with db:
            yield db.cursor(Cursor)

    monkeypatch.setattr(needs_db, "get_db_cursor", cursor)
    monkeypatch.setattr(volunteers_db, "get_available_volunteers", lambda: [])
    assign = Mock(return_value="assignment-1")
    monkeypatch.setattr(assignments_db, "save_assignment", assign)
    yield assign
    db.close()


def test_review_and_dispatch_collapse(client, queue, monkeypatch):
    reports = client.get("/need/review").json()["reports"]
    assert [r["id"] for r in reports] == ["collapse", "low"]
    assert "reporter_phone" not in reports[0]
    monkeypatch.setattr(volunteers_db, "get_available_volunteers", lambda: [
        {"id": "v1", "skills": ["rescue"], "ngo_verified": True, "lat": 28.6, "lng": 77.2}
    ])
    assert client.post("/need/collapse/approve").json() == {
        "id": "collapse", "status": "assigned", "matched": True
    }
    assert client.post("/need/collapse/approve").status_code == 409
    assert client.post("/need/collapse/reject").status_code == 409
    queue.assert_called_once_with("collapse", "v1")


def test_no_match_and_rejection(client, queue):
    assert client.post("/need/collapse/approve").json() == {
        "id": "collapse", "status": "open", "matched": False, "message": "No volunteer found"
    }
    assert client.post("/need/low/reject").json() == {"id": "low", "status": "rejected"}
    assert needs_db.get_need_by_id("collapse")["status"] == "open"
    assert needs_db.get_need_by_id("low")["status"] == "rejected"
    assert client.post("/need/low/approve").status_code == 409
    assert client.get("/need/review").json() == {"reports": []}
    queue.assert_not_called()


@pytest.mark.parametrize("action", ["approve", "reject"])
def test_missing_and_open_reports(client, queue, action):
    assert client.post(f"/need/missing/{action}").status_code == 404
    assert client.post(f"/need/other/{action}").status_code == 409
    queue.assert_not_called()


@pytest.mark.parametrize("method,path", [
    ("GET", "/need/review"), ("POST", "/need/x/approve"), ("POST", "/need/x/reject")
])
def test_auth_required(method, path):
    assert TestClient(app).request(method, path).status_code == 401


@pytest.mark.parametrize("role,verified,expected", [
    ("ngo", False, 403), ("volunteer", False, 403),
    ("ngo", True, 200), ("admin", False, 200),
])
def test_review_permissions(client, queue, monkeypatch, role, verified, expected):
    monkeypatch.setattr("backend.auth.get_ngo", lambda uid: {"verified": verified})
    token = generate_token("user", role, "user@example.com")
    client.headers["Authorization"] = f"Bearer {token}"
    assert client.get("/need/review").status_code == expected
    assert client.post("/need/collapse/approve").status_code == expected
    assert client.post("/need/low/reject").status_code == expected
    if expected == 403:
        assert len(needs_db.get_review_needs()) == 2
