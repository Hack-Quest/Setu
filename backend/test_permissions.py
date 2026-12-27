"""
Tests for the permission checks in backend/auth.py. The root conftest.py fakes
the database and blocks the network.
"""
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN, generate_token, require_admin

# A tiny app with one protected route, so the check is tested as routes use it
app = FastAPI()


@app.get("/protected")
def protected(token: dict = Depends(require_admin)):
    return {"role": token["role"]}


client = TestClient(app)


def call(token):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.get("/protected", headers=headers)


def user_token(role):
    return generate_token("user-1", role, "user@example.com")


@pytest.mark.parametrize("token", [None, "not-a-real-token"])
def test_no_valid_login_is_401(token):
    assert call(token).status_code == 401


def test_system_token_is_allowed():
    assert call(SECRET_TOKEN).status_code == 200


def test_listed_admin_is_allowed(monkeypatch):
    monkeypatch.setenv("ADMIN_EMAILS", "user@example.com")
    assert call(user_token("admin")).status_code == 200


def test_admin_removed_from_the_list_is_403(monkeypatch):
    monkeypatch.setenv("ADMIN_EMAILS", "someone-else@example.com")
    assert call(user_token("admin")).status_code == 403


@pytest.mark.parametrize("role", ["ngo", "volunteer"])
def test_others_are_403(role):
    assert call(user_token(role)).status_code == 403
