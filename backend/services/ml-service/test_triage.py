#!/usr/bin/env python
"""Test /triage endpoint."""
import requests
import json
import time

time.sleep(1)

data = {
    "text": "Patient has fever and cough",
    "vitals": {
        "temperature": 38.5,
        "hr": 90,
        "sbp": 120,
        "dbp": 80,
        "rr": 18,
        "o2": 98
    },
    "age": 30,
    "gender": "male"
}

try:
    response = requests.post("http://localhost:8000/triage", json=data, timeout=10)
    print(f"Status: {response.status_code}")
    print(f"Raw Response: {response.text}")
    if response.status_code == 200:
        result = response.json()
        print(f"ESI Level: {result.get('resolved', {}).get('final_class')}")
        print(f"Full Response: {json.dumps(result, indent=2)}")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
