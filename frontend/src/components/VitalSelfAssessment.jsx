import React, { useState } from 'react'
import { 
  Heart, 
  Wind, 
  Thermometer, 
  Activity, 
  Droplets,
  ChevronDown, 
  ChevronUp,
  Check,
  HelpCircle,
  AlertCircle,
  Info
} from 'lucide-react'

// Configuration for each vital sign
const VITAL_CONFIG = {
  hr: {
    label: 'Heart Rate / Pulse',
    icon: Heart,
    unit: 'bpm',
    normalRange: '60-100',
    absMin: 20,
    absMax: 250,
    canSelfAssess: true,
    question: 'How does your heartbeat feel right now?',
    options: [
      { value: 'normal', label: 'Normal - feels regular', emoji: '✓' },
      { value: 'fast', label: 'Fast or racing', emoji: '⚡' },
      { value: 'slow', label: 'Slow or weak', emoji: '🔻' },
      { value: 'irregular', label: 'Skipping beats / irregular', emoji: '💢' },
    ],
    instructions: {
      title: 'How to Check Your Pulse',
      steps: [
        'Sit quietly for 2-3 minutes first',
        'Place two fingers on your inner wrist (thumb side)',
        'Count the beats for 15 seconds',
        'Multiply by 4 to get beats per minute',
      ],
      tip: 'Can\'t find pulse? Try the side of your neck below your jaw.',
    },
  },
  rr: {
    label: 'Breathing Rate',
    icon: Wind,
    unit: '/min',
    normalRange: '12-20',
    absMin: 5,
    absMax: 60,
    canSelfAssess: true,
    question: 'How is your breathing right now?',
    options: [
      { value: 'normal', label: 'Normal - easy and comfortable', emoji: '✓' },
      { value: 'fast', label: 'Faster than usual', emoji: '⚡' },
      { value: 'hard', label: 'Difficulty breathing', emoji: '⚠️' },
      { value: 'shallow', label: 'Shallow or labored', emoji: '🔻' },
    ],
    instructions: {
      title: 'How to Count Breaths',
      steps: [
        'Relax and breathe naturally',
        'Count each full breath (inhale + exhale) for 1 minute',
        'Or count for 30 seconds and multiply by 2',
      ],
      tip: 'Have someone else count if possible - breathing often changes when you focus on it.',
    },
  },
  temp: {
    label: 'Temperature',
    icon: Thermometer,
    unit: '°F',
    normalRange: '97-99',
    absMin: 90,
    absMax: 110,
    canSelfAssess: true,
    question: 'How do you feel temperature-wise?',
    options: [
      { value: 'normal', label: 'Normal - not hot or cold', emoji: '✓' },
      { value: 'hot', label: 'Feel hot or feverish', emoji: '🔥' },
      { value: 'chills', label: 'Having chills', emoji: '❄️' },
      { value: 'sweating', label: 'Sweating unusually', emoji: '💧' },
    ],
    instructions: {
      title: 'Checking for Fever',
      steps: [
        'Touch your forehead with the back of your hand',
        'Compare to someone else\'s forehead if available',
        'Check if cheeks or neck feel hot',
      ],
      tip: 'Use a thermometer if available for accurate reading.',
    },
    hasDevice: true,
    deviceQuestion: 'Do you have a thermometer?',
  },
  sbp: {
    label: 'Blood Pressure (Systolic)',
    icon: Activity,
    unit: 'mmHg',
    normalRange: '90-120',
    absMin: 50,
    absMax: 250,
    canSelfAssess: false,
    requiresDevice: true,
    deviceQuestion: 'Do you have a home blood pressure monitor?',
  },
  dbp: {
    label: 'Blood Pressure (Diastolic)',
    icon: Activity,
    unit: 'mmHg',
    normalRange: '60-80',
    absMin: 30,
    absMax: 150,
    canSelfAssess: false,
    requiresDevice: true,
    linkedTo: 'sbp', // Skip if sbp device question answered
  },
  o2: {
    label: 'Oxygen Saturation',
    icon: Droplets,
    unit: '%',
    normalRange: '95-100',
    absMin: 50,
    absMax: 100,
    canSelfAssess: false,
    requiresDevice: true,
    deviceQuestion: 'Do you have a pulse oximeter (finger sensor)?',
  },
}

