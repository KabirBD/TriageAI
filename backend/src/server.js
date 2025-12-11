const express = require('express');
const cors = require('cors');
const config = require('./config');
const routes = require('./routes');
const { initDatabase } = require('./database');
const { migrate } = require('./database/migrations');
const { errorHandler, notFound, requestLogger } = require('./middleware');
const { initBot } = require('./telegram');

const app = express();

// Middleware
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Routes
app.use('/api', routes);

// Root redirect
app.get('/', (req, res) => {
  res.redirect('/api');
});

// Error handling
app.use(notFound);
app.use(errorHandler);

/**
 * Start server
 */
const startServer = async () => {
  try {
    // Initialize database
    console.log('[Server] Connecting to database...');
    await initDatabase();

    // Run migrations (create tables if not exist)
    console.log('[Server] Running database migrations...');
    await migrate();

    // Start Express server
    app.listen(config.port, config.host, () => {
      console.log(`[Server] Triage Backend API running on http://${config.host}:${config.port}`);
      console.log(`[Server] Environment: ${config.nodeEnv}`);
      console.log(`[Server] ML Service URL: ${config.mlService.url}`);
    });

    // Initialize Telegram bot (if token configured)
    if (config.telegram.token) {
      initBot();
      console.log('[Server] Telegram bot initialized');
    }
  } catch (error) {
    console.error('[Server] Failed to start:', error.message);
    process.exit(1);
  }
};

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n[Server] Shutting down...');
  const { closeDatabase } = require('./database');
  await closeDatabase();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('\n[Server] Shutting down...');
  const { closeDatabase } = require('./database');
  await closeDatabase();
  process.exit(0);
});

startServer();

module.exports = app;
