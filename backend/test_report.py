"""
Tests for the public POST /report endpoint. The root conftest.py fakes the
database and blocks the network.
"""
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.shared import limiter

REPORT = {
    "reporter_name": "Asha",
    "reporter_phone": "9876543210",
    "location_text": "Sector 15, Noida",
    "lat": 28.58,
    "lng": 77.31,
    "description": "Water has entered the ground floor, four people need food",
}


@pytest.fixture
def client():
    limiter.reset()  # otherwise earlier tests use up the request limit
    yield TestClient(app)
    limiter.reset()


@pytest.fixture
def pipeline():
    """Stands in for scoring and saving, which have their own tests."""
    with patch("backend.routes.report.process_and_save_need") as mock:
        mock.return_value = {"id": "ref-1", "status": "open", "trust_score": 90,
                             "reporter_phone": "9876543210"}
        yield mock


def test_no_login_needed_and_reply_has_no_personal_data(client, pipeline):
    response = client.post("/report", json=REPORT)
    assert response.status_code == 201
    assert response.json() == {"reference": "ref-1", "status": "received"}


@pytest.mark.parametrize("status", ["secondary_review", "rejected"])
def test_held_and_closed_reports_have_distinct_next_steps(client, pipeline, status):
    pipeline.return_value = {"id": "ref-1", "status": status}
    assert client.post("/report", json=REPORT).json()["status"] == ("closed" if status == "rejected" else "under_review")


@pytest.mark.parametrize("phone", ["+919876543210", "09876543210", "98765 43210", "+91-98765-43210"])
def test_phone_is_stored_as_ten_digits(client, pipeline, phone):
    assert client.post("/report", json={**REPORT, "reporter_phone": phone}).status_code == 201
    assert pipeline.call_args.args[0].reporter_phone == "9876543210"


@pytest.mark.parametrize("change", [
    {"reporter_phone": "12345"},
    {"reporter_name": "   "},
    {"description": "help"},
    {"description": "x" * 2001},
    {"lat": 200},
    {"lng": None},
    {"lat": None, "lng": None, "location_text": ""},
])
def test_invalid_input_is_refused_before_any_processing(client, pipeline, change):
    assert client.post("/report", json={**REPORT, **change}).status_code == 422
    pipeline.assert_not_called()


def test_typed_address_is_looked_up(client, pipeline):
    body = {**REPORT, "lat": None, "lng": None}
    with patch("backend.routes.report.get_coordinates", return_value={"lat": 1.5, "lng": 2.5}):
        assert client.post("/report", json=body).status_code == 201
    need = pipeline.call_args.args[0]
    assert (need.lat, need.lng) == (1.5, 2.5)


def test_unknown_address_gives_a_clear_400(client, pipeline):
    body = {**REPORT, "lat": None, "lng": None}
    with patch("backend.routes.report.get_coordinates", return_value=None):
        response = client.post("/report", json=body)
    assert response.status_code == 400
    assert "location" in response.json()["detail"]
    pipeline.assert_not_called()


def test_internal_errors_are_not_leaked(client, pipeline):
    pipeline.return_value = {"error": "password authentication failed for user postgres"}
    response = client.post("/report", json=REPORT)
    assert response.status_code == 500
    assert "postgres" not in response.text


def test_sixth_request_in_a_minute_is_blocked(client, pipeline):
    codes = [client.post("/report", json=REPORT).status_code for _ in range(6)]
    assert codes == [201] * 5 + [429]


def test_runs_the_real_scoring_pipeline(client):
    """Only the AI and the save are faked, to check the two halves fit together."""
    with patch("backend.routes.need.process_need_text", return_value={
             "category": "supplies", "severity": "medium", "consistency": 8}), \
         patch("backend.routes.need.save_need", return_value="ref-real") as save:
        response = client.post("/report", json=REPORT)
    assert response.json() == {"reference": "ref-real", "status": "under_review"}
    assert save.call_args.args[0]["reporter_phone"] == "9876543210"
