import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Mic, ArrowRight, AlertCircle, Loader2, Heart } from 'lucide-react'
import ProgressSteps from '../components/ProgressSteps'
import VoiceRecorder from '../components/VoiceRecorder'
import { useTriageFlowStore } from '../store/triageFlow'
import { useAuthStore } from '../store/auth'
import { triageAPI } from '../api/endpoints'

const MAX_CHARS = 400

export default function TriageStep1() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const {
    inputText,
    setInputText,
    setExtractionData,
    setStep,
    setLoading,
    setError,
    isExtracting,
    error,
    hasUnsavedResults,
    setShowRegisterPrompt,
    resetFlow,
  } = useTriageFlowStore()

  const [showPrompt, setShowPrompt] = useState(false)

  // Check for unsaved results on mount
  useEffect(() => {
    if (hasUnsavedResults() && !user) {
      setShowPrompt(true)
    }
  }, [])

  const handleSubmit = async () => {
    const text = (inputText || '').trim()
    
    if (!text || text.length < 10) {
      setError('Please describe your symptoms in at least 10 characters.')
      return
    }

    setError(null)
    setLoading('extract', true)

    try {
      const response = await triageAPI.extractFeatures(text)
      const data = response.data

      // Transform extracted features to our format
      const symptoms = []
      const extracted = data.extracted_features || {}
      
      // Extract symptoms from the response
      for (const [key, value] of Object.entries(extracted)) {
        if (key.startsWith('cc_') && value > 0.3) {
          symptoms.push({
            name: key,
            severity: value >= 0.75 ? 'severe' : value >= 0.45 ? 'moderate' : 'mild',
            confidence: value,
            isUserAdded: false,
          })
        }
      }

      // Extract demographics
      const demographics = {
        age: extracted.triage_patient_age || data.demographics?.age || '',
        gender: extracted.triage_patient_gender || data.demographics?.gender || '',
      }

      // Extract vitals
      const vitals = {
        hr: extracted.triage_vital_hr || '',
        sbp: extracted.triage_vital_sbp || '',
        dbp: extracted.triage_vital_dbp || '',
        temp: extracted.triage_vital_temp || '',
        rr: extracted.triage_vital_rr || '',
        o2: extracted.triage_vital_o2 || '',
      }

      // Generate suggested symptoms (LLM would provide these)
      const suggestedSymptoms = data.suggested_symptoms || []

      setExtractionData({
        demographics,
        vitals,
        symptoms,
        suggestedSymptoms,
        confidence: data.extraction_confidence || 0.7,
      })

      setStep(2)
      navigate('/triage/review')
    } catch (err) {
      console.error('Extraction error:', err)
      setError('Our analysis service is temporarily unavailable. Please try again or continue with basic assessment.')
    } finally {
      setLoading('extract', false)
    }
  }

  const handleNewAnalysis = () => {
    if (!user) {
      setShowRegisterPrompt(true)
    }
    resetFlow()
    setShowPrompt(false)
  }

  const handleContinuePrevious = () => {
    setShowPrompt(false)
    navigate('/triage/results')
  }

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col">
      {/* Unsaved results prompt */}
      {showPrompt && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 max-w-md w-full shadow-xl">
            <div className="text-center mb-4">
              <div className="w-16 h-16 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle size={32} className="text-amber-600" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">
                You Have Unsaved Results
              </h3>
              <p className="text-slate-600 dark:text-slate-400">
                Starting a new analysis will clear your previous results. 
                Register to save your results permanently.
              </p>
            </div>
            <div className="space-y-3">
              <button
                onClick={handleContinuePrevious}
                className="w-full btn-primary"
              >
                View Previous Results
              </button>
              <button
                onClick={() => navigate('/register')}
                className="w-full btn-secondary"
              >
                Register to Save
              </button>
              <button
                onClick={handleNewAnalysis}
                className="w-full text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 py-2"
              >
                Start New Analysis Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-teal-500 to-teal-700 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-teal-500/30">
            <Heart size={32} className="text-white" fill="currentColor" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            How are you feeling?
          </h1>
          <p className="text-slate-600 dark:text-slate-400 mt-2">
            Describe your symptoms and we'll help assess your situation
          </p>
        </div>

        {/* Progress Steps */}
        <ProgressSteps currentStep={1} />

        {/* Input Area */}
        <div className="w-full max-w-lg">
          <div className="relative">
            <textarea
              value={inputText || ''}
              onChange={(e) => {
                if (e.target.value.length <= MAX_CHARS) {
                  setInputText(e.target.value)
                  setError(null)
                }
              }}
              placeholder="Example: I'm 45 years old, male. I have a fever of 100°F and feeling dizzy since yesterday morning..."
              className="w-full h-40 px-4 py-4 text-lg rounded-2xl border-2 border-slate-200 dark:border-slate-700 
                bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100
                focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent
                placeholder:text-slate-400 resize-none"
              disabled={isExtracting}
            />
            
            {/* Character count */}
            <div className="absolute bottom-3 right-3 flex items-center gap-2">
              <span className={`text-sm ${((inputText || '').length) >= MAX_CHARS * 0.9 ? 'text-amber-500' : 'text-slate-400'}`}>
                {(inputText || '').length}/{MAX_CHARS}
              </span>
            </div>
          </div>

          {/* Voice input */}
          <div className="flex items-center justify-center mt-6">
            <VoiceRecorder
              onTranscript={(text) => {
                // Append new text to existing text with proper spacing
                setInputText(prevText => {
                  // Ensure prevText is a string
                  const current = typeof prevText === 'string' ? prevText : ''
                  const trimmedPrev = current.trim()
                  const combined = trimmedPrev 
                    ? `${trimmedPrev} ${text}` 
                    : text
                  return combined.slice(0, MAX_CHARS)
                })
                setError(null)
              }}
              disabled={isExtracting}
            />
          </div>

          {/* Helper text */}
          <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-3">
            Text appears as you speak • Click mic again to stop
          </p>

          {/* Error message */}
          {error && (
            <div className="mt-4 p-4 bg-rose-50 dark:bg-rose-900/20 rounded-xl flex items-start gap-3">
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

          {/* Submit button */}
          <button
            onClick={handleSubmit}
            disabled={isExtracting || !(inputText || '').trim() || (inputText || '').trim().length < 10}
            className="w-full mt-6 btn-primary py-4 text-lg flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isExtracting ? (
              <>
                <Loader2 size={22} className="animate-spin" />
                Analyzing your symptoms...
              </>
            ) : (
              <>
                Analyze My Symptoms
                <ArrowRight size={22} />
              </>
            )}
          </button>

          {/* Disclaimer */}
          <p className="text-center text-xs text-slate-500 dark:text-slate-400 mt-4">
            This tool provides general guidance and is not a substitute for professional medical advice.
          </p>
        </div>
      </div>
    </div>
  )
}
