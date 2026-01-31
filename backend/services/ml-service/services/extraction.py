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


# Symptoms that warrant severity assessment (pain, fever, quantifiable symptoms)
SEVERITY_RELEVANT_SYMPTOMS = {
    'cc_chestpain', 'cc_abdominalpain', 'cc_headache', 'cc_backpain', 'cc_pain',
    'cc_neckpain', 'cc_shoulderpain', 'cc_kneepain', 'cc_hippain', 'cc_legpain',
    'cc_armpain', 'cc_handpain', 'cc_footpain', 'cc_jawpain', 'cc_earpain',
    'cc_eyepain', 'cc_facialpain', 'cc_flankpain', 'cc_groinpain', 'cc_pelvicpain',
    'cc_ribpain', 'cc_testiclepain', 'cc_toepain', 'cc_wristpain', 'cc_dentalpain',
    'cc_epigastricpain', 'cc_fingerpain', 'cc_elbowpain', 'cc_anklepain',
    'cc_fever', 'cc_feverimmunocompromised', 'cc_chills',
    'cc_shortnessofbreath', 'cc_breathingdifficulty', 'cc_dyspnea', 'cc_respiratorydistress',
    'cc_dizziness', 'cc_nausea', 'cc_emesis', 'cc_weakness', 'cc_fatigue',
    'cc_cough', 'cc_palpitations', 'cc_anxiety', 'cc_confusion', 'cc_bleeding',
    'cc_swelling', 'cc_edema', 'cc_rash', 'cc_numbness',
}


def call_gemini_extractor(text: str, canonical_symptoms: List[str]) -> Dict[str, Any]:
    """
    Call Gemini LLM for symptom extraction with medical context.
    Returns dict with extracted features, suggested symptoms, and negations.
    """
    if not settings.GEMINI_API_KEY:
        return {}

    try:
        model = genai.GenerativeModel('gemini-1.5-flash')
        
        # Medical system prompt for accurate extraction
        system_context = """You are a multilingual clinical NLP system specialized in Emergency Department triage. 
Your role is to extract structured medical information from patient descriptions for ESI (Emergency Severity Index) assessment.

IMPORTANT: You support multiple languages including English, Bengali/Bangla (বাংলা), and others.
- Understand medical terms in ANY language
- Extract symptoms and vitals regardless of input language
- Always output symptom names in ENGLISH using the standard codes provided
- Example: "মাথা ব্যথা" (Bangla for headache) → extract as "cc_headache"

Key clinical context:
- ESI Level 1: Immediate life-saving intervention required (cardiac arrest, respiratory failure)
- ESI Level 2: High-risk situation, confused/lethargic, severe pain/distress
- ESI Level 3: Stable but needs multiple resources (labs, imaging, IV)
- ESI Level 4: Stable, needs 1 resource
- ESI Level 5: Stable, needs 0 resources

CRITICAL: Severity Assessment Guidelines
The ML model uses BINARY (0/1) symptom encoding, but YOUR severity scores are used for clinical safety overrides:

- MILD (0.3): Minor discomfort, tolerable, doesn't significantly affect function
  Examples: "slight headache", "minor discomfort", "just a little sore", "mild pain"
  
- MODERATE (0.6): Noticeable symptoms, functional impact, needs medical evaluation
  Examples: "headache", "pain", "nausea", "chest pain" (without severe qualifiers)
  **DEFAULT to 0.6 when severity is unclear or unstated**
  **Use 0.6 for most common symptoms unless explicitly severe**
  
- SEVERE (0.9): Intense symptoms, significant distress, urgent attention required
  Examples: "worst pain of my life", "unbearable", "10/10", "can't breathe", "crushing chest pain", "excruciating"
  Keywords: worst, severe, unbearable, crushing, excruciating, extreme, 10/10, cannot move
  **ONLY use 0.9 for life-threatening or extremely intense symptoms with explicit qualifiers**

Your severity scores trigger clinical override rules:
- Severity >= 0.8 → Forces ESI = 2 (EMERGENT - immediate medical attention)
- Severity < 0.4 (avg) with low model confidence → May downgrade to ESI 4
- No symptoms → Cannot be ESI 1 or 2

**IMPORTANT**: Be conservative with 0.9 severity. Most symptoms should be 0.6 (moderate).
Only use 0.9 when the patient explicitly describes extreme intensity or life-threatening severity."""
        
        prompt = f"""{system_context}

Extract medical information from this patient description:

Patient says: "{text}"

Return a JSON object with:
1. "symptoms": object mapping symptom names to severity score:
   - 0.3 for mild symptoms
   - 0.6 for moderate symptoms (DEFAULT if unclear)
   - 0.9 for severe symptoms
2. "negations": list of symptoms explicitly denied ("no fever", "denies chest pain")
3. "vitals": object with vital signs if mentioned (hr, sbp, dbp, temp, rr, o2)
4. "age": patient's age if mentioned (number only)
5. "gender": patient's gender if mentioned ("male" or "female")
6. "red_flags": list of concerning findings that might indicate higher acuity

Only use symptom names from this validated list: {', '.join(canonical_symptoms[:80])}

Example responses:
Mild case: {{"symptoms": {{"cc_headache": 0.3, "cc_fatigue": 0.3}}, "negations": ["cc_fever"], "vitals": {{}}, "age": 32, "gender": "female", "red_flags": []}}
Severe case: {{"symptoms": {{"cc_chestpain": 0.9, "cc_shortnessofbreath": 0.9}}, "negations": [], "vitals": {{"hr": 120}}, "age": 65, "gender": "male", "red_flags": ["cardiac symptoms"]}}

Respond with ONLY the JSON object, no markdown formatting or other text."""

        response = model.generate_content(prompt)
        response_text = response.text.strip()
        
        # Clean up response - handle markdown code blocks
        if '```' in response_text:
            # Extract content between code blocks
            parts = response_text.split('```')
            if len(parts) >= 2:
                response_text = parts[1]
                if response_text.startswith('json'):
                    response_text = response_text[4:]
                response_text = response_text.strip()
        
        import json
        result = json.loads(response_text)
        
        return {
            'symptoms': result.get('symptoms', {}),
            'suggested_symptoms': [],
            'negations_detected': result.get('negations', []),
            'age': result.get('age'),
            'gender': result.get('gender'),
            'vitals': result.get('vitals', {}),
            'red_flags': result.get('red_flags', []),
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
    
    # Add age/gender from LLM if not already present
    if llm_output.get('age') and 'triage_age' not in merged:
        merged['triage_age'] = llm_output['age']
    if llm_output.get('gender') and 'triage_gender_male' not in merged and 'triage_gender_female' not in merged:
        if llm_output['gender'].lower() == 'male':
            merged['triage_gender_male'] = 1
        elif llm_output['gender'].lower() == 'female':
            merged['triage_gender_female'] = 1
    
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
