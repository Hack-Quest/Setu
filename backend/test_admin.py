"""
Tests for the admin role and NGO verification. The root conftest.py fakes the
database and blocks the network.
"""
from unittest.mock import MagicMock, patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN, generate_token
from backend.main import app
from database.ngos_db import verify_ngo

client = TestClient(app)
ADMIN = "boss@example.com"


@pytest.fixture(autouse=True)
def admin_list(monkeypatch):
    monkeypatch.setenv("ADMIN_EMAILS", f" {ADMIN.upper()} , second@example.com")


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def token_for(role, email="user@example.com"):
    return generate_token("user-1", role, email)


def login(email):
    with patch("backend.routes.volunteer_auth.verify_otp_in_db", return_value=True), \
         patch("backend.routes.volunteer_auth.get_ngo_by_email",
               return_value={"id": "ngo-1", "ngo_name": "N"}):
        return client.post("/auth/verify-otp", json={"email": email, "otp": "123456"}).json()


def test_listed_email_logs_in_as_admin_even_if_it_is_also_an_ngo():
    body = login(ADMIN)
    assert body["role"] == "admin"
    assert body["token"]


def test_unlisted_email_is_not_admin():
    assert login("ngo@example.com")["role"] == "ngo"


def verify(token, ngo_id="ngo-1", body={"verified": True}):
    headers = auth(token) if token else {}
    with patch("backend.routes.ngo.verify_ngo", return_value=ngo_id == "ngo-1") as fake:
        return client.patch(f"/ngo/{ngo_id}/verify", json=body, headers=headers), fake


@pytest.mark.parametrize("token", [SECRET_TOKEN, token_for("admin", ADMIN)])
def test_admin_and_system_can_verify(token):
    response, fake = verify(token)
    assert response.status_code == 200
    assert response.json() == {"id": "ngo-1", "verified": True}
    fake.assert_called_once_with("ngo-1", True)


@pytest.mark.parametrize("token,status", [
    (None, 401),
    (token_for("ngo"), 403),
    (token_for("volunteer"), 403),
    (token_for("admin", "not-listed@example.com"), 403),
])
def test_others_cannot_verify(token, status):
    response, fake = verify(token)
    assert response.status_code == status
    fake.assert_not_called()


def test_unknown_ngo_is_404():
    assert verify(SECRET_TOKEN, ngo_id="ghost")[0].status_code == 404


def test_missing_verified_field_is_422():
    assert verify(SECRET_TOKEN, body={})[0].status_code == 422


def volunteer_update(verified):
    cursor = MagicMock()
    cursor.fetchone.return_value = {"id": "ngo-1"}
    with patch("database.ngos_db.get_db_cursor") as get_cursor:
        get_cursor.return_value.__enter__.return_value = cursor
        assert verify_ngo("ngo-1", verified)
    return cursor.execute.call_args_list[-1].args[0]


def test_verifying_only_upgrades_volunteers_the_ngo_added():
    query = volunteer_update(True)
    assert "ngo_verified = TRUE" in query
    assert "source = 'ngo'" in query


def test_unverifying_removes_it_from_all_linked_volunteers():
    query = volunteer_update(False)
    assert "ngo_verified = FALSE" in query
    assert "source" not in query


def add_volunteer(token):
    body = {"name": "V", "phone": "9876543210", "location": "Delhi", "skills": ["food"],
            "email": "v@example.com", "password": "pw-for-test", "ngo_id": "ngo-1", "source": "ngo"}
    with patch("backend.routes.volunteer.save_volunteer", return_value="v1") as save, \
         patch("backend.routes.volunteer.get_available_volunteers", return_value=[]), \
         patch("backend.routes.volunteer.get_ngo", return_value={"verified": False}):
        client.post("/volunteer", json=body, headers=auth(token))
    return save.call_args.args[0]


def test_volunteer_added_by_an_ngo_is_marked():
    assert add_volunteer(token_for("ngo"))["source"] == "ngo"


def test_volunteer_cannot_mark_themselves_as_added_by_an_ngo():
    saved = add_volunteer(token_for("volunteer"))
    assert "source" not in saved
    assert "ngo_id" not in saved