// Status values for backend
const STATUS = {
  NORMAL: 'self_reported_normal',
  ABNORMAL: 'self_reported_abnormal', 
  NO_DEVICE: 'no_device',
  MEASURED: 'measured',
  SKIPPED: 'skipped',
}

// Normal values for each vital
const NORMAL_VALUES = {
  hr: 80,
  rr: 16,
  temp: 98.6,
  sbp: 110,
  dbp: 70,
  o2: 98,
}

// Value mappings for each option
const OPTION_VALUES = {
  hr: {
    normal: 80,
    fast: 120,      // Tachycardia
    slow: 50,       // Bradycardia
    irregular: 90,  // Normal rate but irregular rhythm
  },
  rr: {
    normal: 16,
    fast: 26,       // Tachypnea
    hard: 28,       // Labored breathing (higher rate)
    shallow: 24,    // Shallow breathing
  },
  temp: {
    normal: 98.6,
    hot: 101.5,     // Fever
    chills: 100.8,  // Low-grade fever with chills
    sweating: 99.5, // Slightly elevated
  },
}

// Single vital assessment card
function VitalCard({ 
  vitalKey, 
  value, 
  status, 
  onChange, 
  onStatusChange,
  expandedVital,
  setExpandedVital,
  bpDeviceAvailable,
  setBpDeviceAvailable,
  dbpValue, // Add DBP value prop for BP card
}) {
  const config = VITAL_CONFIG[vitalKey]
  const [showInstructions, setShowInstructions] = useState(false)
  const [selectedOption, setSelectedOption] = useState(null)
  
  if (!config) return null
  
  // Skip DBP if it's linked to SBP (BP is handled as a pair)
  if (config.linkedTo) return null
  
  const Icon = config.icon
  const isExpanded = expandedVital === vitalKey
  const hasValue = value !== '' && value !== null && value !== undefined
  const isNormal = status === STATUS.NORMAL
  const isAbnormal = selectedOption && selectedOption !== 'normal'
  const needsDevice = config.requiresDevice
  
  // Determine display state
  const getStatusBadge = () => {
    if (hasValue) return { text: `${value} ${config.unit}`, color: 'teal' }
    if (isNormal) {
      // Show the actual normal value when status is normal
      const normalValue = NORMAL_VALUES[vitalKey]
      return { text: `${normalValue} ${config.unit} (Normal)`, color: 'emerald' }
    }
    if (status === STATUS.NO_DEVICE) return { text: 'No device', color: 'slate' }
    if (status === STATUS.SKIPPED) return { text: 'Skipped', color: 'slate' }
    return null
  }
  
  const badge = getStatusBadge()
  
  // Handle self-assessment option selection
  const handleOptionSelect = (optionValue) => {
    setSelectedOption(optionValue)
    
    // Get the predefined value for this option
    const optionMapping = OPTION_VALUES[vitalKey]
    const prefilledValue = optionMapping?.[optionValue]
    
    if (prefilledValue !== undefined) {
      // Fill in the predefined value for this option
      onChange(vitalKey, prefilledValue.toString())
      
      // Set appropriate status
      if (optionValue === 'normal') {
        onStatusChange(vitalKey, STATUS.NORMAL)
      } else {
        onStatusChange(vitalKey, STATUS.ABNORMAL)
      }
      
      // Show input field so user can edit if needed
      setShowInstructions(true)
    } else {
      // No predefined value - just show measurement instructions
      onStatusChange(vitalKey, STATUS.ABNORMAL)
      setShowInstructions(true)
    }
  }
  
  // Handle device availability for BP/O2
  const handleDeviceResponse = (hasDevice) => {
    if (hasDevice) {
      // Fill in normal values and show input fields for editing
      const normalValue = NORMAL_VALUES[vitalKey]
      onChange(vitalKey, normalValue.toString())
      onStatusChange(vitalKey, STATUS.MEASURED)
      if (vitalKey === 'sbp') {
        // Also fill DBP normal value
        onChange('dbp', NORMAL_VALUES.dbp.toString())
        onStatusChange('dbp', STATUS.MEASURED)
        setBpDeviceAvailable(true)
      }
      setShowInstructions(true)
    } else {
      // No device - skip this vital
      onStatusChange(vitalKey, STATUS.NO_DEVICE)
      onChange(vitalKey, '')
      if (vitalKey === 'sbp') {
        // Also skip DBP
        onStatusChange('dbp', STATUS.NO_DEVICE)
        onChange('dbp', '')
        setBpDeviceAvailable(false)
      }
      setExpandedVital(null)
    }
  }
  
  // Handle numeric input
  const handleValueChange = (e) => {
    const newValue = e.target.value
    if (newValue === '' || !isNaN(parseFloat(newValue))) {
      onChange(vitalKey, newValue)
      if (newValue !== '') {
        onStatusChange(vitalKey, STATUS.MEASURED)
      }
    }
  }
  
  // Validate input
  const numValue = parseFloat(value)
  const isInvalid = hasValue && (numValue < config.absMin || numValue > config.absMax)

  return (
    <div className={`border-2 rounded-xl transition-all duration-200 overflow-hidden
      ${isExpanded 
        ? 'border-teal-400 dark:border-teal-500 bg-white dark:bg-slate-800' 
        : badge 
          ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50'
          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
      }`}
    >
      {/* Header - always visible */}
      <button
        onClick={() => setExpandedVital(isExpanded ? null : vitalKey)}
        className="w-full px-4 py-3 flex items-center justify-between text-left"
      >
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg flex items-center justify-center
            ${badge?.color === 'teal' || badge?.color === 'emerald'
              ? 'bg-teal-100 dark:bg-teal-900/30'
              : 'bg-slate-100 dark:bg-slate-700'
            }`}
          >
            <Icon className={`
              ${badge?.color === 'teal' || badge?.color === 'emerald'
                ? 'text-teal-600 dark:text-teal-400'
                : 'text-slate-500 dark:text-slate-400'
              }`} 
              size={20} 
            />
          </div>
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              {vitalKey === 'sbp' ? 'Blood Pressure' : config.label}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Normal: {vitalKey === 'sbp' ? '90-120 / 60-80' : config.normalRange} {config.unit}
            </p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {badge && (
            <span className={`px-2 py-1 rounded-lg text-sm font-medium
              ${badge.color === 'teal' ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400' : ''}
              ${badge.color === 'emerald' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : ''}
              ${badge.color === 'slate' ? 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-400' : ''}
            `}>
              {badge.color === 'emerald' && <Check size={14} className="inline mr-1" />}
              {badge.text}
            </span>
          )}
          {isExpanded ? (
            <ChevronUp className="text-slate-400" size={20} />
          ) : (
            <ChevronDown className="text-slate-400" size={20} />
          )}
        </div>
      </button>
      
      {/* Expanded content */}
      {isExpanded && (
        <div className="px-4 pb-4 border-t border-slate-100 dark:border-slate-700 pt-4">
          {/* Self-assessable vitals (HR, RR, Temp) */}
          {config.canSelfAssess && !showInstructions && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {config.question}
              </p>
              <div className="grid gap-2">
                {config.options.map((option) => (
                  <button
                    key={option.value}
                    onClick={() => handleOptionSelect(option.value)}
                    className={`w-full px-4 py-3 rounded-xl border-2 text-left flex items-center gap-3 transition-all
                      ${selectedOption === option.value 
                        ? option.value === 'normal'
                          ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-900/20'
                          : 'border-amber-400 bg-amber-50 dark:bg-amber-900/20'
                        : 'border-slate-200 dark:border-slate-600 hover:border-slate-300 dark:hover:border-slate-500'
                      }`}
                  >
                    <span className="text-xl">{option.emoji}</span>
                    <span className={`font-medium ${
                      selectedOption === option.value 
                        ? option.value === 'normal'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}>
                      {option.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          
          {/* Device-required vitals (BP, O2) */}
          {needsDevice && !showInstructions && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {config.deviceQuestion}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => handleDeviceResponse(true)}
                  className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-600 
                    hover:border-teal-400 dark:hover:border-teal-500 transition-colors
                    text-slate-700 dark:text-slate-300 font-medium"
                >
                  ✓ Yes, I have one
                </button>
                <button
                  onClick={() => handleDeviceResponse(false)}
                  className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-600 
                    hover:border-slate-300 dark:hover:border-slate-500 transition-colors
                    text-slate-700 dark:text-slate-300 font-medium"
                >
                  ✗ No device
                </button>
              </div>
            </div>
          )}
          
          {/* Measurement instructions + input */}
          {showInstructions && (
            <div className="space-y-4">
              {/* Instructions (for self-assessable vitals) */}
              {config.instructions && isAbnormal && (
                <div className="p-3 bg-amber-50 dark:bg-amber-900/20 rounded-xl">
                  <div className="flex items-start gap-2 mb-2">
                    <AlertCircle className="text-amber-600 flex-shrink-0 mt-0.5" size={16} />
                    <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
                      Please measure for more accuracy
                    </p>
                  </div>
                  <div className="ml-6">
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                      {config.instructions.title}:
                    </p>
                    <ol className="text-sm text-slate-600 dark:text-slate-400 space-y-1 list-decimal list-inside">
                      {config.instructions.steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                    {config.instructions.tip && (
                      <p className="text-xs text-slate-500 dark:text-slate-500 mt-2 italic">
                        💡 {config.instructions.tip}
                      </p>
                    )}
                  </div>
                </div>
              )}
              
              {/* Info message for selections */}
              {config.canSelfAssess && (isNormal || isAbnormal) && (
                <div className={`p-3 rounded-xl ${
                  isNormal 
                    ? 'bg-emerald-50 dark:bg-emerald-900/20' 
                    : 'bg-amber-50 dark:bg-amber-900/20'
                }`}>
                  <div className="flex items-start gap-2">
                    <Info className={`flex-shrink-0 mt-0.5 ${
                      isNormal 
                        ? 'text-emerald-600' 
                        : 'text-amber-600'
                    }`} size={16} />
                    <p className={`text-sm ${
                      isNormal 
                        ? 'text-emerald-700 dark:text-emerald-400' 
                        : 'text-amber-700 dark:text-amber-400'
                    }`}>
                      Estimated value pre-filled based on your selection. You can edit it if you have an actual measurement.
                    </p>
                  </div>
                </div>
              )}
              
              {/* Numeric input */}
              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                  {vitalKey === 'sbp' ? 'Enter your blood pressure' : `Enter your ${config.label.toLowerCase()}`}
                </label>
                
                {vitalKey === 'sbp' ? (
                  // Blood pressure: two inputs
                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <input
                        type="number"
                        value={value}
                        onChange={handleValueChange}
                        placeholder="120"
                        className={`w-full px-4 py-3 text-lg rounded-xl border-2 
                          ${isInvalid ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}
                          bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-center
                          focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent`}
                      />
                      <p className="text-xs text-center text-slate-500 mt-1">Systolic (top)</p>
                    </div>
                    <span className="text-2xl text-slate-400">/</span>
                    <div className="flex-1">
                      <input
                        type="number"
                        value={dbpValue || ''}
                        onChange={(e) => {
                          onChange('dbp', e.target.value)
                          if (e.target.value !== '') {
                            onStatusChange('dbp', STATUS.MEASURED)
                          }
                        }}
                        placeholder="80"
                        className="w-full px-4 py-3 text-lg rounded-xl border-2 border-slate-200 dark:border-slate-700
                          bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-center
                          focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
                      />
                      <p className="text-xs text-center text-slate-500 mt-1">Diastolic (bottom)</p>
                    </div>
                    <span className="text-sm text-slate-400 ml-2">mmHg</span>
                  </div>
                ) : (
                  // Single input for other vitals
                  <div className="relative">
                    <input
                      type="number"
                      value={value}
                      onChange={handleValueChange}
                      placeholder={config.normalRange.split('-')[0]}
                      className={`w-full px-4 py-3 pr-16 text-lg rounded-xl border-2 
                        ${isInvalid ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'}
                        bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100
                        focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent`}
                    />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm">
                      {config.unit}
                    </span>
                  </div>
                )}
                
                {isInvalid && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    Please enter a valid value ({config.absMin}-{config.absMax})
                  </p>
                )}
              </div>
              
              {/* Skip option for self-assessable */}
              {config.canSelfAssess && (
                <button
                  onClick={() => {
                    setShowInstructions(false)
                    setSelectedOption(null)
                    onChange(vitalKey, '')
                    onStatusChange(vitalKey, STATUS.SKIPPED)
                    setExpandedVital(null)
                  }}
                  className="w-full text-center text-sm text-slate-500 hover:text-slate-700 
                    dark:text-slate-400 dark:hover:text-slate-300 py-2"
                >
                  Skip measurement →
                </button>
              )}
              
              {/* Done button */}
              {/* For BP, require both SBP and DBP */}
              {vitalKey === 'sbp' ? (
                hasValue && dbpValue && !isInvalid && (
                  <button
                    onClick={() => setExpandedVital(null)}
                    className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium transition-colors"
                  >
                    Done ✓
                  </button>
                )
              ) : (
                hasValue && !isInvalid && (
                  <button
                    onClick={() => setExpandedVital(null)}
                    className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-medium transition-colors"
                  >
                    Done ✓
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Main component
export default function VitalSelfAssessment({ vitals, vitalStatuses, updateVitals, updateVitalStatus }) {
  const [expandedVital, setExpandedVital] = useState(null)
  const [bpDeviceAvailable, setBpDeviceAvailable] = useState(false)
  
  // Order of vitals to display (DBP is handled within SBP card)
  const vitalOrder = ['hr', 'rr', 'temp', 'sbp', 'o2']
  
  // Count completed vitals
  const completedCount = vitalOrder.filter(key => {
    const value = vitals[key]
    const status = vitalStatuses[key]
    return (value !== '' && value !== null && value !== undefined) || 
           status === STATUS.NORMAL || 
           status === STATUS.NO_DEVICE
  }).length
  
  return (
    <div className="space-y-4">
      {/* Header with progress */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Info className="text-teal-600" size={16} />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Answer simple questions - only measure if abnormal
          </p>
        </div>
        <span className="text-sm text-slate-500 dark:text-slate-400">
          {completedCount}/{vitalOrder.length} complete
        </span>
      </div>
      
      {/* Vital cards */}
      <div className="space-y-2">
        {vitalOrder.map(key => (
          <VitalCard
            key={key}
            vitalKey={key}
            value={vitals[key]}
            status={vitalStatuses[key]}
            onChange={updateVitals}
            onStatusChange={updateVitalStatus}
            expandedVital={expandedVital}
            setExpandedVital={setExpandedVital}
            bpDeviceAvailable={bpDeviceAvailable}
            setBpDeviceAvailable={setBpDeviceAvailable}
            dbpValue={vitals.dbp} // Pass DBP value for blood pressure card
          />
        ))}
      </div>
      
      {/* Quick skip all option */}
      {completedCount === 0 && (
        <button
          onClick={() => {
            vitalOrder.forEach(key => {
              updateVitalStatus(key, STATUS.SKIPPED)
              updateVitals(key, '')
            })
            updateVitalStatus('dbp', STATUS.SKIPPED)
          }}
          className="w-full text-center text-sm text-slate-500 hover:text-slate-700 
            dark:text-slate-400 dark:hover:text-slate-300 py-2 border-2 border-dashed 
            border-slate-200 dark:border-slate-700 rounded-xl hover:border-slate-300 
            dark:hover:border-slate-600 transition-colors"
        >
          Skip all vital signs →
        </button>
      )}
    </div>
  )
}

// Export status constants for use in parent components
export { STATUS as VITAL_STATUS }
