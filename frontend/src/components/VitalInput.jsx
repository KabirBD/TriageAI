import React from 'react'
import { Info } from 'lucide-react'

// Normal ranges for vitals
const VITAL_RANGES = {
  hr: { label: 'Heart Rate', unit: 'bpm', min: 60, max: 100, absMin: 20, absMax: 250 },
  sbp: { label: 'Systolic BP', unit: 'mmHg', min: 90, max: 120, absMin: 50, absMax: 250 },
  dbp: { label: 'Diastolic BP', unit: 'mmHg', min: 60, max: 80, absMin: 30, absMax: 150 },
  temp: { label: 'Temperature', unit: '°F', min: 97, max: 99, absMin: 90, absMax: 110 },
  rr: { label: 'Respiratory Rate', unit: '/min', min: 12, max: 20, absMin: 5, absMax: 60 },
  o2: { label: 'Oxygen Saturation', unit: '%', min: 95, max: 100, absMin: 50, absMax: 100 },
}

export default function VitalInput({ 
  name, 
  value, 
  onChange, 
  error = null,
  showHint = true 
}) {
  const config = VITAL_RANGES[name]
  if (!config) return null

  const numValue = parseFloat(value)
  const isOutOfRange = !isNaN(numValue) && (numValue < config.min || numValue > config.max)
  const isInvalid = !isNaN(numValue) && (numValue < config.absMin || numValue > config.absMax)

  const handleChange = (e) => {
    const newValue = e.target.value
    // Allow empty or valid numbers only
    if (newValue === '' || !isNaN(parseFloat(newValue))) {
      onChange(name, newValue)
    }
  }

  return (
    <div className="space-y-1">
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
        {config.label}
      </label>
      <div className="relative">
        <input
          type="number"
          value={value}
          onChange={handleChange}
          placeholder={`${config.min}-${config.max}`}
          className={`w-full px-4 py-3 pr-16 text-lg rounded-xl border-2 transition-colors
            ${isInvalid 
              ? 'border-rose-400 bg-rose-50 dark:bg-rose-900/20' 
              : isOutOfRange 
                ? 'border-amber-400 bg-amber-50 dark:bg-amber-900/20'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800'
            }
            focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
            text-slate-900 dark:text-slate-100
          `}
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 text-sm">
          {config.unit}
        </span>
      </div>
      
      {/* Hint text */}
      {showHint && (
        <div className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
          <Info size={12} />
          <span>Normal: {config.min}-{config.max} {config.unit}</span>
        </div>
      )}

      {/* Validation messages */}
      {isInvalid && (
        <p className="text-xs text-rose-600 dark:text-rose-400">
          Please enter a valid value ({config.absMin}-{config.absMax})
        </p>
      )}
      {error && (
        <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}
    </div>
  )
}

// Export ranges for validation
export { VITAL_RANGES }
