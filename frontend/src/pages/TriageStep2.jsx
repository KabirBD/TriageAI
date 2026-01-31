import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Loader2, AlertCircle, User, Activity, Stethoscope } from 'lucide-react'
import ProgressSteps from '../components/ProgressSteps'
import VitalSelfAssessment, { VITAL_STATUS } from '../components/VitalSelfAssessment'
import SymptomSelector from '../components/SymptomSelector'
import { useTriageFlowStore, SEVERITY_MAP } from '../store/triageFlow'
import { useAuthStore } from '../store/auth'
import { triageAPI, patientAPI } from '../api/endpoints'

// Complete canonical symptoms list from ML model features
const CANONICAL_SYMPTOMS = [
  // Common chief complaints
  'cc_abdominalpain', 'cc_abdominalcramping', 'cc_abdominaldistention', 'cc_abdominalpainpregnant',
  'cc_allergicreaction', 'cc_alteredmentalstatus', 'cc_anxiety', 'cc_asthma',
  'cc_backpain', 'cc_blurredvision', 'cc_breathingdifficulty', 'cc_breathingproblem',
  'cc_burn', 'cc_cardiacarrest', 'cc_cellulitis', 'cc_chestpain', 'cc_chesttightness',
  'cc_chills', 'cc_coldlikesymptoms', 'cc_confusion', 'cc_constipation', 'cc_cough',
  'cc_dehydration', 'cc_dentalpain', 'cc_depression', 'cc_diarrhea', 'cc_dizziness',
  'cc_dyspnea', 'cc_dysuria', 'cc_earpain', 'cc_earproblem', 'cc_edema',
  'cc_emesis', 'cc_epigastricpain', 'cc_epistaxis', 'cc_extremityweakness',
  'cc_eyeinjury', 'cc_eyepain', 'cc_eyeproblem', 'cc_eyeredness',
  'cc_facialinjury', 'cc_facialpain', 'cc_facialswelling', 'cc_fall', 'cc_fatigue',
  'cc_fever', 'cc_feverimmunocompromised', 'cc_flankpain',
  'cc_footinjury', 'cc_footpain', 'cc_footswelling',
  'cc_generalizedbodyaches', 'cc_gibleeding', 'cc_giproblem', 'cc_groinpain',
  'cc_hallucinations', 'cc_handinjury', 'cc_handpain',
  'cc_headache', 'cc_headinjury', 'cc_hematuria', 'cc_hemoptysis', 'cc_hippain',
  'cc_hyperglycemia', 'cc_hypertension', 'cc_hypotension',
  'cc_influenza', 'cc_ingestion', 'cc_insectbite', 'cc_irregularheartbeat',
  'cc_jawpain', 'cc_jointswelling',
  'cc_kneeinjury', 'cc_kneepain', 'cc_laceration',
  'cc_leginjury', 'cc_legpain', 'cc_legswelling', 'cc_lethargy', 'cc_lossofconsciousness',
  'cc_mass', 'cc_migraine', 'cc_nasalcongestion', 'cc_nausea', 'cc_nearsyncope',
  'cc_neckpain', 'cc_neurologicproblem', 'cc_numbness',
  'cc_oralswelling', 'cc_overdose-accidental', 'cc_overdose-intentional',
  'cc_pain', 'cc_palpitations', 'cc_panicattack', 'cc_pelvicpain', 'cc_poisoning',
  'cc_psychoticsymptoms', 'cc_rapidheartrate', 'cc_rash',
  'cc_rectalbleeding', 'cc_rectalpain', 'cc_respiratorydistress',
  'cc_ribinjury', 'cc_ribpain',
  'cc_seizures', 'cc_shortnessofbreath',
  'cc_shoulderinjury', 'cc_shoulderpain', 'cc_sinusproblem',
  'cc_skinirritation', 'cc_skinproblem', 'cc_sorethroat',
  'cc_strokealert', 'cc_suicidal', 'cc_syncope', 'cc_tachycardia',
  'cc_testiclepain', 'cc_trauma', 'cc_unresponsive', 'cc_uri',
  'cc_urinaryfrequency', 'cc_urinaryretention', 'cc_urinarytractinfection',
  'cc_vaginalbleeding', 'cc_vaginaldischarge', 'cc_vaginalpain',
  'cc_weakness', 'cc_wheezing', 'cc_woundinfection',
  'cc_wristinjury', 'cc_wristpain', 'cc_arminjury', 'cc_armpain', 'cc_armswelling',
  'cc_ankleinjury', 'cc_anklepain', 'cc_elbowpain', 'cc_fingerinjury', 'cc_fingerpain',
  'cc_fingerswelling', 'cc_toeinjury', 'cc_toepain', 'cc_thumbinjury',
  'cc_animalbite', 'cc_abscess', 'cc_cyst', 'cc_agitation',
]

