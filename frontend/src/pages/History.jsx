import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { triageAPI } from '../api/endpoints'
import { useAuthStore } from '../store/auth'
import { ChevronRight, AlertCircle, Clock, Plus, Trash2, Stethoscope, Loader2, Download, FileText } from 'lucide-react'
import ConfirmModal from '../components/ConfirmModal'

// Helper function to download session as JSON
const downloadSession = (session, detail) => {
  const data = {
    exportDate: new Date().toISOString(),
    session: {
      id: session.id || session.sessionId,
      chiefComplaint: session.chiefComplaint,
      createdAt: session.createdAt,
      esiLevel: session.esiLevel || detail?.esi_level,
      status: session.isComplete ? 'completed' : 'in-progress',
    },
    analysis: detail ? {
      esiLevel: detail.esi_level,
      recommendation: detail.recommendation || detail.ml_output?.recommendation,
      confidence: detail.esi_confidence,
      demographics: detail.ml_output?.demographics,
      vitals: detail.ml_output?.vitals,
      symptoms: detail.extracted_features,
      softFlags: detail.soft_flags,
      modelUsed: detail.model_used,
    } : null,
  }
  
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `triage-assessment-${session.id || session.sessionId}-${new Date().toISOString().split('T')[0]}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Helper to download as PDF
const downloadSessionAsPDF = async (session, detail) => {
  const { jsPDF } = await import('jspdf')
  await import('jspdf-autotable')
  
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  })
  
  const esiDescriptions = {
    1: 'Immediate - Life Threatening',
    2: 'Emergent - High Risk',
    3: 'Urgent - Stable',
    4: 'Less Urgent',
    5: 'Non-Urgent',
  }
  
  const esiColors = {
    1: [239, 68, 68],    // red-500
    2: [249, 115, 22],   // orange-500
    3: [245, 158, 11],   // amber-500
    4: [16, 185, 129],   // emerald-500
    5: [20, 184, 166],   // teal-500
  }
  
  const esiLevel = session.esiLevel || detail?.esi_level || 3
  const confidence = session.confidence || detail?.esi_confidence || 0.7
  const recommendation = session.recommendation || detail?.recommendation || 'No recommendation available'
  const chiefComplaint = session.chiefComplaint || 'Not specified'
  const sessionDate = new Date(session.createdAt)
  
  // Get data from detail object
  const features = detail?.extractedFeatures || detail?.extracted_features || {}
  const mlOutput = detail?.ml_output || {}
  const softFlags = mlOutput?.soft_flags || {}
  const keyFactors = session.keyFactors || mlOutput?.key_factors || []
  
  const demographics = {
    age: features.age || features.triage_patient_age,
    gender: features.gender || features.triage_patient_gender
  }
  
  const vitals = {
    hr: features.hr || features.triage_vital_hr,
    sbp: features.sbp || features.triage_vital_sbp,
    dbp: features.dbp || features.triage_vital_dbp,
    temp: features.temperature || features.triage_vital_temp,
    rr: features.rr || features.triage_vital_rr,
    o2: features.o2_sat || features.triage_vital_o2
  }
  
  let y = 15
  const pageWidth = 210
  const pageHeight = 297
  const margin = 15
  const contentWidth = pageWidth - (margin * 2)
  
  // Helper function to check if we need a new page
  const checkNewPage = (requiredSpace) => {
    if (y + requiredSpace > pageHeight - 20) {
      doc.addPage()
      y = 20
      return true
    }
    return false
  }
  
  // Helper to draw a section header
  const drawSectionHeader = (title, icon = '') => {
    checkNewPage(15)
    doc.setFillColor(248, 250, 252) // slate-50
    doc.roundedRect(margin, y, contentWidth, 10, 2, 2, 'F')
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(30, 41, 59) // slate-800
    doc.text(title, margin + 3, y + 7)
    y += 13
  }
  
  // ===== HEADER =====
  doc.setFillColor(99, 102, 241) // indigo-500
  doc.rect(0, 0, pageWidth, 40, 'F')
  
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(24)
  doc.setFont('helvetica', 'bold')
  doc.text('TRIAGE ASSESSMENT REPORT', pageWidth / 2, 18, { align: 'center' })
  
  doc.setFontSize(11)
  doc.setFont('helvetica', 'normal')
  doc.text(`Generated: ${new Date().toLocaleString('en-US', { 
    year: 'numeric', month: 'long', day: 'numeric', 
    hour: '2-digit', minute: '2-digit' 
  })}`, pageWidth / 2, 28, { align: 'center' })
  
  doc.setFontSize(9)
  doc.text(`Session ID: ${session.id || session.sessionId || 'N/A'}`, pageWidth / 2, 35, { align: 'center' })
  
  y = 50
  doc.setTextColor(0, 0, 0)
  
  // ===== ESI LEVEL HIGHLIGHT BOX =====
  const esiColor = esiColors[esiLevel] || [100, 100, 100]
  doc.setFillColor(...esiColor)
  doc.roundedRect(margin, y, contentWidth, 30, 4, 4, 'F')
  
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(20)
  doc.setFont('helvetica', 'bold')
  doc.text(`ESI LEVEL ${esiLevel}`, pageWidth / 2, y + 12, { align: 'center' })
  
  doc.setFontSize(13)
  doc.setFont('helvetica', 'normal')
  doc.text(esiDescriptions[esiLevel] || 'Unknown', pageWidth / 2, y + 21, { align: 'center' })
  
  y += 35
  doc.setTextColor(0, 0, 0)
  
  // ===== ASSESSMENT DATE & TIME =====
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(71, 85, 105) // slate-600
  doc.text(`Assessment Date: ${sessionDate.toLocaleString('en-US', { 
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', 
    hour: '2-digit', minute: '2-digit' 
  })}`, pageWidth / 2, y, { align: 'center' })
  
  y += 5
  doc.text(`Model Confidence: ${Math.round(confidence * 100)}%`, pageWidth / 2, y, { align: 'center' })
  
  y += 10
  doc.setTextColor(0, 0, 0)
  
  // ===== CHIEF COMPLAINT =====
  drawSectionHeader('CHIEF COMPLAINT', '📋')
  doc.setFontSize(10)
  doc.setFont('helvetica', 'normal')
  const complaintLines = doc.splitTextToSize(chiefComplaint, contentWidth - 6)
  doc.text(complaintLines, margin + 3, y)
  y += complaintLines.length * 5 + 8
  
  // ===== RECOMMENDATION =====
  drawSectionHeader('CLINICAL RECOMMENDATION', '🏥')
  doc.setFontSize(10)
  doc.setFont('helvetica', 'italic')
  doc.setTextColor(30, 41, 59)
  const recLines = doc.splitTextToSize(recommendation, contentWidth - 6)
  doc.text(recLines, margin + 3, y)
  y += recLines.length * 5 + 8
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(0, 0, 0)
  
  // ===== PATIENT DEMOGRAPHICS =====
  if (demographics.age || demographics.gender) {
    drawSectionHeader('PATIENT DEMOGRAPHICS', '👤')
    
    const demoData = []
    if (demographics.age) demoData.push(['Age', `${demographics.age} years`])
    if (demographics.gender) demoData.push(['Gender', demographics.gender.charAt(0).toUpperCase() + demographics.gender.slice(1)])
    
    doc.autoTable({
      startY: y,
      head: [['Parameter', 'Value']],
      body: demoData,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [99, 102, 241], fontSize: 10 },
      styles: { fontSize: 10, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 60, fontStyle: 'bold' },
        1: { cellWidth: 'auto' }
      }
    })
    
    y = doc.lastAutoTable.finalY + 8
  }
  
  // ===== VITAL SIGNS =====
  const hasVitals = Object.values(vitals).some(v => v !== null && v !== undefined)
  if (hasVitals) {
    checkNewPage(40)
    drawSectionHeader('VITAL SIGNS', '💓')
    
    const vitalData = []
    if (vitals.hr) vitalData.push(['Heart Rate', `${vitals.hr} bpm`, vitals.hr >= 60 && vitals.hr <= 100 ? 'Normal' : 'Abnormal'])
    if (vitals.sbp && vitals.dbp) {
      const bpNormal = vitals.sbp >= 90 && vitals.sbp <= 120 && vitals.dbp >= 60 && vitals.dbp <= 80
      vitalData.push(['Blood Pressure', `${vitals.sbp}/${vitals.dbp} mmHg`, bpNormal ? 'Normal' : 'Abnormal'])
    }
    if (vitals.temp) vitalData.push(['Temperature', `${vitals.temp}°F`, vitals.temp >= 97 && vitals.temp <= 99 ? 'Normal' : 'Abnormal'])
    if (vitals.rr) vitalData.push(['Respiratory Rate', `${vitals.rr}/min`, vitals.rr >= 12 && vitals.rr <= 20 ? 'Normal' : 'Abnormal'])
    if (vitals.o2) vitalData.push(['Oxygen Saturation', `${vitals.o2}%`, vitals.o2 >= 95 ? 'Normal' : 'Low'])
    
    doc.autoTable({
      startY: y,
      head: [['Vital Sign', 'Value', 'Status']],
      body: vitalData,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [99, 102, 241], fontSize: 10 },
      styles: { fontSize: 10, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 60, fontStyle: 'bold' },
        1: { cellWidth: 50 },
        2: { cellWidth: 'auto' }
      },
      didParseCell: function(data) {
        if (data.column.index === 2 && data.cell.section === 'body') {
          if (data.cell.raw === 'Normal') {
            data.cell.styles.textColor = [16, 185, 129] // emerald-500
          } else if (data.cell.raw === 'Abnormal' || data.cell.raw === 'Low') {
            data.cell.styles.textColor = [239, 68, 68] // red-500
          }
        }
      }
    })
    
    y = doc.lastAutoTable.finalY + 8
  }
  
  // ===== SYMPTOMS =====
  const symptoms = []
  for (const [key, value] of Object.entries(features)) {
    if (key.startsWith('cc_') && value > 0) {
      const severity = value > 0.8 ? 'Severe' : value > 0.5 ? 'Moderate' : 'Mild'
      const name = key.replace('cc_', '').replace(/_/g, ' ')
        .split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
      symptoms.push([name, severity, `${Math.round(value * 100)}%`])
    }
  }
  
  if (symptoms.length > 0) {
    checkNewPage(40)
    drawSectionHeader('REPORTED SYMPTOMS', '🩺')
    
    doc.autoTable({
      startY: y,
      head: [['Symptom', 'Severity', 'Confidence']],
      body: symptoms,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [99, 102, 241], fontSize: 10 },
      styles: { fontSize: 10, cellPadding: 3 },
      columnStyles: {
        0: { cellWidth: 'auto' },
        1: { cellWidth: 35 },
        2: { cellWidth: 35 }
      },
      didParseCell: function(data) {
        if (data.column.index === 1 && data.cell.section === 'body') {
          if (data.cell.raw === 'Severe') {
            data.cell.styles.textColor = [239, 68, 68] // red-500
            data.cell.styles.fontStyle = 'bold'
          } else if (data.cell.raw === 'Moderate') {
            data.cell.styles.textColor = [245, 158, 11] // amber-500
          } else {
            data.cell.styles.textColor = [16, 185, 129] // emerald-500
          }
        }
      }
    })
    
    y = doc.lastAutoTable.finalY + 8
  }
  
  // ===== KEY FACTORS =====
  if (keyFactors && keyFactors.length > 0) {
    checkNewPage(40)
    drawSectionHeader('KEY DECISION FACTORS', '🎯')
    
    doc.setFontSize(9)
    doc.setFont('helvetica', 'normal')
    keyFactors.slice(0, 8).forEach((factor, idx) => {
      checkNewPage(7)
      const factorText = typeof factor === 'string' ? factor : factor.feature || factor.name
      doc.setTextColor(71, 85, 105)
      doc.text(`${idx + 1}. ${factorText}`, margin + 3, y)
      y += 5
    })
    y += 5
    doc.setTextColor(0, 0, 0)
  }
  
  // ===== SOFT FLAGS =====
  if (softFlags && Object.keys(softFlags).length > 0) {
    checkNewPage(30)
    drawSectionHeader('CLINICAL FLAGS')
    
    const flagData = Object.entries(softFlags)
      .filter(([_, value]) => value > 0.3)
      .map(([flag, value]) => {
        const flagName = flag.replace(/_/g, ' ')
          .split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
        const severity = value > 0.7 ? 'High' : value > 0.5 ? 'Medium' : 'Low'
        return [flagName, severity, `${Math.round(value * 100)}%`]
      })
    
    if (flagData.length > 0) {
      doc.autoTable({
        startY: y,
        head: [['Flag', 'Severity', 'Score']],
        body: flagData,
        margin: { left: margin, right: margin },
        theme: 'striped',
        headStyles: { fillColor: [245, 158, 11], fontSize: 10 },
        styles: { fontSize: 9, cellPadding: 3 },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { cellWidth: 35 },
          2: { cellWidth: 35 }
        }
      })
      
      y = doc.lastAutoTable.finalY + 8
    }
  }
  
  // ===== FOOTER / DISCLAIMER =====
  const finalY = y
  doc.setDrawColor(200, 200, 200)
  doc.line(margin, finalY, pageWidth - margin, finalY)
  
  y = finalY + 7
  doc.setFontSize(8)
  doc.setFont('helvetica', 'italic')
  doc.setTextColor(100, 116, 139) // slate-500
  doc.text('Generated by TriageAI - AI-Powered Emergency Severity Assessment', pageWidth / 2, y, { align: 'center' })
  
  y += 5
  doc.setFontSize(7)
  doc.setTextColor(148, 163, 184) // slate-400
  doc.text('DISCLAIMER: This assessment is for informational purposes only and does not replace professional medical evaluation.', pageWidth / 2, y, { align: 'center' })
  y += 3
  doc.text('Always seek immediate medical attention for life-threatening conditions.', pageWidth / 2, y, { align: 'center' })
  
  // Add page numbers
  const pageCount = doc.internal.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(`Page ${i} of ${pageCount}`, pageWidth / 2, pageHeight - 10, { align: 'center' })
  }
  
  // Save PDF
  const timestamp = new Date().toISOString().split('T')[0]
  doc.save(`TriageAI-Report-ESI${esiLevel}-${timestamp}-${session.id || session.sessionId || 'session'}.pdf`)
}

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
        <div className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm flex items-center justify-center z-40">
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
                {/* ESI Level Badge */}
                {detail.esi_level && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`inline-flex items-center px-3 py-1.5 rounded-lg text-white text-sm font-semibold ${getEsiColor(detail.esi_level)}`}>
                      ESI {detail.esi_level}
                    </span>
                    {detail.confidence && (
                      <span className="text-slate-500 text-xs">
                        {Math.round(detail.confidence * 100)}% confidence
                      </span>
                    )}
                    <span className="text-slate-500 capitalize text-xs">{detail.status || 'completed'}</span>
                  </div>
                )}

                {/* Recommendation - Primary Section */}
                {(detail.recommendation || detail.ml_output?.recommendation) && (
                  <div className="p-4 rounded-lg bg-gradient-to-br from-teal-50 to-cyan-50 dark:from-teal-900/20 dark:to-cyan-900/20 border border-teal-100 dark:border-teal-800">
                    <p className="text-xs uppercase font-semibold text-teal-700 dark:text-teal-300 mb-2 flex items-center gap-2">
                      <AlertCircle size={14} />
                      Recommendation
                    </p>
                    <p className="text-slate-800 dark:text-slate-100 leading-relaxed">
                      {detail.recommendation || detail.ml_output?.recommendation}
                    </p>
                  </div>
                )}

                {/* Key Factors */}
                {detail.keyFactors && detail.keyFactors.length > 0 && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Key Factors</p>
                    <ul className="list-disc list-inside text-slate-700 dark:text-slate-200 space-y-1">
                      {detail.keyFactors.map((factor, i) => (
                        <li key={i}>{factor}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Patient Demographics from extracted features */}
                {detail.extractedFeatures && (detail.extractedFeatures.age || detail.extractedFeatures.gender) && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Patient Information</p>
                    <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-200">
                      {detail.extractedFeatures.age && <p>Age: {detail.extractedFeatures.age}</p>}
                      {detail.extractedFeatures.gender && <p>Gender: {detail.extractedFeatures.gender}</p>}
                    </div>
                  </div>
                )}

                {/* Vitals from extracted features */}
                {detail.extractedFeatures && (detail.extractedFeatures.hr || detail.extractedFeatures.sbp || detail.extractedFeatures.temperature) && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Vitals</p>
                    <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-200">
                      {detail.extractedFeatures.hr && <p>Heart Rate: {detail.extractedFeatures.hr} bpm</p>}
                      {detail.extractedFeatures.sbp && detail.extractedFeatures.dbp && (
                        <p>Blood Pressure: {detail.extractedFeatures.sbp}/{detail.extractedFeatures.dbp} mmHg</p>
                      )}
                      {detail.extractedFeatures.temperature && <p>Temperature: {detail.extractedFeatures.temperature}°F</p>}
                      {detail.extractedFeatures.rr && <p>Respiratory Rate: {detail.extractedFeatures.rr}/min</p>}
                      {detail.extractedFeatures.o2_sat && <p>SpO₂: {detail.extractedFeatures.o2_sat}%</p>}
                    </div>
                  </div>
                )}

                {/* Soft Flags */}
                {detail.softFlags && Object.keys(detail.softFlags).length > 0 && (
                  <div className="card">
                    <p className="text-xs uppercase font-semibold text-slate-500 mb-2">Clinical Flags</p>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(detail.softFlags).map(([flag, value]) => (
                        <span key={flag} className="badge badge-warning text-xs">
                          {flag.replace(/_/g, ' ')}: {(value * 100).toFixed(0)}%
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Download buttons */}
                <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
                  <button
                    onClick={() => downloadSessionAsPDF(
                      sessions.find(s => s.id === detail.id || s.sessionId === detail.sessionId) || { 
                        id: detail.id, 
                        chiefComplaint: detail.chiefComplaint, 
                        createdAt: detail.createdAt, 
                        esiLevel: detail.esi_level,
                        confidence: detail.confidence,
                        recommendation: detail.recommendation
                      },
                      detail
                    )}
                    className="flex-1 btn-primary flex items-center justify-center gap-2"
                  >
                    <FileText size={16} />
                    Download PDF
                  </button>
                  <button
                    onClick={() => downloadSession(
                      sessions.find(s => s.id === detail.id || s.sessionId === detail.sessionId) || { 
                        id: detail.id, 
                        chiefComplaint: detail.chiefComplaint, 
                        createdAt: detail.createdAt, 
                        esiLevel: detail.esi_level 
                      },
                      detail
                    )}
                    className="btn-secondary flex items-center justify-center gap-2"
                  >
                    <Download size={16} />
                    JSON
                  </button>
                </div>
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
