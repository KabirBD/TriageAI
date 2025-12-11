const express = require('express')
const { v4: uuidv4 } = require('uuid')
const db = require('../database')
const { validate, requireNumeric, requireString, optionalObject, optionalArray } = require('../middleware')

const router = express.Router()

/**
 * POST /triage/session
 * Save a triage session (called by frontend at end of conversation)
 */
router.post(
  '/session',
  validate(
    requireNumeric('userId'),
    requireString('chiefComplaint', { min: 3, max: 1000 }),
    optionalObject('vitals'),
    optionalObject('aiAssessment'),
    optionalArray('conversation')
  ),
  async (req, res) => {
    try {
      const {
        userId,
        sessionId,
        conversation,
        chiefComplaint,
        vitals,
        esiLevel,
        recommendation,
        aiAssessment,
      } = req.body

      const dbSessionId = sessionId || uuidv4()
      const parsedUserId = parseInt(userId, 10)

      await db.query(
        `INSERT INTO triage_sessions 
         (uuid, user_id, chief_complaint, ml_output, esi_level, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'pending', NOW())
         ON DUPLICATE KEY UPDATE 
           chief_complaint = VALUES(chief_complaint),
           ml_output = VALUES(ml_output),
           esi_level = VALUES(esi_level)`,
        [
          dbSessionId,
          parsedUserId,
          chiefComplaint.trim(),
          JSON.stringify({
            conversation,
            vitals,
            recommendation,
            aiAssessment,
          }),
          esiLevel || null,
        ]
      )

      res.json({
        success: true,
        sessionId: dbSessionId,
        message: 'Triage session saved',
      })
    } catch (error) {
      console.error('[Triage] Error saving session:', error)
      res.status(500).json({ error: 'Failed to save triage session' })
    }
  }
)

/**
 * POST /triage/ai-response
 * Natural conversation endpoint - uses MCP tools for context
 */
router.post(
  '/ai-response',
  validate(
    optionalArray('conversationContext'),
    optionalObject('patientProfile')
  ),
  async (req, res) => {
    try {
      const { userId, userMessage, conversationContext } = req.body
      const conversationService = require('../services/conversationService')

      // Generate natural response using MCP-based conversation service
      const response = await conversationService.generateResponse(
        userId,
        userMessage || '',
        conversationContext || []
      )

      res.json({
        message: response.message,
        nextStage: response.isComplete ? 'complete' : 'conversation',
        esiLevel: response.esiLevel || null,
        recommendation: response.recommendation || null,
        isComplete: response.isComplete || false,
      })
    } catch (error) {
      console.error('[Triage] Error generating response:', error)
      res.status(500).json({ error: 'Failed to generate response', details: error.message })
    }
  }
)

module.exports = router
