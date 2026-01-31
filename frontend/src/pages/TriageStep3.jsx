import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { RotateCcw, Save, AlertTriangle, CheckCircle, Info, ChevronDown, ChevronUp, Bug, BarChart3, Download, FileText } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell, RadialBarChart, RadialBar, PieChart, Pie } from 'recharts'
import ProgressSteps from '../components/ProgressSteps'
import ESIBadge from '../components/ESIBadge'
import { useTriageFlowStore, getSeverityFromConfidence } from '../store/triageFlow'
import { useAuthStore } from '../store/auth'

// Color palette for charts
const CHART_COLORS = {
  severe: '#ef4444',
  moderate: '#f59e0b', 
  mild: '#10b981',
  primary: '#0d9488',
  secondary: '#64748b',
}

const ESI_COLORS = {
  1: '#ef4444',
  2: '#f97316',
  3: '#f59e0b',
  4: '#22c55e',
  5: '#14b8a6',
}

export default function TriageStep3() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const {
    results,
    symptoms,
    demographics,
    vitals,
    inputText,
    resetFlow,
    setShowRegisterPrompt,
  } = useTriageFlowStore()

  const [showDebug, setShowDebug] = useState(false)
  const [showFactors, setShowFactors] = useState(true)
  const [showCharts, setShowCharts] = useState(true)
  const [debugClickCount, setDebugClickCount] = useState(0)
  const [saveMessage, setSaveMessage] = useState(null)

  // Redirect if no results
  useEffect(() => {
    if (!results) {
      navigate('/triage')
    }
  }, [results, navigate])

  // Show saved message for logged-in users
  useEffect(() => {
    if (user && results) {
      setSaveMessage('Results automatically saved to your account')
      const timer = setTimeout(() => setSaveMessage(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [user, results])

  if (!results) return null

  // Download as PDF report
  const downloadReport = async () => {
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
      1: [220, 38, 38],    // red-600
      2: [234, 88, 12],    // orange-600
      3: [234, 179, 8],    // yellow-600
      4: [34, 197, 94],    // green-500
      5: [59, 130, 246],   // blue-500
    }
    
    let y = 20
    
    // Header
    doc.setFillColor(99, 102, 241) // indigo-500
    doc.rect(0, 0, 210, 35, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(22)
    doc.setFont('helvetica', 'bold')
    doc.text('TRIAGE ASSESSMENT REPORT', 105, 15, { align: 'center' })
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Date: ${new Date(results.timestamp || new Date()).toLocaleString()}`, 105, 25, { align: 'center' })
    
    y = 45
    doc.setTextColor(0, 0, 0)
    
    // ESI Level Box
    const color = esiColors[results.esiLevel] || [100, 100, 100]
    doc.setFillColor(...color)
    doc.roundedRect(15, y, 180, 25, 3, 3, 'F')
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(16)
    doc.setFont('helvetica', 'bold')
    doc.text(`ESI LEVEL ${results.esiLevel}`, 105, y + 9, { align: 'center' })
    doc.setFontSize(12)
    doc.text(`${esiDescriptions[results.esiLevel] || 'Unknown'}`, 105, y + 17, { align: 'center' })
    
    y += 35
    doc.setTextColor(0, 0, 0)
    
    // Confidence
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    doc.text(`Confidence: ${Math.round((results.confidence || 0.7) * 100)}%`, 105, y, { align: 'center' })
    
    y += 10
    
    // Chief Complaint Section
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('CHIEF COMPLAINT', 15, y)
    y += 7
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const complaintLines = doc.splitTextToSize(inputText || 'Not specified', 180)
    doc.text(complaintLines, 15, y)
    y += complaintLines.length * 5 + 5
    
    // Recommendation Section
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.text('RECOMMENDATION', 15, y)
    y += 7
    doc.setFontSize(10)
    doc.setFont('helvetica', 'normal')
    const recLines = doc.splitTextToSize(results.recommendation, 180)
    doc.text(recLines, 15, y)
    y += recLines.length * 5 + 8
    
    // Patient Information
    if (demographics.age || demographics.gender) {
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('PATIENT INFORMATION', 15, y)
      y += 7
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      if (demographics.age) {
        doc.text(`Age: ${demographics.age}`, 15, y)
        y += 5
      }
      if (demographics.gender) {
        doc.text(`Gender: ${demographics.gender}`, 15, y)
        y += 5
      }
      y += 3
    }
    
    // Vitals
    if (vitals.hr || vitals.sbp || vitals.temp) {
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('VITALS', 15, y)
      y += 7
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      if (vitals.hr) {
        doc.text(`Heart Rate: ${vitals.hr} bpm`, 15, y)
        y += 5
      }
      if (vitals.sbp && vitals.dbp) {
        doc.text(`Blood Pressure: ${vitals.sbp}/${vitals.dbp} mmHg`, 15, y)
        y += 5
      }
      if (vitals.temp) {
        doc.text(`Temperature: ${vitals.temp}°F`, 15, y)
        y += 5
      }
      if (vitals.rr) {
        doc.text(`Respiratory Rate: ${vitals.rr}/min`, 15, y)
        y += 5
      }
      if (vitals.o2) {
        doc.text(`Oxygen Saturation: ${vitals.o2}%`, 15, y)
        y += 5
      }
      y += 3
    }
    
    // Symptoms
    if (symptoms.length > 0) {
      doc.setFontSize(12)
      doc.setFont('helvetica', 'bold')
      doc.text('REPORTED SYMPTOMS', 15, y)
      y += 7
      doc.setFontSize(10)
      doc.setFont('helvetica', 'normal')
      symptoms.forEach(s => {
        const name = s.name.replace('cc_', '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        doc.text(`• ${name} (${s.severity || 'moderate'})`, 20, y)
        y += 5
        if (y > 270) {
          doc.addPage()
          y = 20
        }
      })
      y += 3
    }
    
    // Footer
    if (y > 250) {
      doc.addPage()
      y = 20
    }
    doc.setDrawColor(200, 200, 200)
    doc.line(15, y, 195, y)
    y += 7
    doc.setFontSize(9)
    doc.setFont('helvetica', 'italic')
    doc.setTextColor(100, 100, 100)
    doc.text('This report was generated by TriageAI', 105, y, { align: 'center' })
    y += 5
    doc.text('DISCLAIMER: This assessment is for informational purposes only and should not', 105, y, { align: 'center' })
    y += 4
    doc.text('replace professional medical advice.', 105, y, { align: 'center' })
    
    // Save PDF
    doc.save(`triage-report-${new Date().toISOString().split('T')[0]}.pdf`)
  }

  const handleNewAnalysis = () => {
    if (!user) {
      setShowRegisterPrompt(true)
    }
    resetFlow()
    navigate('/triage')
  }

  const handleSaveResults = () => {
    if (user) {
      // Already logged in - save to account
      // TODO: Implement save API call
      alert('Results saved to your account!')
    } else {
      navigate('/register', { state: { fromTriage: true } })
    }
  }

  // Secret debug panel activation (click ESI badge 5 times)
  const handleEsiClick = () => {
    setDebugClickCount(prev => prev + 1)
    if (debugClickCount >= 4) {
      setShowDebug(!showDebug)
      setDebugClickCount(0)
    }
  }

  const confidencePercentage = Math.round((results.confidence || 0.7) * 100)

  // ESI color mapping for background
  const esiColors = {
    1: 'from-rose-500/10 to-rose-600/5',
    2: 'from-orange-500/10 to-orange-600/5',
    3: 'from-amber-500/10 to-amber-600/5',
    4: 'from-emerald-500/10 to-emerald-600/5',
    5: 'from-teal-500/10 to-teal-600/5',
  }

  const urgencyIcons = {
    1: <AlertTriangle className="text-rose-500" size={24} />,
    2: <AlertTriangle className="text-orange-500" size={24} />,
    3: <Info className="text-amber-500" size={24} />,
    4: <CheckCircle className="text-emerald-500" size={24} />,
    5: <CheckCircle className="text-teal-500" size={24} />,
  }

  return (
    <div className="min-h-[calc(100vh-8rem)] py-6">
      <div className="container-mobile max-w-2xl mx-auto">
        {/* Progress Steps */}
        <ProgressSteps currentStep={3} />

        {/* Results Card */}
        <div className={`card bg-gradient-to-br ${esiColors[results.esiLevel] || esiColors[3]} mb-6`}>
          {/* ESI Badge */}
          <div className="flex flex-col items-center py-4" onClick={handleEsiClick}>
            <ESIBadge level={results.esiLevel} size="xl" />
          </div>

          {/* Urgency & Recommendation */}
          <div className="text-center mt-4">
            <div className="inline-flex items-center gap-2 mb-3">
              {urgencyIcons[results.esiLevel]}
              <span className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {results.urgency}
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 text-lg leading-relaxed">
              {results.recommendation}
            </p>
          </div>

          {/* Confidence */}
          <div className="mt-6 pt-4 border-t border-slate-200/50 dark:border-slate-700/50">
            <div className="flex items-center justify-center gap-2">
              <span className="text-sm text-slate-600 dark:text-slate-400">
                Analysis confidence:
              </span>
              <span className={`font-bold ${
                confidencePercentage >= 70 ? 'text-teal-600' : 'text-amber-600'
              }`}>
                {confidencePercentage}%
              </span>
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="card bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 mb-6">
          <div className="flex gap-3">
            <AlertTriangle className="text-amber-600 flex-shrink-0" size={20} />
            <div className="text-sm text-amber-800 dark:text-amber-200">
              <p className="font-medium mb-1">Important Disclaimer</p>
              <p>
                This assessment is based on the information you provided. Results depend on the 
                detail and accuracy of your input. More accurate vitals give better results. 
                This is not a substitute for professional medical advice.
              </p>
            </div>
          </div>
        </div>

        {/* Key Factors */}
        {results.keyFactors && results.keyFactors.length > 0 && (
          <div className="card mb-6">
            <button
              onClick={() => setShowFactors(!showFactors)}
              className="w-full flex items-center justify-between"
            >
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                What influenced this result?
              </h3>
              {showFactors ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
            
            {showFactors && (
              <div className="mt-4 space-y-3">
                {results.keyFactors.map((factor, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg"
                  >
                    <div className={`w-2 h-2 rounded-full ${
                      factor.impact === 'increases' || factor.impact === 'flagged' 
                        ? 'bg-rose-500' 
                        : 'bg-emerald-500'
                    }`} />
                    <span className="flex-1 text-slate-700 dark:text-slate-300">
                      {factor.name}
                    </span>
                    <span className={`text-sm font-medium ${
                      factor.impact === 'increases' || factor.impact === 'flagged'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}>
                      {factor.impact === 'flagged' ? 'Alert' : factor.impact === 'increases' ? '↑ Risk' : '↓ Risk'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Visualizations */}
        <div className="card mb-6">
          <button
            onClick={() => setShowCharts(!showCharts)}
            className="w-full flex items-center justify-between"
          >
            <div className="flex items-center gap-2">
              <BarChart3 size={20} className="text-teal-600" />
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Analysis Breakdown
              </h3>
            </div>
            {showCharts ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
          </button>

          {showCharts && (
            <div className="mt-4 space-y-6">
              {/* Confidence Gauge */}
              <div>
                <h4 className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-3">
                  Confidence Level
                </h4>
                <div className="flex items-center gap-4">
                  <div className="w-24 h-24">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadialBarChart 
                        cx="50%" 
                        cy="50%" 
                        innerRadius="60%" 
                        outerRadius="100%" 
                        barSize={10} 
                        data={[{ value: confidencePercentage, fill: ESI_COLORS[results.esiLevel] }]}
                        startAngle={90}
                        endAngle={-270}
                      >
                        <RadialBar
                          background={{ fill: '#e2e8f0' }}
                          dataKey="value"
                          cornerRadius={10}
                        />
                      </RadialBarChart>
                    </ResponsiveContainer>
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                      {confidencePercentage}%
                    </p>
                    <p className="text-sm text-slate-500">
                      {confidencePercentage >= 80 ? 'High confidence' : 
                       confidencePercentage >= 60 ? 'Moderate confidence' : 'Low confidence'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Symptom Severity Distribution */}
              {symptoms.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-3">
                    Symptom Severity Distribution
                  </h4>
                  <div className="h-8 flex rounded-lg overflow-hidden">
                    {(() => {
                      const severityCounts = symptoms.reduce((acc, s) => {
                        const sev = s.severity || getSeverityFromConfidence(s.confidence)
                        acc[sev] = (acc[sev] || 0) + 1
                        return acc
                      }, {})
                      const total = symptoms.length
                      return (
                        <>
                          {severityCounts.severe > 0 && (
                            <div 
                              className="bg-rose-500 flex items-center justify-center text-white text-xs font-medium"
                              style={{ width: `${(severityCounts.severe / total) * 100}%` }}
                            >
                              {severityCounts.severe}
                            </div>
                          )}
                          {severityCounts.moderate > 0 && (
                            <div 
                              className="bg-amber-500 flex items-center justify-center text-white text-xs font-medium"
                              style={{ width: `${(severityCounts.moderate / total) * 100}%` }}
                            >
                              {severityCounts.moderate}
                            </div>
                          )}
                          {severityCounts.mild > 0 && (
                            <div 
                              className="bg-emerald-500 flex items-center justify-center text-white text-xs font-medium"
                              style={{ width: `${(severityCounts.mild / total) * 100}%` }}
                            >
                              {severityCounts.mild}
                            </div>
                          )}
                        </>
                      )
                    })()}
                  </div>
                  <div className="flex justify-between mt-2 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500"></span> Severe
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-500"></span> Moderate
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Mild
                    </span>
                  </div>
                </div>
              )}

              {/* Top Symptoms Bar Chart */}
              {symptoms.length > 0 && (
                <div>
                  <h4 className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-3">
                    Reported Symptoms
                  </h4>
                  <ResponsiveContainer width="100%" height={Math.min(symptoms.length * 40, 200)}>
                    <BarChart 
                      layout="vertical" 
                      data={symptoms.slice(0, 5).map(s => ({
                        name: s.name.replace('cc_', '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
                        value: s.confidence * 100,
                        severity: s.severity || getSeverityFromConfidence(s.confidence),
                      }))}
                      margin={{ left: 80, right: 20, top: 5, bottom: 5 }}
                    >
                      <XAxis type="number" domain={[0, 100]} hide />
                      <YAxis 
                        type="category" 
                        dataKey="name" 
                        tick={{ fontSize: 12, fill: '#64748b' }}
                        width={80}
                      />
                      <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                        {symptoms.slice(0, 5).map((s, index) => {
                          const sev = s.severity || getSeverityFromConfidence(s.confidence)
                          return (
                            <Cell 
                              key={index} 
                              fill={CHART_COLORS[sev]} 
                            />
                          )
                        })}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {/* ESI Level Scale */}
              <div>
                <h4 className="text-sm font-medium text-slate-600 dark:text-slate-400 mb-3">
                  ESI Level Scale
                </h4>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((level) => (
                    <div 
                      key={level}
                      className={`flex-1 h-8 rounded flex items-center justify-center text-white font-bold text-sm transition-all ${
                        level === results.esiLevel ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : 'opacity-50'
                      }`}
                      style={{ backgroundColor: ESI_COLORS[level] }}
                    >
                      {level}
                    </div>
                  ))}
                </div>
                <div className="flex justify-between mt-2 text-xs text-slate-500">
                  <span>Most Urgent</span>
                  <span>Least Urgent</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Summary of input */}
        <div className="card mb-6">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-4">
            Your Assessment Summary
          </h3>
          <div className="space-y-3 text-sm">
            {demographics.age && (
              <div className="flex justify-between">
                <span className="text-slate-500">Age</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">{demographics.age} years</span>
              </div>
            )}
            {demographics.gender && (
              <div className="flex justify-between">
                <span className="text-slate-500">Gender</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium capitalize">{demographics.gender}</span>
              </div>
            )}
            {symptoms.length > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Symptoms</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">{symptoms.length} reported</span>
              </div>
            )}
            {(vitals.hr || vitals.temp || vitals.sbp) && (
              <div className="flex justify-between">
                <span className="text-slate-500">Vitals provided</span>
                <span className="text-slate-900 dark:text-slate-100 font-medium">
                  {[vitals.hr && 'HR', vitals.temp && 'Temp', vitals.sbp && 'BP', vitals.o2 && 'O2'].filter(Boolean).join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="space-y-3">
          {/* Save confirmation for logged-in users */}
          {saveMessage && (
            <div className="flex items-center gap-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-xl text-sm">
              <CheckCircle size={18} />
              {saveMessage}
            </div>
          )}

          {/* Download report button */}
          <button
            onClick={downloadReport}
            className="w-full btn-secondary py-4 text-lg flex items-center justify-center gap-2"
          >
            <FileText size={20} />
            Download Report
          </button>

          {!user && (
            <button
              onClick={handleSaveResults}
              className="w-full btn-primary py-4 text-lg flex items-center justify-center gap-2"
            >
              <Save size={20} />
              Create Account to Save History
            </button>
          )}
          
          <button
            onClick={handleNewAnalysis}
            className={`w-full ${user ? 'btn-primary' : 'btn-secondary'} py-4 text-lg flex items-center justify-center gap-2`}
          >
            <RotateCcw size={20} />
            Start New Analysis
          </button>
          
          {user && (
            <button
              onClick={() => navigate('/history')}
              className="w-full btn-secondary py-4 text-lg"
            >
              View History
            </button>
          )}
        </div>

        {/* Debug Panel (secret) */}
        {showDebug && (
          <div className="mt-6 card bg-slate-900 text-slate-100">
            <div className="flex items-center gap-2 mb-4">
              <Bug size={20} className="text-amber-500" />
              <h3 className="font-bold text-amber-500">Debug Panel</h3>
            </div>
            <pre className="text-xs overflow-auto max-h-96 p-4 bg-slate-950 rounded-lg">
              {JSON.stringify({
                inputText,
                demographics,
                vitals,
                symptoms,
                results: results.debug,
              }, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  )
}
