const mysql = require('mysql2/promise');
const config = require('../config');

let pool = null;

/**
 * Initialize database connection pool
 */
const initDatabase = async () => {
  try {
    // First, create database if it doesn't exist
    const tempConnection = await mysql.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
    });
    
    await tempConnection.execute(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\``);
    await tempConnection.end();
    console.log(`[DB] Database '${config.db.database}' ready`);

    // Now create the pool with the database
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
    });

    // Test connection
    const connection = await pool.getConnection();
    console.log('[DB] MySQL connected successfully');
    connection.release();

    return pool;
  } catch (error) {
    console.error('[DB] MySQL connection failed:', error.message);
    throw error;
  }
};

/**
 * Get database pool
 */
const getPool = () => {
  if (!pool) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return pool;
};

/**
 * Execute a query
 */
const query = async (sql, params = []) => {
  const pool = getPool();
  const [rows] = await pool.execute(sql, params);
  return rows;
};

/**
 * Close database connection
 */
const closeDatabase = async () => {
  if (pool) {
    await pool.end();
    console.log('[DB] MySQL connection closed');
  }
};

module.exports = {
  initDatabase,
  getPool,
  query,
  closeDatabase,
};
