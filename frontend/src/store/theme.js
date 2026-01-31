import { create } from 'zustand';
import { persist } from 'zustand/middleware';

function applyThemeClass(isDark) {
  if (isDark) {
    document.documentElement.classList.add('dark');
  } else {
    document.documentElement.classList.remove('dark');
  }
}

export const useThemeStore = create(
  persist(
    (set, get) => ({
      isDarkMode: false,
      toggleDarkMode: () => set((state) => {
        const newDarkMode = !state.isDarkMode;
        applyThemeClass(newDarkMode);
        return { isDarkMode: newDarkMode };
      }),
      initTheme: () => {
        // Hydration will set the correct value, but for first load, fallback to prefers-color-scheme
        const state = get();
        let isDark = state.isDarkMode;
        if (typeof isDark !== 'boolean') {
          const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
          isDark = prefersDark;
        }
        applyThemeClass(isDark);
        set(() => ({ isDarkMode: isDark }));
      }
    }),
    {
      name: 'theme-store',
      getStorage: () => localStorage,
      onRehydrateStorage: () => (state) => {
        if (state && typeof state.isDarkMode === 'boolean') {
          applyThemeClass(state.isDarkMode);
        }
      },
    }
  )
);