export default function TriageStep2() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const {
    inputText,
    demographics,
    vitals,
    vitalStatuses,
    symptoms,
    suggestedSymptoms,
    extractionConfidence,
    updateDemographics,
    updateVitals,
    updateVitalStatus,
    addSymptom,
    removeSymptom,
    updateSymptomSeverity,
    setResults,
    setStep,
    setLoading,
    setError,
    isAnalyzing,
    error,
  } = useTriageFlowStore()

  const [validationErrors, setValidationErrors] = useState({})
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [updateTimeout, setUpdateTimeout] = useState(null)

  // Load profile data for logged-in users to pre-fill demographics
  useEffect(() => {
    const loadProfileDefaults = async () => {
      if (user?.id && !profileLoaded) {
        try {
          const response = await patientAPI.getProfile(user.id)
          const profile = response.data
          
          // Calculate age from DOB if available and demographics not already set
          if (profile?.dob && !demographics.age) {
            const birthDate = new Date(profile.dob)
            const today = new Date()
            let age = today.getFullYear() - birthDate.getFullYear()
            const monthDiff = today.getMonth() - birthDate.getMonth()
            if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
              age--
            }
            if (age > 0 && age < 120) {
              updateDemographics('age', age.toString())
            }
          }
          
          // Use gender if available and not already set
          if (profile?.gender && !demographics.gender) {
            updateDemographics('gender', profile.gender)
          }
          
          // Load vitals from profile (only if not already extracted/set)
          // Map frontend field names to backend response names
          const vitalFieldMap = {
            hr: 'heartRate',
            sbp: 'systolicBp',
            dbp: 'diastolicBp',
            temp: 'temperature',
            rr: 'respiratoryRate',
            o2: 'oxygenSaturation',
          }
          
          // Vitals are in profile.vitals object
          const profileVitals = profile?.vitals
          if (profileVitals) {
            Object.entries(vitalFieldMap).forEach(([frontendKey, backendKey]) => {
              const profileValue = profileVitals[backendKey]
              const currentValue = vitals[frontendKey]
              const currentStatus = vitalStatuses[frontendKey]
              
              // Only use profile value if current vital has no value and no status
              if (profileValue && (!currentValue || currentValue === '') && !currentStatus) {
                updateVitals(frontendKey, profileValue.toString())
                updateVitalStatus(frontendKey, 'measured') // These are previous measurements from profile
              }
            })
          }
          
          setProfileLoaded(true)
        } catch (err) {
          console.log('Could not load profile defaults:', err)
          setProfileLoaded(true)
        }
      }
    }
    
    loadProfileDefaults()
  }, [user?.id, profileLoaded, demographics.age, demographics.gender, updateDemographics])

  // Auto-save vitals to profile when they change (debounced)
  useEffect(() => {
    // Clear existing timeout
    if (updateTimeout) {
      clearTimeout(updateTimeout)
    }

    // Only update if user is logged in and profile was loaded
    if (!user?.id || !profileLoaded) {
      return
    }

    // Debounce the update (wait 2 seconds after user stops changing values)
    const timeout = setTimeout(async () => {
      try {
        const profileUpdates = {}
        
        // Map frontend field names to backend expected names
        const vitalUpdateMap = {
          hr: 'last_hr',
          sbp: 'last_bp_systolic',
          dbp: 'last_bp_diastolic',
          temp: 'last_temp',
          rr: 'last_rr',
          o2: 'last_o2',
        }

        let hasChanges = false
        Object.entries(vitalUpdateMap).forEach(([frontendKey, backendKey]) => {
          const value = vitals[frontendKey]
          const status = vitalStatuses[frontendKey]
          
          // Only save vitals that have values and are not skipped/no_device
          if (value && value !== '' && status !== 'skipped' && status !== 'no_device') {
            profileUpdates[backendKey] = parseFloat(value)
            hasChanges = true
          }
          // Don't save if no value, skipped, or no_device
        })
        
        // Only update if there are actual changes
        if (hasChanges) {
          console.log('Auto-saving vitals to profile:', profileUpdates)
          await patientAPI.updateProfile(user.id, profileUpdates)
          console.log('Vitals auto-saved successfully')
        }
      } catch (err) {
        console.error('Could not auto-save vitals:', err)
      }
    }, 2000) // Wait 2 seconds after last change

    setUpdateTimeout(timeout)

    // Cleanup
    return () => {
      if (timeout) {
        clearTimeout(timeout)
      }
    }
  }, [vitals, vitalStatuses, user?.id, profileLoaded])

  // Redirect if no input text (user navigated directly)
  useEffect(() => {
    if (!inputText) {
      navigate('/triage')
    }
  }, [inputText, navigate])

  const validateForm = () => {
    const errors = {}

    // Age validation
    const age = parseInt(demographics.age)
    if (!demographics.age) {
      errors.age = 'Age is required'
    } else if (isNaN(age) || age < 1 || age > 120) {
      errors.age = 'Please enter a valid age (1-120)'
    }

    // At least one symptom required
    if (symptoms.length === 0) {
      errors.symptoms = 'Please add at least one symptom'
    }

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async () => {
    if (!validateForm()) {
      return
    }

    setError(null)
    setLoading('analyze', true)

    try {
      // Build the features object for the ML service
      const features = {}
      
      // Add demographics
      if (demographics.age) {
        features.triage_patient_age = parseInt(demographics.age)
      }
      if (demographics.gender) {
        features.triage_patient_gender = demographics.gender.toLowerCase()
      }

      // Add vitals - only include vitals with values that aren't skipped
      
      // Process each vital based on its status
      const vitalKeys = ['hr', 'sbp', 'dbp', 'temp', 'rr', 'o2']
      const vitalFieldMap = {
        hr: 'triage_vital_hr',
        sbp: 'triage_vital_sbp',
        dbp: 'triage_vital_dbp',
        temp: 'triage_vital_temp',
        rr: 'triage_vital_rr',
        o2: 'triage_vital_o2',
      }
      
      vitalKeys.forEach(key => {
        const value = vitals[key]
        const status = vitalStatuses[key]
        
        // Only send vital to ML if it has a value and is not explicitly skipped/no_device
        if (value && value !== '' && status !== 'skipped' && status !== 'no_device') {
          // Has value - send to ML
          features[vitalFieldMap[key]] = parseFloat(value)
        }
        // If no value, skipped, or no_device - don't include (model handles missing vitals)
      })

      // Add symptoms with severity as confidence
      symptoms.forEach(s => {
        features[s.name] = SEVERITY_MAP[s.severity] || s.confidence
      })

      // Call triage endpoint
      const response = await triageAPI.performTriage(inputText, features)
      const data = response.data

      // Extract results - handle both camelCase and snake_case
      const finalEsiLevel = data.model_output?.final_class || data.esi_level || data.esiLevel || 3
      const results = {
        esiLevel: finalEsiLevel,
        confidence: data.model_output?.model_confidence || data.esi_confidence || 0.7,
        recommendation: getRecommendation(finalEsiLevel),
        urgency: getUrgencyLabel(finalEsiLevel),
        keyFactors: extractKeyFactors(data),
        softFlags: data.soft_flags || data.softFlags || {},
        sessionId: data.sessionId || data.session_id || null,
        // Store complete analysis data for history
        demographics: demographics,
        vitals: vitals,
        symptoms: symptoms,
        inputText: inputText,
        timestamp: new Date().toISOString(),
        debug: data, // Full response for debug panel
      }

      setResults(results)
      
      // Update user profile with demographics and vitals if logged in
      if (user?.id) {
        try {
          const profileUpdates = {}
          
          // Save vitals that have actual values or are marked as normal
          // Map frontend field names to backend expected names
          const vitalUpdateMap = {
            hr: 'last_hr',
            sbp: 'last_bp_systolic',
            dbp: 'last_bp_diastolic',
            temp: 'last_temp',
            rr: 'last_rr',
            o2: 'last_o2',
          }
          
          Object.entries(vitalUpdateMap).forEach(([frontendKey, backendKey]) => {
            const value = vitals[frontendKey]
            const status = vitalStatuses[frontendKey]
            
            // Only save vitals that have values and are not skipped/no_device
            if (value && value !== '' && status !== 'skipped' && status !== 'no_device') {
              profileUpdates[backendKey] = parseFloat(value)
            }
            // Don't save if no value, skipped, or no_device
          })
          
          // Save demographics
          if (demographics.age) {
            // Calculate DOB from age if not already set
            const age = parseInt(demographics.age)
            const birthYear = new Date().getFullYear() - age
            profileUpdates.dob = `${birthYear}-01-01` // Approximate DOB
          }
          if (demographics.gender) {
            profileUpdates.gender = demographics.gender
          }
          
          // Update profile in background (don't block navigation)
          if (Object.keys(profileUpdates).length > 0) {
            console.log('Updating profile with:', profileUpdates)
            patientAPI.updateProfile(user.id, profileUpdates)
              .then(() => console.log('Profile updated successfully'))
              .catch(err => console.error('Could not update profile:', err))
          }
        } catch (err) {
          console.error('Profile update error:', err)
        }
      }
      
      setStep(3)
      navigate('/triage/results')
    } catch (err) {
      console.error('Analysis error:', err)
      setError('Our analysis service is temporarily unavailable. Please try again.')
    } finally {
      setLoading('analyze', false)
    }
  }

  const getRecommendation = (esiLevel) => {
    const recommendations = {
      1: 'Call 911 immediately. This appears to be a life-threatening emergency.',
      2: 'Go to the emergency room now. This requires immediate medical attention.',
      3: 'See a doctor or visit urgent care within a few hours.',
      4: 'Schedule an appointment with your doctor within 24 hours.',
      5: 'Monitor your symptoms. See a doctor if they worsen.',
    }
    return recommendations[esiLevel] || recommendations[3]
  }

  const getUrgencyLabel = (esiLevel) => {
    const labels = {
      1: 'Immediate - Life Threatening',
      2: 'Emergent',
      3: 'Urgent',
      4: 'Less Urgent',
      5: 'Non-Urgent',
    }
    return labels[esiLevel] || 'Unknown'
  }

  const extractKeyFactors = (data) => {
    const factors = []
    
    // Extract from feature impacts if available
    if (data.model_output?.feature_impacts) {
      data.model_output.feature_impacts.forEach(f => {
        factors.push({
          name: formatFeatureName(f.feature),
          impact: f.impact > 0 ? 'increases' : 'decreases',
          importance: Math.abs(f.impact),
        })
      })
    }

    // Add soft flags
    if (data.soft_flags) {
      Object.entries(data.soft_flags).forEach(([flag, value]) => {
        if (value > 0.5) {
          factors.push({
            name: formatFeatureName(flag),
            impact: 'flagged',
            importance: value,
          })
        }
      })
    }

    return factors.slice(0, 5) // Top 5 factors
  }

  const formatFeatureName = (name) => {
    return name
      .replace('cc_', '')
      .replace('triage_vital_', '')
      .replace('triage_patient_', '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase())
  }

  const confidencePercentage = Math.round(extractionConfidence * 100)

  return (
    <div className="min-h-[calc(100vh-8rem)] py-6">
      <div className="container-mobile max-w-2xl mx-auto">
        {/* Progress Steps */}
        <ProgressSteps currentStep={2} />

        {/* Header */}
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Review Your Information
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2">
            Verify the details we extracted and add any missing information
          </p>
        </div>

        {/* Confidence indicator */}
        <div className="card mb-6">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
              confidencePercentage >= 70 ? 'bg-teal-100 dark:bg-teal-900/30' : 'bg-amber-100 dark:bg-amber-900/30'
            }`}>
              <span className={`text-lg font-bold ${
                confidencePercentage >= 70 ? 'text-teal-600' : 'text-amber-600'
              }`}>
                {confidencePercentage}%
              </span>
            </div>
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                Extraction Confidence
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                More detailed input and accurate vitals improve accuracy
              </p>
            </div>
          </div>
        </div>

        {/* Demographics Section */}
        <div className="card mb-4">
          <div className="flex items-center gap-2 mb-4">
            <User className="text-teal-600" size={20} />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Demographics</h2>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Age
              </label>
              <input
                type="number"
                value={demographics.age}
                onChange={(e) => updateDemographics('age', e.target.value)}
                placeholder="Years"
                className={`w-full px-4 py-3 text-lg rounded-xl border-2 
                  ${validationErrors.age ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'} 
                  bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100
                  focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent`}
              />
              {validationErrors.age && (
                <p className="text-xs text-rose-600 mt-1">{validationErrors.age}</p>
              )}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Gender
              </label>
              <select
                value={demographics.gender}
                onChange={(e) => updateDemographics('gender', e.target.value)}
                className="w-full px-4 py-3 text-lg rounded-xl border-2 border-slate-200 dark:border-slate-700 
                  bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100
                  focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
              >
                <option value="">Select</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
        </div>

        {/* Vitals Section */}
        <div className="card mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="text-teal-600" size={20} />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Vital Signs</h2>
            <span className="text-xs text-slate-500">(improves accuracy significantly)</span>
          </div>
          
          <VitalSelfAssessment
            vitals={vitals}
            vitalStatuses={vitalStatuses}
            updateVitals={updateVitals}
            updateVitalStatus={updateVitalStatus}
          />
        </div>

        {/* Symptoms Section */}
        <div className="card mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Stethoscope className="text-teal-600" size={20} />
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Symptoms</h2>
          </div>
          
          {validationErrors.symptoms && (
            <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-900/20 rounded-lg">
              <p className="text-sm text-rose-600 dark:text-rose-400">{validationErrors.symptoms}</p>
            </div>
          )}

          <SymptomSelector
            symptoms={symptoms}
            suggestedSymptoms={suggestedSymptoms}
            canonicalSymptoms={CANONICAL_SYMPTOMS}
            onAddSymptom={addSymptom}
            onRemoveSymptom={removeSymptom}
            onSeverityChange={updateSymptomSeverity}
          />
        </div>

        {/* Error message */}
        {error && (
          <div className="mb-4 p-4 bg-rose-50 dark:bg-rose-900/20 rounded-xl flex items-start gap-3">
            <AlertCircle className="text-rose-500 flex-shrink-0 mt-0.5" size={20} />
            <div>
              <p className="text-rose-700 dark:text-rose-400 text-sm">{error}</p>
              <button
                onClick={handleSubmit}
                className="text-rose-600 dark:text-rose-400 text-sm font-medium mt-1 hover:underline"
              >
                Try again
              </button>
            </div>
          </div>
        )}

        {/* Navigation buttons */}
        <div className="flex gap-3">
          <button
            onClick={() => {
              setStep(1)
              navigate('/triage')
            }}
            className="flex-1 btn-secondary py-4 text-lg flex items-center justify-center gap-2"
          >
            <ArrowLeft size={20} />
            Back
          </button>
          <button
            onClick={handleSubmit}
            disabled={isAnalyzing}
            className="flex-[2] btn-primary py-4 text-lg flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isAnalyzing ? (
              <>
                <Loader2 size={22} className="animate-spin" />
                Analyzing...
              </>
            ) : (
              <>
                Confirm & Analyze
                <ArrowRight size={22} />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
