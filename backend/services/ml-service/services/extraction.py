"""Feature extraction services."""
import re
import os
from typing import Dict, List, Any, Optional
import google.generativeai as genai
from config import Settings

settings = Settings()

# Configure Gemini if key available
if settings.GEMINI_API_KEY:
    genai.configure(api_key=settings.GEMINI_API_KEY)


def rule_based_extract(text: str) -> Dict[str, Any]:
    """
    Rule-based extraction using regex patterns.
    Returns dict with extracted vitals and symptoms.
    """
    result = {}
    text_lower = text.lower()

    # Extract vitals using regex patterns
    # Heart Rate
    hr_patterns = [
        r'hr[:\s]*(\d+)', r'heart rate[:\s]*(\d+)', r'pulse[:\s]*(\d+)',
        r'(\d+)\s*bpm', r'hr\s*=\s*(\d+)'
    ]
    for pattern in hr_patterns:
        match = re.search(pattern, text_lower)
        if match:
            result['triage_vital_hr'] = float(match.group(1))
            result['triage_vital_hr_conf'] = 0.8
            break

    # Blood Pressure
    bp_pattern = r'(?:bp|blood pressure)[:\s]*(\d+)[/\\](\d+)'
    bp_match = re.search(bp_pattern, text_lower)
    if bp_match:
        result['triage_vital_sbp'] = int(bp_match.group(1))
        result['triage_vital_dbp'] = int(bp_match.group(2))
    else:
        # Try standalone BP pattern
        bp_pattern2 = r'(\d{2,3})[/\\](\d{2,3})'
        bp_match2 = re.search(bp_pattern2, text)
        if bp_match2:
            sbp, dbp = int(bp_match2.group(1)), int(bp_match2.group(2))
            if 60 <= sbp <= 250 and 30 <= dbp <= 150:
                result['triage_vital_sbp'] = sbp
                result['triage_vital_dbp'] = dbp

    # Temperature
    temp_patterns = [
        r'temp[:\s]*(\d+\.?\d*)\s*[°]?f', r'temperature[:\s]*(\d+\.?\d*)',
        r'(\d+\.?\d*)\s*°?f(?:ahrenheit)?', r'temp\s*=\s*(\d+\.?\d*)'
    ]
    for pattern in temp_patterns:
        match = re.search(pattern, text_lower)
        if match:
            temp_f = float(match.group(1))
            if temp_f > 50:  # Likely Fahrenheit
                result['triage_vital_temp'] = (temp_f - 32) * 5/9  # Convert to Celsius
            else:
                result['triage_vital_temp'] = temp_f
            result['triage_vital_temp_conf'] = 0.85
            break

    # Respiratory Rate
    rr_patterns = [r'rr[:\s]*(\d+)', r'resp(?:iratory)?\s*rate[:\s]*(\d+)']
    for pattern in rr_patterns:
        match = re.search(pattern, text_lower)
        if match:
            result['triage_vital_rr'] = float(match.group(1))
            break

    # Oxygen Saturation
    o2_patterns = [r'o2[:\s]*(\d+)', r'spo2[:\s]*(\d+)', r'sat[:\s]*(\d+)', r'(\d+)\s*%\s*(?:on|room)']
    for pattern in o2_patterns:
        match = re.search(pattern, text_lower)
        if match:
            result['triage_vital_o2'] = float(match.group(1))
            break

    # Age extraction
    age_patterns = [r'(\d+)\s*(?:year|yr|y/?o)\s*old', r'age[:\s]*(\d+)', r'(\d+)\s*(?:yo|y\.o\.)']
    for pattern in age_patterns:
        match = re.search(pattern, text_lower)
        if match:
            result['triage_age'] = int(match.group(1))
            break

    # Gender extraction
    if any(g in text_lower for g in ['male', ' m ', 'man', 'gentleman', 'boy']):
        result['triage_gender_male'] = 1
    elif any(g in text_lower for g in ['female', ' f ', 'woman', 'lady', 'girl']):
        result['triage_gender_female'] = 1

    # Common symptoms
    symptom_patterns = {
        'cc_chestpain': ['chest pain', 'chest discomfort', 'substernal'],
        'shortness_of_breath': ['shortness of breath', 'sob', 'dyspnea', 'difficulty breathing', 'breathless'],
        'cc_pain': ['pain', 'ache', 'hurts', 'sore'],
        'cc_fever': ['fever', 'febrile', 'chills'],
        'cc_headache': ['headache', 'head ache', 'migraine', 'cephalgia'],
        'cc_nausea': ['nausea', 'nauseous', 'queasy'],
        'cc_emesis': ['vomiting', 'vomited', 'emesis', 'threw up'],
        'cc_dizziness': ['dizzy', 'dizziness', 'lightheaded', 'vertigo'],
        'cc_weakness': ['weak', 'weakness', 'fatigue', 'tired'],
        'cc_abdominalpain': ['abdominal pain', 'belly pain', 'stomach pain', 'abd pain'],
        'cc_backpain': ['back pain', 'backache', 'lower back'],
        'cc_cough': ['cough', 'coughing'],
        'cc_sorethroat': ['sore throat', 'throat pain', 'pharyngitis'],
        'cc_seizures': ['seizure', 'seizing', 'convulsion'],
        'cc_alteredmentalstatus': ['altered mental status', 'ams', 'confused', 'confusion'],
        'cc_syncope': ['syncope', 'fainted', 'passed out', 'loss of consciousness'],
        'cc_palpitations': ['palpitations', 'heart racing', 'irregular heartbeat'],
    }

    for feature, patterns in symptom_patterns.items():
        for pattern in patterns:
            if pattern in text_lower:
                result[feature] = 0.75
                break

    return result


