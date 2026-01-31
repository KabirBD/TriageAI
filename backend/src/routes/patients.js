const express = require('express');
const { patientService } = require('../services');
const { authenticate, authorize, validateVitals } = require('../middleware/auth');
const { validateVitals: validateVitalRanges } = require('../middleware/validate');

const router = express.Router();

/**
 * GET /patients/me/context
 * Get current patient's full context (for triage)
 */
router.get('/me/context', authenticate, async (req, res, next) => {
  try {
    const context = await patientService.getFullContext(req.user.id);
    if (!context) {
      return res.status(404).json({ error: 'Patient not found' });
    }
    res.json(context);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/me/medical-history
 * Get current patient's medical history
 */
router.get('/me/medical-history', authenticate, async (req, res, next) => {
  try {
    const history = await patientService.getMedicalHistory(req.user.id);
    res.json(history);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/me/medications
 * Get current patient's medications
 */
router.get('/me/medications', authenticate, async (req, res, next) => {
  try {
    const medications = await patientService.getMedications(req.user.id);
    res.json(medications);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/me/allergies
 * Get current patient's allergies
 */
router.get('/me/allergies', authenticate, async (req, res, next) => {
  try {
    const allergies = await patientService.getAllergies(req.user.id);
    res.json(allergies);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/me/vitals
 * Get current patient's vitals history
 */
router.get('/me/vitals', authenticate, async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 10;
    const vitals = await patientService.getRecentVitals(req.user.id, limit);
    res.json(vitals);
  } catch (error) {
    next(error);
  }
});

/**
 * POST /patients/me/vitals
 * Add new vitals for current patient
 */
router.post('/me/vitals', authenticate, validateVitalRanges, async (req, res, next) => {
  try {
    const { heartRate, systolicBp, diastolicBp, respiratoryRate, temperature, oxygenSaturation } = req.body;

    await patientService.addVitals(req.user.id, {
      heartRate,
      systolicBp,
      diastolicBp,
      respiratoryRate,
      temperature,
      oxygenSaturation,
    }, 'manual');

    res.status(201).json({ message: 'Vitals recorded successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /patients/:userId/vitals
 * Save vitals for a patient (authenticated - must be same user or staff)
 */
router.post('/:userId/vitals', authenticate, validateVitalRanges, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check: user can only save their own vitals, staff can save any
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { temperature, heartRate, systolicBp, diastolicBp, respiratoryRate, oxygenSaturation } = req.body;
    const db = require('../database');

    // Validate user exists
    const [user] = await db.query('SELECT id FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    // Save vitals
    const result = await db.query(
      `INSERT INTO patient_vitals (user_id, temperature, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, oxygen_saturation, recorded_at, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), 'triage')`,
      [userId, temperature || null, heartRate || null, systolicBp || null, diastolicBp || null, respiratoryRate || null, oxygenSaturation || null]
    );

    res.status(201).json({ success: true, message: 'Vitals saved successfully', id: result.insertId });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /patients/:userId/vitals/:id
 * Update a specific vital record (authenticated - must be same user or staff)
 */
router.put('/:userId/vitals/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { temperature, heartRate, systolicBp, diastolicBp, respiratoryRate, oxygenSaturation } = req.body;
    const db = require('../database');

    // Verify ownership
    const [vital] = await db.query('SELECT user_id FROM patient_vitals WHERE id = ?', [id]);
    if (!vital || vital.user_id !== userIdNum) {
      return res.status(404).json({ error: 'Vital record not found' });
    }

    const updateFields = [];
    const values = [];

    if (temperature !== undefined) { updateFields.push('temperature = ?'); values.push(temperature); }
    if (heartRate !== undefined) { updateFields.push('heart_rate = ?'); values.push(heartRate); }
    if (systolicBp !== undefined) { updateFields.push('systolic_bp = ?'); values.push(systolicBp); }
    if (diastolicBp !== undefined) { updateFields.push('diastolic_bp = ?'); values.push(diastolicBp); }
    if (respiratoryRate !== undefined) { updateFields.push('respiratory_rate = ?'); values.push(respiratoryRate); }
    if (oxygenSaturation !== undefined) { updateFields.push('oxygen_saturation = ?'); values.push(oxygenSaturation); }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id, userId);
    await db.query(
      `UPDATE patient_vitals SET ${updateFields.join(', ')} WHERE id = ? AND user_id = ?`,
      values
    );

    res.json({ success: true, message: 'Vitals updated' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /patients/:userId/vitals/:id
 * Delete a specific vital record (authenticated - must be same user or staff)
 */
router.delete('/:userId/vitals/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    // Verify ownership
    const [vital] = await db.query('SELECT user_id FROM patient_vitals WHERE id = ?', [id]);
    if (!vital || vital.user_id !== userIdNum) {
      return res.status(404).json({ error: 'Vital record not found' });
    }

    await db.query('DELETE FROM patient_vitals WHERE id = ? AND user_id = ?', [id, userId]);

    res.json({ success: true, message: 'Vital record deleted' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/:userId/vitals
 * Get all vitals for a patient (authenticated - must be same user or staff)
 */
router.get('/:userId/vitals', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const limit = parseInt(req.query.limit, 10) || 20;
    const db = require('../database');

    const vitals = await db.query(
      `SELECT id, temperature, heart_rate as heartRate, systolic_bp as systolicBp, diastolic_bp as diastolicBp, 
              respiratory_rate as respiratoryRate, oxygen_saturation as oxygenSaturation, recorded_at as recordedAt, source
       FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT ?`,
      [userId, limit]
    );

    res.json(vitals);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/:id/context
 * Get patient context by ID (staff only)
 */
router.get('/:id/context', authenticate, authorize('nurse', 'doctor', 'admin'), async (req, res, next) => {
  try {
    const context = await patientService.getFullContext(req.params.id);
    if (!context) {
      return res.status(404).json({ error: 'Patient not found' });
    }
    res.json(context);
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/:userId/profile
 * Get patient profile by user ID with all ML-required fields (authenticated - must be same user or staff)
 */
router.get('/:userId/profile', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    const users = await db.query(
      'SELECT id, first_name, last_name, date_of_birth, gender, email, role FROM users WHERE id = ?',
      [userId]
    );

    if (!users.length) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const user = users[0];

    // Get latest vitals
    const vitals = await db.query(
      `SELECT temperature, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, oxygen_saturation
       FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 1`,
      [userId]
    );

    const calculateAge = (dob) => {
      const today = new Date();
      let age = today.getFullYear() - dob.getFullYear();
      const monthDiff = today.getMonth() - dob.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
        age--;
      }
      return age;
    };

    // Get medical history, medications, allergies
    const [medicalHistory, medications, allergies] = await Promise.all([
      db.query('SELECT id, condition_name, diagnosed_date FROM patient_medical_history WHERE user_id = ? AND is_active = true', [userId]),
      db.query('SELECT id, medication_name, dosage, frequency FROM patient_medications WHERE user_id = ? AND is_active = true', [userId]),
      db.query('SELECT id, allergen, reaction, severity FROM patient_allergies WHERE user_id = ?', [userId]),
    ]);

    const profile = {
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      role: user.role,
      dob: user.date_of_birth,
      age: user.date_of_birth ? calculateAge(new Date(user.date_of_birth)) : null,
      gender: user.gender,
      vitals: vitals.length > 0 ? {
        temperature: vitals[0].temperature,
        heartRate: vitals[0].heart_rate,
        systolicBp: vitals[0].systolic_bp,
        diastolicBp: vitals[0].diastolic_bp,
        respiratoryRate: vitals[0].respiratory_rate,
        oxygenSaturation: vitals[0].oxygen_saturation,
      } : null,
      medicalHistory: medicalHistory.map(h => ({ id: h.id, name: h.condition_name, date: h.diagnosed_date })),
      medications: medications.map(m => ({ id: m.id, name: m.medication_name, dosage: m.dosage, frequency: m.frequency })),
      allergies: allergies.map(a => ({ id: a.id, allergen: a.allergen, reaction: a.reaction, severity: a.severity })),
    };

    res.json(profile);
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /patients/:userId/profile
 * Update patient profile (authenticated - must be same user or staff)
 */
router.put('/:userId/profile', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { dob, gender, weight, last_temp, last_bp_systolic, last_bp_diastolic, last_hr, last_rr, last_o2 } = req.body;
    const db = require('../database');

    // Update user data
    const updateFields = [];
    const values = [];

    if (dob !== undefined) {
      updateFields.push('date_of_birth = ?');
      values.push(dob);
    }
    if (gender !== undefined) {
      updateFields.push('gender = ?');
      values.push(gender);
    }

    if (updateFields.length > 0) {
      values.push(userId);
      await db.query(
        `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );
    }

    // Save vitals if provided
    if (last_temp !== undefined || last_hr !== undefined) {
      await db.query(
        `INSERT INTO patient_vitals (user_id, temperature, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, oxygen_saturation, recorded_at, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), 'triage')`,
        [userId, last_temp, last_hr, last_bp_systolic, last_bp_diastolic, last_rr, last_o2]
      );
    }

    res.json({ success: true, message: 'Profile updated' });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /patients/:userId/medical-history
 * Get patient medical history (authenticated - must be same user or staff)
 */
router.get('/:userId/medical-history', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    const medicalHistory = await db.query(
      'SELECT id, condition_name, diagnosed_date FROM patient_medical_history WHERE user_id = ? AND is_active = true ORDER BY created_at DESC',
      [userId]
    );

    const medications = await db.query(
      'SELECT id, medication_name, dosage, frequency FROM patient_medications WHERE user_id = ? AND is_active = true',
      [userId]
    );

    const allergies = await db.query(
      'SELECT id, allergen, reaction, severity FROM patient_allergies WHERE user_id = ?',
      [userId]
    );

    res.json({
      medicalHistory,
      medications,
      allergies,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /patients/:userId/conditions
 * Add a medical condition (authenticated - must be same user or staff)
 */
router.post('/:userId/conditions', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { conditionName, diagnosedDate } = req.body;
    const db = require('../database');

    if (!conditionName) {
      return res.status(400).json({ error: 'Condition name is required' });
    }

    const result = await db.query(
      'INSERT INTO patient_medical_history (user_id, condition_name, diagnosed_date, is_active) VALUES (?, ?, ?, true)',
      [userId, conditionName, diagnosedDate || null]
    );

    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /patients/:userId/conditions/:id
 * Update a medical condition (authenticated - must be same user or staff)
 */
router.put('/:userId/conditions/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { conditionName, diagnosedDate } = req.body;
    const db = require('../database');

    if (!conditionName) {
      return res.status(400).json({ error: 'Condition name is required' });
    }

    await db.query(
      'UPDATE patient_medical_history SET condition_name = ?, diagnosed_date = ? WHERE id = ? AND user_id = ?',
      [conditionName, diagnosedDate || null, id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /patients/:userId/conditions/:id
 * Remove a medical condition (authenticated - must be same user or staff)
 */
router.delete('/:userId/conditions/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    await db.query(
      'UPDATE patient_medical_history SET is_active = false WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /patients/:userId/medications
 * Add a medication (authenticated - must be same user or staff)
 */
router.post('/:userId/medications', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { medicationName, dosage, frequency } = req.body;
    const db = require('../database');

    if (!medicationName) {
      return res.status(400).json({ error: 'Medication name is required' });
    }

    const result = await db.query(
      'INSERT INTO patient_medications (user_id, medication_name, dosage, frequency, is_active) VALUES (?, ?, ?, ?, true)',
      [userId, medicationName, dosage || null, frequency || null]
    );

    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /patients/:userId/medications/:id
 * Update a medication (authenticated - must be same user or staff)
 */
router.put('/:userId/medications/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { medicationName, dosage, frequency } = req.body;
    const db = require('../database');

    if (!medicationName) {
      return res.status(400).json({ error: 'Medication name is required' });
    }

    await db.query(
      'UPDATE patient_medications SET medication_name = ?, dosage = ?, frequency = ? WHERE id = ? AND user_id = ?',
      [medicationName, dosage || null, frequency || null, id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /patients/:userId/medications/:id
 * Remove a medication (authenticated - must be same user or staff)
 */
router.delete('/:userId/medications/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    await db.query(
      'UPDATE patient_medications SET is_active = false WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /patients/:userId/allergies
 * Add an allergy (authenticated - must be same user or staff)
 */
router.post('/:userId/allergies', authenticate, async (req, res, next) => {
  try {
    const userId = parseInt(req.params.userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { allergen, reaction, severity } = req.body;
    const db = require('../database');

    if (!allergen) {
      return res.status(400).json({ error: 'Allergen is required' });
    }

    const result = await db.query(
      'INSERT INTO patient_allergies (user_id, allergen, reaction, severity) VALUES (?, ?, ?, ?)',
      [userId, allergen, reaction || null, severity || 'moderate']
    );

    res.status(201).json({ success: true, id: result.insertId });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /patients/:userId/allergies/:id
 * Update an allergy (authenticated - must be same user or staff)
 */
router.put('/:userId/allergies/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const { allergen, reaction, severity } = req.body;
    const db = require('../database');

    if (!allergen) {
      return res.status(400).json({ error: 'Allergen is required' });
    }

    await db.query(
      'UPDATE patient_allergies SET allergen = ?, reaction = ?, severity = ? WHERE id = ? AND user_id = ?',
      [allergen, reaction || null, severity || 'moderate', id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /patients/:userId/allergies/:id
 * Remove an allergy (authenticated - must be same user or staff)
 */
router.delete('/:userId/allergies/:id', authenticate, async (req, res, next) => {
  try {
    const { userId, id } = req.params;
    const userIdNum = parseInt(userId, 10);
    
    // Authorization check
    if (req.user.role === 'patient' && req.user.id !== userIdNum) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const db = require('../database');

    await db.query(
      'DELETE FROM patient_allergies WHERE id = ? AND user_id = ?',
      [id, userId]
    );

    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
