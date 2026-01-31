const { v4: uuidv4 } = require('uuid');
const { query } = require('../database');
const mlServiceClient = require('./mlServiceClient');
const patientService = require('./patientService');

/**
 * Triage Service - Orchestrates triage flow with patient context
 */
class TriageService {
  /**
   * Create enriched clinical text with patient context
   */
  enrichClinicalText(text, patientContext) {
    if (!patientContext) return text;

    const parts = [text];

    // Add age and gender
    if (patientContext.patient) {
      const { age, gender } = patientContext.patient;
      if (age) parts.unshift(`${age} year old ${gender || ''}`);
    }

    // Add relevant medical history
    if (patientContext.medicalHistory?.length > 0) {
      const conditions = patientContext.medicalHistory.map(h => h.condition).join(', ');
      parts.push(`Past medical history: ${conditions}`);
    }

    // Add medications context (especially anticoagulants, cardiac meds)
    if (patientContext.medications?.length > 0) {
      const meds = patientContext.medications.map(m => m.name).join(', ');
      parts.push(`Current medications: ${meds}`);
    }

    // Add allergies
    if (patientContext.allergies?.length > 0) {
      const allergies = patientContext.allergies.map(a => a.allergen).join(', ');
      parts.push(`Allergies: ${allergies}`);
    }

    return parts.join('. ');
  }

  /**
   * Build features from patient context
   */
  buildContextFeatures(patientContext) {
    const features = {};

    if (!patientContext) return features;

    // Age
    if (patientContext.patient?.age) {
      features.triage_age = patientContext.patient.age;
    }

    // Gender
    if (patientContext.patient?.gender) {
      features[`triage_gender_${patientContext.patient.gender}`] = 1.0;
    }

    // Latest vitals
    if (patientContext.latestVitals) {
      const v = patientContext.latestVitals;
      if (v.heartRate) features.triage_vital_hr = v.heartRate;
      if (v.systolicBp) features.triage_vital_sbp = v.systolicBp;
      if (v.diastolicBp) features.triage_vital_dbp = v.diastolicBp;
      if (v.respiratoryRate) features.triage_vital_rr = v.respiratoryRate;
      if (v.temperature) features.triage_vital_temp = v.temperature;
      if (v.oxygenSaturation) features.triage_vital_o2 = v.oxygenSaturation;
    }

    // Medical history flags
    if (patientContext.medicalHistory) {
      for (const h of patientContext.medicalHistory) {
        const condition = h.condition.toLowerCase();
        if (condition.includes('diabetes')) features.diabmelnoc = 1.0;
        if (condition.includes('kidney') || condition.includes('renal')) features.chrkidneydisease = 1.0;
        if (condition.includes('heart failure') || condition.includes('chf')) features.chfnonhp = 1.0;
        if (condition.includes('hypertension')) features.hypertension = 1.0;
        if (condition.includes('asthma')) features.asthma = 1.0;
        if (condition.includes('seizure') || condition.includes('epilepsy')) features.epilepsycnv = 1.0;
        if (condition.includes('anemia')) features.anemia = 1.0;
      }
    }

    // Medication flags
    if (patientContext.medications) {
      for (const m of patientContext.medications) {
        const med = m.name.toLowerCase();
        if (['warfarin', 'coumadin', 'xarelto', 'eliquis', 'pradaxa', 'heparin'].some(a => med.includes(a))) {
          features.meds_anticoagulants = 1.0;
        }
      }
    }

    return features;
  }