def call_gemini_extractor(text: str, canonical_symptoms: List[str]) -> Dict[str, Any]:
    """
    Call Gemini LLM for symptom extraction.
    Returns dict with extracted features, suggested symptoms, and negations.
    """
    if not settings.GEMINI_API_KEY:
        return {}

    try:
        model = genai.GenerativeModel('gemini-1.5-flash')
        
        prompt = f"""Extract medical symptoms and findings from this clinical text.
        
Text: "{text}"

Return a JSON object with:
1. "symptoms": object mapping symptom names to confidence (0.0-1.0)
2. "negations": list of symptoms that are explicitly denied/negative
3. "vitals": object with any vital signs mentioned

Only use symptom names from this list: {', '.join(canonical_symptoms[:50])}

Example response:
{{"symptoms": {{"cc_chestpain": 0.9, "shortness_of_breath": 0.7}}, "negations": ["cc_fever"], "vitals": {{"hr": 110}}}}

Respond with ONLY the JSON object, no other text."""

        response = model.generate_content(prompt)
        response_text = response.text.strip()
        
        # Clean up response
        if response_text.startswith('```'):
            response_text = response_text.split('```')[1]
            if response_text.startswith('json'):
                response_text = response_text[4:]
        
        import json
        result = json.loads(response_text)
        
        return {
            'symptoms': result.get('symptoms', {}),
            'suggested_symptoms': [],
            'negations_detected': result.get('negations', []),
        }
    except Exception as e:
        print(f"[Gemini] Extraction error: {e}")
        return {}


def merge_extractor_outputs(rule_based: Dict, llm_output: Dict) -> Dict[str, Any]:
    """
    Merge rule-based and LLM extraction outputs.
    Rule-based takes priority for vitals, LLM for symptoms.
    """
    merged = {}
    
    # Start with rule-based output
    merged.update(rule_based)
    
    # Add LLM symptoms (if not already present or if higher confidence)
    llm_symptoms = llm_output.get('symptoms', {})
    for symptom, confidence in llm_symptoms.items():
        if symptom not in merged or (isinstance(confidence, (int, float)) and confidence > merged.get(symptom, 0)):
            merged[symptom] = confidence
    
    # Add confidence markers for LLM-extracted vitals
    llm_vitals = llm_output.get('vitals', {})
    vital_mapping = {
        'hr': 'triage_vital_hr',
        'sbp': 'triage_vital_sbp',
        'dbp': 'triage_vital_dbp',
        'temp': 'triage_vital_temp',
        'rr': 'triage_vital_rr',
        'o2': 'triage_vital_o2',
    }
    for key, feature in vital_mapping.items():
        if key in llm_vitals and feature not in merged:
            merged[feature] = llm_vitals[key]
            merged[f'{feature}_conf'] = 0.9

    return merged


def fallback_token_extractor(text: str, canonical_symptoms: List[str]) -> Dict[str, Any]:
    """
    Fallback extraction using simple token matching.
    Used when both rule-based and LLM extraction fail.
    """
    text_lower = text.lower()
    symptoms = {}
    
    for symptom in canonical_symptoms:
        # Convert symptom name to searchable patterns
        symptom_lower = symptom.lower()
        # Remove prefix like 'cc_'
        clean_symptom = symptom_lower.replace('cc_', '').replace('_', ' ')
        
        if clean_symptom in text_lower:
            symptoms[symptom] = 0.5  # Lower confidence for token matching
    
    return {'symptoms': symptoms}
