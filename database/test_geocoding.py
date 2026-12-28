from unittest.mock import patch

from database import geocoding


def test_address_lookup_stays_in_india(monkeypatch):
    monkeypatch.delenv("GOOGLE_MAPS_KEY", raising=False)
    with patch.object(geocoding.requests, "get") as get, patch.object(geocoding.time, "sleep"):
        get.return_value.json.return_value = [{"lat": "25.9", "lon": "79.4"}]
        assert geocoding.get_coordinates("Orai") == {"lat": 25.9, "lng": 79.4}
    assert get.call_args.kwargs["params"]["countrycodes"] == "in"
