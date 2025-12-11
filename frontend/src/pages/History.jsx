import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { triageAPI } from '../api/endpoints'
import { useAuthStore } from '../store/auth'
import { ChevronRight, AlertCircle, Clock, Plus, Trash2, Stethoscope, Loader2 } from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal'

export default function History() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [deleting, setDeleting] = useState(null)
  const [error, setError] = useState(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detail, setDetail] = useState(null)
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, type: null, id: null })

  useEffect(() => {
    loadAllSessions()
  }, [user?.id])

  const loadAllSessions = async () => {
    try {
      setLoading(true)
      setError(null)

      // Load from backend (completed sessions)
      let backendSessions = []
      try {
        const response = await triageAPI.getHistory(50)
        backendSessions = (response.data || []).map(s => ({
          ...s,
          source: 'database',
          isComplete: true,
        }))
      } catch (err) {
        console.warn('Could not load backend history:', err)
      }

      // Load from localStorage (in-progress sessions)
      let localSessions = []
      try {
        const stored = JSON.parse(localStorage.getItem(`triage_sessions_${user?.id}`) || '[]')
        localSessions = stored.map(s => ({
          id: s.sessionId,
          sessionId: s.sessionId,
          chiefComplaint: s.chiefComplaint || 'In progress',
          createdAt: s.timestamp,
          stage: s.stage,
          isComplete: s.completed || false,
          source: 'local',
        }))
      } catch (err) {
        console.warn('Could not load local sessions:', err)
      }

      // Merge and deduplicate (backend takes priority)
      const backendIds = new Set(backendSessions.map(s => s.id))
      const uniqueLocal = localSessions.filter(s => !backendIds.has(s.id))
      
      // Combine and sort by date (newest first)
      const allSessions = [...backendSessions, ...uniqueLocal].sort((a, b) => 
        new Date(b.createdAt) - new Date(a.createdAt)
      )

      setSessions(allSessions)
    } catch (err) {
      setError('Failed to load sessions')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const handleSessionClick = (session) => {
    // For local incomplete sessions, resume triage
    if (session.source === 'local' && !session.isComplete) {
      navigate(`/triage?session=${session.sessionId}`)
      return
    }

    // For completed DB sessions, open detail view
    openDetail(session)
  }

  const openDetail = async (session) => {
    setDetailOpen(true)
    setDetailLoading(true)
    setDetail(null)

    try {
      if (session.source === 'database') {
        const resp = await triageAPI.getSession(session.id)
        setDetail(resp.data)
      } else {
        // Local session detail fallback
        const local = JSON.parse(localStorage.getItem(`triage_session_${session.sessionId}`) || '{}')
        setDetail({
          chiefComplaint: session.chiefComplaint,
          createdAt: session.createdAt,
          esi_level: session.esiLevel || local?.esiLevel,
          ml_output: local?.ml_output,
          soft_flags: local?.soft_flags,
          status: session.isComplete ? 'completed' : 'active',
          source: 'local',
        })
      }
    } catch (err) {
      console.error('Failed to load session detail:', err)
      setError('Failed to load session detail')
    } finally {
      setDetailLoading(false)
    }
  }

  const confirmDeleteLocal = (sessionId, e) => {
    e.stopPropagation()
    setConfirmModal({ isOpen: true, type: 'local', id: sessionId })
  }

  const confirmDeleteDb = (sessionId, e) => {
    e.stopPropagation()
    setConfirmModal({ isOpen: true, type: 'db', id: sessionId })
  }

  const handleConfirmDelete = async () => {
    if (confirmModal.type === 'local') {
      const sessionId = confirmModal.id
      const updated = sessions.filter(s => s.sessionId !== sessionId)
      setSessions(updated)
      
      const localSessions = JSON.parse(localStorage.getItem(`triage_sessions_${user?.id}`) || '[]')
      const filteredLocal = localSessions.filter(s => s.sessionId !== sessionId)
      localStorage.setItem(`triage_sessions_${user?.id}`, JSON.stringify(filteredLocal))
      localStorage.removeItem(`triage_session_${sessionId}`)
    } else if (confirmModal.type === 'db') {
      const sessionId = confirmModal.id
      try {
        setDeleting(sessionId)
        await triageAPI.deleteSession(sessionId)
        setSessions(prev => prev.filter(s => s.id !== sessionId))
      } catch (err) {
        console.error('Failed to delete session:', err)
        setError('Failed to delete session')
      } finally {
        setDeleting(null)
      }
    }
    setConfirmModal({ isOpen: false, type: null, id: null })
  }

  const startNewSession = () => {
    navigate('/triage')
  }

  const getEsiColor = (level) => {
    const colors = {
      1: 'bg-rose-600',
      2: 'bg-orange-500',
      3: 'bg-amber-500',
      4: 'bg-emerald-500',
      5: 'bg-teal-500',
    }
    return colors[level] || 'bg-slate-400'
  }

  if (loading) {
    return (
      <div className="container-mobile flex items-center justify-center py-16">
        <div className="text-center">
          <div className="w-10 h-10 border-3 border-teal-200 border-t-teal-600 rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-slate-500 dark:text-slate-400 text-sm">Loading history...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container-mobile space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">History</h2>
          <p className="text-slate-500 dark:text-slate-400 text-sm">
            {sessions.length} assessment{sessions.length !== 1 ? 's' : ''}
          </p>
        </div>
        <button onClick={startNewSession} className="btn-primary flex items-center gap-2 text-sm">
          <Plus size={16} />
          New
        </button>
      </div>

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 rounded-xl p-4 flex gap-3">
          <AlertCircle size={18} className="text-rose-600 dark:text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-rose-700 dark:text-rose-300 text-sm">{error}</p>
            <button onClick={loadAllSessions} className="text-rose-600 dark:text-rose-400 text-xs font-semibold mt-1 hover:underline">
              Try again
            </button>
          </div>
        </div>
      )}

      {sessions.length === 0 ? (
        <div className="card text-center py-12">
          <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Clock size={28} className="text-slate-400 dark:text-slate-600" />
          </div>
          <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">No assessments yet</p>
          <p className="text-slate-500 dark:text-slate-400 text-sm mb-6">Start your first health check</p>
          <button onClick={startNewSession} className="btn-primary">
            Start Assessment
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <button
              key={session.id || session.sessionId}
              onClick={() => handleSessionClick(session)}
              className="card-interactive w-full text-left group"
            >
              <div className="flex items-center gap-4">
                {/* ESI Badge or Icon */}
                {session.esiLevel ? (
                  <div className={`w-12 h-12 ${getEsiColor(session.esiLevel)} rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-md flex-shrink-0`}>
                    {session.esiLevel}
                  </div>
                ) : (
                  <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center flex-shrink-0">
                    <Stethoscope size={20} className="text-slate-400" />
                  </div>
                )}

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <h3 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {session.chiefComplaint || 'New Assessment'}
                    </h3>
                    {session.isComplete ? (
                      <span className="badge badge-success text-[10px]">Done</span>
                    ) : (
                      <span className="badge badge-warning text-[10px]">Active</span>
                    )}
                    {session.source === 'local' && (
                      <span className="badge text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-500">Local</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {new Date(session.createdAt).toLocaleDateString('en-US', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit'
                    })}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {session.source === 'local' ? (
                    <button
                      onClick={(e) => confirmDeleteLocal(session.sessionId, e)}
                      className="p-2 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-500 rounded-lg transition-colors opacity-100 md:opacity-0 group-hover:opacity-100"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  ) : (
                    <button
                      onClick={(e) => confirmDeleteDb(session.id, e)}
                      disabled={deleting === session.id}
                      className="p-2 hover:bg-rose-100 dark:hover:bg-rose-900/30 text-rose-500 rounded-lg transition-colors opacity-100 md:opacity-0 group-hover:opacity-100 disabled:opacity-50"
                      title="Delete"
                    >
                      {deleting === session.id ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  )}
                  <ChevronRight size={18} className="text-slate-300 dark:text-slate-600 group-hover:text-teal-500 transition-colors" />
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Detail drawer */}
      {detailOpen && (
        <div className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center z-40">
          <div className="bg-white dark:bg-slate-900 w-full md:max-w-2xl rounded-t-2xl md:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Triage Session</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {detail?.chiefComplaint || 'Assessment'}
                </h3>
                <p className="text-xs text-slate-500">
                  {detail?.createdAt && new Date(detail.createdAt).toLocaleString()}
                </p>
              </div>
              <button onClick={() => setDetailOpen(false)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
                ✕
              </button>
            </div>

            {detailLoading ? (
              <div className="flex items-center gap-2 text-slate-500 text-sm">
                <Loader2 size={16} className="animate-spin" /> Loading details...
              </div>
            ) : detail ? (
              <div className="space-y-3 text-sm">
                {detail.esi_level && (
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center px-2 py-1 rounded-lg text-white text-xs ${getEsiColor(detail.esi_level)}`}>
                      ESI {detail.esi_level}
                    </span>
                    <span className="text-slate-500 capitalize">{detail.status || 'completed'}</span>
                    {detail.source && <span className="text-slate-400 text-xs">({detail.source})</span>}
                  </div>
                )}

                {detail.ml_output?.recommendation && (
                  <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-900/20 border border-teal-100 dark:border-teal-800">
                    <p className="text-xs uppercase font-semibold text-teal-600 dark:text-teal-300 mb-1">Recommendation</p>
                    <p className="text-slate-800 dark:text-slate-100">{detail.ml_output.recommendation}</p>
                  </div>
                )}

                {detail.ml_output?.demographics && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Patient Context</p>
                    <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-200">
                      <p>Age: {detail.ml_output.demographics.age ?? '—'}</p>
                      <p>Gender: {detail.ml_output.demographics.gender || '—'}</p>
                      <p>Medical history: {detail.ml_output.demographics.medical_history?.join(', ') || '—'}</p>
                      <p>Medications: {detail.ml_output.demographics.medications?.join(', ') || '—'}</p>
                      <p>Allergies: {detail.ml_output.demographics.allergies?.join(', ') || '—'}</p>
                    </div>
                  </div>
                )}

                {detail.ml_output?.vitals && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Vitals</p>
                    <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-200">
                      <p>HR: {detail.ml_output.vitals.hr ?? '—'}</p>
                      <p>BP: {detail.ml_output.vitals.sbp ?? '—'}/{detail.ml_output.vitals.dbp ?? '—'}</p>
                      <p>RR: {detail.ml_output.vitals.rr ?? '—'}</p>
                      <p>Temp: {detail.ml_output.vitals.temperature ?? '—'}</p>
                      <p>SpO₂: {detail.ml_output.vitals.o2 ?? '—'}</p>
                    </div>
                  </div>
                )}

                {detail.soft_flags && Object.keys(detail.soft_flags).length > 0 && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Flags</p>
                    <ul className="list-disc list-inside text-slate-700 dark:text-slate-200 space-y-1">
                      {Object.entries(detail.soft_flags).map(([flag, value]) => (
                        <li key={flag}>{flag}: {(value * 100).toFixed(0)}%</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No detail available.</p>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal({ isOpen: false, type: null, id: null })}
        onConfirm={handleConfirmDelete}
        title="Delete Assessment"
        message="Are you sure you want to delete this assessment? This action cannot be undone."
        confirmText="Delete"
        variant="danger"
      />
    </div>
  )
}
