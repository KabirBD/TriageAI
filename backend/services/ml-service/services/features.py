"""Feature building and soft flag computation."""
import pandas as pd
import numpy as np
from typing import Dict, List, Any, Optional, Set
from config import Settings

settings = Settings()


def build_feature_row(
    merged_features: Dict[str, Any],
    feature_cols: List[str],
    vitals_input: Optional[Dict] = None,
    age: Optional[float] = None,
    gender: Optional[str] = None,
    imputer: Any = None
) -> pd.DataFrame:
    """
    Build a feature row DataFrame for model inference.
    Aligns extracted features with expected model columns.
    """
    # Initialize with zeros
    row = {col: 0.0 for col in feature_cols}
    
    # Map merged features to model columns
    for feature, value in merged_features.items():
        if feature in row:
            row[feature] = float(value) if isinstance(value, (int, float)) else 0.0
        # Handle common mappings
        if feature == 'triage_age' and 'age' in row:
            row['age'] = float(value)
        if feature == 'triage_gender_male' and 'gender_Male' in row:
            row['gender_Male'] = float(value)

    # Add vitals from structured input
    if vitals_input:
        vital_mapping = {
            'hr': 'triage_vital_hr',
            'sbp': 'triage_vital_sbp',
            'dbp': 'triage_vital_dbp',
            'rr': 'triage_vital_rr',
            'temp': 'triage_vital_temp',
            'o2': 'triage_vital_o2',
        }
        for key, col in vital_mapping.items():
            if key in vitals_input and vitals_input[key] is not None:
                if col in row:
                    row[col] = float(vitals_input[key])

    # Override with explicit age/gender if provided
    if age is not None and 'age' in row:
        row['age'] = float(age)
    if gender is not None:
        if gender.lower() == 'male' and 'gender_Male' in row:
            row['gender_Male'] = 1.0

    # Create DataFrame
    df = pd.DataFrame([row])
    
    # Ensure column order matches expected
    df = df[feature_cols]
    
    # Apply imputation for missing values if imputer provided
    if imputer is not None:
        try:
            df = pd.DataFrame(imputer.transform(df), columns=feature_cols)
        except Exception as e:
            print(f"[Features] Imputation warning: {e}")

    return df


def compute_soft_flags(features: Dict[str, Any]) -> Dict[str, float]:
    """
    Compute clinical soft flags based on extracted features.
    Returns scores for different clinical concern areas.
    """
    flags = {
        'cardiac': 0.0,
        'respiratory': 0.0,
        'neurologic': 0.0,
        'infection': 0.0,
    }

    # Get feature values with defaults
    def get_val(key: str) -> float:
        val = features.get(key, 0)
        return float(val) if isinstance(val, (int, float)) else 0.0

    # Cardiac flags
    cardiac_weights = settings.SOFT_FLAG_WEIGHTS.get('cardiac', {})
    cardiac_sum = 0.0
    cardiac_weight_total = 0.0
    for feature, weight in cardiac_weights.items():
        val = get_val(feature)
        cardiac_sum += val * weight
        if val > 0:
            cardiac_weight_total += weight
    if cardiac_weight_total > 0:
        flags['cardiac'] = min(cardiac_sum / cardiac_weight_total, 1.0)

    # Respiratory flags
    resp_weights = settings.SOFT_FLAG_WEIGHTS.get('respiratory', {})
    resp_sum = 0.0
    resp_weight_total = 0.0
    for feature, weight in resp_weights.items():
        val = get_val(feature)
        resp_sum += val * weight
        if val > 0:
            resp_weight_total += weight
    if resp_weight_total > 0:
        flags['respiratory'] = min(resp_sum / resp_weight_total, 1.0)
    
    # Check O2 saturation
    o2 = get_val('triage_vital_o2')
    if o2 > 0 and o2 < 92:
        flags['respiratory'] = max(flags['respiratory'], 0.8)

    # Neurologic flags
    neuro_weights = settings.SOFT_FLAG_WEIGHTS.get('neurologic', {})
    neuro_sum = 0.0
    neuro_weight_total = 0.0
    for feature, weight in neuro_weights.items():
        val = get_val(feature)
        neuro_sum += val * weight
        if val > 0:
            neuro_weight_total += weight
    if neuro_weight_total > 0:
        flags['neurologic'] = min(neuro_sum / neuro_weight_total, 1.0)

    # Infection flags
    infection_weights = settings.SOFT_FLAG_WEIGHTS.get('infection', {})
    infection_sum = 0.0
    infection_weight_total = 0.0
    for feature, weight in infection_weights.items():
        val = get_val(feature)
        infection_sum += val * weight
        if val > 0:
            infection_weight_total += weight
    if infection_weight_total > 0:
        flags['infection'] = min(infection_sum / infection_weight_total, 1.0)
    
    # Check temperature
    temp = get_val('triage_vital_temp')
    if temp > 38.5:  # High fever
        flags['infection'] = max(flags['infection'], 0.7)

    return flags
