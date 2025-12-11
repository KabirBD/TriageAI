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
    return {
        "message": "Test response",
        "text": request.text
    }
    
    # 3) Fallback heuristic if needed
    if not llm_out and not rule_out:
        try:
            fallback = fallback_token_extractor(text, artifacts['features_full'])
            llm_out = {'symptoms': fallback}
        except Exception:
            llm_out = {'symptoms': {}}
    
    # 4) Merge
    extracted = merge_extractor_outputs(rule_out, llm_out)
    
    return {
        "input_text": text,
        "extracted_features": extracted,
        "suggested_symptoms": suggested_symptoms,
        "negations_detected": negations_detected,
        "demographics": {"age": age, "gender": gender},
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
                    except Exception:
                        continue
        
        # 6) Soft flags
        soft_flags = compute_soft_flags(extracted)
        
        # 7) Model selection
        selected_model, selected_features, selected_imputer, model_name = select_model_for_vitals(vitals, artifacts)
        print(f"[INFO] Model: {model_name} ({len(selected_features)} features)")
        
        # 8) Build feature row
        try:
            row = build_feature_row(
                extracted,
                selected_features,
                vitals,
                age=age,
                gender=gender,
                imputer=selected_imputer
            )
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Feature building failed: {e}")
        
        # 9) Identify active symptoms
        active_symptoms = set()
        for feat in extracted.keys():
            if feat.startswith('cc_') and extracted.get(feat, 0) > 0.5:
                active_symptoms.add(feat)
        for col in selected_features:
            if col.startswith('cc_') and row.iloc[0].get(col, 0) > 0.5:
                active_symptoms.add(col)
        
        # 10) Inference
        try:
            print(f"[DEBUG] Input row shape: {row.shape}, dtypes: {row.dtypes.unique()}")
            probs = selected_model.predict_proba(row)
            print(f"[DEBUG] Prediction probs shape: {probs.shape}")
            rf_pred = int(selected_model.predict(row)[0])
            print(f"[DEBUG] Prediction successful: {rf_pred}")
        except Exception as e:
            print(f"[ERROR] Prediction error: {e}")
            import traceback
            print(traceback.format_exc())
            raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")
        
        # 11) Resolve ESI
        try:
            print(f"[DEBUG] Resolving ESI with probs={probs}, soft_flags={soft_flags}")
            resolved = resolve_final_esi(probs, selected_model, soft_flags, row)
            print(f"[DEBUG] ESI resolution successful: {resolved}")
        except Exception as e:
            import sys
            print(f"[ERROR] ESI resolution error: {e}", file=sys.stderr, flush=True)
            tb = traceback.format_exc()
            safe_tb = tb.encode('ascii', 'replace').decode('ascii')
            print(safe_tb, file=sys.stderr, flush=True)
            raise HTTPException(status_code=500, detail=f"ESI resolution failed: {e}")
        
        # 12) Apply clinical overrides
        try:
            original_esi = resolved['final_class']
            final_esi, override_reason = apply_clinical_overrides(original_esi, extracted, active_symptoms, text)
            print(f"[DEBUG] Clinical override check: {override_reason}")
        except Exception as e:
            import sys
            print(f"[ERROR] Clinical override error: {e}", file=sys.stderr, flush=True)
            tb = traceback.format_exc()
            safe_tb = tb.encode('ascii', 'replace').decode('ascii')
            print(safe_tb, file=sys.stderr, flush=True)
            raise HTTPException(status_code=500, detail=f"Clinical override failed: {e}")
        
        if override_reason:
            resolved['final_class'] = final_esi
            resolved['clinical_override'] = True
            resolved['override_reason'] = override_reason
            resolved['original_prediction'] = original_esi
            print(f"[OVERRIDE] {original_esi} -> {final_esi}: {override_reason}")
        else:
            resolved['clinical_override'] = False
        
        # Return unified response
        return {
            "input_text": text,
            "parsed_features": extracted,
            "vitals_used": vitals,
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
            "model_input": row.to_dict('records')[0],
            "model_output": resolved,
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
