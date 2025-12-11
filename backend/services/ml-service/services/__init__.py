"""Services module for ML extraction and prediction."""
from .extraction import (
    rule_based_extract,
    call_gemini_extractor,
    merge_extractor_outputs,
    fallback_token_extractor,
)
from .features import build_feature_row, compute_soft_flags
from .prediction import resolve_final_esi, apply_clinical_overrides, select_model_for_vitals
