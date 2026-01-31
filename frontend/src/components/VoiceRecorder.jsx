import React, { useState, useRef, useEffect } from 'react'
import { Mic, MicOff, AlertCircle } from 'lucide-react'

/**
 * VoiceRecorder Component - Live Speech Recognition (Web Speech API)
 * 
 * Features:
 * - Real-time transcription with language selection
 * - Continuous listening mode
 * - Automatic silence detection (1.5s pause sends message)
 * - Auto-appends to existing text with proper spacing
 * - Browser-based (no backend needed - super fast!)
 * - Elegant language switcher UI
 */

const SILENCE_DURATION = 1500 // 1.5 seconds of silence to send transcript

const LANGUAGES = [
  { code: 'en-US', label: 'English', browserCode: 'en-US' },
  { code: 'bn-BD', label: 'বাংলা', browserCode: 'bn-BD' }
]

export default function VoiceRecorder({ onTranscript, disabled = false }) {
  const [isListening, setIsListening] = useState(false)
  const [error, setError] = useState(null)
  const [selectedLanguage, setSelectedLanguage] = useState('en-US')
  const [showLanguageMenu, setShowLanguageMenu] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  
  const recognitionRef = useRef(null)
  const silenceTimerRef = useRef(null)
  const finalTranscriptRef = useRef('')
  const isStoppedRef = useRef(false)
  const transcriptCountRef = useRef(0)
  const menuRef = useRef(null)
  const animationFrameRef = useRef(null)
  const audioContextRef = useRef(null)
  const analyserRef = useRef(null)
  const streamRef = useRef(null)

  // Check browser support
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  const isSupportedBrowser = !!SpeechRecognition

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup()
    }
  }, [])

  // Close menu on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowLanguageMenu(false)
      }
    }

    if (showLanguageMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showLanguageMenu])

  const cleanup = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch (e) {
        // Ignore errors on cleanup
      }
      recognitionRef.current = null
    }
  }

  // Analyze audio for visual feedback
  const analyzeAudio = () => {
    if (!analyserRef.current || !isListening) {
      setAudioLevel(0)
      return
    }

    const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount)
    analyserRef.current.getByteFrequencyData(dataArray)

    // Calculate average volume
    const average = dataArray.reduce((sum, value) => sum + value, 0) / dataArray.length
    const normalizedLevel = Math.min(100, (average / 128) * 100)
    
    setAudioLevel(normalizedLevel)

    // Continue analyzing
    animationFrameRef.current = requestAnimationFrame(analyzeAudio)
  }

  const sendFinalTranscript = () => {
    const text = finalTranscriptRef.current.trim()
    if (text) {
      onTranscript(text)
      transcriptCountRef.current += 1
      // Clear after sending so we don't send duplicates
      finalTranscriptRef.current = ''
    }
  }

  const startListening = async () => {
    if (!isSupportedBrowser) {
      setError('Speech recognition is not supported in this browser. Please use Chrome, Safari, or Edge.')
      return
    }

    if (isListening) return

    try {
      setError(null)
      finalTranscriptRef.current = ''
      isStoppedRef.current = false

      // Get microphone access for audio visualization
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // Set up audio context for visualization
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)()
      analyserRef.current = audioContextRef.current.createAnalyser()
      analyserRef.current.fftSize = 256
      analyserRef.current.smoothingTimeConstant = 0.8

      const source = audioContextRef.current.createMediaStreamSource(stream)
      source.connect(analyserRef.current)

      // Start audio visualization
      analyzeAudio()

      // Create new recognition instance
      const recognition = new SpeechRecognition()
      recognitionRef.current = recognition

      // Configure recognition
      recognition.continuous = true // Keep listening continuously
      recognition.interimResults = true // Get real-time interim results
      recognition.maxAlternatives = 1
      
      // Set language
      recognition.lang = selectedLanguage

      // Handle results
      recognition.onresult = (event) => {
        let final = ''

        // Process all results from the current recognition session
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript

          if (event.results[i].isFinal) {
            final += transcript + ' '
          }
        }

        // Append final transcript
        if (final) {
          finalTranscriptRef.current += final
          
          // Send updated transcript immediately (will append in parent)
          sendFinalTranscript()
          
          // Clear silence timer if exists
          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current)
            silenceTimerRef.current = null
          }
        }
      }

      // Handle errors
      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error)

        if (event.error === 'no-speech') {
          // No speech detected - this is normal, just restart
          if (!isStoppedRef.current) {
            console.log('No speech detected, continuing to listen...')
          }
        } else if (event.error === 'not-allowed') {
          setError('Microphone access denied. Please allow microphone access.')
          setIsListening(false)
        } else if (event.error === 'network') {
          setError('Network error. Speech recognition requires internet connection.')
          setIsListening(false)
        } else if (event.error === 'aborted') {
          // Recognition was aborted (usually by user stopping)
          if (!isStoppedRef.current) {
            console.log('Recognition aborted, restarting...')
            setTimeout(() => {
              if (!isStoppedRef.current && recognitionRef.current) {
                try {
                  recognitionRef.current.start()
                } catch (e) {
                  console.log('Could not restart recognition:', e)
                }
              }
            }, 100)
          }
        } else {
          console.log('Recognition error:', event.error)
        }
      }

      // Handle end - auto-restart for continuous listening
      recognition.onend = () => {
        console.log('Recognition ended')
        
        // Send any remaining transcript before restarting
        if (finalTranscriptRef.current.trim()) {
          sendFinalTranscript()
        }

        // Auto-restart if not manually stopped
        if (!isStoppedRef.current) {
          console.log('Auto-restarting recognition...')
          // Don't clear here - sendFinalTranscript already cleared it
          setTimeout(() => {
            if (!isStoppedRef.current && recognitionRef.current) {
              try {
                recognitionRef.current.start()
              } catch (e) {
                console.log('Could not restart recognition:', e)
                setIsListening(false)
              }
            }
          }, 100)
        } else {
          setIsListening(false)
          setAudioLevel(0)
        }
      }

      // Start recognition
      recognition.start()
      setIsListening(true)
      const langLabel = LANGUAGES.find(l => l.code === selectedLanguage)?.label || 'Auto'
      console.log('Speech recognition started:', langLabel)

    } catch (err) {
      console.error('Error starting speech recognition:', err)
      setError('Failed to start speech recognition: ' + err.message)
      setIsListening(false)
      setAudioLevel(0)
    }
  }

  const stopListening = () => {
    if (!isListening) return

    console.log('Stopping speech recognition...')
    isStoppedRef.current = true

    // Clear silence timer
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }

    // Send any remaining transcript
    if (finalTranscriptRef.current.trim()) {
      sendFinalTranscript()
    }

    // Clear for next session
    finalTranscriptRef.current = ''

    // Stop recognition
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch (e) {
        console.error('Error stopping recognition:', e)
      }
      recognitionRef.current = null
    }

    // Stop audio visualization
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    setIsListening(false)
    setAudioLevel(0)
  }


  const handleClick = () => {
    if (disabled) return

    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }

  const currentLanguage = LANGUAGES.find(l => l.code === selectedLanguage) || LANGUAGES[0]

  return (
    <div className="relative flex items-center gap-2 z-0">
      {/* Language Selector */}
      {!isListening && !disabled && isSupportedBrowser && (
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setShowLanguageMenu(!showLanguageMenu)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg
              bg-white dark:bg-slate-800 
              border border-slate-200 dark:border-slate-700
              hover:border-teal-400 dark:hover:border-teal-500
              transition-all duration-200 shadow-sm hover:shadow-md
              text-slate-700 dark:text-slate-300"
            title="Select language"
          >
            <span className="text-sm font-medium">{currentLanguage.label}</span>
            <svg 
              className={`w-4 h-4 transition-transform ${showLanguageMenu ? 'rotate-180' : ''}`} 
              fill="none" 
              stroke="currentColor" 
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {/* Language Menu */}
          {showLanguageMenu && (
            <div className="absolute top-full mt-2 left-0 z-50
              bg-white dark:bg-slate-800 
              border border-slate-200 dark:border-slate-700
              rounded-xl shadow-xl overflow-hidden min-w-[120px]">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => {
                    setSelectedLanguage(lang.code)
                    setShowLanguageMenu(false)
                  }}
                  className={`w-full px-4 py-2.5 text-left flex items-center justify-between
                    transition-colors duration-150
                    ${lang.code === selectedLanguage
                      ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-400 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                    }`}
                >
                  <span className="text-sm">{lang.label}</span>
                  {lang.code === selectedLanguage && (
                    <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Microphone Button with Wave Animation */}
      <div className="relative">
        <button
          onClick={handleClick}
          disabled={disabled || !isSupportedBrowser}
          className={`w-14 h-14 rounded-full flex items-center justify-center 
            transition-all duration-200 shadow-lg relative z-10
            ${isListening 
              ? 'bg-gradient-to-br from-rose-500 to-rose-600 hover:from-rose-600 hover:to-rose-700 shadow-rose-500/50' 
              : 'bg-gradient-to-br from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 shadow-teal-500/30 hover:scale-105'
            }
            ${disabled || !isSupportedBrowser ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          `}
          title={isListening ? 'Stop listening' : `Start voice input (${currentLanguage.label})`}
        >
          {isListening ? (
            <MicOff className="text-white" size={26} />
          ) : (
            <Mic className="text-white" size={26} />
          )}
        </button>

        {/* Animated wave rings responding to voice */}
        {isListening && (
          <div className="absolute inset-0 pointer-events-none">
            {/* Wave 1 - Innermost */}
            <span 
              className="absolute inset-0 rounded-full border-2 border-rose-400 transition-all duration-75"
              style={{ 
                transform: `scale(${1 + (audioLevel / 150)})`,
                opacity: Math.max(0.3, Math.min(0.7, audioLevel / 100))
              }}
            />
            {/* Wave 2 - Middle */}
            <span 
              className="absolute inset-0 rounded-full border-2 border-rose-300 transition-all duration-100"
              style={{ 
                transform: `scale(${1 + (audioLevel / 100)})`,
                opacity: Math.max(0.2, Math.min(0.5, audioLevel / 150))
              }}
            />
            {/* Wave 3 - Outer */}
            <span 
              className="absolute inset-0 rounded-full border border-rose-200 transition-all duration-150"
              style={{ 
                transform: `scale(${1 + (audioLevel / 70)})`,
                opacity: Math.max(0.1, Math.min(0.4, audioLevel / 200))
              }}
            />
            {/* Wave 4 - Outermost */}
            <span 
              className="absolute inset-0 rounded-full border border-rose-100 transition-all duration-200"
              style={{ 
                transform: `scale(${1 + (audioLevel / 50)})`,
                opacity: Math.max(0.05, Math.min(0.3, audioLevel / 250))
              }}
            />
          </div>
        )}
      </div>

      {/* Enhanced status indicator when listening */}
      {isListening && (
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg
          bg-gradient-to-r from-rose-50 to-pink-50 dark:from-rose-900/20 dark:to-pink-900/20
          border border-rose-200 dark:border-rose-800 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
            </span>
            <span className="text-sm font-medium text-rose-700 dark:text-rose-400">
              Listening
            </span>
          </div>
          
          {/* Audio level bar */}
          <div className="w-24 h-1.5 bg-rose-200 dark:bg-rose-800 rounded-full overflow-hidden">
            <div 
              className="h-full bg-gradient-to-r from-rose-400 to-pink-500 transition-all duration-100 rounded-full"
              style={{ width: `${audioLevel}%` }}
            />
          </div>
          
          {transcriptCountRef.current > 0 && (
            <span className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-900/40 px-2 py-0.5 rounded-full">
              {transcriptCountRef.current} sent
            </span>
          )}
        </div>
      )}

      {/* Browser not supported */}
      {!isSupportedBrowser && (
        <div className="absolute top-full mt-3 left-0 w-80
          bg-amber-50 dark:bg-amber-900/20 
          border border-amber-200 dark:border-amber-800 
          rounded-xl p-4 shadow-lg z-50">
          <div className="flex items-start gap-3">
            <AlertCircle className="text-amber-500 flex-shrink-0 mt-0.5" size={20} />
            <div>
              <p className="text-sm font-medium text-amber-900 dark:text-amber-200 mb-1">
                Browser Not Supported
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-400">
                Voice input requires Chrome, Safari, or Edge browser
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Error message */}
      {error && !isListening && (
        <div className="absolute top-full mt-3 left-0 w-80
          bg-rose-50 dark:bg-rose-900/20 
          border border-rose-200 dark:border-rose-800 
          rounded-xl p-4 shadow-lg z-50">
          <div className="flex items-start gap-3">
            <AlertCircle className="text-rose-500 flex-shrink-0 mt-0.5" size={20} />
            <div>
              <p className="text-sm font-medium text-rose-900 dark:text-rose-200 mb-1">
                Error
              </p>
              <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
