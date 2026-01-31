"""Configuration settings for Triage MVP API."""
import os
from typing import Dict, Set

class Settings:
    """Centralized configuration management."""
    
    # Server configuration
    PORT: int = int(os.getenv("PORT", 8000))
    HOST: str = os.getenv("HOST", "0.0.0.0")  # Allow LAN access
    
    # Model paths
    MODEL_DIR: str = os.getenv("MODEL_DIR", "models")
    
    # Two-model architecture paths
    RF_MODEL_FULL_PATH: str = os.path.join(MODEL_DIR, "rf_esi_model_full.joblib")
    RF_MODEL_SYMPTOMS_PATH: str = os.path.join(MODEL_DIR, "rf_esi_model_symptoms.joblib")
    FEATURE_COLS_FULL_PATH: str = os.path.join(MODEL_DIR, "feature_columns_full.joblib")
    FEATURE_COLS_SYMPTOMS_PATH: str = os.path.join(MODEL_DIR, "feature_columns_symptoms.joblib")
    IMPUTER_FULL_PATH: str = os.path.join(MODEL_DIR, "median_imputer_full.joblib")
    IMPUTER_SYMPTOMS_PATH: str = os.path.join(MODEL_DIR, "median_imputer_symptoms.joblib")
    
    # Backward compatibility paths
    RF_MODEL_PATH: str = os.path.join(MODEL_DIR, "rf_esi_model.joblib")
    DT_MODEL_PATH: str = os.path.join(MODEL_DIR, "dt_esi_model.joblib")
    FEATURE_COLS_PATH: str = os.path.join(MODEL_DIR, "feature_columns.joblib")
    IMPUTER_PATH: str = os.path.join(MODEL_DIR, "median_imputer.joblib")
    
    FORCED_COLUMNS_PATH: str = "forcedcolumns.txt"
    
    # ML thresholds
    MODEL_CONFIDENCE_THRESHOLD: float = float(os.getenv("MODEL_CONFIDENCE_THRESHOLD", 0.70))
    SOFT_FLAG_ESCALATION_THRESHOLD: float = float(os.getenv("SOFT_FLAG_ESCALATION_THRESHOLD", 0.85))
    
    # Gemini API
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    
    # Vital keys for model selection (exclude temperature)
    VITAL_KEYS_FOR_MODEL_SELECTION: Set[str] = {'hr', 'sbp', 'dbp', 'rr', 'o2'}
    
    # Critical symptoms requiring ESI <= 2
    CRITICAL_SYMPTOMS_MIN_ESI2: Set[str] = {
        'cc_unresponsive', 'cc_cardiacarrest', 'cc_strokealert', 'cc_respiratorydistress',
        'cc_seizure-newonset', 'cc_seizure-priorhxof', 'cc_seizures', 'cc_alteredmentalstatus',
        'cc_lossofconsciousness', 'cc_fulltrauma', 'cardiaarrst'
    }
    
    # ESI level mappings
    ESI_TO_URGENCY: Dict[int, str] = {
        1: "Critical", 2: "Critical", 3: "Urgent", 4: "Semi-urgent", 5: "Non-urgent"
    }
    
    # Soft flag weights
    SOFT_FLAG_WEIGHTS: Dict[str, Dict[str, float]] = {
        "cardiac": {"cc_chestpain": 0.6, "shortness_of_breath": 0.4, "palpitations": 0.2},
        "respiratory": {"shortness_of_breath": 0.6, "cc_cough": 0.3, "triage_vital_o2": 0.6},
        "neurologic": {"cc_unresponsive": 0.7, "cc_seizures": 0.6, "cc_confusion": 0.4},
        "infection": {"cc_fever": 0.6, "cc_chills": 0.3, "triage_vital_temp": 0.4}
    }
    
    # Critical text patterns
    CRITICAL_TEXT_PATTERNS: Dict[str, str] = {
        'unresponsive': 'cc_unresponsive',
        'cardiac arrest': 'cc_cardiacarrest',
        'stroke': 'cc_strokealert',
        'seizure': 'cc_seizures',
        'seizing': 'cc_seizures',
        'convulsion': 'cc_seizures',
        'altered mental': 'cc_alteredmentalstatus',
        'ams': 'cc_alteredmentalstatus',
        'confusion': 'cc_alteredmentalstatus',
        'loss of consciousness': 'cc_lossofconsciousness',
        'loc': 'cc_lossofconsciousness',
        'passed out': 'cc_lossofconsciousness',
        'syncope': 'cc_lossofconsciousness',
        'full trauma': 'cc_fulltrauma',
        'trauma': 'cc_fulltrauma',
        'respiratory distress': 'cc_respiratorydistress',
        'difficulty breathing': 'cc_respiratorydistress',
        'can\'t breathe': 'cc_respiratorydistress',
        'cannot breathe': 'cc_respiratorydistress',
        'meningitis': 'cc_alteredmentalstatus',
        'neck stiffness': 'cc_alteredmentalstatus',
    }
