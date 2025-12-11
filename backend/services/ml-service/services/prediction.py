"""Prediction resolution and clinical override logic."""
import numpy as np
from typing import Dict, List, Any, Optional, Tuple, Set
from config import Settings

settings = Settings()


def select_model_for_vitals(
    vitals_input: Optional[Dict],
    artifacts: Dict[str, Any]
) -> Tuple[Any, List[str], Any, str]:
    """
    Select appropriate model based on available vitals.
    Returns (model, feature_columns, imputer, model_name).
    """
    # Check if vitals are available
    has_vitals = False
    if vitals_input:
        vital_keys = settings.VITAL_KEYS_FOR_MODEL_SELECTION
        has_vitals = any(
            vitals_input.get(k) is not None 
            for k in vital_keys
        )

    if has_vitals and artifacts.get('mode') == 'two_model':
        # Use full model with vitals
        return (
            artifacts['rf_full'],
            artifacts['features_full'],
            artifacts['imputer_full'],
            'full'
        )
    else:
        # Use symptoms-only model
        return (
            artifacts['rf_symptoms'],
            artifacts['features_symptoms'],
            artifacts['imputer_symptoms'],
            'symptoms'
        )


def resolve_final_esi(
    probabilities: np.ndarray,
    model: Any,
    soft_flags: Dict[str, float],
    feature_row: Any
) -> Dict[str, Any]:
    """
    Resolve final ESI prediction from model probabilities.
    Considers soft flags and clinical context.
    """
    # Handle 2D probabilities array from predict_proba
    if len(probabilities.shape) == 2:
        probs_1d = probabilities[0]  # Get first sample
    else:
        probs_1d = probabilities
    
    # Get base prediction - use model classes to find the predicted class
    pred_idx = int(np.argmax(probs_1d))
    if hasattr(model, 'classes_'):
        pred_class = int(model.classes_[pred_idx])
    else:
        pred_class = pred_idx + 1  # Fallback to 1-indexed
    pred_prob = float(probs_1d[pred_idx])
    
    # Calculate model confidence
    sorted_probs = np.sort(probs_1d)[::-1]
    confidence = sorted_probs[0] - sorted_probs[1] if len(sorted_probs) > 1 else sorted_probs[0]
    
    final_class = pred_class
    reasons = []
    
    # Check if soft flags suggest escalation
    escalation_threshold = settings.SOFT_FLAG_ESCALATION_THRESHOLD
    max_flag = max(soft_flags.values()) if soft_flags else 0
    
    if max_flag >= escalation_threshold and final_class > 2:
        # Consider escalating due to soft flags
        flag_name = max(soft_flags, key=soft_flags.get)
        if confidence < settings.MODEL_CONFIDENCE_THRESHOLD:
            final_class = min(final_class, 2)
            reasons.append(f"Escalated due to high {flag_name} flag ({max_flag:.2f}) with low model confidence")
    
    # Add base prediction reason
    reasons.insert(0, f"Model prediction ESI {pred_class} (confidence: {confidence:.2f})")
    
    # Get feature impacts
    feature_impacts = []
    if hasattr(model, 'feature_importances_'):
        importances = model.feature_importances_
        if hasattr(feature_row, 'columns'):
            for i, col in enumerate(feature_row.columns):
                if i < len(importances):
                    val = float(feature_row.iloc[0, i])
                    if val != 0:
                        feature_impacts.append({
                            'feature': col,
                            'impact': float(importances[i] * val)
                        })
        feature_impacts.sort(key=lambda x: abs(x['impact']), reverse=True)
        feature_impacts = feature_impacts[:6]

    # Map to urgency
    urgency = settings.ESI_TO_URGENCY.get(final_class, "Unknown")

    return {
        'pred_class': pred_class,
        'pred_prob': pred_prob,
        'model_confidence': confidence,
        'soft_flags': soft_flags,
        'final_class': final_class,
        'final_urgency': urgency,
        'reasons': reasons,
        'feature_impacts': feature_impacts,
        'clinical_override': False,
    }


def apply_clinical_overrides(
    pred_esi: int,
    features: Dict[str, Any],
    active_symptoms: Set[str],
    text: str
) -> Tuple[int, Optional[str]]:
    """
    Apply clinical override rules for safety-critical conditions.
    Returns (possibly modified ESI, override reason if applied).
    """
    text_lower = text.lower()
    
    # Check for critical symptoms that require ESI <= 2
    critical_symptoms = settings.CRITICAL_SYMPTOMS_MIN_ESI2
    
    for symptom in active_symptoms:
        if symptom in critical_symptoms and pred_esi > 2:
            return 2, f"Clinical override: {symptom} requires ESI <= 2"
    
    # Check critical text patterns
    for pattern, mapped_symptom in settings.CRITICAL_TEXT_PATTERNS.items():
        if pattern in text_lower and pred_esi > 2:
            return 2, f"Clinical override: '{pattern}' detected, requires ESI <= 2"
    
    # Vital-based overrides
    hr = features.get('triage_vital_hr', 0)
    sbp = features.get('triage_vital_sbp', 0)
    o2 = features.get('triage_vital_o2', 100)
    temp = features.get('triage_vital_temp', 37)
    
    # Critical vital signs
    if hr > 150 and pred_esi > 2:
        return 2, f"Clinical override: Severe tachycardia (HR={hr})"
    if hr < 40 and pred_esi > 2:
        return 2, f"Clinical override: Severe bradycardia (HR={hr})"
    if sbp > 0 and sbp < 80 and pred_esi > 2:
        return 2, f"Clinical override: Hypotension (SBP={sbp})"
    if sbp > 200 and pred_esi > 2:
        return 2, f"Clinical override: Hypertensive crisis (SBP={sbp})"
    if o2 > 0 and o2 < 88 and pred_esi > 2:
        return 2, f"Clinical override: Severe hypoxia (O2={o2}%)"
    if temp > 40.5 and pred_esi > 2:
        return 2, f"Clinical override: Hyperpyrexia (Temp={temp}°C)"
    
    return pred_esi, None
