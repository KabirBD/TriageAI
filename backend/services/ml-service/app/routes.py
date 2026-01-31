"""API routes."""
from fastapi import APIRouter, HTTPException
import time
from typing import Dict, Any

from models import ExtractRequest, TriageRequest, load_artifacts
from models.loader import ModelLoader
from config import Settings
from services import (
    rule_based_extract,
    call_gemini_extractor,
    merge_extractor_outputs,
    fallback_token_extractor,
    build_feature_row,
    compute_soft_flags,
    resolve_final_esi,
    apply_clinical_overrides,
    select_model_for_vitals
)
from services.features import convert_severity_to_binary

router = APIRouter()

# Initialize
settings = Settings()
model_loader = ModelLoader(settings)
artifacts = None
load_error = None

# Load artifacts on startup
try:
    artifacts = model_loader.load_all()
except Exception as e:
    load_error = str(e)
    print(f"[ERROR] Failed to load artifacts: {e}")

@router.get("/")
async def root() -> Dict[str, Any]:
    """Health check root endpoint."""
    return {
        "message": "Triage MVP API (Modular)",
        "status": "running",
        "models_loaded": artifacts is not None,
        "load_error": load_error,
        "version": "3.0.0"
    }

@router.get("/health")
async def health() -> Dict[str, Any]:
    """Health check endpoint."""
    return {
        "status": "healthy",
        "models_loaded": artifacts is not None
    }

@router.post("/extract")
async def extract_only(request: ExtractRequest) -> Dict[str, Any]:
    """
    Step 1: Extract symptoms/vitals from text WITHOUT ML prediction.
    User can review and edit before calling /triage.
    """
    text = request.text or ""
    
    if not text.strip():
        raise HTTPException(status_code=400, detail="Text is required")
    
    # 1) Rule-based extraction
    rule_out = rule_based_extract(text)
    
    # 2) LLM extraction
    llm_out = {}
    suggested_symptoms = []
    negations_detected = []
    
    if artifacts and settings.GEMINI_API_KEY:
        try:
            llm_result = call_gemini_extractor(text, artifacts.get('features_full', []))
            llm_out = llm_result or {}
            suggested_symptoms = llm_out.get('suggested_symptoms', [])
            negations_detected = llm_out.get('negations_detected', [])
        except Exception as e:
            print(f"[WARN] LLM extraction failed: {e}")
    
    # 3) Fallback heuristic if needed
    if not llm_out and not rule_out:
        try:
            fallback = fallback_token_extractor(text, artifacts.get('features_full', []))
            llm_out = {'symptoms': fallback.get('symptoms', {})}
        except Exception:
            llm_out = {'symptoms': {}}
    
    # 4) Merge
    extracted = merge_extractor_outputs(rule_out, llm_out)
    
    # Extract demographics from the merged output (handle different field names)
    age = extracted.get('triage_patient_age') or extracted.get('triage_age') or None
    
    # Handle gender (can be different formats)
    gender = extracted.get('triage_patient_gender') or None
    if not gender:
        if extracted.get('triage_gender_male'):
            gender = 'male'
        elif extracted.get('triage_gender_female'):
            gender = 'female'
    
    # Normalize age/gender in extracted features for frontend
    if age:
        extracted['triage_patient_age'] = age
    if gender:
        extracted['triage_patient_gender'] = gender
    
    # Calculate extraction confidence based on how many features were extracted
    feature_count = sum(1 for k, v in extracted.items() if v and (isinstance(v, (int, float)) and v > 0.3))
    confidence = min(0.95, 0.4 + (feature_count * 0.1))
    
    return {
        "input_text": text,
        "extracted_features": extracted,
        "suggested_symptoms": suggested_symptoms,
        "negations_detected": negations_detected,
        "demographics": {"age": age, "gender": gender},
        "extraction_confidence": confidence,
        "debug": {
            "rule_based_output": rule_out,
            "llm_output_raw": llm_out,
            "merged_features": extracted
        },
        "message": "Extraction complete. Review and edit, then call /triage."
    }

