from contextlib import contextmanager
import sqlite3
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import generate_token
from backend.main import app
from database import assignments_db as assignments


@pytest.fixture
def db(monkeypatch):
    conn = sqlite3.connect(":memory:")
    conn.create_function("GREATEST", 2, max)
    conn.row_factory = lambda cur, row: dict(zip((col[0] for col in cur.description), row))
    conn.executescript("""
        CREATE TABLE needs_reports(id, status, updated_at);
        CREATE TABLE volunteers(id, available, active_assignments, ngo_id, updated_at, ngo_verified DEFAULT 1);
        CREATE TABLE assignments(id, need_id, need_description, need_location, volunteer_id,
            volunteer_name, volunteer_phone, assigned_at, status, resolved_at, resolution_notes, alert_state, retry_at);
        INSERT INTO needs_reports VALUES ('n','open',NULL), ('m','open',NULL);
        INSERT INTO volunteers(id,available,active_assignments,ngo_id,updated_at) VALUES ('a',1,0,'org',NULL), ('b',1,0,'org',NULL);
    """)

    class Cursor(sqlite3.Cursor):
        def execute(self, sql, params=()):
            return super().execute(sql.replace(" FOR UPDATE", "").replace("%s", "?"), params)

    @contextmanager
    def cursor(commit=False):
        assert commit
        with conn:
            yield conn.cursor(Cursor)

    monkeypatch.setattr(assignments, "get_db_cursor", cursor)
    monkeypatch.setattr("notifications.delivery.schedule", lambda: None)
    yield conn
    conn.close()


def test_one_task_at_a_time_and_last_resolution(db):
    first = assignments.save_assignment("n", "a")
    second = assignments.save_assignment("n", "b", additional=True)
    with pytest.raises(assignments.AssignmentConflict):
        assignments.save_assignment("m", "a")
    assert not assignments.resolve_assignment(first, "n", "a", notes="Delivered food")
    assert db.execute("SELECT resolution_notes FROM assignments WHERE id=?", (first,)).fetchone()["resolution_notes"] == "Delivered food"
    with pytest.raises(assignments.AssignmentConflict):
        assignments.resolve_assignment(first, "n", "a")
    assert db.execute("SELECT status FROM needs_reports WHERE id='n'").fetchone()["status"] == "assigned"
    assert db.execute("SELECT available,active_assignments FROM volunteers WHERE id='a'").fetchone() == {
        "available": 1, "active_assignments": 0,
    }
    assert assignments.save_assignment("m", "a")  # free again
    assert assignments.resolve_assignment(second, "n", "b")
    assert db.execute("SELECT status FROM needs_reports WHERE id='n'").fetchone()["status"] == "resolved"


def test_late_failure_rolls_back_both_writes(db):
    db.execute("""CREATE TRIGGER fail BEFORE UPDATE ON needs_reports
                  BEGIN SELECT RAISE(ABORT,'failed'); END""")
    with pytest.raises(sqlite3.IntegrityError):
        assignments.save_assignment("n", "a")
    assert not db.execute("SELECT * FROM assignments").fetchall()
    assert db.execute("SELECT active_assignments FROM volunteers WHERE id='a'").fetchone()["active_assignments"] == 0


def test_finishing_a_task_runs_matching_again():
    token = generate_token("a", "volunteer", "a@example.com")
    client = TestClient(app, headers={"Authorization": f"Bearer {token}"})
    task = {"volunteer_id": "a", "need_id": "n", "status": "assigned"}
    with patch.object(assignments, "get_assignment_by_id", return_value=task), \
         patch.object(assignments, "resolve_assignment", return_value=True), \
         patch("backend.routes.match.match_open_needs") as match:
        assert client.patch("/assignment/one/resolve").status_code == 200
    match.assert_called_once_with()


def test_unverified_match_and_foreign_assignments():
    token = generate_token("foreign", "ngo", "ngo@example.com")
    client = TestClient(app, headers={"Authorization": f"Bearer {token}"})
    assert client.post("/match").status_code == 403
    assert client.get("/match").status_code in (404, 405)
    assert client.get("/assignment/volunteer/a").status_code == 403
    with patch.object(assignments, "get_assignment_by_id", return_value={"volunteer_id": "a", "need_id": "n"}):
        assert client.patch("/assignment/one/resolve").status_code == 403


def test_verification_is_checked_again_under_lock(db):
    db.execute("UPDATE volunteers SET ngo_verified=0 WHERE id='a'")
    with pytest.raises(assignments.AssignmentConflict):
        assignments.save_assignment("n", "a")
    assert not db.execute("SELECT * FROM assignments").fetchall()
