import { Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import Header from './Header'
import Navigation from './Navigation'
import Sidebar from './Sidebar'

export default function Layout() {
  const { isLoading, isAuthenticated } = useAuthStore()
  const location = useLocation()
  
  // Check if we're on the triage flow pages (needs special layout)
  const isTriagePage = location.pathname.startsWith('/triage')

  // Show loading spinner while checking auth
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50 dark:bg-slate-950">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-teal-200 dark:border-teal-800 border-t-teal-600 dark:border-t-teal-400 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600 dark:text-slate-400 font-medium">Loading Application...</p>
        </div>
      </div>
    )
  }

  // Anonymous user layout - simpler, no sidebar
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
        {/* Header for anonymous users */}
        <Header />
        
        <main className="flex-1">
          <Outlet />
        </main>
      </div>
    )
  }

  // Authenticated user layout - full sidebar and navigation
  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar - hidden on mobile */}
      <div className="hidden lg:block">
        <Sidebar />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header only shows on mobile, hidden on desktop */}
        <div className="lg:hidden">
          <Header />
        </div>
        
        <main className={`flex-1 min-h-0 ${isTriagePage ? 'flex flex-col overflow-y-auto' : 'overflow-y-auto pb-20 lg:pb-6'}`}>
          {isTriagePage ? (
            <Outlet />
          ) : (
            <div className="container-mobile py-4">
              <Outlet />
            </div>
          )}
        </main>
        
        {/* Mobile bottom nav - hidden on desktop */}
        <div className="lg:hidden">
          <Navigation />
        </div>
      </div>
    </div>
  )
}
