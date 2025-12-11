import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useThemeStore = create(
  persist(
    (set) => ({
      isDarkMode: false,
      toggleDarkMode: () => set((state) => {
        const newDarkMode = !state.isDarkMode
        if (newDarkMode) {
          document.documentElement.classList.add('dark')
        } else {
          document.documentElement.classList.remove('dark')
        }
        return { isDarkMode: newDarkMode }
      }),
      initTheme: () => {
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
        set((state) => {
          const isDark = state.isDarkMode || prefersDark
          if (isDark) {
            document.documentElement.classList.add('dark')
          }
          return { isDarkMode: isDark }
        })
      }
    }),
    {
      name: 'theme-store',
      getStorage: () => localStorage,
    }
  )
)
