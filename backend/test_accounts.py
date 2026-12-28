"""Password sign-in, NGO supplies, report progress and page caching."""
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import generate_token
from backend.main import app
from backend.shared import limiter
from database.volunteers_db import hash_password

client = TestClient(app)
NGO = {"id": "ngo-1", "ngo_name": "N", "password_hash": hash_password("right-password")}
NO_VOLUNTEER = {"error": "Invalid email or password"}


@pytest.fixture(autouse=True)
def fresh_limits():
    limiter.reset()


def auth(role, uid="ngo-1"):
    return {"Authorization": f"Bearer {generate_token(uid, role, 'a@example.com')}"}


def sign_in(password, ngo=NGO):
    with patch("backend.routes.volunteer_auth.login_volunteer", return_value=NO_VOLUNTEER), \
         patch("backend.routes.volunteer_auth.get_ngo_login", return_value=ngo):
        return client.post("/auth/login", json={"email": "N@Example.com", "password": password})


def test_ngo_signs_in_with_its_password():
    body = sign_in("right-password").json()
    assert body["role"] == "ngo" and body["token"]
    assert "password_hash" not in body


@pytest.mark.parametrize("password, ngo", [
    ("wrong-password", NGO), ("", {"id": "ngo-2", "password_hash": None}), ("x", None)])
def test_bad_password_is_refused(password, ngo):
    assert sign_in(password, ngo).status_code == 401


@pytest.mark.parametrize("password, taken, status", [
    ("short", False, 400), ("long-enough", True, 400), ("long-enough", False, 200)])
def test_ngo_sign_up_with_password(password, taken, status):
    with patch("backend.routes.ngo.get_ngo_by_email", return_value=None), \
         patch("backend.routes.ngo.email_registered", return_value=taken), \
         patch("backend.routes.ngo.save_ngo_signup", return_value="ngo-9") as save:
        response = client.post("/ngo/register", json={
            "ngo_name": "N", "email": "n@example.com", "password": password})
    assert response.status_code == status
    if status == 200:
        assert save.call_args.kwargs["password_hash"] != password


@pytest.mark.parametrize("role, uid, status", [
    ("ngo", "ngo-1", 200), ("ngo", "ngo-2", 403), ("volunteer", "ngo-1", 403)])
def test_only_the_ngo_itself_lists_supplies(role, uid, status):
    with patch("backend.routes.ngo.get_ngo", return_value={"id": "ngo-1"}), \
         patch("backend.routes.ngo.save_supply"), \
         patch("backend.routes.ngo.get_supplies", return_value=[]):
        response = client.post("/ngo/ngo-1/supplies", json={"item": "Blankets", "quantity": 5},
                               headers=auth(role, uid))
    assert response.status_code == status


@pytest.mark.parametrize("saved, shown", [
    ("open", "received"), ("assigned", "volunteer_sent"), ("resolved", "done"),
    ("secondary_review", "under_review"), ("rejected", "closed")])
def test_report_progress_shows_closure_without_private_details(saved, shown):
    need = {"status": saved, "reporter_phone": "9000000000"}
    with patch("backend.routes.report.get_need_by_id", return_value=need):
        assert client.get("/report/abc/status").json() == {"status": shown}


def test_unknown_reference():
    with patch("backend.routes.report.get_need_by_id", return_value=None):
        assert client.get("/report/abc/status").status_code == 404


def test_pages_are_checked_again_after_an_update(tmp_path):
    from fastapi import FastAPI
    from backend.frontend import mount_frontend

    (tmp_path / "index.html").write_text("<h1>SETU</h1>")
    site = FastAPI()
    mount_frontend(site, str(tmp_path))
    for path in ("/", "/status"):
        response = TestClient(site).get(path, headers={"Accept": "text/html"})
        assert response.headers["cache-control"] == "no-cache"


def test_admin_sees_an_ngo_in_full_before_verifying():
    ngo = {"id": "ngo-1", "ngo_name": "N", "reg_number": "DL/1", "phone": "9000000000"}
    people = [{"id": "a", "ngo_id": "ngo-1", "name": "A", "password_hash": "x"}, {"id": "b"}]
    supplies = [{"id": "s", "ngo_id": "ngo-1", "item": "Blankets", "quantity": 2}]
    with patch("backend.routes.ngo.get_all_ngos", return_value=[ngo]), \
         patch("backend.routes.ngo.get_all_volunteers", return_value=people), \
         patch("backend.routes.ngo.get_supplies", return_value=supplies), \
         patch("backend.auth.is_admin_email", return_value=True):
        shown = client.get("/ngo/review", headers=auth("admin")).json()
        refused = client.get("/ngo/review", headers=auth("ngo"))
    assert shown[0]["reg_number"] == "DL/1" and shown[0]["supplies"] == supplies
    assert [v["id"] for v in shown[0]["volunteers"]] == ["a"]
    assert "password_hash" not in shown[0]["volunteers"][0]
    assert refused.status_code == 403
