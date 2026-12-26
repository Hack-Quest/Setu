"""/health must say when the database is not usable."""
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_ok_when_the_database_answers():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_503_when_the_database_is_down(monkeypatch, capsys):
    broken = MagicMock(side_effect=RuntimeError("could not connect to secret-host"))
    monkeypatch.setattr("database.postgres_client.get_pool", broken)

    response = client.get("/health")

    assert response.status_code == 503
    assert response.json() == {"status": "error", "database": "unavailable"}
    assert "secret-host" not in response.text + capsys.readouterr().out
