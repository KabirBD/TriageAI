"""ML Model artifact loader."""
import os
import joblib
import numpy as np
from typing import Dict, List, Any, Optional
from config.settings import Settings


def fix_imputer_compatibility(imputer):
    """Fix scikit-learn version compatibility issues with SimpleImputer."""
    if imputer is not None and not hasattr(imputer, '_fill_dtype'):
        # Older imputers saved without _fill_dtype attribute
        imputer._fill_dtype = np.float64
    return imputer


class ModelLoader:
    """Handles loading and managing ML models and artifacts."""
    
    def __init__(self, settings: Settings):
        """Initialize loader with settings."""
        self.settings = settings
        self.artifacts: Optional[Dict[str, Any]] = None
        self.load_error: Optional[str] = None
        self.canonical_symptoms: List[str] = []
        
    def load_all(self) -> Dict[str, Any]:
        """Load all artifacts and return them."""
        if self.artifacts:
            return self.artifacts
        
        self.artifacts = self._load_artifacts()
        self._load_canonical_symptoms()
        return self.artifacts
    
    def _load_artifacts(self) -> Dict[str, Any]:
        """Load models and feature columns."""
        try:
            has_two_models = (
                os.path.exists(self.settings.RF_MODEL_FULL_PATH) and 
                os.path.exists(self.settings.RF_MODEL_SYMPTOMS_PATH) and
                os.path.exists(self.settings.FEATURE_COLS_FULL_PATH) and
                os.path.exists(self.settings.FEATURE_COLS_SYMPTOMS_PATH)
            )
            
            if has_two_models:
                print("[INFO] Loading two-model architecture (Full + Symptoms-only)")
                rf_model_full = joblib.load(self.settings.RF_MODEL_FULL_PATH)
                rf_model_symptoms = joblib.load(self.settings.RF_MODEL_SYMPTOMS_PATH)
                feature_cols_full = [str(c) for c in joblib.load(self.settings.FEATURE_COLS_FULL_PATH)]
                feature_cols_symptoms = [str(c) for c in joblib.load(self.settings.FEATURE_COLS_SYMPTOMS_PATH)]
                
                imputer_full = joblib.load(self.settings.IMPUTER_FULL_PATH) if os.path.exists(self.settings.IMPUTER_FULL_PATH) else joblib.load(self.settings.IMPUTER_PATH)
                imputer_symptoms = joblib.load(self.settings.IMPUTER_SYMPTOMS_PATH) if os.path.exists(self.settings.IMPUTER_SYMPTOMS_PATH) else imputer_full
                
                # Fix scikit-learn version compatibility
                imputer_full = fix_imputer_compatibility(imputer_full)
                imputer_symptoms = fix_imputer_compatibility(imputer_symptoms)
                
                print(f"  Full model: {len(feature_cols_full)} features")
                print(f"  Symptoms model: {len(feature_cols_symptoms)} features")
                
                return {
                    'mode': 'two_model',
                    'rf_full': rf_model_full,
                    'rf_symptoms': rf_model_symptoms,
                    'features_full': feature_cols_full,
                    'features_symptoms': feature_cols_symptoms,
                    'imputer_full': imputer_full,
                    'imputer_symptoms': imputer_symptoms
                }
            else:
                # Fallback to single model
                print("[INFO] Loading single-model architecture (backward compatible)")
                missing = []
                if not os.path.exists(self.settings.RF_MODEL_PATH):
                    missing.append(self.settings.RF_MODEL_PATH)
                if not os.path.exists(self.settings.FEATURE_COLS_PATH):
                    missing.append(self.settings.FEATURE_COLS_PATH)
                if not os.path.exists(self.settings.IMPUTER_PATH):
                    missing.append(self.settings.IMPUTER_PATH)
                if missing:
                    raise FileNotFoundError(f"Missing expected artifacts: {missing}")
                
                rf_model = joblib.load(self.settings.RF_MODEL_PATH)
                feature_cols = [str(c) for c in joblib.load(self.settings.FEATURE_COLS_PATH)]
                imputer = joblib.load(self.settings.IMPUTER_PATH)
                
                # Fix scikit-learn version compatibility
                imputer = fix_imputer_compatibility(imputer)
                
                return {
                    'mode': 'single_model',
                    'rf_full': rf_model,
                    'rf_symptoms': rf_model,
                    'features_full': feature_cols,
                    'features_symptoms': feature_cols,
                    'imputer_full': imputer,
                    'imputer_symptoms': imputer
                }
        except Exception as e:
            self.load_error = str(e)
            print(f"[ERROR] Failed to load artifacts: {e}")
            raise
    
    def _load_canonical_symptoms(self):
        """Load canonical symptom list for LLM guidance."""
        try:
            if os.path.exists(self.settings.FORCED_COLUMNS_PATH):
                with open(self.settings.FORCED_COLUMNS_PATH, 'r') as f:
                    self.canonical_symptoms = [line.strip() for line in f if line.strip()]
                print(f"Loaded {len(self.canonical_symptoms)} canonical symptom columns")
        except Exception as e:
            print(f"Warning: Could not load canonical symptoms: {e}")
            self.canonical_symptoms = []
    
    def get_artifacts(self) -> Dict[str, Any]:
        """Get loaded artifacts or load if not cached."""
        if not self.artifacts:
            self.load_all()
        return self.artifacts
    
    def get_canonical_symptoms(self) -> List[str]:
        """Get canonical symptom list."""
        if not self.canonical_symptoms:
            self._load_canonical_symptoms()
        return self.canonical_symptoms

def load_artifacts() -> Dict[str, Any]:
    """Module-level function to load artifacts."""
    loader = ModelLoader(Settings())
    return loader.load_all()
