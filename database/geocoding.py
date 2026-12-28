import os
import time
import requests
import googlemaps
from dotenv import load_dotenv

load_dotenv('config/.env')

def get_coordinates(address: str) -> dict:
    """
    Attempts to geocode an address using Google Maps.
    Automatically falls back to OpenStreetMap if Google fails or is missing a key.
    """
    api_key = os.getenv("GOOGLE_MAPS_KEY")
    # try google maps
    if api_key:
        for attempt in range(2):
            try:
                client = googlemaps.Client(key=api_key)
                result = client.geocode(address, components={"country": "IN"})
                
                if result:
                    loc = result[0]["geometry"]["location"]
                    # print("Geocoded via Google Maps")
                    return {"lat": loc["lat"], "lng": loc["lng"]}
                else:
                    print(f"Google Maps found no results for that address. Trying OSM...")
                    break
                    
            except Exception as e:
                print(f"Google Maps API failed ({type(e).__name__}).")
                if attempt == 1:
                    print("Falling back to OSM...")
                    break
    else:
         print("GOOGLE_MAPS_KEY is missing. Defaulting to OpenStreetMap...")


    # fallback to openstreetmap
    try:
        url = "https://nominatim.openstreetmap.org/search"
        params = {
            "q": address,
            "format": "json",
            "limit": 1,
            # SETU works in India; without this "Orai" is found in Spain
            "countrycodes": "in",
        }
        headers = {
            "User-Agent": "Setu" 
        }

        time.sleep(1)
        response = requests.get(url, params=params, headers=headers, timeout=10)
        response.raise_for_status() # Catches HTTP errors
        data = response.json()

        if data:
            # print("Geocoded via OpenStreetMap")
            return {
                "lat": float(data[0]["lat"]), 
                "lng": float(data[0]["lon"])
            }
        else:
            print(f"📍 OSM also found no results for that address")
            
    except Exception as e:
        print(f"🚨 OSM Geocoder Error: {type(e).__name__}")


    # If both APIs fail, return None so the database knows it's a bad address
    return None


# --- TEST BLOCK ---
if __name__ == "__main__":
    print("Testing Hybrid Geocoder...\n")
    
    # Test 1: A good address
    address_1 = "PSIT,Kanpur"
    print(f"Searching: {address_1}")
    print(f"Result: {get_coordinates(address_1)}\n")
    
    # Test 2: A terrible address to test the safety net
    address_2 = "asdfghjklqwertyuiop"
    print(f"Searching: {address_2}")
    print(f"Result: {get_coordinates(address_2)}")


def get_place_name(lat: float, lng: float) -> str | None:
    """A readable name for a GPS point, from OpenStreetMap. None if unknown."""
    try:
        response = requests.get(
            "https://nominatim.openstreetmap.org/reverse",
            params={"lat": lat, "lon": lng, "format": "json", "zoom": 18},
            headers={"User-Agent": "Setu"},
            timeout=10,
        )
        response.raise_for_status()
        return response.json().get("display_name")
    except (requests.RequestException, ValueError):
        return None
