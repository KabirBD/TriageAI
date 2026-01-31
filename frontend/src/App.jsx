import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from './store/auth'
import { useThemeStore } from './store/theme'
import Layout from './components/Layout'
import Home from './pages/Home'
import LandingPage from './pages/LandingPage'
import TriageStep1 from './pages/TriageStep1'
import TriageStep2 from './pages/TriageStep2'
import TriageStep3 from './pages/TriageStep3'
import History from './pages/History'
import Profile from './pages/Profile'
import Login from './pages/Login'
import Register from './pages/Register'

// Wrapper to show landing page for anonymous, dashboard for logged in
function HomeWrapper() {
  const { user } = useAuthStore()
  return user ? <Home /> : <LandingPage />
}

// Protected route - requires authentication
function ProtectedRoute({ children }) {
  const { user, isLoading } = useAuthStore()
  
  if (isLoading) {
    return null // Layout handles loading state
  }
  
  if (!user) {
    return <Navigate to="/login" replace />
  }
  
  return children
}

export default function App() {
  const { initAuth } = useAuthStore()
  const { initTheme } = useThemeStore()

  useEffect(() => {
    initAuth()
    initTheme()
  }, [initAuth, initTheme])

  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<Layout />}>
          <Route path="/" element={<HomeWrapper />} />
          <Route path="/triage" element={<TriageStep1 />} />
          <Route path="/triage/review" element={<TriageStep2 />} />
          <Route path="/triage/results" element={<TriageStep3 />} />
          <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />
          <Route path="/sessions" element={<Navigate to="/history" replace />} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        </Route>
      </Routes>
    </Router>
  )
}
