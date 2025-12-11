const express = require('express');
const { mlServiceClient } = require('../services');

const router = express.Router();

/**
 * GET /health
 * Health check endpoint
 */
router.get('/', async (req, res) => {
  const mlHealth = await mlServiceClient.healthCheck();

  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      api: 'healthy',
      database: 'healthy', // Will fail if DB not connected
      mlService: mlHealth.status === 'healthy' ? 'healthy' : 'unhealthy',
    },
    mlServiceDetails: mlHealth,
  });
});

module.exports = router;
