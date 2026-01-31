const express = require('express');
const { triageService, mlServiceClient } = require('../services');
const { authenticate, optionalAuth, authorize, validate, requireString, optionalObject, triageLimiter, extractLimiter } = require('../middleware');

const router = express.Router();

/**
 * POST /triage
 * Perform triage with context enrichment
 */
router.post(
  '/',
  triageLimiter,
  optionalAuth,
  validate(
    requireString('chiefComplaint', { min: 5, max: 1000 }),
    optionalObject('features')
  ),
  async (req, res, next) => {
  try {
    const { chiefComplaint, features } = req.body;
    const userId = req.user?.id || null;
    const result = await triageService.performTriage(userId, chiefComplaint.trim(), features || {});
    res.json(result);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /triage/extract
 * Extract features only (no prediction)
 */
router.post(
  '/extract',
  extractLimiter,
  validate(requireString('text', { min: 5, max: 2000 })),
  async (req, res, next) => {
    try {
      const { text } = req.body;
      const result = await mlServiceClient.extractFeatures(text.trim());

      if (!result.success) {
        return res.status(502).json({ error: 'Feature extraction failed', details: result.error });
      }

      res.json(result.data);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /triage/session/:id
 * Get triage session by ID
 */
router.get('/session/:id', authenticate, async (req, res, next) => {
  try {
    const session = await triageService.getSession(req.params.id);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Check access: patient can only see their own, staff can see all
    if (req.user.role === 'patient' && session.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({
      id: session.uuid,
      chiefComplaint: session.chief_complaint,
      esiLevel: session.esi_level,
      recommendation: session.recommendation,
      status: 'completed',
      createdAt: session.created_at,
      conversation: session.conversation ? JSON.parse(session.conversation) : [],
      vitals: session.vitals ? JSON.parse(session.vitals) : {},
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /triage/history
 * Get patient's triage history with complete formatted results
 */
router.get('/history', authenticate, async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 10;
    const sessions = await triageService.getPatientSessions(req.user.id, limit);

    res.json(sessions.map(s => {
      // MySQL2 returns JSON columns as already-parsed objects
      const mlOutput = (typeof s.ml_output === 'string') ? JSON.parse(s.ml_output) : (s.ml_output || {});
      const extractedFeatures = (typeof s.extracted_features === 'string') ? JSON.parse(s.extracted_features) : (s.extracted_features || {});
      const softFlags = (typeof s.soft_flags === 'string') ? JSON.parse(s.soft_flags) : (s.soft_flags || {});
      
      return {
        id: s.uuid,
        chiefComplaint: s.chief_complaint,
        esiLevel: s.esi_level,
        confidence: s.esi_confidence || mlOutput.model_confidence || 0.7,
        recommendation: s.recommendation,
        urgency: mlOutput.final_urgency || 'urgent',
        keyFactors: mlOutput.reasons || [],
        softFlags: softFlags,
        extractedFeatures: extractedFeatures,
        status: s.status || 'completed',
        createdAt: s.created_at,
      };
    }));
  } catch (error) {
    next(error);
  }
});

/**
 * PATCH /triage/session/:id/review
 * Review/override triage session (staff only)
 */
router.patch('/session/:id/review', authenticate, authorize('nurse', 'doctor', 'admin'), async (req, res, next) => {
  try {
    const { status, newEsiLevel, reason } = req.body;

    if (!['reviewed', 'accepted', 'overridden'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const overrideData = status === 'overridden' ? {
      reason,
      reviewerId: req.user.id,
      newEsiLevel,
    } : null;

    await triageService.updateSessionStatus(req.params.id, status, overrideData);

    res.json({ message: 'Session updated successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /triage/session/:id
 * Delete a triage session
 */
router.delete('/session/:id', authenticate, async (req, res, next) => {
  try {
    const { query: dbQuery } = require('../database');
    const sessionId = req.params.id;

    // First check if session exists and belongs to user
    const [session] = await dbQuery(
      'SELECT id, user_id FROM triage_sessions WHERE uuid = ?',
      [sessionId]
    );

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    // Patients can only delete their own sessions, staff can delete any
    if (req.user.role === 'patient' && session.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await dbQuery('DELETE FROM triage_sessions WHERE uuid = ?', [sessionId]);

    res.json({ success: true, message: 'Session deleted' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /triage/queue
 * Get pending triage queue (staff only)
 */
router.get('/queue', authenticate, authorize('nurse', 'doctor', 'admin'), async (req, res, next) => {
  try {
    const { query: dbQuery } = require('../database');
    const sessions = await dbQuery(`
      SELECT ts.*, u.first_name, u.last_name, u.date_of_birth, u.gender
      FROM triage_sessions ts
      LEFT JOIN users u ON ts.user_id = u.id
      WHERE ts.status = 'pending'
      ORDER BY ts.esi_level ASC, ts.created_at ASC
      LIMIT 50
    `);

    res.json(sessions.map(s => ({
      id: s.uuid,
      patient: s.user_id ? {
        name: `${s.first_name} ${s.last_name}`,
        dob: s.date_of_birth,
        gender: s.gender,
      } : null,
      chiefComplaint: s.chief_complaint,
      esiLevel: s.esi_level,
      esiConfidence: s.esi_confidence,
      softFlags: JSON.parse(s.soft_flags || '{}'),
      modelUsed: s.model_used,
      createdAt: s.created_at,
    })));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
