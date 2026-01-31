import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../store/auth'
import { useThemeStore } from '../store/theme'
import { LogOut, Moon, Sun, User, Heart } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import ConfirmModal from './ConfirmModal'

export default function Header() {
  const { user, logout } = useAuthStore()
  const { isDarkMode, toggleDarkMode } = useThemeStore()
  const navigate = useNavigate()
  const [showMenu, setShowMenu] = useState(false)
  const [showLogoutModal, setShowLogoutModal] = useState(false)
  const menuRef = useRef(null)

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200/50 dark:border-slate-800/50 sticky top-0 z-10">
      <div className="container-mobile flex items-center justify-between py-3">
        {/* Logo - only show on mobile (hidden on desktop since we have sidebar) */}
        <button 
          onClick={() => navigate('/')}
          className="flex items-center gap-2.5 hover:opacity-80 transition-opacity lg:hidden"
        >
          <div className="w-9 h-9 bg-gradient-to-br from-teal-500 to-teal-700 rounded-xl flex items-center justify-center shadow-lg shadow-teal-500/20">
            <Heart size={18} className="text-white" fill="currentColor" />
          </div>
          <div className="hidden sm:block">
            <h1 className="font-bold text-slate-900 dark:text-slate-100 text-lg leading-none">TriageAI</h1>
            <p className="text-[10px] text-teal-600 dark:text-teal-400 font-medium">Health Assistant</p>
          </div>
        </button>

        {/* Desktop: Page title placeholder */}
        <div className="hidden lg:block">
          <h1 className="font-bold text-slate-900 dark:text-slate-100 text-lg"></h1>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Theme toggle - only show on mobile (desktop has it in sidebar) */}
          <button
            onClick={toggleDarkMode}
            className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors lg:hidden"
            aria-label="Toggle dark mode"
          >
            {isDarkMode ? (
              <Sun size={18} className="text-amber-500" />
            ) : (
              <Moon size={18} className="text-slate-500" />
            )}
          </button>

          {/* Show Register/Login for anonymous users */}
          {!user && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => navigate('/login')}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
              >
                Sign in
              </button>
              <button
                onClick={() => navigate('/register')}
                className="px-4 py-2 text-sm font-medium bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition-colors"
              >
                Register
              </button>
            </div>
          )}

          {/* User Menu - only show on mobile for logged in users */}
          {user && (
          <div className="relative lg:hidden" ref={menuRef}>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="flex items-center gap-2 p-1.5 pr-3 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              <div className="w-8 h-8 bg-teal-100 dark:bg-teal-900/30 rounded-lg flex items-center justify-center">
                <span className="text-teal-700 dark:text-teal-300 font-bold text-sm">
                  {user?.firstName?.[0]}{user?.lastName?.[0]}
                </span>
              </div>
              <span className="hidden sm:block text-sm font-medium text-slate-700 dark:text-slate-300">
                {user?.firstName}
              </span>
            </button>

            {showMenu && (
              <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-slate-800 rounded-2xl shadow-xl dark:shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden animate-slideUp">
                <div className="p-2">
                  <button
                    onClick={() => {
                      navigate('/profile')
                      setShowMenu(false)
                    }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-3 rounded-xl transition-colors"
                  >
                    <User size={18} className="text-slate-400" />
                    View Profile
                  </button>
                  <button
                    onClick={() => {
                      setShowLogoutModal(true)
                      setShowMenu(false)
                    }}
                    className="w-full px-3 py-2.5 text-left text-sm text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 flex items-center gap-3 rounded-xl transition-colors"
                  >
                    <LogOut size={18} />
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
          )}
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <ConfirmModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
        title="Sign Out"
        message="Are you sure you want to sign out of your account?"
        confirmText="Sign Out"
        variant="warning"
      />
    </header>
  )
}
