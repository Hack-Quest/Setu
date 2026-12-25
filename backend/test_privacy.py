"""
What the app gives out, and to whom. The root conftest.py fakes the database and
blocks the network.
"""
from datetime import datetime, timezone
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN, generate_token
from backend.main import app
from backend.public_view import public_place, scrub

client = TestClient(app)

REPORT = {
    "id": "n1", "status": "open", "severity": "high", "description": "Call 98765 43210 or a@b.com",
    "location_text": "House 12, MG Road, Indiranagar, Bengaluru 560038",
    "lat": 12.971891, "lng": 77.641151, "timestamp": datetime.now(timezone.utc).isoformat(),
    "reporter_name": "Secret Person", "reporter_phone": "9876543210",
    "submission_id": "secret-submission", "some_new_column": "secret",
}
NGO = {
    "id": "ngo-1", "ngo_name": "Helpers", "location": "Delhi", "verified": True,
    "email": "owner@ngo.test", "phone": "9000000000", "owner_name": "Secret Owner",
    "reg_number": "REG-SECRET",
}
VOLUNTEERS = [
    {"id": "v1", "name": "Asha", "ngo_id": "ngo-1", "phone": "9111111111"},
    {"id": "v2", "name": "Ravi", "ngo_id": "ngo-2", "phone": "9222222222"},
]


def auth(role, uid="x"):
    token = SECRET_TOKEN if role == "system" else generate_token(uid, role, "u@example.com")
    return {"Authorization": f"Bearer {token}"}


def assert_public(report):
    text = str(report)
    for secret in ("Secret Person", "9876543210", "98765 43210", "a@b.com", "secret",
                   "House", "560038", "12.971891", "volunteer"):
        assert secret not in text
    assert report["location_text"] == "Indiranagar, Bengaluru"
    assert (report["lat"], report["lng"]) == (12.97, 77.64)


def test_public_reports_list():
    with patch("backend.routes.dashboard.get_all_needs", return_value=[dict(REPORT)]):
        reports = client.get("/dashboard/reports").json()
    assert_public(reports[0])


def test_public_dashboard_summary():
    with patch("backend.routes.dashboard.get_open_needs", return_value=[dict(REPORT)]), \
         patch("backend.routes.dashboard.get_available_volunteers", return_value=[]), \
         patch("backend.routes.dashboard.get_all_volunteers", return_value=[]), \
         patch("backend.routes.dashboard.get_all_ngos", return_value=[]):
        body = client.get("/dashboard").json()
    assert_public(body["reports"][0])
    assert_public(body["recent_need"])


def test_held_reports_are_labelled_and_rejected_ones_hidden():
    needs = [dict(REPORT, id=s, status=s) for s in ("open", "assigned", "secondary_review", "rejected")]
    with patch("backend.routes.dashboard.get_all_needs", return_value=needs):
        reports = {r["id"]: r for r in client.get("/dashboard/reports").json()}
    assert "rejected" not in reports
    assert reports["secondary_review"]["status"] == "under_review"
    assert reports["assigned"]["assigned"] is True
    assert reports["open"]["assigned"] is False


@pytest.mark.parametrize("text,shown", [
    ("Sector 4, Delhi", "Sector, Delhi"),
    ("Kanpur", "Kanpur"),
    ("12, 560038", "Area not shown"),
    (None, "Area not shown"),
])
def test_public_place(text, shown):
    assert public_place(text) == shown


def test_scrub_keeps_ordinary_numbers():
    assert scrub("300 people at camp 4 since 2030") == "300 people at camp 4 since 2030"
    assert "98" not in scrub("phone +91-98765-43210")


@pytest.mark.parametrize("path", ["/ngo/ngo-1", "/ngo/list"])
def test_ngo_contact_details_are_private(path):
    with patch("backend.routes.ngo.get_ngo", return_value=dict(NGO)), \
         patch("backend.routes.ngo.get_all_ngos", return_value=[dict(NGO)]):
        text = client.get(path).text
    assert "Helpers" in text
    for secret in ("owner@ngo.test", "9000000000", "Secret Owner", "REG-SECRET"):
        assert secret not in text


@pytest.mark.parametrize("role,uid,seen", [
    ("system", "x", ["v1", "v2"]),
    ("ngo", "ngo-1", ["v1"]),
    ("volunteer", "v2", ["v2"]),
    ("volunteer", "someone-new", []),
])
def test_volunteer_list_depends_on_who_asks(role, uid, seen):
    with patch("backend.routes.volunteer.get_all_volunteers", return_value=VOLUNTEERS):
        response = client.get("/volunteers", headers=auth(role, uid))
    assert [v["id"] for v in response.json()] == seen
    assert "9111111111" not in response.text


@pytest.mark.parametrize("role,uid", [("volunteer", "v1"), ("ngo", "ngo-2")])
def test_ngo_dashboard_is_only_for_that_ngo(role, uid):
    assert client.get("/ngo/ngo-1/dashboard", headers=auth(role, uid)).status_code == 403


def test_match_breakdown_needs_a_verified_ngo():
    with patch("backend.auth.get_ngo", return_value={"verified": False}):
        response = client.get("/match/debug/n1", headers=auth("ngo", "ngo-1"))
    assert response.status_code == 403


def test_live_updates_carry_no_personal_details():
    sent = []

    async def capture(message):
        sent.append(message)

    with patch("backend.main.save_volunteer", return_value="v9"), \
         patch("backend.main.manager.broadcast_json", capture):
        client.post("/volunteer_webhook", headers={"X-Forms-Secret": "test-forms-secret"}, json={
            "volunteer_name": "Asha", "email": "asha@example.com", "phone": "9111111111"})
    assert sent == [{"type": "NEW_VOLUNTEER"}]
