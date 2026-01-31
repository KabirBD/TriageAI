const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../database');
const { generateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');

const router = express.Router();

/**
 * POST /auth/register
 * Register a new user
 */
router.post('/register', authLimiter, async (req, res, next) => {
  try {
    const { email, phone, password, firstName, lastName, dateOfBirth, gender } = req.body;

    if (!email && !phone) {
      return res.status(400).json({ error: 'Email or phone required' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    // Check if user exists
    if (email) {
      const [existing] = await query('SELECT id FROM users WHERE email = ?', [email]);
      if (existing) {
        return res.status(409).json({ error: 'Email already registered' });
      }
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Create user
    const uuid = uuidv4();
    const result = await query(`
      INSERT INTO users (uuid, email, phone, password_hash, first_name, last_name, date_of_birth, gender, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'patient')
    `, [uuid, email || null, phone || null, passwordHash, firstName || null, lastName || null, dateOfBirth || null, gender || null]);

    const [user] = await query('SELECT id, uuid, email, phone, first_name, last_name, role FROM users WHERE id = ?', [result.insertId]);

    const token = generateToken(user);

    res.status(201).json({
      message: 'Registration successful',
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * POST /auth/login
 * Login user
 */
router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const { email, phone, password } = req.body;

    if (!email && !phone) {
      return res.status(400).json({ error: 'Email or phone required' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password required' });
    }

    // Find user
    let user;
    if (email) {
      [user] = await query('SELECT * FROM users WHERE email = ?', [email]);
    } else {
      [user] = await query('SELECT * FROM users WHERE phone = ?', [phone]);
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user);

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        firstName: user.first_name,
        lastName: user.last_name,
        role: user.role,
      },
      token,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * GET /auth/me
 * Get current user profile
 */
router.get('/me', require('../middleware/auth').authenticate, async (req, res, next) => {
  try {
    const [user] = await query(`
      SELECT id, uuid, email, phone, first_name, last_name, date_of_birth, gender, role, created_at
      FROM users WHERE id = ?
    `, [req.user.id]);

    res.json({
      id: user.id,
      email: user.email,
      phone: user.phone,
      firstName: user.first_name,
      lastName: user.last_name,
      dateOfBirth: user.date_of_birth,
      gender: user.gender,
      role: user.role,
      createdAt: user.created_at,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /auth/me
 * Update current user profile (name, email, phone, dob, gender)
 */
router.put('/me', require('../middleware/auth').authenticate, async (req, res, next) => {
  try {
    const { firstName, lastName, email, phone, dateOfBirth, gender } = req.body;
    const userId = req.user.id;

    const updateFields = [];
    const values = [];

    if (firstName !== undefined) {
      updateFields.push('first_name = ?');
      values.push(firstName);
    }
    if (lastName !== undefined) {
      updateFields.push('last_name = ?');
      values.push(lastName);
    }
    if (email !== undefined) {
      // Check if email is already taken by another user
      const [existing] = await query('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
      if (existing) {
        return res.status(409).json({ error: 'Email already in use' });
      }
      updateFields.push('email = ?');
      values.push(email);
    }
    if (phone !== undefined) {
      // Check if phone is already taken by another user
      if (phone) {
        const [existing] = await query('SELECT id FROM users WHERE phone = ? AND id != ?', [phone, userId]);
        if (existing) {
          return res.status(409).json({ error: 'Phone number already in use' });
        }
      }
      updateFields.push('phone = ?');
      values.push(phone || null);
    }
    if (dateOfBirth !== undefined) {
      updateFields.push('date_of_birth = ?');
      values.push(dateOfBirth || null);
    }
    if (gender !== undefined) {
      updateFields.push('gender = ?');
      values.push(gender || null);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(userId);
    await query(`UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`, values);

    // Return updated user
    const [user] = await query(`
      SELECT id, email, phone, first_name, last_name, date_of_birth, gender, role
      FROM users WHERE id = ?
    `, [userId]);

    res.json({
      message: 'Profile updated successfully',
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        firstName: user.first_name,
        lastName: user.last_name,
        dateOfBirth: user.date_of_birth,
        gender: user.gender,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /auth/password
 * Change password
 */
router.put('/password', require('../middleware/auth').authenticate, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user.id;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }

    // Verify current password
    const [user] = await query('SELECT password_hash FROM users WHERE id = ?', [userId]);
    const isValid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Hash and update new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [newPasswordHash, userId]);

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /auth/account
 * Delete user account and all associated data
 * Database has ON DELETE CASCADE, so all related records will be automatically deleted
 */
router.delete('/account', require('../middleware/auth').authenticate, async (req, res, next) => {
  try {
    const { password } = req.body;
    const userId = req.user.id;

    if (!password) {
      return res.status(400).json({ error: 'Password is required to delete account' });
    }

    // Verify password
    const [user] = await query('SELECT password_hash, email FROM users WHERE id = ?', [userId]);
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) {
      return res.status(401).json({ error: 'Incorrect password' });
    }

    // Delete user - CASCADE will handle all related tables:
    // - telegram_users
    // - patient_medical_history
    // - patient_medications
    // - patient_allergies
    // - patient_vitals
    // - chat_sessions (and chat_messages via cascade)
    // - ed_visits
    // - triage_sessions (SET NULL for user_id)
    await query('DELETE FROM users WHERE id = ?', [userId]);

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
