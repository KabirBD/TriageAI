const { initDatabase, closeDatabase } = require('./connection');
const { migrate } = require('./migrations');

/**
 * Run migrations from command line
 */
const run = async () => {
  try {
    await initDatabase();
    await migrate();
    await closeDatabase();
    process.exit(0);
  } catch (error) {
    console.error('[DB] Migration failed:', error.message);
    process.exit(1);
  }
};

run();
