import axios from 'axios'

// Determine API URL - support both local and network access
const getBaseUrl = () => {
  // If VITE_API_URL is set, use it
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL
  }
  
  // Construct URL based on current window location
  // This allows access from both localhost and network IPs
  const protocol = window.location.protocol
  const hostname = window.location.hostname
  
  // For ngrok domains, backend is at /api path (reverse proxy)
  // For localhost/IP addresses, backend is on port 3000
  if (hostname.includes('ngrok')) {
    return `${protocol}//${hostname}/api`
  }
  
  const port = 3000
  return `${protocol}//${hostname}:${port}/api`
}

const BASE_URL = getBaseUrl()

// Log for debugging
console.log('[API Client] Base URL:', BASE_URL)
console.log('[API Client] Hostname:', window.location.hostname)
console.log('[API Client] Protocol:', window.location.protocol)

const client = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Add token to requests
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle 401 errors
client.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default client
