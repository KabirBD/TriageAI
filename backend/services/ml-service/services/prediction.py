"""Prediction resolution and clinical override logic."""
import numpy as np
from typing import Dict, List, Any, Optional, Tuple, Set
from config import Settings

settings = Settings()


# ============ AGE BINNING ============
def apply_age_binning(age: Optional[float]) -> float:
    """
    Convert raw age to binned age to reduce over-reliance on exact age.
    Uses clinically meaningful categories that reduce model's age bias.
    """
    if age is None:
        return 40.0  # Default to middle-age if unknown
    
    # Pediatric bins
    if age < 1:
        return 0.5  # Infant
    elif age < 3:
        return 2.0  # Toddler
    elif age < 12:
        return 8.0  # Child
    elif age < 18:
        return 15.0  # Adolescent
    # Adult bins
    elif age < 30:
        return 25.0  # Young adult
    elif age < 45:
        return 37.0  # Adult
    elif age < 60:
        return 52.0  # Middle age
    elif age < 75:
        return 67.0  # Senior
    else:
        return 80.0  # Elderly (cap at 80 to prevent extreme predictions)


def select_model_for_vitals(
    vitals_input: Optional[Dict],
    artifacts: Dict[str, Any]
) -> Tuple[Any, List[str], Any, str]:
    """
    Select appropriate model based on available vitals.
    Returns (model, feature_columns, imputer, model_name).
    
    Model Selection Logic:
    - Full model: Requires at least 3 core vitals (HR, SBP, DBP, RR, O2)
    - Symptoms model: Used when less than 3 core vitals available
    """
    # Count available core vitals (not temperature, as it's less critical for model selection)
    vital_count = 0
    if vitals_input:
        vital_keys = settings.VITAL_KEYS_FOR_MODEL_SELECTION  # {'hr', 'sbp', 'dbp', 'rr', 'o2'}
        for k in vital_keys:
            val = vitals_input.get(k)
            if val is not None and val != 0:  # Exclude zero/missing values
                vital_count += 1
    
    # Require at least 3 vitals to use full model (more robust predictions)
    min_vitals_for_full_model = 3
    use_full_model = vital_count >= min_vitals_for_full_model and artifacts.get('mode') == 'two_model'
    
    if use_full_model:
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
    text: str,
    model_confidence: float = 1.0,
    age: Optional[float] = None,
    original_severities: Optional[Dict[str, float]] = None
) -> Tuple[int, Optional[str]]:
    """
    Apply clinical override rules for safety-critical conditions.
    Uses ORIGINAL SEVERITY values (not binary) for accurate clinical decisions.
    Also corrects age-driven over-predictions when symptoms don't justify high ESI.
    
    Args:
        pred_esi: Model's predicted ESI level
        features: Extracted features (may be binary for model input)
        active_symptoms: Set of detected symptoms
        text: Original patient text
        model_confidence: Model's confidence score
        age: Patient age
        original_severities: Original severity values (0.3=mild, 0.6=moderate, 0.9=severe)
                           Used for clinical override decisions instead of binary values.
    
    Returns (possibly modified ESI, override reason if applied).
    """
    text_lower = text.lower()
    
    # Use original severities if provided, otherwise fall back to features
    severities = original_severities if original_severities else features
    
    # ============ SEVERITY-BASED ESCALATION ============
    # High severity (0.9) symptoms warrant higher acuity
    severe_symptoms = []
    moderate_symptoms = []
    
    for symptom in active_symptoms:
        sev = severities.get(symptom, features.get(symptom, 0))
        if sev >= 0.8:  # Severe (0.9)
            severe_symptoms.append(symptom)
        elif sev >= 0.5:  # Moderate (0.6)
            moderate_symptoms.append(symptom)
    
    # Rule: Severe symptoms should be ESI <= 2
    if severe_symptoms and pred_esi > 2:
        symptom_names = [s.replace('cc_', '') for s in severe_symptoms[:2]]
        return 2, f"Severity escalation: Severe {', '.join(symptom_names)} detected"
    
    # Check for critical symptoms that require ESI <= 2
    critical_symptoms = settings.CRITICAL_SYMPTOMS_MIN_ESI2
    
    for symptom in active_symptoms:
        if symptom in critical_symptoms and pred_esi > 2:
            return 2, f"Clinical override: {symptom} requires ESI <= 2"
    
    # Check critical text patterns
    for pattern, mapped_symptom in settings.CRITICAL_TEXT_PATTERNS.items():
        if pattern in text_lower and pred_esi > 2:
            return 2, f"Clinical override: '{pattern}' detected, requires ESI <= 2"
    
    # ============ VITAL SIGN OVERRIDE RULES ============
    # Critical vital sign thresholds that always warrant ESI 2 (or higher acuity)
    # These are applied BEFORE any other adjustments to ensure patient safety
    
    hr = features.get('triage_vital_hr')
    sbp = features.get('triage_vital_sbp')
    dbp = features.get('triage_vital_dbp')
    rr = features.get('triage_vital_rr')
    o2 = features.get('triage_vital_o2')
    temp = features.get('triage_vital_temp')
    
    # Critical vital signs - apply override if ANY critical threshold is breached
    # Note: These override to ESI 2 minimum, but don't downgrade ESI 1 predictions
    
    # HEART RATE
    if hr is not None and hr > 0:
        if hr > 150:  # Severe tachycardia
            if pred_esi > 2:
                return 2, f"vital_override: Severe tachycardia (HR={hr} >150)"
        if hr < 40:  # Severe bradycardia
            if pred_esi > 2:
                return 2, f"vital_override: Severe bradycardia (HR={hr} <40)"
    
    # BLOOD PRESSURE
    if sbp is not None and sbp > 0:
        if sbp < 80:  # Hypotension/shock
            if pred_esi > 2:
                return 2, f"vital_override: Severe hypotension (SBP={sbp} <80)"
        if sbp > 200:  # Hypertensive emergency
            if pred_esi > 2:
                return 2, f"vital_override: Hypertensive crisis (SBP={sbp} >200)"
    
    # OXYGEN SATURATION
    if o2 is not None and o2 > 0:
        if o2 < 88:  # Severe hypoxia
            if pred_esi > 2:
                return 2, f"vital_override: Severe hypoxia (O2={o2}% <88)"
    
    # RESPIRATORY RATE
    if rr is not None and rr > 0:
        if rr > 30:  # Tachypnea/respiratory distress
            if pred_esi > 2:
                return 2, f"vital_override: Severe tachypnea (RR={rr} >30)"
        if rr < 8:  # Bradypnea/respiratory depression
            if pred_esi > 2:
                return 2, f"vital_override: Respiratory depression (RR={rr} <8)"
    
    # TEMPERATURE
    if temp is not None and temp > 0:
        if temp > 40.5:  # Hyperpyrexia
            if pred_esi > 2:
                return 2, f"vital_override: Hyperpyrexia (Temp={temp}°C >40.5)"
    
    # ============ AGE-DRIVEN PREDICTION CORRECTIONS ============
    # These rules correct the model's over-reliance on age when symptoms don't justify high ESI
    
    # Count significant symptoms
    symptom_count = len(active_symptoms)
    
    # Calculate severity sum from ORIGINAL values (not binary)
    severity_sum = 0.0
    for symptom in active_symptoms:
        sev = severities.get(symptom, features.get(symptom, 0))
        severity_sum += float(sev) if isinstance(sev, (int, float)) else 0
    
    # Check for high-severity symptoms that should NOT be overridden down
    high_severity_symptoms = {'cc_chestpain', 'cc_seizure', 'cc_overdose', 'cc_suicidal',
                              'cc_severeheadache', 'cc_difficultybreathing', 'cc_allergicreaction'}
    has_high_severity = any(
        s in active_symptoms and severities.get(s, features.get(s, 0)) > 0.7 
        for s in high_severity_symptoms
    )
    
    # If high-severity symptoms present, trust the model's ESI 1-2
    if has_high_severity and pred_esi <= 2:
        return pred_esi, None
    
    # RULE: No symptoms = cannot be ESI 1 or 2
    if symptom_count == 0 and pred_esi <= 2:
        if age is not None and age < 1:
            # Infants with no symptoms still warrant monitoring
            return 3, "Age correction: No symptoms but infant age requires monitoring"
        else:
            return 5, "Age correction: No symptoms detected - ESI adjusted"
    
    # RULE: Only mild symptoms (severity < 0.5) shouldn't be ESI 1-2
    if symptom_count >= 1 and severity_sum / symptom_count < 0.4 and pred_esi <= 2:
        return 4, f"Severity correction: Only mild symptoms present (avg severity: {severity_sum/symptom_count:.2f})"
    
    # RULE: Low confidence + few symptoms = likely age-driven error
    if model_confidence < 0.35 and symptom_count <= 2 and severity_sum < 1.0 and pred_esi <= 2:
        return 3, f"Age correction: Low confidence ({model_confidence:.2f}) suggests age-driven prediction"
    
    return pred_esi, None
