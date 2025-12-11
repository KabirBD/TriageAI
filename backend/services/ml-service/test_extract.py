#!/usr/bin/env python
"""Test /extract endpoint."""
import requests
import json
import time

time.sleep(1)

data = {
    "text": "Patient has fever and cough"
}

try:
    response = requests.post("http://localhost:8000/extract", json=data, timeout=5)
    print(f"Status: {response.status_code}")
    print(f"Response: {json.dumps(response.json(), indent=2)}")
except Exception as e:
    print(f"Error: {e}")
    import traceback
    traceback.print_exc()
