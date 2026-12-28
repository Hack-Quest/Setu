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
    with patch("backend.routes.volunteer_auth.check_otp", return_value=("ok", 0)), \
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


def test_unverifying_keeps_volunteers_the_admin_verified_one_by_one():
    query = volunteer_update(False)
    assert "ngo_verified = FALSE" in query
    assert "source = 'ngo'" in query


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


def verify_volunteer(token, found=True, verified=True):
    with patch("backend.routes.volunteer.set_volunteer_verified", return_value=found) as save, \
         patch("backend.routes.volunteer.match_open_needs") as match:
        response = client.patch("/volunteer/v1/verify", json={"verified": verified},
                                headers=auth(token))
    return response, save, match


def test_admin_verifies_a_volunteer_and_matching_runs():
    response, save, match = verify_volunteer(token_for("admin", ADMIN))
    assert response.json() == {"id": "v1", "verified": True}
    save.assert_called_once_with("v1", True)
    match.assert_called_once()


def test_revoking_or_unknown_volunteer_does_not_match():
    assert not verify_volunteer(SECRET_TOKEN, verified=False)[2].called
    response, _, match = verify_volunteer(SECRET_TOKEN, found=False)
    assert response.status_code == 404
    match.assert_not_called()


@pytest.mark.parametrize("role", ["ngo", "volunteer"])
def test_only_admins_verify_volunteers(role):
    response, save, _ = verify_volunteer(token_for(role))
    assert response.status_code == 403
    save.assert_not_called()


@pytest.mark.parametrize("verified,runs", [(True, 1), (False, 0)])
def test_verifying_an_ngo_runs_matching(verified, runs):
    with patch("backend.routes.ngo.verify_ngo", return_value=True), \
         patch("backend.routes.ngo.match_open_needs") as match:
        client.patch("/ngo/ngo-1/verify", json={"verified": verified}, headers=auth(SECRET_TOKEN))
    assert match.call_count == runs


@pytest.mark.parametrize("name,status", [("MG Road, Kanpur", 200), (None, 404)])
def test_place_name_for_a_gps_point(name, status):
    with patch("backend.routes.report.get_place_name", return_value=name):
        response = client.get("/report/place?lat=26.45&lng=80.19")
    assert response.status_code == status


def test_telegram_button_hidden_without_a_bot(monkeypatch):
    monkeypatch.delenv("TELEGRAM_BOT_TOKEN", raising=False)
    assert client.get("/assignment/telegram/status").json() == {"enabled": False}


def test_only_the_admin_sees_who_is_waiting_for_review():
    people = [{"id": "a", "source": "web", "phone": "9000000001", "password_hash": "x"},
              {"id": "b", "source": "ngo"}]
    with patch("backend.routes.volunteer.get_all_volunteers", return_value=people):
        shown = client.get("/volunteers/review", headers=auth(SECRET_TOKEN)).json()
        refused = client.get("/volunteers/review", headers=auth(token_for("ngo")))
    assert [v["id"] for v in shown] == ["a"]
    assert "password_hash" not in shown[0]
    assert refused.status_code == 403


def test_the_full_report_list_is_admin_only_and_names_who_was_sent():
    report = {"id": "n1", "status": "assigned", "description": "Food", "reporter_phone": "9111111111"}
    with patch("backend.routes.need.get_all_needs", return_value=[report]), \
         patch("backend.routes.need.volunteers_by_need", return_value={"n1": [{"volunteer_name":"Asha","progress":"acknowledged"}]}):
        shown = client.get("/need/all", headers=auth(SECRET_TOKEN))
        refused = client.get("/need/all", headers=auth(token_for("ngo")))
    assert shown.json()["reports"][0]["volunteers"] == ["Asha"]
    assert "9111111111" not in shown.text
    assert refused.status_code == 403


def test_sign_up_keeps_a_known_ngo_code_and_refuses_an_unknown_one():
    form = {"email": "v@example.invalid", "password": "secret-123", "name": "V",
            "phone": "9000000000", "location": "Delhi", "skills": ["food"], "ngo_id": " n1 "}
    with patch("backend.routes.volunteer_auth.get_ngo", side_effect=lambda i: {"id": i} if i == "n1" else None), \
         patch("backend.routes.volunteer_auth.register_volunteer_auth",
               return_value={"success": True, "volunteer_id": "v1"}) as register:
        assert client.post("/auth/register", json=form).status_code == 200
        assert register.call_args.kwargs["ngo_id"] == "n1"
        unknown = client.post("/auth/register", json={**form, "ngo_id": "nope"})
    assert unknown.status_code == 400
    assert register.call_count == 1

