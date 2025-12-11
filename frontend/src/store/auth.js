import { create } from 'zustand'
import api from '../api/client'

export const useAuthStore = create((set) => ({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,

  initAuth: async () => {
    try {
      const token = localStorage.getItem('token')
      if (token) {
        // Verify token by calling /me endpoint
        const response = await api.get('/auth/me', {
          headers: { Authorization: `Bearer ${token}` }
        })
        set({
          token,
          user: response.data,
          isAuthenticated: true,
          isLoading: false
        })
      } else {
        set({ isLoading: false })
      }
    } catch (error) {
      localStorage.removeItem('token')
      set({ isLoading: false })
    }
  },

  login: async (email, password) => {
    const response = await api.post('/auth/login', { email, password })
    const { token, user } = response.data
    localStorage.setItem('token', token)
    set({
      token,
      user,
      isAuthenticated: true
    })
    return response.data
  },

  register: async (email, password, firstName, lastName) => {
    const response = await api.post('/auth/register', {
      email,
      password,
      firstName,
      lastName
    })
    const { token, user } = response.data
    localStorage.setItem('token', token)
    set({
      token,
      user,
      isAuthenticated: true
    })
    return response.data
  },

  logout: () => {
    localStorage.removeItem('token')
    set({
      user: null,
      token: null,
      isAuthenticated: false
    })
  },

  setUser: (user) => set({ user })
}))