  /**
   * Perform full triage with context enrichment
   */
  async performTriage(userId, chiefComplaint, additionalFeatures = {}) {
    // Get patient context from database
    const patientContext = userId ? await patientService.getFullContext(userId) : null;

    // Enrich clinical text
    const enrichedText = this.enrichClinicalText(chiefComplaint, patientContext);

    // Build features from context
    const contextFeatures = this.buildContextFeatures(patientContext);

    // Merge features (user-provided > context > extracted)
    const mergedFeatures = { ...contextFeatures, ...additionalFeatures };

    // Call ML service for extraction first
    const extractResult = await mlServiceClient.extractFeatures(enrichedText);
    if (!extractResult.success) {
      throw new Error(`Feature extraction failed: ${extractResult.error}`);
    }

    // Merge extracted features with context features
    const finalFeatures = { ...extractResult.data.extracted_features, ...mergedFeatures };

    // Add patient profile arrays for medical context
    if (patientContext) {
      finalFeatures.medical_history = patientContext.medicalHistory?.map(h => h.condition) || [];
      finalFeatures.medications = patientContext.medications?.map(m => m.name) || [];
      finalFeatures.allergies = patientContext.allergies?.map(a => a.allergen) || [];
    }

    // Call ML service for triage
    const triageResult = await mlServiceClient.getTriage(enrichedText, finalFeatures);
    if (!triageResult.success) {
      throw new Error(`Triage prediction failed: ${triageResult.error}`);
    }

    // Save triage session to database
    const sessionUuid = uuidv4();
    const mlOutput = triageResult.data.model_output || triageResult.data.resolved;
    
    // Generate formatted recommendation based on ESI level
    const esiLevel = mlOutput?.final_class || mlOutput?.pred_class || 3;
    const recommendations = {
      1: 'Call 911 immediately. This appears to be a life-threatening emergency.',
      2: 'Go to the emergency room now. This requires immediate medical attention.',
      3: 'See a doctor or visit urgent care within a few hours.',
      4: 'Schedule an appointment with your doctor within 24 hours.',
      5: 'Monitor your symptoms. See a doctor if they worsen.',
    };
    const recommendation = recommendations[esiLevel] || recommendations[3];

    await query(`
      INSERT INTO triage_sessions 
        (uuid, user_id, chief_complaint, extracted_features, ml_input, ml_output, esi_level, esi_confidence, soft_flags, model_used, recommendation, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      sessionUuid,
      userId || null,
      chiefComplaint,
      JSON.stringify(extractResult.data.extracted_features || {}),
      JSON.stringify(triageResult.data.model_input || {}),
      JSON.stringify(mlOutput || {}),
      esiLevel,
      mlOutput?.model_confidence || mlOutput?.pred_prob || null,
      JSON.stringify(mlOutput?.soft_flags || {}),
      triageResult.data.model?.model_used || 'unknown',
      recommendation,
      'pending'
    ]);

    return {
      sessionId: sessionUuid,
      esi_level: mlOutput?.final_class,  // Add snake_case for consistency with DB
      patientContext: patientContext ? {
        name: `${patientContext.patient.firstName} ${patientContext.patient.lastName}`,
        age: patientContext.patient.age,
        gender: patientContext.patient.gender,
        medicalHistory: patientContext.medicalHistory,
        medications: patientContext.medications,
        allergies: patientContext.allergies,
      } : null,
      enrichedText,
      extractedFeatures: extractResult.data.extracted_features,
      triage: {
        esiLevel: mlOutput?.final_class,
        esiUrgency: mlOutput?.final_urgency,
        confidence: mlOutput?.model_confidence,
        softFlags: mlOutput?.soft_flags,
        reasons: mlOutput?.reasons,
        featureImpacts: mlOutput?.feature_impacts?.slice(0, 5),
        modelUsed: triageResult.data.model?.model_used,
      },
      model_output: mlOutput,  // Add full model output
      probabilities: triageResult.data.model?.rf_probabilities,
    };
  }

  /**
   * Get triage session by UUID
   */
  async getSession(sessionUuid) {
    const [session] = await query(
      'SELECT * FROM triage_sessions WHERE uuid = ?',
      [sessionUuid]
    );
    return session || null;
  }

  /**
   * Get recent triage sessions for a patient
   */
  async getPatientSessions(userId, limit = 10) {
    // Note: LIMIT must be a literal value, not a bound parameter
    const safeLimit = parseInt(limit) || 10;
    return await query(
      `SELECT * FROM triage_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ${safeLimit}`,
      [userId]
    );
  }

  /**
   * Update triage session status (for clinical review)
   */
  async updateSessionStatus(sessionUuid, status, overrideData = null) {
    let sql = 'UPDATE triage_sessions SET status = ?, updated_at = NOW()';
    const params = [status];

    if (overrideData) {
      sql += ', clinical_override = TRUE, override_reason = ?, override_by = ?, esi_level = ?';
      params.push(overrideData.reason, overrideData.reviewerId, overrideData.newEsiLevel);
    }

    sql += ' WHERE uuid = ?';
    params.push(sessionUuid);

    await query(sql, params);
  }
}

module.exports = new TriageService();
