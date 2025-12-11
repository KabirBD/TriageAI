const express = require('express');
const { authenticate } = require('../middleware/auth');
const { patientService } = require('../services');

const router = express.Router();

/**
 * GET /telegram/status
 * Get current user's Telegram link status
 */
router.get('/status', authenticate, async (req, res, next) => {
  try {
    const status = await patientService.getTelegramStatus(req.user.id);
    res.json(status);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /telegram/generate-code
 * Generate a verification code for Telegram linking
 */
router.post('/generate-code', authenticate, async (req, res, next) => {
  try {
    const result = await patientService.generateTelegramCode(req.user.id);
    res.json({
      success: true,
      code: result.code,
      expiresAt: result.expiresAt,
      instructions: [
        '1. Open Telegram and search for the bot',
        '2. Start a chat with the bot',
        `3. Send the command: /link ${result.code}`,
        '4. Your accounts will be linked automatically'
      ]
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /telegram/unlink
 * Unlink Telegram account
 */
router.delete('/unlink', authenticate, async (req, res, next) => {
  try {
    await patientService.unlinkTelegram(req.user.id);
    res.json({ success: true, message: 'Telegram account unlinked' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

