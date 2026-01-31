import React, { useState, useRef, useEffect } from 'react'
import { Search, Plus, X, ChevronDown } from 'lucide-react'

// Symptoms that warrant severity selection (pain, fever, quantifiable symptoms)
const SEVERITY_RELEVANT_SYMPTOMS = new Set([
  'cc_chestpain', 'cc_abdominalpain', 'cc_headache', 'cc_backpain', 'cc_pain',
  'cc_neckpain', 'cc_shoulderpain', 'cc_kneepain', 'cc_hippain', 'cc_legpain',
  'cc_armpain', 'cc_handpain', 'cc_footpain', 'cc_jawpain', 'cc_earpain',
  'cc_eyepain', 'cc_facialpain', 'cc_flankpain', 'cc_groinpain', 'cc_pelvicpain',
  'cc_ribpain', 'cc_testiclepain', 'cc_toepain', 'cc_wristpain', 'cc_dentalpain',
  'cc_epigastricpain', 'cc_fingerpain', 'cc_elbowpain', 'cc_anklepain',
  'cc_fever', 'cc_feverimmunocompromised', 'cc_chills',
  'cc_shortnessofbreath', 'cc_breathingdifficulty', 'cc_dyspnea', 'cc_respiratorydistress',
  'cc_dizziness', 'cc_nausea', 'cc_emesis', 'cc_weakness', 'cc_fatigue',
  'cc_cough', 'cc_palpitations', 'cc_anxiety', 'cc_confusion',
  'cc_swelling', 'cc_edema', 'cc_rash', 'cc_numbness',
])

const shouldShowSeverity = (symptomName) => {
  return SEVERITY_RELEVANT_SYMPTOMS.has(symptomName)
}

export default function SymptomSelector({
  symptoms = [],           // Currently selected symptoms
  suggestedSymptoms = [],  // LLM suggestions
  canonicalSymptoms = [],  // Full searchable list
  onAddSymptom,
  onRemoveSymptom,
  onSeverityChange,
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(true)
  const searchRef = useRef(null)
  const dropdownRef = useRef(null)

  // Filter canonical symptoms based on search
  const filteredSymptoms = canonicalSymptoms
    .filter(s => {
      const searchLower = searchTerm.toLowerCase()
      const symptomLower = s.toLowerCase().replace('cc_', '').replace(/_/g, ' ')
      return symptomLower.includes(searchLower)
    })
    .filter(s => !symptoms.some(sel => sel.name === s))
    .slice(0, 10)

  // Filter suggestions that aren't already added
  const availableSuggestions = suggestedSymptoms
    .filter(s => !symptoms.some(sel => sel.name === s))

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const formatSymptomName = (name) => {
    return name
      .replace('cc_', '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, c => c.toUpperCase())
  }

  const severityColors = {
    mild: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
    moderate: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
    severe: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400',
  }

  return (
    <div className="space-y-4">
      {/* Current symptoms list */}
      {symptoms.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Your Symptoms
          </p>
          <div className="space-y-2">
            {symptoms.map((symptom) => (
              <div
                key={symptom.name}
                className="flex items-center gap-3 p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700"
              >
                {/* Symptom name */}
                <span className="flex-1 font-medium text-slate-900 dark:text-slate-100">
                  {formatSymptomName(symptom.name)}
                </span>

                {/* Severity selector - only for relevant symptoms */}
                {shouldShowSeverity(symptom.name) ? (
                  <div className="flex gap-1">
                    {['mild', 'moderate', 'severe'].map((severity) => (
                      <button
                        key={severity}
                        onClick={() => onSeverityChange(symptom.name, severity)}
                        className={`px-3 py-1 text-sm font-medium rounded-lg transition-all ${
                          symptom.severity === severity
                            ? severityColors[severity]
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600'
                        }`}
                      >
                        {severity.charAt(0).toUpperCase() + severity.slice(1)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-slate-400 dark:text-slate-500 px-2">
                    Present
                  </span>
                )}

                {/* Remove button */}
                <button
                  onClick={() => onRemoveSymptom(symptom.name)}
                  className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                  aria-label="Remove symptom"
                >
                  <X size={18} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Suggested symptoms */}
      {availableSuggestions.length > 0 && showSuggestions && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              You might also have:
            </p>
            <button
              onClick={() => setShowSuggestions(false)}
              className="text-xs text-slate-400 hover:text-slate-600"
            >
              Hide
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {availableSuggestions.map((symptom) => (
              <button
                key={symptom}
                onClick={() => onAddSymptom(symptom)}
                className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium 
                  bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-400 
                  rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-colors"
              >
                <Plus size={14} />
                {formatSymptomName(symptom)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Search for more symptoms */}
      <div className="relative" ref={dropdownRef}>
        <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
          Add more symptoms
        </p>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            ref={searchRef}
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={() => setIsSearchOpen(true)}
            placeholder="Search symptoms..."
            className="w-full pl-11 pr-4 py-3 text-lg rounded-xl border-2 border-slate-200 dark:border-slate-700 
              bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100
              focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
              placeholder:text-slate-400"
          />
          <ChevronDown 
            className={`absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 transition-transform ${isSearchOpen ? 'rotate-180' : ''}`} 
            size={18} 
          />
        </div>

        {/* Dropdown */}
        {isSearchOpen && (
          <div className="absolute z-20 w-full mt-2 bg-white dark:bg-slate-800 rounded-xl shadow-lg border border-slate-200 dark:border-slate-700 max-h-60 overflow-y-auto">
            {filteredSymptoms.length > 0 ? (
              filteredSymptoms.map((symptom) => (
                <button
                  key={symptom}
                  onClick={() => {
                    onAddSymptom(symptom)
                    setSearchTerm('')
                    setIsSearchOpen(false)
                  }}
                  className="w-full px-4 py-3 text-left text-slate-700 dark:text-slate-200 
                    hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors
                    border-b border-slate-100 dark:border-slate-700 last:border-0"
                >
                  {formatSymptomName(symptom)}
                </button>
              ))
            ) : (
              <p className="px-4 py-3 text-slate-500 dark:text-slate-400 text-center">
                {searchTerm ? 'No symptoms found' : 'Type to search...'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
