const { query } = require('../database');

/**
 * Patient Service - Handles patient data operations
 */
class PatientService {
  /**
   * Get patient by ID
   */
  async getById(userId) {
    const [patient] = await query(
      'SELECT id, uuid, email, phone, first_name, last_name, date_of_birth, gender, role, created_at FROM users WHERE id = ?',
      [userId]
    );
    return patient || null;
  }

  /**
   * Get patient by email
   */
  async getByEmail(email) {
    const [patient] = await query(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    return patient || null;
  }

  /**
   * Get patient by phone
   */
  async getByPhone(phone) {
    const [patient] = await query(
      'SELECT * FROM users WHERE phone = ?',
      [phone]
    );
    return patient || null;
  }

  /**
   * Get patient by Telegram chat ID
   */
  async getByTelegramChatId(chatId) {
    const [result] = await query(`
      SELECT u.*, tu.telegram_chat_id, tu.telegram_username, tu.is_verified
      FROM users u
      JOIN telegram_users tu ON u.id = tu.user_id
      WHERE tu.telegram_chat_id = ?
    `, [chatId]);
    return result || null;
  }

  /**
   * Get patient's medical history
   */
  async getMedicalHistory(userId) {
    return await query(
      'SELECT * FROM patient_medical_history WHERE user_id = ? AND is_active = TRUE ORDER BY diagnosed_date DESC',
      [userId]
    );
  }

  /**
   * Get patient's current medications
   */
  async getMedications(userId) {
    return await query(
      'SELECT * FROM patient_medications WHERE user_id = ? AND is_active = TRUE ORDER BY medication_name',
      [userId]
    );
  }

  /**
   * Get patient's allergies
   */
  async getAllergies(userId) {
    return await query(
      'SELECT * FROM patient_allergies WHERE user_id = ?',
      [userId]
    );
  }

  /**
   * Get patient's recent vitals
   */
  async getRecentVitals(userId, limit = 5) {
    // Note: LIMIT must be a literal value, not a bound parameter
    const safeLimit = parseInt(limit) || 5;
    return await query(
      `SELECT * FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT ${safeLimit}`,
      [userId]
    );
  }

  /**
   * Get patient's latest vitals
   */
  async getLatestVitals(userId) {
    const [vitals] = await query(
      'SELECT * FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 1',
      [userId]
    );
    return vitals || null;
  }

  /**
   * Get full patient context (for triage enrichment)
   */
  async getFullContext(userId) {
    const [
      patient,
      medicalHistory,
      medications,
      allergies,
      recentVitals
    ] = await Promise.all([
      this.getById(userId),
      this.getMedicalHistory(userId),
      this.getMedications(userId),
      this.getAllergies(userId),
      this.getRecentVitals(userId, 10)
    ]);

    if (!patient) return null;

    // Calculate age
    const dob = new Date(patient.date_of_birth);
    const age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));

