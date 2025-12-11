import client from './client'

export const authAPI = {
  login: (email, password) => client.post('/auth/login', { email, password }),
  register: (data) => client.post('/auth/register', data),
  getMe: () => client.get('/auth/me'),
  // Profile management
  updateProfile: (data) => client.put('/auth/me', data),
  changePassword: (currentPassword, newPassword) => 
    client.put('/auth/password', { currentPassword, newPassword }),
  deleteAccount: (password) => 
    client.delete('/auth/account', { data: { password } }),
}

export const telegramAPI = {
  getStatus: () => client.get('/telegram/status'),
  generateCode: () => client.post('/telegram/generate-code'),
  unlink: () => client.delete('/telegram/unlink'),
}

export const triageAPI = {
  performTriage: (chiefComplaint, features) =>
    client.post('/triage', { chiefComplaint, features }),
  extractFeatures: (text) =>
    client.post('/triage/extract', { text }),
  getSession: (id) =>
    client.get(`/triage/session/${id}`),
  deleteSession: (id) =>
    client.delete(`/triage/session/${id}`),
  getHistory: (limit = 10) =>
    client.get('/triage/history', { params: { limit } }),
  getQueue: () =>
    client.get('/triage/queue'),
  // AI Conversation endpoints
  getAIResponse: (data) =>
    client.post('/triage/ai-response', data),
  saveTriageSession: (data) =>
    client.post('/triage/session', data),
}

export const patientAPI = {
  // Current user endpoints
  getContext: () =>
    client.get('/patients/me/context'),
  getMedicalHistory: () =>
    client.get('/patients/me/medical-history'),
  getMedications: () =>
    client.get('/patients/me/medications'),
  getAllergies: () =>
    client.get('/patients/me/allergies'),
  getVitals: (limit = 10) =>
    client.get('/patients/me/vitals', { params: { limit } }),
  addVitals: (vitals) =>
    client.post('/patients/me/vitals', vitals),

  // Profile endpoints (by userId)
  getProfile: (userId) =>
    client.get(`/patients/${userId}/profile`),
  updateProfile: (userId, data) =>
    client.put(`/patients/${userId}/profile`, data),

  // Vitals
  getVitalHistory: (userId, limit = 20) =>
    client.get(`/patients/${userId}/vitals`, { params: { limit } }),
  saveVitals: (userId, vitals) =>
    client.post(`/patients/${userId}/vitals`, vitals),
  updateVitals: (userId, vitalId, vitals) =>
    client.put(`/patients/${userId}/vitals/${vitalId}`, vitals),
  deleteVitals: (userId, vitalId) =>
    client.delete(`/patients/${userId}/vitals/${vitalId}`),

  // Medical conditions
  addCondition: (userId, data) =>
    client.post(`/patients/${userId}/conditions`, data),
  updateCondition: (userId, conditionId, data) =>
    client.put(`/patients/${userId}/conditions/${conditionId}`, data),
  removeCondition: (userId, conditionId) =>
    client.delete(`/patients/${userId}/conditions/${conditionId}`),

  // Medications
  addMedication: (userId, data) =>
    client.post(`/patients/${userId}/medications`, data),
  updateMedication: (userId, medicationId, data) =>
    client.put(`/patients/${userId}/medications/${medicationId}`, data),
  removeMedication: (userId, medicationId) =>
    client.delete(`/patients/${userId}/medications/${medicationId}`),

  // Allergies
  addAllergy: (userId, data) =>
    client.post(`/patients/${userId}/allergies`, data),
  updateAllergy: (userId, allergyId, data) =>
    client.put(`/patients/${userId}/allergies/${allergyId}`, data),
  removeAllergy: (userId, allergyId) =>
    client.delete(`/patients/${userId}/allergies/${allergyId}`),
}
