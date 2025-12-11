"""Pydantic request/response schemas."""
from typing import Optional, List
from pydantic import BaseModel

class Vitals(BaseModel):
    """Vital signs input."""
    temperature: Optional[float] = None
    hr: Optional[float] = None
    sbp: Optional[float] = None
    dbp: Optional[float] = None
    rr: Optional[float] = None
    o2: Optional[float] = None

class ExtractRequest(BaseModel):
    """Request for extraction-only (Step 1)."""
    text: str
    age: Optional[int] = None
    gender: Optional[str] = None

class TriageRequest(BaseModel):
    """Request for full triage (Step 2)."""
    text: str
    vitals: Optional[Vitals] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    use_structured_vitals: Optional[bool] = False
    # Patient profile data for enhanced context
    medical_history: Optional[List[str]] = None  # e.g., ["Diabetes", "Hypertension"]
    medications: Optional[List[str]] = None       # e.g., ["Metformin 500mg", "Lisinopril"]
    allergies: Optional[List[str]] = None         # e.g., ["Penicillin", "Aspirin"]
