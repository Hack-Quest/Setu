"""
The Google Form routes. The root conftest.py fakes the database and blocks the
network.
"""
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from backend.auth import SECRET_TOKEN
from backend.main import app
from backend.models import NeedInput, NGOInput
from database.volunteers_db import normalize_availability

client = TestClient(app)
HEADERS = {"X-Forms-Secret": "test-forms-secret"}
ROUTES = ["/webhook", "/volunteer_webhook", "/ngo_webhook"]
REPORT = {
    "reporter_name": "Ram", "reporter_phone": "9898989898", "location": "Noida Sector 15",
    "description": "Water has entered the ground floor", "disaster_type": "Flood",
    "help_needed": "Food, Water", "submission_id": "row-1",
}


@pytest.mark.parametrize("path", ROUTES)
@pytest.mark.parametrize("headers", [
    {},
    {"X-Forms-Secret": "wrong"},
    {"Authorization": f"Bearer {SECRET_TOKEN}"},
])
def test_forms_need_their_own_secret(path, headers):
    assert client.post(path, json={}, headers=headers).status_code == 401


@pytest.mark.parametrize("path", ROUTES)
def test_forms_are_closed_until_a_secret_is_set(path, monkeypatch):
    monkeypatch.delenv("FORMS_WEBHOOK_SECRET")
    assert client.post(path, json={}, headers={"X-Forms-Secret": ""}).status_code == 503


def send_report(payload, result=None):
    with patch("backend.main.get_need_id_by_submission", return_value=None), \
         patch("backend.main.process_and_save_need", return_value=result or {"id": "n1"}) as save:
        response = client.post("/webhook", json=payload, headers=HEADERS)
    return response, save


def test_report_is_saved_as_typed_and_labelled():
    response, save = send_report(REPORT)
    assert response.json()["message"] == "Webhook processed"
    assert save.call_args.args[0].description == "Water has entered the ground floor"
    assert save.call_args.kwargs == {"source": "google_form", "submission_id": "row-1"}


def test_report_with_no_description_keeps_what_was_ticked():
    _, save = send_report(dict(REPORT, description=""))
    assert save.call_args.args[0].description == "Flood. Food, Water"


def test_report_that_cannot_be_saved_is_reported_as_an_error():
    response, _ = send_report(REPORT, result={"error": "Description too short"})
    assert response.json() == {"error": "Description too short"}


def test_retried_report_is_saved_once():
    with patch("backend.main.get_need_id_by_submission", return_value="n1"), \
         patch("backend.main.process_and_save_need") as save:
        response = client.post("/webhook", json=REPORT, headers=HEADERS)
    assert response.json() == {"message": "Already received", "data": {"id": "n1"}}
    save.assert_not_called()


def test_source_reaches_the_database():
    with patch("backend.routes.need.process_need_text",
               return_value={"category": "rescue", "severity": "high", "consistency": 9}), \
         patch("backend.routes.need.save_need", return_value="n1") as save, \
         patch("backend.main.get_need_id_by_submission", return_value=None):
        client.post("/webhook", json=dict(REPORT, lat=28.6, lng=77.2), headers=HEADERS)
    assert save.call_args.args[0]["source"] == "google_form"
    assert save.call_args.args[0]["submission_id"] == "row-1"


def test_volunteer_email_and_source():
    with patch("backend.main.volunteer_exists", return_value=False), \
         patch("backend.main.save_volunteer", return_value="v1") as save:
        client.post("/volunteer_webhook", headers=HEADERS, json={
            "volunteer_name": "Asha", "email": " Asha@Example.com ", "submission_id": "row-2"})
    saved = save.call_args.args[0]
    assert saved["email"] == "asha@example.com"
    assert saved["source"] == "google_form"
    assert saved["ngo_verified"] is False


def test_volunteer_without_email_gets_no_made_up_one():
    with patch("backend.main.save_volunteer", return_value="v1") as save:
        client.post("/volunteer_webhook", headers=HEADERS, json={"volunteer_name": "Asha"})
    assert save.call_args.args[0]["email"] is None


def test_retried_volunteer_is_not_saved_over():
    with patch("backend.main.volunteer_exists", return_value=True), \
         patch("backend.main.save_volunteer") as save:
        response = client.post("/volunteer_webhook", headers=HEADERS,
                               json={"volunteer_name": "Asha", "submission_id": "row-2"})
    assert response.json()["message"] == "Already received"
    save.assert_not_called()


def test_ngo_form_saves_unverified_and_once():
    stored = {}

    def save(ngo):
        stored[ngo["id"]] = ngo
        return ngo["id"]

    with patch("backend.main.get_ngo", side_effect=stored.get), \
         patch("backend.routes.ngo.save_ngo", side_effect=save), \
         patch("backend.routes.ngo.get_coordinates", return_value=None):
        body = {"ngo_name": "Helpers", "verified": True, "submission_id": "row-3"}
        first = client.post("/ngo_webhook", json=body, headers=HEADERS).json()
        second = client.post("/ngo_webhook", json=body, headers=HEADERS).json()
    assert second == {"message": "Already received", "id": first["id"]}
    assert len(stored) == 1 and "verified" not in stored[first["id"]]


@pytest.mark.parametrize("answer, expected", [
    ("Yes", "yes"),
    ("No", "no"),
    ("Will be available in a few hours", "few_hours"),
    ("", "yes"),
])
def test_form_availability_answers(answer, expected):
    assert normalize_availability(answer) == expected


def test_one_category_fills_the_older_names():
    need = NeedInput(category="Animal Rescue / Local Hazard")
    assert need.help_needed == need.disaster_type == need.reported_category == "Animal Rescue / Local Hazard"


def test_ticked_boxes_and_free_text_count():
    ngo = NGOInput(focus_areas="Disaster Relief, Food Security", volunteer_count="about 25")
    assert ngo.focus_areas == ["Disaster Relief", "Food Security"]
    assert ngo.volunteer_count == 25
