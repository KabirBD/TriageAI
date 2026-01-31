import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// Severity mapping: Mild=0.3, Moderate=0.6, Severe=0.9
export const SEVERITY_MAP = {
  mild: 0.3,
  moderate: 0.6,
  severe: 0.9,
}

export const SEVERITY_LABELS = {
  0.3: 'Mild',
  0.6: 'Moderate',
  0.9: 'Severe',
}

// Get severity label from confidence score
export const getSeverityFromConfidence = (confidence) => {
  if (confidence >= 0.75) return 'severe'
  if (confidence >= 0.45) return 'moderate'
  return 'mild'
}

export const useTriageFlowStore = create(
  persist(
    (set, get) => ({
      // Current step (1, 2, or 3)
      currentStep: 1,

      // Step 1 data
      inputText: '',

      // Step 2 data (extracted + user edits)
      demographics: {
        age: '',
        gender: '',
      },
      vitals: {
        hr: '',
        sbp: '',
        dbp: '',
        temp: '',
        rr: '',
        o2: '',
      },
      vitalStatuses: {
        hr: null,    // 'self_reported_normal', 'self_reported_abnormal', 'no_device', 'measured', 'skipped'
        sbp: null,
        dbp: null,
        temp: null,
        rr: null,
        o2: null,
      },
      symptoms: [], // Array of { name, severity, confidence, isUserAdded }
      suggestedSymptoms: [], // LLM suggestions
      extractionConfidence: 0,

      // Step 3 data (results)
      results: null,
      analysisComplete: false,

      // Loading states
      isExtracting: false,
      isAnalyzing: false,
      error: null,

      // Show registration prompt
      showRegisterPrompt: false,

      // Actions
      setStep: (step) => set({ currentStep: step }),

      setInputText: (textOrUpdater) => {
        if (typeof textOrUpdater === 'function') {
          // Function updater (like React setState)
          set((state) => {
            const currentText = typeof state.inputText === 'string' ? state.inputText : ''
            const newText = textOrUpdater(currentText)
            const finalText = typeof newText === 'string' ? newText : ''
            return { inputText: finalText }
          })
        } else {
          // Direct value
          const stringText = typeof textOrUpdater === 'string' ? textOrUpdater : ''
          set({ inputText: stringText })
        }
      },

      setExtractionData: (data) => set({
        demographics: {
          age: data.demographics?.age || '',
          gender: data.demographics?.gender || '',
        },
        vitals: {
          hr: data.vitals?.hr || '',
          sbp: data.vitals?.sbp || '',
          dbp: data.vitals?.dbp || '',
          temp: data.vitals?.temp || '',
          rr: data.vitals?.rr || '',
          o2: data.vitals?.o2 || '',
        },
        // Reset vital statuses - if vitals were extracted, mark them as measured
        vitalStatuses: {
          hr: data.vitals?.hr ? 'measured' : null,
          sbp: data.vitals?.sbp ? 'measured' : null,
          dbp: data.vitals?.dbp ? 'measured' : null,
          temp: data.vitals?.temp ? 'measured' : null,
          rr: data.vitals?.rr ? 'measured' : null,
          o2: data.vitals?.o2 ? 'measured' : null,
        },
        symptoms: data.symptoms || [],
        suggestedSymptoms: data.suggestedSymptoms || [],
        extractionConfidence: data.confidence || 0,
      }),

      updateDemographics: (field, value) => set((state) => ({
        demographics: { ...state.demographics, [field]: value }
      })),

      updateVitals: (field, value) => set((state) => ({
        vitals: { ...state.vitals, [field]: value }
      })),

      updateVitalStatus: (field, status) => set((state) => ({
        vitalStatuses: { ...state.vitalStatuses, [field]: status }
      })),

      addSymptom: (symptom) => set((state) => ({
        symptoms: [...state.symptoms, { 
          name: symptom, 
          severity: 'moderate', 
          confidence: SEVERITY_MAP.moderate,
          isUserAdded: true 
        }]
      })),

      removeSymptom: (symptomName) => set((state) => ({
        symptoms: state.symptoms.filter(s => s.name !== symptomName)
      })),

      updateSymptomSeverity: (symptomName, severity) => set((state) => ({
        symptoms: state.symptoms.map(s => 
          s.name === symptomName 
            ? { ...s, severity, confidence: SEVERITY_MAP[severity] }
            : s
        )
      })),

      setResults: (results) => set({ 
        results, 
        analysisComplete: true 
      }),

      setLoading: (type, value) => set({ 
        [type === 'extract' ? 'isExtracting' : 'isAnalyzing']: value 
      }),

      setError: (error) => set({ error }),

      setShowRegisterPrompt: (show) => set({ showRegisterPrompt: show }),

      // Reset for new analysis
      resetFlow: () => set({
        currentStep: 1,
        inputText: '',
        demographics: { age: '', gender: '' },
        vitals: { hr: '', sbp: '', dbp: '', temp: '', rr: '', o2: '' },
        vitalStatuses: { hr: null, sbp: null, dbp: null, temp: null, rr: null, o2: null },
        symptoms: [],
        suggestedSymptoms: [],
        extractionConfidence: 0,
        results: null,
        analysisComplete: false,
        isExtracting: false,
        isAnalyzing: false,
        error: null,
        showRegisterPrompt: false,
      }),

      // Check if user has unsaved results
      hasUnsavedResults: () => {
        const state = get()
        return state.analysisComplete && state.results !== null
      },
    }),
    {
      name: 'triage-flow-storage',
      // Only persist across tab closes, not browser closes
      // Using sessionStorage instead of localStorage
      storage: {
        getItem: (name) => {
          const str = sessionStorage.getItem(name)
          return str ? JSON.parse(str) : null
        },
        setItem: (name, value) => {
          sessionStorage.setItem(name, JSON.stringify(value))
        },
        removeItem: (name) => {
          sessionStorage.removeItem(name)
        },
      },
    }
  )
)
