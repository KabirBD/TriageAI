import { AlertTriangle, X } from 'lucide-react'

export default function ConfirmModal({ 
  isOpen, 
  onClose, 
  onConfirm, 
  title = 'Confirm Action',
  message = 'Are you sure you want to proceed?',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger' // 'danger' | 'warning'
}) {
  if (!isOpen) return null

  const variantStyles = {
    danger: {
      icon: 'bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400',
      button: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 shadow-rose-600/20 hover:shadow-rose-600/30',
    },
    warning: {
      icon: 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400',
      button: 'bg-amber-600 hover:bg-amber-700 active:bg-amber-800 shadow-amber-600/20 hover:shadow-amber-600/30',
    },
  }

  const styles = variantStyles[variant] || variantStyles.danger

  return (
    <div className="fixed inset-0 z-50 flex min-h-screen items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-xs sm:max-w-md w-full animate-slideUp border border-slate-200 dark:border-slate-800">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
        >
          <X size={18} className="text-slate-400" />
        </button>

        <div className="px-4 py-6 sm:p-6">
          {/* Icon */}
          <div className={`w-12 h-12 ${styles.icon} rounded-xl flex items-center justify-center mx-auto mb-4`}>
            <AlertTriangle size={24} />
          </div>

          {/* Title */}
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 text-center mb-2">
            {title}
          </h3>

          {/* Message */}
          <p className="text-slate-600 dark:text-slate-400 text-center text-sm mb-6">
            {message}
          </p>

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="flex-1 btn-secondary"
            >
              {cancelText}
            </button>
            <button
              onClick={() => {
                onConfirm()
                onClose()
              }}
              className={`flex-1 px-5 py-2.5 text-white rounded-xl font-semibold transition-all duration-200 shadow-md hover:shadow-lg hover:-translate-y-0.5 active:translate-y-0 ${styles.button}`}
            >
              {confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

