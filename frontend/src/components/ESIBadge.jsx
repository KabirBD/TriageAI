export default function ESIBadge({ level, size = 'md' }) {
  const levelConfig = {
    1: { 
      bg: 'bg-rose-600', 
      shadow: 'shadow-rose-600/30',
      label: 'ESI 1',
      desc: 'Immediate',
    },
    2: { 
      bg: 'bg-orange-500', 
      shadow: 'shadow-orange-500/30',
      label: 'ESI 2',
      desc: 'Emergent',
    },
    3: { 
      bg: 'bg-amber-500', 
      shadow: 'shadow-amber-500/30',
      label: 'ESI 3',
      desc: 'Urgent',
    },
    4: { 
      bg: 'bg-emerald-500', 
      shadow: 'shadow-emerald-500/30',
      label: 'ESI 4',
      desc: 'Less Urgent',
    },
    5: { 
      bg: 'bg-teal-500', 
      shadow: 'shadow-teal-500/30',
      label: 'ESI 5',
      desc: 'Non-Urgent',
    },
  }

  const config = levelConfig[level] || levelConfig[3]

  const sizeClasses = {
    sm: 'w-12 h-12 text-lg',
    md: 'w-16 h-16 text-xl',
    lg: 'w-20 h-20 text-2xl',
    xl: 'w-28 h-28 text-4xl',
  }

  return (
    <div className="flex flex-col items-center">
      <div 
        className={`${config.bg} ${sizeClasses[size]} rounded-2xl flex items-center justify-center text-white font-bold shadow-lg ${config.shadow}`}
      >
        {level}
      </div>
      {size !== 'sm' && (
        <div className="mt-2 text-center">
          <p className="font-bold text-slate-900 dark:text-slate-100 text-sm">{config.label}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{config.desc}</p>
        </div>
      )}
    </div>
  )
}
