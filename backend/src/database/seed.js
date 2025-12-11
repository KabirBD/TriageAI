const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { initDatabase, query, closeDatabase } = require('./connection');

/**
 * Seed database with sample data
 */
const seed = async () => {
  console.log('[DB] Seeding database...');

  // Create sample patients
  const passwordHash = await bcrypt.hash('password123', 10);

  // Patient 1 - John Doe (cardiac history)
  const patient1Uuid = uuidv4();
  await query(`
    INSERT INTO users (uuid, email, phone, password_hash, first_name, last_name, date_of_birth, gender, role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE email = email
  `, [patient1Uuid, 'john.doe@example.com', '+1234567890', passwordHash, 'John', 'Doe', '1979-05-15', 'male', 'patient']);

  const [patient1] = await query('SELECT id FROM users WHERE email = ?', ['john.doe@example.com']);

  // Medical history for John
  await query(`
    INSERT INTO patient_medical_history (user_id, condition_name, condition_code, diagnosed_date, is_active)
    VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
  `, [
    patient1.id, 'Hypertension', 'I10', '2018-03-20', true,
    patient1.id, 'Previous MI', 'I21.9', '2023-01-15', true
  ]);

  // Medications for John
  await query(`
    INSERT INTO patient_medications (user_id, medication_name, dosage, frequency, is_active)
    VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
  `, [
    patient1.id, 'Aspirin', '81mg', 'Once daily', true,
    patient1.id, 'Metoprolol', '50mg', 'Twice daily', true,
    patient1.id, 'Lisinopril', '10mg', 'Once daily', true
  ]);

  // Allergies for John
  await query(`
    INSERT INTO patient_allergies (user_id, allergen, reaction, severity)
    VALUES (?, ?, ?, ?)
  `, [patient1.id, 'Penicillin', 'Rash', 'moderate']);

  // Recent vitals for John
  await query(`
    INSERT INTO patient_vitals (user_id, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, temperature, oxygen_saturation, source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?, ?)
  `, [
    patient1.id, 78, 138, 88, 16, 98.4, 98, 'manual',
    patient1.id, 82, 142, 90, 18, 98.6, 97, 'manual'
  ]);

  console.log('[DB] ✓ Patient 1 (John Doe) seeded');

  // Patient 2 - Jane Smith (diabetic)
  const patient2Uuid = uuidv4();
  await query(`
    INSERT INTO users (uuid, email, phone, password_hash, first_name, last_name, date_of_birth, gender, role)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE email = email
  `, [patient2Uuid, 'jane.smith@example.com', '+1987654321', passwordHash, 'Jane', 'Smith', '1958-11-22', 'female', 'patient']);

  const [patient2] = await query('SELECT id FROM users WHERE email = ?', ['jane.smith@example.com']);

  // Medical history for Jane
  await query(`
    INSERT INTO patient_medical_history (user_id, condition_name, condition_code, diagnosed_date, is_active)
    VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
  `, [
    patient2.id, 'Type 2 Diabetes', 'E11.9', '2010-06-10', true,
    patient2.id, 'Chronic Kidney Disease Stage 3', 'N18.3', '2019-08-05', true
  ]);

  // Medications for Jane
  await query(`
    INSERT INTO patient_medications (user_id, medication_name, dosage, frequency, is_active)
    VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
  `, [
    patient2.id, 'Metformin', '1000mg', 'Twice daily', true,
    patient2.id, 'Jardiance', '10mg', 'Once daily', true
  ]);

  console.log('[DB] ✓ Patient 2 (Jane Smith) seeded');

  // Create staff users
  const nurseUuid = uuidv4();
  await query(`
    INSERT INTO users (uuid, email, password_hash, first_name, last_name, role)
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE email = email
  `, [nurseUuid, 'nurse@hospital.com', passwordHash, 'Sarah', 'Johnson', 'nurse']);

  const doctorUuid = uuidv4();
  await query(`
    INSERT INTO users (uuid, email, password_hash, first_name, last_name, role)
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE email = email
  `, [doctorUuid, 'doctor@hospital.com', passwordHash, 'Michael', 'Brown', 'doctor']);

  const adminUuid = uuidv4();
  await query(`
    INSERT INTO users (uuid, email, password_hash, first_name, last_name, role)
    VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE email = email
  `, [adminUuid, 'admin@hospital.com', passwordHash, 'Admin', 'User', 'admin']);

  console.log('[DB] ✓ Staff users seeded');
  console.log('[DB] Seeding completed!');
};

/**
 * Run seed from command line
 */
const run = async () => {
  try {
    await initDatabase();
    await seed();
    await closeDatabase();
    process.exit(0);
  } catch (error) {
    console.error('[DB] Seed failed:', error.message);
    process.exit(1);
  }
};

run();
