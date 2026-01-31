import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { Heart, Stethoscope, ArrowRight, Shield, Clock, Zap, CheckCircle } from 'lucide-react'

export default function LandingPage() {
  const navigate = useNavigate()
  const { user } = useAuthStore()

  // If user is logged in, redirect to dashboard
  if (user) {
    return null // Will redirect via App.jsx
  }

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col">
      {/* Hero Section */}
      <div className="flex-1 flex flex-col items-center justify-center px-4 py-12 text-center">
        {/* Logo */}
        <div className="w-20 h-20 bg-gradient-to-br from-teal-500 to-teal-700 rounded-3xl flex items-center justify-center mb-6 shadow-xl shadow-teal-500/30">
          <Heart size={40} className="text-white" fill="currentColor" />
        </div>

        {/* Title */}
        <h1 className="text-3xl md:text-4xl font-bold text-slate-900 dark:text-slate-100 mb-4">
          TriageAI
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-400 max-w-md mb-8">
          Get an ML-powered health assessment in minutes. 
          No account needed to get started.
        </p>

        {/* Main CTA */}
        <button
          onClick={() => navigate('/triage')}
          className="w-full max-w-sm bg-gradient-to-br from-teal-600 to-teal-700 hover:from-teal-700 hover:to-teal-800 
                     text-white rounded-2xl p-5 transition-all duration-300 
                     shadow-lg shadow-teal-600/25 hover:shadow-xl hover:shadow-teal-600/30
                     hover:-translate-y-1 active:translate-y-0 group"
        >
          <div className="flex items-center justify-center gap-3">
            <Stethoscope size={24} />
            <span className="text-xl font-bold">Start Health Check</span>
            <ArrowRight size={24} className="group-hover:translate-x-1 transition-transform" />
          </div>
        </button>

        {/* Secondary CTA */}
        <div className="mt-4 flex items-center gap-4 text-sm text-slate-500 dark:text-slate-400">
          <span>Already have an account?</span>
          <button
            onClick={() => navigate('/login')}
            className="text-teal-600 dark:text-teal-400 font-medium hover:underline"
          >
            Sign in
          </button>
        </div>
      </div>

      {/* Features Section */}
      <div className="bg-white/50 dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-800 py-12 px-4">
        <div className="max-w-2xl mx-auto">
          <h2 className="text-center text-xl font-bold text-slate-900 dark:text-slate-100 mb-8">
            How It Works
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Step 1 */}
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-100 dark:bg-teal-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-teal-600">1</span>
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">Describe</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Tell us your symptoms in your own words
              </p>
            </div>

            {/* Step 2 */}
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-100 dark:bg-teal-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-teal-600">2</span>
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">Review</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Verify and add details to improve accuracy
              </p>
            </div>

            {/* Step 3 */}
            <div className="text-center">
              <div className="w-14 h-14 bg-teal-100 dark:bg-teal-900/30 rounded-2xl flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl font-bold text-teal-600">3</span>
              </div>
              <h3 className="font-semibold text-slate-900 dark:text-slate-100 mb-2">Get Results</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Receive your assessment and recommendations
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Trust indicators */}
      <div className="py-8 px-4">
        <div className="max-w-2xl mx-auto flex flex-wrap justify-center gap-6 text-sm text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-2">
            <Shield size={18} className="text-teal-600" />
            <span>Private & Secure</span>
          </div>
          <div className="flex items-center gap-2">
            <Zap size={18} className="text-teal-600" />
            <span>Fast Results</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock size={18} className="text-teal-600" />
            <span>Available 24/7</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle size={18} className="text-teal-600" />
            <span>No Account Required</span>
          </div>
        </div>
      </div>

      {/* Disclaimer */}
      <div className="pb-8 px-4 text-center">
        <p className="text-xs text-slate-400 dark:text-slate-500 max-w-md mx-auto">
          This tool provides general health guidance and is not a substitute for professional medical advice. 
          Always consult a healthcare provider for medical concerns.
        </p>
      </div>
    </div>
  )
}
