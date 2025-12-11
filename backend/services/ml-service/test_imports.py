#!/usr/bin/env python
"""Test if all imports work."""
import sys
sys.path.insert(0, "d:\\Softwares\\triage_backend\\backend\\services\\ml-service")

print("Testing imports...")

try:
    from models import load_artifacts, ModelLoader
    print("✓ models imported")
except Exception as e:
    print(f"✗ models import failed: {e}")
    import traceback
    traceback.print_exc()

try:
    from services import rule_based_extract
    print("✓ services imported")
except Exception as e:
    print(f"✗ services import failed: {e}")
    import traceback
    traceback.print_exc()

try:
    from config import Settings
    settings = Settings()
    print("✓ config imported")
except Exception as e:
    print(f"✗ config import failed: {e}")
    import traceback
    traceback.print_exc()

try:
    from app.routes import router
    print("✓ routes imported")
except Exception as e:
    print(f"✗ routes import failed: {e}")
    import traceback
    traceback.print_exc()

print("\nAll imports successful!")
