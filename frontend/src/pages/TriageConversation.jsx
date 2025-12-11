import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { Send, Loader2, Stethoscope, RotateCcw } from 'lucide-react'
import ESIBadge from '../components/ESIBadge'
import { triageAPI, patientAPI } from '../api/endpoints'

export default function TriageConversation() {
  const { user } = useAuthStore()
  const navigate = useNavigate()
  const [messages, setMessages] = useState([])
  const [inputValue, setInputValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [typing, setTyping] = useState(false)
  const [sessionId, setSessionId] = useState(null)
  const [patientProfile, setPatientProfile] = useState(null)
  const [conversationData, setConversationData] = useState({
    chiefComplaint: null,
    symptoms: [],
    vitals: {},
  })
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  // Initialize session
  useEffect(() => {
    if (user?.id && !sessionId) {
      const urlParams = new URLSearchParams(window.location.search)
      const urlSessionId = urlParams.get('session')
      
      if (urlSessionId) {
        setSessionId(urlSessionId)
        loadSession(urlSessionId)
      } else {
        const newSessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
        setSessionId(newSessionId)
        window.history.pushState({}, '', `?session=${newSessionId}`)
        loadPatientProfile()
      }
    }
  }, [user?.id])

  // Save to localStorage
  useEffect(() => {
    if (user?.id && sessionId && messages.length > 0) {
      const sessionData = {
        sessionId,
        messages,
        conversationData,
        result,
        timestamp: new Date().toISOString(),
      }
      localStorage.setItem(`triage_session_${sessionId}`, JSON.stringify(sessionData))
      
      const sessionsList = JSON.parse(localStorage.getItem(`triage_sessions_${user.id}`) || '[]')
      const existingIndex = sessionsList.findIndex(s => s.sessionId === sessionId)
      const sessionSummary = {
        sessionId,
        chiefComplaint: conversationData.chiefComplaint || messages.find(m => m.role === 'user')?.content?.slice(0, 50) || 'New session',
        timestamp: new Date().toISOString(),
        completed: result !== null,
      }
      
      if (existingIndex >= 0) {
        sessionsList[existingIndex] = sessionSummary
      } else {
        sessionsList.unshift(sessionSummary)
      }
      
      localStorage.setItem(`triage_sessions_${user.id}`, JSON.stringify(sessionsList.slice(0, 20)))
    }
  }, [messages, conversationData, result, user?.id, sessionId])

  // Auto-scroll
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, typing])

  // Load patient profile
  useEffect(() => {
    if (user?.id) loadPatientProfile()
  }, [user?.id])

  const loadSession = (loadSessionId) => {
    try {
      const savedData = localStorage.getItem(`triage_session_${loadSessionId}`)
      if (savedData) {
        const sessionData = JSON.parse(savedData)
        setMessages(sessionData.messages || [])
        setConversationData(sessionData.conversationData || { chiefComplaint: null, symptoms: [], vitals: {} })
        setResult(sessionData.result || null)
        loadPatientProfile()
      }
    } catch (error) {
      console.error('Failed to load session:', error)
    }
  }

  const loadPatientProfile = async () => {
    try {
      const response = await patientAPI.getProfile(user?.id)
      setPatientProfile(response.data)
    } catch (error) {
      console.warn('Could not load patient profile:', error)
    }
  }

  const addMessage = (role, content, metadata = {}) => {
    const newMessage = {
      id: `${Date.now()}_${Math.random()}`,
      role,
      content,
      timestamp: new Date().toISOString(),
      metadata,
    }
    setMessages((prev) => [...prev, newMessage])
    return newMessage
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!inputValue.trim() || loading) return

    setLoading(true)
    setError(null)

    const userMsg = inputValue.trim()
    setInputValue('')

    try {
      addMessage('user', userMsg)
      
      // Update chief complaint if first message
      if (!conversationData.chiefComplaint) {
        setConversationData(prev => ({ ...prev, chiefComplaint: userMsg }))
      }

      setTyping(true)

      const response = await triageAPI.getAIResponse({
        userId: user?.id,
        userMessage: userMsg,
        conversationContext: messages,
      })

      setTyping(false)
      addMessage('assistant', response.data.message, response.data)

      if (response.data.isComplete || response.data.esiLevel) {
        await handleTriageComplete(response.data)
      }
    } catch (error) {
      console.error('Error:', error)
      setError('Failed to process your message. Please try again.')
      setTyping(false)
    } finally {
      setLoading(false)
    }
  }

  const handleTriageComplete = async (finalData) => {
    try {
      await triageAPI.saveTriageSession({
        userId: user?.id,
        sessionId,
        conversation: messages,
        chiefComplaint: conversationData.chiefComplaint || messages.find(m => m.role === 'user')?.content,
        vitals: conversationData.vitals,
        esiLevel: finalData.esiLevel,
        recommendation: finalData.message,
      })

      setResult(finalData)
    } catch (error) {
      console.error('Error completing triage:', error)
    }
  }

  const startNewSession = () => {
    const newSessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    window.location.href = `/triage?session=${newSessionId}`
  }

  // Result screen
  if (result) {
    return (
      <div className="flex items-center justify-center min-h-[calc(100vh-10rem)]">
        <div className="w-full max-w-lg">
          <div className="card text-center space-y-6">
            {/* ESI Badge */}
            {result.esiLevel && (
              <div className="flex flex-col items-center">
                <ESIBadge level={result.esiLevel} size="xl" />
                <p className="mt-3 text-slate-600 dark:text-slate-400 font-medium">
                  {result.recommendation || 'Assessment Complete'}
                </p>
              </div>
            )}

            {/* Message */}
            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 text-left">
              <p className="text-slate-700 dark:text-slate-300 text-sm leading-relaxed whitespace-pre-wrap">
                {result.message}
              </p>
            </div>

            {/* Actions */}
            <div className="flex flex-col gap-3 pt-2">
              <button onClick={startNewSession} className="btn-primary w-full flex items-center justify-center">
                <RotateCcw size={18} className="mr-2" />
                New Assessment
              </button>
              <button onClick={() => navigate('/history')} className="btn-secondary w-full">
                View History
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Calculate available height
  // Mobile: 100vh - header(56px) - bottom nav(72px) = 100vh - 128px  
  // Desktop: 100vh (no header, no bottom nav, just sidebar on the side)
  return (
    <div className="flex flex-col bg-slate-50 dark:bg-slate-950 h-[calc(100vh-128px)] lg:h-screen">
      {/* Messages - scrollable area */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-4 py-4 space-y-4">
          {/* Welcome message if no messages */}
          {messages.length === 0 && (
            <div className="text-center py-8">
              <div className="w-16 h-16 bg-teal-100 dark:bg-teal-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <Stethoscope size={28} className="text-teal-600 dark:text-teal-400" />
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">How can I help you today?</h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm max-w-sm mx-auto">
                Tell me what's going on and I'll help assess your situation. Be as detailed as you can.
              </p>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'assistant' ? 'justify-start' : 'justify-end'} animate-slideUp`}
            >
              <div
                className={`max-w-[85%] md:max-w-[75%] ${
                  message.role === 'assistant' ? 'chat-assistant' : 'chat-user'
                }`}
              >
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
              </div>
            </div>
          ))}
          
          {/* Typing Indicator */}
          {typing && (
            <div className="flex justify-start animate-fadeIn">
              <div className="chat-assistant">
                <div className="flex gap-1.5 py-1">
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                  <div className="typing-dot"></div>
                </div>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="flex-shrink-0 bg-rose-50 dark:bg-rose-950/50 border-t border-rose-200 dark:border-rose-900 px-4 py-2">
          <div className="max-w-3xl mx-auto flex items-center justify-between">
            <p className="text-rose-700 dark:text-rose-300 text-sm">{error}</p>
            <button
              onClick={() => setError(null)}
              className="text-rose-600 dark:text-rose-400 text-xs font-semibold hover:underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Input - at bottom */}
      <div className="flex-shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2">
        <div className="max-w-3xl mx-auto">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Describe what you're experiencing..."
              className="flex-1 input-field py-2"
              disabled={loading}
              autoComplete="off"
              autoFocus
            />
            <button
              type="submit"
              disabled={loading || !inputValue.trim()}
              className="btn-primary px-3 flex-shrink-0"
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
