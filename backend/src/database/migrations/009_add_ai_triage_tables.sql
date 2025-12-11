-- Add new columns to users table for profile data
ALTER TABLE users ADD COLUMN dob DATE NULL;
ALTER TABLE users ADD COLUMN gender ENUM('male', 'female', 'other') NULL;
ALTER TABLE users ADD COLUMN weight DECIMAL(5, 2) NULL;

-- Create triage_sessions table if not exists
CREATE TABLE IF NOT EXISTS triage_sessions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  sessionUuid VARCHAR(36) UNIQUE NOT NULL,
  userId INT NOT NULL,
  chiefComplaint VARCHAR(500),
  conversation LONGTEXT,
  vitals JSON,
  esiLevel INT,
  recommendation VARCHAR(500),
  aiAssessment LONGTEXT,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updatedAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  INDEX idx_userId_createdAt (userId, createdAt)
);

-- Create conversation_context table for storing conversation history
CREATE TABLE IF NOT EXISTS conversation_context (
  id INT PRIMARY KEY AUTO_INCREMENT,
  sessionUuid VARCHAR(36) NOT NULL,
  userId INT NOT NULL,
  role ENUM('user', 'assistant') NOT NULL,
  content LONGTEXT,
  metadata JSON,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  FOREIGN KEY (sessionUuid) REFERENCES triage_sessions(sessionUuid),
  INDEX idx_sessionUuid (sessionUuid)
);

-- Create vitals table if not exists
CREATE TABLE IF NOT EXISTS vitals (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  temperature DECIMAL(5, 2),
  heartRate INT,
  systolic INT,
  diastolic INT,
  respirationRate INT,
  o2Saturation DECIMAL(5, 2),
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  INDEX idx_userId_createdAt (userId, createdAt)
);

-- Create medical_history table if not exists
CREATE TABLE IF NOT EXISTS medical_history (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  condition VARCHAR(255),
  year INT,
  notes LONGTEXT,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  INDEX idx_userId (userId)
);

-- Create medications table if not exists
CREATE TABLE IF NOT EXISTS medications (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  name VARCHAR(255),
  dosage VARCHAR(100),
  frequency VARCHAR(100),
  active BOOLEAN DEFAULT true,
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  INDEX idx_userId (userId)
);

-- Create allergies table if not exists
CREATE TABLE IF NOT EXISTS allergies (
  id INT PRIMARY KEY AUTO_INCREMENT,
  userId INT NOT NULL,
  allergen VARCHAR(255),
  reaction VARCHAR(255),
  severity ENUM('mild', 'moderate', 'severe'),
  createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (userId) REFERENCES users(id),
  INDEX idx_userId (userId)
);
