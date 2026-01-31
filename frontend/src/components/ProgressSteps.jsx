import React from 'react'
import { Check } from 'lucide-react'

export default function ProgressSteps({ currentStep = 1 }) {
  const steps = [
    { number: 1, label: 'Describe' },
    { number: 2, label: 'Review' },
    { number: 3, label: 'Results' },
  ]

  return (
    <div className="w-full max-w-md mx-auto mb-8">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => (
          <React.Fragment key={step.number}>
            {/* Step circle */}
            <div className="flex flex-col items-center">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg transition-all duration-300 ${
                  currentStep > step.number
                    ? 'bg-teal-600 text-white'
                    : currentStep === step.number
                    ? 'bg-teal-600 text-white ring-4 ring-teal-200 dark:ring-teal-900'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {currentStep > step.number ? (
                  <Check size={20} strokeWidth={3} />
                ) : (
                  step.number
                )}
              </div>
              <span
                className={`mt-2 text-sm font-medium ${
                  currentStep >= step.number
                    ? 'text-teal-600 dark:text-teal-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </div>

            {/* Connector line */}
            {index < steps.length - 1 && (
              <div
                className={`flex-1 h-1 mx-3 rounded-full transition-all duration-300 ${
                  currentStep > step.number
                    ? 'bg-teal-600'
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            )}
          </React.Fragment>
        ))}
      </div>
    </div>
  )
}
