import { create } from 'zustand'

export const useTriageStore = create((set) => ({
  currentTriage: null,
  history: [],
  isLoading: false,
  error: null,

  setCurrentTriage: (triage) => set({ currentTriage: triage }),
  setHistory: (history) => set({ history }),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error }),

  clearCurrent: () => set({ currentTriage: null }),
}))