    return {
      patient: {
        id: patient.id,
        uuid: patient.uuid,
        firstName: patient.first_name,
        lastName: patient.last_name,
        age,
        gender: patient.gender,
        phone: patient.phone,
        email: patient.email,
      },
      medicalHistory: medicalHistory.map(h => ({
        condition: h.condition_name,
        code: h.condition_code,
        diagnosedDate: h.diagnosed_date,
        notes: h.notes,
      })),
      medications: medications.map(m => ({
        name: m.medication_name,
        dosage: m.dosage,
        frequency: m.frequency,
      })),
      allergies: allergies.map(a => ({
        allergen: a.allergen,
        reaction: a.reaction,
        severity: a.severity,
      })),
      vitals: recentVitals.map(v => ({
        heartRate: v.heart_rate,
        systolicBp: v.systolic_bp,
        diastolicBp: v.diastolic_bp,
        respiratoryRate: v.respiratory_rate,
        temperature: v.temperature,
        oxygenSaturation: v.oxygen_saturation,
        recordedAt: v.recorded_at,
        source: v.source,
      })),
      latestVitals: recentVitals.length > 0 ? {
        heartRate: recentVitals[0].heart_rate,
        systolicBp: recentVitals[0].systolic_bp,
        diastolicBp: recentVitals[0].diastolic_bp,
        respiratoryRate: recentVitals[0].respiratory_rate,
        temperature: recentVitals[0].temperature,
        oxygenSaturation: recentVitals[0].oxygen_saturation,
      } : null,
    };
  }

  /**
   * Add new vitals record
   */
  async addVitals(userId, vitals, source = 'manual') {
    const result = await query(`
      INSERT INTO patient_vitals (user_id, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, temperature, oxygen_saturation, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      userId,
      vitals.heartRate || null,
      vitals.systolicBp || null,
      vitals.diastolicBp || null,
      vitals.respiratoryRate || null,
      vitals.temperature || null,
      vitals.oxygenSaturation || null,
      source
    ]);
    return result;
  }

  /**
   * Link Telegram account to patient
   */
  async linkTelegram(userId, chatId, username = null) {
    await query(`
      INSERT INTO telegram_users (user_id, telegram_chat_id, telegram_username, is_verified)
      VALUES (?, ?, ?, TRUE)
      ON DUPLICATE KEY UPDATE telegram_username = ?, is_verified = TRUE
    `, [userId, chatId, username, username]);
  }

  /**
   * Generate a verification code for Telegram linking
   */
  async generateTelegramCode(userId) {
    // Generate a 6-character alphanumeric code
    const code = Math.random().toString(36).substring(2, 8).toUpperCase();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Check if user already has a telegram link
    const [existing] = await query(
      'SELECT id FROM telegram_users WHERE user_id = ?',
      [userId]
    );

    if (existing) {
      // Update existing record with new code
      await query(
        'UPDATE telegram_users SET verification_code = ?, is_verified = FALSE WHERE user_id = ?',
        [code, userId]
      );
    } else {
      // Create placeholder record
      await query(`
        INSERT INTO telegram_users (user_id, telegram_chat_id, verification_code, is_verified)
        VALUES (?, 0, ?, FALSE)
      `, [userId, code]);
    }

    return { code, expiresAt };
  }

  /**
   * Verify a Telegram code and link the account
   */
  async verifyTelegramCode(code, chatId, username = null) {
    // Find user with this code
    const [record] = await query(
      'SELECT user_id FROM telegram_users WHERE verification_code = ? AND is_verified = FALSE',
      [code]
    );

    if (!record) {
      return { success: false, error: 'Invalid or expired code' };
    }

    // Update with actual chat ID and mark as verified
    await query(`
      UPDATE telegram_users 
      SET telegram_chat_id = ?, telegram_username = ?, is_verified = TRUE, verification_code = NULL
      WHERE user_id = ?
    `, [chatId, username, record.user_id]);

    // Get user info
    const [user] = await query(
      'SELECT first_name, last_name, email FROM users WHERE id = ?',
      [record.user_id]
    );

    return { success: true, user };
  }

  /**
   * Get Telegram link status for a user
   */
  async getTelegramStatus(userId) {
    const [record] = await query(`
      SELECT telegram_chat_id, telegram_username, is_verified, verification_code, created_at
      FROM telegram_users WHERE user_id = ?
    `, [userId]);

    if (!record) {
      return { linked: false };
    }

    return {
      linked: record.is_verified,
      username: record.telegram_username,
      chatId: record.telegram_chat_id,
      pendingCode: record.is_verified ? null : record.verification_code,
      linkedAt: record.is_verified ? record.created_at : null,
    };
  }

  /**
   * Unlink Telegram account
   */
  async unlinkTelegram(userId) {
    await query('DELETE FROM telegram_users WHERE user_id = ?', [userId]);
    return { success: true };
  }
}

module.exports = new PatientService();
