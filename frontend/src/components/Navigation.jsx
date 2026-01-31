import { NavLink } from 'react-router-dom'
import { Home, Stethoscope, Clock, User } from 'lucide-react'
import { useAuthStore } from '../store/auth'

export default function Navigation() {
  const { user } = useAuthStore()
  
  // Base nav items available to everyone
  const baseNavItems = [
    { path: '/', label: 'Home', icon: Home },
    { path: '/triage', label: 'Check', icon: Stethoscope },
  ]
  
  // Protected nav items only for authenticated users
  const protectedNavItems = [
    { path: '/history', label: 'History', icon: Clock },
    { path: '/profile', label: 'Profile', icon: User },
  ]
  
  // Combine based on auth status
  const navItems = user 
    ? [...baseNavItems, ...protectedNavItems]
    : baseNavItems

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 safe-area-bottom z-50">
      <div className="flex justify-around max-w-lg mx-auto">
        {navItems.map(({ path, label, icon: Icon }) => (
          <NavLink
            key={path}
            to={path}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center gap-1 py-2.5 transition-all ${
                isActive
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-400'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <div className={`p-1.5 rounded-xl transition-colors ${isActive ? 'bg-teal-100 dark:bg-teal-900/30' : ''}`}>
                  <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                </div>
                <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