@router.post("/triage")
async def triage(request: TriageRequest) -> Dict[str, Any]:
    """
    Step 2: Full triage with ML prediction and clinical overrides.
    """
    try:
        if load_error or artifacts is None:
            raise HTTPException(status_code=500, detail=f"Model load error: {load_error}")
        
        text = request.text or ""
        vitals = request.vitals.model_dump() if request.vitals else {}
        age = request.age
        gender = request.gender
        use_structured = bool(request.use_structured_vitals)
        
        # Log incoming request for debugging
        print(f"[TRIAGE REQUEST] Text: {text[:100]}...")
        print(f"[TRIAGE REQUEST] Age: {age}, Gender: {gender}")
        print(f"[TRIAGE REQUEST] Vitals: {vitals}")
        print(f"[TRIAGE REQUEST] Use structured vitals: {use_structured}")
        
        # Get patient profile data
        medical_history = request.medical_history or []
        medications = request.medications or []
        allergies = request.allergies or []
        
        # Enhance clinical text with medical history if not already included
        enhanced_text = text
        if medical_history and "medical history" not in text.lower():
            enhanced_text += f". Medical history: {', '.join(medical_history)}"
        if medications and "medication" not in text.lower():
            enhanced_text += f". Current medications: {', '.join(medications)}"
        if allergies and "allerg" not in text.lower():
            enhanced_text += f". Known allergies: {', '.join(allergies)}"
        
        print(f"[INFO] Patient context - History: {len(medical_history)}, Meds: {len(medications)}, Allergies: {len(allergies)}")
        
        # 1) Rule-based extraction (use enhanced text)
        start = time.time()
        rule_out = rule_based_extract(enhanced_text)
        print(f"[TIMING] Rule extraction: {time.time() - start:.2f}s")
        
        # Map known medical conditions to model features
        condition_mapping = {
            'asthma': 'asthma',
            'anemia': 'anemia',
            'anxiety': 'anxietydisorders',
            'epilepsy': 'epilepsycnv',
            'seizure': 'epilepsycnv',
            'cardiac arrest': 'cardiaarrst',
            'heart attack': 'cardiaarrst',
            'aneurysm': 'aneurysm',
            'migraine': 'headachemig',
            'headache': 'headachemig',
        }
        
        for condition in medical_history:
            condition_lower = condition.lower()
            for keyword, feature in condition_mapping.items():
                if keyword in condition_lower:
                    rule_out[feature] = 1.0
                    print(f"[INFO] Mapped condition '{condition}' to feature '{feature}'")
        
        # 2) LLM extraction (use enhanced text with medical context)
        llm_out = {}
        if artifacts:
            try:
                allowed_keys = model_loader.get_canonical_symptoms() or artifacts['features_full']
                llm_start = time.time()
                llm_out = call_gemini_extractor(enhanced_text, allowed_keys)
                print(f"[TIMING] LLM extraction: {time.time() - llm_start:.2f}s")
            except Exception as e:
                print(f"[WARN] LLM extraction failed: {e}")
                llm_out = {}
        
        # 3) Fallback heuristic
        if not llm_out:
            try:
                fallback = fallback_token_extractor(text, artifacts['features_full'])
                llm_out = fallback
            except Exception:
                llm_out = {}
        
        # 4) Merge
        extracted = merge_extractor_outputs(rule_out, llm_out)
        
        print(f"[DEBUG] Merged extracted features: {list(extracted.keys())}")
        print(f"[DEBUG] Vitals in extracted: hr={extracted.get('triage_vital_hr')}, sbp={extracted.get('triage_vital_sbp')}, temp={extracted.get('triage_vital_temp')}")
        
        # 5) Override with structured vitals
        if use_structured and vitals:
            mapping = {
                "temperature": "triage_vital_temp",
                "hr": "triage_vital_hr",
                "sbp": "triage_vital_sbp",
                "dbp": "triage_vital_dbp",
                "rr": "triage_vital_rr",
                "o2": "triage_vital_o2"
            }
            for k, col in mapping.items():
                val = vitals.get(k)
                if val is not None:
                    try:
                        extracted[col] = float(val)
                        extracted[col + "_conf"] = max(extracted.get(col + "_conf", 0.0), 0.95)
                        print(f"[DEBUG] Set structured vital {col} = {val}")
                    except Exception:
                        continue
        
        print(f"[DEBUG] After structured vitals override: hr={extracted.get('triage_vital_hr')}, sbp={extracted.get('triage_vital_sbp')}, temp={extracted.get('triage_vital_temp')}")
        
        # 5.5) Extract original severity values before binary conversion
        # These will be used for clinical overrides (model gets binary values)
        _, original_severities = convert_severity_to_binary(extracted)
        print(f"[DEBUG] Original severities: {original_severities}")
        
        # 6) Soft flags
        soft_flags = compute_soft_flags(extracted)
        
        # 7) Model selection - check if meaningful vitals provided
        selected_model, selected_features, selected_imputer, model_name = select_model_for_vitals(vitals, artifacts)
        print(f"[INFO] Selected model: {model_name} ({len(selected_features)} features)")
        
        # 8) Build feature row for model input
        # IMPORTANT: This converts symptom severity to binary (0/1) for model
        # Model was trained with binary symptoms, not severity scores
        try:
            row = build_feature_row(
                extracted,
                selected_features,
                vitals,
                age=age,
                gender=gender,
                imputer=selected_imputer
            )
            print(f"[DEBUG] Feature row shape: {row.shape}")
        except Exception as e:
            import traceback
            print(f"[ERROR] Feature building failed: {e}")
            print(traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"Feature building failed: {e}")
        
        # 9) Identify active symptoms for clinical override checks
        active_symptoms = set()
        # Check extracted features (binary converted values)
        for feat in extracted.keys():
            if feat.startswith('cc_') and extracted.get(feat, 0) > 0.5:
                active_symptoms.add(feat)
        # Check final feature row
        for col in selected_features:
            if col.startswith('cc_'):
                val = row.iloc[0].get(col, 0)
                if val > 0.5:
                    active_symptoms.add(col)
        
        print(f"[DEBUG] Active symptoms: {active_symptoms}")
        
        # 10) Model inference - predict ESI level
        try:
            probs = selected_model.predict_proba(row)
            rf_pred = int(selected_model.predict(row)[0])
            print(f"[INFO] Model prediction: ESI {rf_pred}")
        except Exception as e:
            print(f"[ERROR] Model prediction failed: {e}")
            import traceback
            print(traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"Model prediction failed: {e}")
        
        # 11) Resolve final ESI from model probabilities
        try:
            resolved = resolve_final_esi(probs, selected_model, soft_flags, row)
            print(f"[INFO] Resolved ESI: {resolved['final_class']} (confidence: {resolved.get('model_confidence', 0):.2f})")
        except Exception as e:
            import sys
            print(f"[ERROR] ESI resolution failed: {e}", file=sys.stderr, flush=True)
            tb = traceback.format_exc()
            safe_tb = tb.encode('ascii', 'replace').decode('ascii')
            print(safe_tb, file=sys.stderr, flush=True)
            raise HTTPException(status_code=500, detail=f"ESI resolution failed: {e}")
        
        # 12) Apply clinical safety overrides
        try:
            original_esi = resolved['final_class']
            model_confidence = resolved.get('model_confidence', 1.0)
            
            # Log vital signs status for debugging
            vitals_present = {
                'hr': extracted.get('triage_vital_hr'),
                'sbp': extracted.get('triage_vital_sbp'),
                'dbp': extracted.get('triage_vital_dbp'),
                'temp': extracted.get('triage_vital_temp'),
                'rr': extracted.get('triage_vital_rr'),
                'o2': extracted.get('triage_vital_o2'),
            }
            print(f"[DEBUG] Vitals present: {vitals_present}")
            
            final_esi, override_reason = apply_clinical_overrides(
                original_esi, 
                extracted, 
                active_symptoms, 
                text,
                model_confidence=model_confidence,
                age=age,
                original_severities=original_severities  # Pass original severity values
            )
            if override_reason:
                print(f"[CLINICAL OVERRIDE] {original_esi} -> {final_esi}: {override_reason}")
            else:
                print(f"[INFO] No clinical override needed")
        except Exception as e:
            import sys
            print(f"[ERROR] Clinical override check failed: {e}", file=sys.stderr, flush=True)
            tb = traceback.format_exc()
            safe_tb = tb.encode('ascii', 'replace').decode('ascii')
            print(safe_tb, file=sys.stderr, flush=True)
            raise HTTPException(status_code=500, detail=f"Clinical override failed: {e}")
        
        # Update resolved ESI with override if applicable
        if override_reason:
            resolved['final_class'] = final_esi
            resolved['clinical_override'] = True
            resolved['override_reason'] = override_reason
            resolved['original_prediction'] = original_esi
        else:
            resolved['clinical_override'] = False
        
        # Build unified response structure (compatible with frontend and triage.py format)
        return {
            "input_text": text,
            "parsed_features": extracted,
            "vitals_used": vitals,
            
            # Debug info for troubleshooting
            "debug": {
                "rule_based_output": rule_out,
                "llm_output_raw": llm_out,
                "merged_features": extracted,
                "feature_row": row.to_dict('records')[0],
                "prediction_probabilities": {
                    str(c): float(p) for c, p in zip(list(selected_model.classes_), list(probs[0]))
                },
                "soft_flags": soft_flags,
                "model_used": model_name,
                "active_symptoms": list(active_symptoms),
            },
            
            # Exact model input (feature row after preprocessing)
            "model_input": row.to_dict('records')[0],
            
            # Model output with resolved ESI and clinical overrides
            "model_output": resolved,
            
            # Legacy support for backward compatibility
            "model": {
                "rf_prediction": rf_pred,
                "rf_probabilities": {
                    str(c): float(p) for c, p in zip(list(selected_model.classes_), list(probs[0]))
                },
                "model_used": model_name
            },
            "soft_flags": soft_flags,
            "resolved": resolved,
            
            "demographics": {
                "age": age,
                "gender": gender,
                "used_structured_vitals": use_structured
            },
            "patient_profile": {
                "medical_history": medical_history,
                "medications": medications,
                "allergies": allergies,
                "profile_used": len(medical_history) > 0 or len(medications) > 0 or len(allergies) > 0
            }
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        import sys
        error_msg = f"[ERROR] Triage endpoint exception: {e}"
        print(error_msg, file=sys.stdout, flush=True)
        tb = traceback.format_exc()
        # Print traceback without unicode characters
        safe_tb = tb.encode('ascii', 'replace').decode('ascii')
        print(safe_tb, file=sys.stdout, flush=True)
        raise HTTPException(status_code=500, detail=f"Triage processing error: {str(e)}")
