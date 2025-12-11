import { AlertCircle, Heart, Brain, Zap } from 'lucide-react'

export default function SoftFlagsDisplay({ flags = [] }) {
  const flagIcons = {
    cardiac: Heart,
    respiratory: Zap,
    neurological: Brain,
    infection: AlertCircle,
  }

  const flagColors = {
    cardiac: 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800',
    respiratory: 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800',
    neurological: 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800',
    infection: 'bg-yellow-50 dark:bg-yellow-900/20 border-yellow-200 dark:border-yellow-800',
  }

  const flagTextColors = {
    cardiac: 'text-red-700 dark:text-red-300',
    respiratory: 'text-orange-700 dark:text-orange-300',
    neurological: 'text-purple-700 dark:text-purple-300',
    infection: 'text-yellow-700 dark:text-yellow-300',
  }

  return (
    <div className="space-y-2">
      {flags.map((flag) => {
        const Icon = flagIcons[flag] || AlertCircle
        const colorClass = flagColors[flag] || 'bg-gray-50 border-gray-200'
        const textClass = flagTextColors[flag] || 'text-gray-700'

        return (
          <div
            key={flag}
            className={`border rounded-lg p-3 flex items-center gap-3 ${colorClass}`}
          >
            <Icon size={18} className={textClass} />
            <span className={`text-sm font-medium capitalize ${textClass}`}>
              {flag.replace(/([A-Z])/g, ' $1').trim()}
            </span>
          </div>
        )
      })}
    </div>
  )
}
