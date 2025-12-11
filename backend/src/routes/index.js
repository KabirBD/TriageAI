const express = require('express');

const router = express.Router();

// Import route modules
const healthRoutes = require('./health');
const authRoutes = require('./auth');
const patientRoutes = require('./patients');
const triageRoutes = require('./triage');
const aiTriageRoutes = require('./ai-triage');
const telegramRoutes = require('./telegram');

// Mount routes
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/patients', patientRoutes);
router.use('/triage', triageRoutes);
router.use('/triage', aiTriageRoutes);
router.use('/telegram', telegramRoutes);

// Root endpoint
router.get('/', (req, res) => {
  res.json({
    name: 'Triage Backend API',
    version: '1.0.0',
    endpoints: {
      health: '/api/health',
      auth: '/api/auth',
      patients: '/api/patients',
      triage: '/api/triage',
    },
  });
});

module.exports = router;
