const { getPool } = require('./connection');

/**
 * Run database migrations
 */
const migrate = async () => {
  const pool = getPool();

  console.log('[DB] Running migrations...');

  // Users table (patients and staff)
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      uuid VARCHAR(36) UNIQUE NOT NULL,
      email VARCHAR(255) UNIQUE,
      phone VARCHAR(20) UNIQUE,
      password_hash VARCHAR(255),
      first_name VARCHAR(100),
      last_name VARCHAR(100),
      date_of_birth DATE,
      gender ENUM('male', 'female', 'other'),
      role ENUM('patient', 'nurse', 'doctor', 'admin') DEFAULT 'patient',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);
  console.log('[DB] ✓ users table');

  // Telegram users linking
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS telegram_users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      telegram_chat_id BIGINT UNIQUE NOT NULL,
      telegram_username VARCHAR(100),
      is_verified BOOLEAN DEFAULT FALSE,
      verification_code VARCHAR(10),
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ telegram_users table');

  // Patient medical history
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS patient_medical_history (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      condition_name VARCHAR(255) NOT NULL,
      condition_code VARCHAR(50),
      diagnosed_date DATE,
      is_active BOOLEAN DEFAULT TRUE,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ patient_medical_history table');

  // Medications
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS patient_medications (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      medication_name VARCHAR(255) NOT NULL,
      dosage VARCHAR(100),
      frequency VARCHAR(100),
      start_date DATE,
      end_date DATE,
      is_active BOOLEAN DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ patient_medications table');

  // Allergies
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS patient_allergies (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      allergen VARCHAR(255) NOT NULL,
      reaction VARCHAR(255),
      severity ENUM('mild', 'moderate', 'severe') DEFAULT 'moderate',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ patient_allergies table');

  // Vitals history
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS patient_vitals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      heart_rate INT,
      systolic_bp INT,
      diastolic_bp INT,
      respiratory_rate INT,
      temperature DECIMAL(4,1),
      oxygen_saturation INT,
      recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      source ENUM('manual', 'device', 'triage') DEFAULT 'manual',
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ patient_vitals table');

  // Chat sessions (Telegram conversations)
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS chat_sessions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      uuid VARCHAR(36) UNIQUE NOT NULL,
      user_id INT NOT NULL,
      telegram_chat_id BIGINT,
      status ENUM('active', 'completed', 'abandoned') DEFAULT 'active',
      started_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      ended_at TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ chat_sessions table');

  // Chat messages
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      session_id INT NOT NULL,
      sender ENUM('user', 'bot') NOT NULL,
      message_text TEXT NOT NULL,
      message_type ENUM('text', 'button', 'location', 'image') DEFAULT 'text',
      metadata JSON,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (session_id) REFERENCES chat_sessions(id) ON DELETE CASCADE
    )
  `);
  console.log('[DB] ✓ chat_messages table');

  // Triage sessions (results from ML service)
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS triage_sessions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      uuid VARCHAR(36) UNIQUE NOT NULL,
      user_id INT,
      chat_session_id INT,
      chief_complaint TEXT,
      extracted_features JSON,
      ml_input JSON,
      ml_output JSON,
      esi_level INT,
      esi_confidence DECIMAL(5,4),
      soft_flags JSON,
      model_used VARCHAR(50),
      clinical_override BOOLEAN DEFAULT FALSE,
      override_reason TEXT,
      override_by INT,
      status ENUM('pending', 'reviewed', 'accepted', 'overridden') DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (chat_session_id) REFERENCES chat_sessions(id) ON DELETE SET NULL,
      FOREIGN KEY (override_by) REFERENCES users(id) ON DELETE SET NULL
    )
  `);
  console.log('[DB] ✓ triage_sessions table');

  // ED visits (for tracking patient flow)
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS ed_visits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      uuid VARCHAR(36) UNIQUE NOT NULL,
      user_id INT NOT NULL,
      triage_session_id INT,
      arrival_time TIMESTAMP,
      triage_time TIMESTAMP,
      seen_by_provider_time TIMESTAMP,
      discharge_time TIMESTAMP,
      final_esi_level INT,
      final_diagnosis TEXT,
      disposition ENUM('discharged', 'admitted', 'transferred', 'left_ama', 'lwbs'),
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (triage_session_id) REFERENCES triage_sessions(id) ON DELETE SET NULL
    )
  `);
  console.log('[DB] ✓ ed_visits table');

  console.log('[DB] All migrations completed successfully!');
};

module.exports = { migrate };
