import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { MessageSquare, Clock, Heart, Stethoscope, ArrowRight, TrendingUp, Activity } from 'lucide-react'
import { useState, useEffect } from 'react'
import { triageAPI } from '../api/endpoints'

export default function Home() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const [recentSessions, setRecentSessions] = useState([])
  const [stats, setStats] = useState({ total: 0, lastEsi: null, esiHistory: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadData()
  }, [user?.id])

  const loadData = async () => {
    try {
      const response = await triageAPI.getHistory(10)
      const sessions = response.data || []
      setRecentSessions(sessions.slice(0, 5))
      
      // Calculate stats and ESI distribution
      const esiCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
      sessions.forEach(s => {
        if (s.esiLevel) esiCounts[s.esiLevel]++
      })
      
      setStats({
        total: sessions.length,
        lastEsi: sessions[0]?.esiLevel || null,
        esiHistory: sessions.slice(0, 7).reverse().map(s => s.esiLevel || 3),
        esiDistribution: esiCounts,
      })
    } catch (error) {
      console.warn('Could not load history:', error)
    } finally {
      setLoading(false)
    }
  }

  const startTriage = () => {
    navigate('/triage')
  }

  const getGreeting = () => {
    const hour = new Date().getHours()
    if (hour < 12) return 'Good morning'
    if (hour < 18) return 'Good afternoon'
    return 'Good evening'
  }

  const getEsiColor = (level) => {
    const colors = {
      1: 'text-rose-600 dark:text-rose-400',
      2: 'text-orange-500 dark:text-orange-400',
      3: 'text-amber-500 dark:text-amber-400',
      4: 'text-emerald-500 dark:text-emerald-400',
      5: 'text-teal-500 dark:text-teal-400',
    }
    return colors[level] || 'text-slate-500'
  }

  const getEsiBgColor = (level) => {
    const colors = {
      1: 'bg-rose-500',
      2: 'bg-orange-500',
      3: 'bg-amber-500',
      4: 'bg-emerald-500',
      5: 'bg-teal-500',
    }
    return colors[level] || 'bg-slate-400'
  }

  // Mini chart for ESI trend
  const EsiTrendChart = ({ data }) => {
    if (!data || data.length === 0) return null
    const max = 5
    const height = 48
    const width = 140
    const points = data.map((val, i) => {
      const x = (i / (data.length - 1 || 1)) * width
      const y = height - ((val / max) * height)
      return `${x},${y}`
    }).join(' ')
    
    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-12">
        <defs>
          <linearGradient id="trendGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgb(20, 184, 166)" stopOpacity="0.3" />
            <stop offset="100%" stopColor="rgb(20, 184, 166)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <polygon
          points={`0,${height} ${points} ${width},${height}`}
          fill="url(#trendGradient)"
        />
        <polyline
          points={points}
          fill="none"
          stroke="rgb(20, 184, 166)"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {data.map((val, i) => (
          <circle
            key={i}
            cx={(i / (data.length - 1 || 1)) * width}
            cy={height - ((val / max) * height)}
            r="3"
            fill="rgb(20, 184, 166)"
          />
        ))}
      </svg>
    )
  }

  // ESI Distribution bar chart
  const EsiDistributionChart = ({ data }) => {
    if (!data) return null
    const total = Object.values(data).reduce((a, b) => a + b, 0) || 1
    const levels = [5, 4, 3, 2, 1]
    const colors = {
      1: 'bg-rose-500',
      2: 'bg-orange-500',
      3: 'bg-amber-500',
      4: 'bg-emerald-500',
      5: 'bg-teal-500',
    }
    
    return (
      <div className="space-y-2">
        {levels.map(level => (
          <div key={level} className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 w-8">ESI {level}</span>
            <div className="flex-1 h-4 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full ${colors[level]} rounded-full transition-all duration-500`}
                style={{ width: `${(data[level] / total) * 100}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 w-6">{data[level]}</span>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <div className="pt-2">
        <p className="text-slate-500 dark:text-slate-400 text-sm font-medium">{getGreeting()}</p>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
          {user?.firstName || user?.lastName ? `${user?.firstName || ''} ${user?.lastName || ''}`.trim() : 'Welcome'}
        </h1>
      </div>

      {/* Main CTA - Start Triage */}
      <button
        onClick={startTriage}
        className="w-full bg-gradient-to-br from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 
                   text-white rounded-2xl p-6 text-left transition-all duration-300 
                   shadow-lg shadow-teal-600/25 hover:shadow-xl hover:shadow-teal-600/30
                   hover:-translate-y-1 active:translate-y-0 group"
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center">
                <Stethoscope size={24} />
              </div>
              <span className="text-teal-200 text-sm font-medium">AI-Powered Assessment</span>
            </div>
            <h2 className="text-xl font-bold mb-1">Start Health Check</h2>
            <p className="text-teal-100 text-sm">Tell me what's going on and I'll help assess your situation</p>
          </div>
          <ArrowRight size={24} className="text-white/60 group-hover:text-white group-hover:translate-x-1 transition-all" />
        </div>
      </button>

      {/* Stats Grid - Desktop 4 cols, Mobile 2 cols */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-teal-100 dark:bg-teal-900/30 rounded-lg flex items-center justify-center">
              <MessageSquare size={18} className="text-teal-600 dark:text-teal-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{stats.total}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Total Sessions</p>
            </div>
          </div>
        </div>
        
        <div className="card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-rose-100 dark:bg-rose-900/30 rounded-lg flex items-center justify-center">
              <Heart size={18} className="text-rose-600 dark:text-rose-400" />
            </div>
            <div>
              <p className={`text-2xl font-bold ${stats.lastEsi ? getEsiColor(stats.lastEsi) : 'text-slate-400 dark:text-slate-500'}`}>
                {stats.lastEsi ? `ESI ${stats.lastEsi}` : '--'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Last Result</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-purple-100 dark:bg-purple-900/30 rounded-lg flex items-center justify-center">
              <TrendingUp size={18} className="text-purple-600 dark:text-purple-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {stats.esiHistory.length > 0 ? Math.round(stats.esiHistory.reduce((a, b) => a + b, 0) / stats.esiHistory.length * 10) / 10 : '--'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Avg ESI</p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-sky-100 dark:bg-sky-900/30 rounded-lg flex items-center justify-center">
              <Activity size={18} className="text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {recentSessions.filter(s => {
                  const date = new Date(s.createdAt)
                  const now = new Date()
                  return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()
                }).length}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">This Month</p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row - Desktop side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* ESI Trend Chart */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">ESI Trend</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">Last 7 sessions</span>
          </div>
          {stats.esiHistory.length > 1 ? (
            <EsiTrendChart data={stats.esiHistory} />
          ) : (
            <div className="h-12 flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">
              Not enough data yet
            </div>
          )}
        </div>

        {/* ESI Distribution */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">ESI Distribution</h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">All sessions</span>
          </div>
          {stats.total > 0 ? (
            <EsiDistributionChart data={stats.esiDistribution} />
          ) : (
            <div className="h-24 flex items-center justify-center text-slate-400 dark:text-slate-500 text-sm">
              No sessions yet
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Recent Activity</h3>
          {recentSessions.length > 0 && (
            <button 
              onClick={() => navigate('/history')}
              className="text-teal-600 dark:text-teal-400 text-sm font-semibold hover:text-teal-700 dark:hover:text-teal-300"
            >
              View All
            </button>
          )}
        </div>

        {loading ? (
          <div className="card flex items-center justify-center py-8">
            <div className="w-8 h-8 border-3 border-teal-200 dark:border-teal-800 border-t-teal-600 dark:border-t-teal-400 rounded-full animate-spin" />
          </div>
        ) : recentSessions.length === 0 ? (
          <div className="card text-center py-8">
            <Clock size={32} className="mx-auto text-slate-300 dark:text-slate-700 mb-3" />
            <p className="text-slate-600 dark:text-slate-400 font-medium">No assessments yet</p>
            <p className="text-slate-500 dark:text-slate-500 text-sm mt-1">Start your first health check above</p>
          </div>
        ) : (
          <div className="space-y-3">
            {recentSessions.map((session) => (
              <button
                key={session.id}
                onClick={() => navigate('/history')}
                className="card-interactive w-full text-left"
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {session.chiefComplaint || 'Assessment'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {new Date(session.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  {session.esiLevel && (
                    <span className={`${getEsiBgColor(session.esiLevel)} px-3 py-1 rounded-lg text-sm font-bold text-white`}>
                      ESI {session.esiLevel}
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
