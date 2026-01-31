require('dotenv').config();

module.exports = {
  // Server
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 3000,
  host: process.env.HOST || '0.0.0.0', // Allow LAN access

  // Database
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'triage_db',
  },

  // JWT
  jwt: {
    secret: (() => {
      if (!process.env.JWT_SECRET) {
        if (process.env.NODE_ENV === 'production') {
          throw new Error('JWT_SECRET must be set in production');
        }
        console.warn('[Config] WARNING: Using development JWT secret. Set JWT_SECRET in production!');
        return 'dev_secret_change_in_production_' + Date.now();
      }
      return process.env.JWT_SECRET;
    })(),
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },

  // ML Service
  mlService: {
    url: process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000',
  },

  // Telegram
  telegram: {
    token: process.env.TELEGRAM_BOT_TOKEN || '',
  },

  // CORS
  corsOrigin: process.env.CORS_ORIGIN || '*',

  // Google AI (Gemini)
  google: {
    apiKey: process.env.GOOGLE_API_KEY || '',
  },

  // Local LLM (Ollama / OpenAI-compatible)
  localLLM: {
    enabled: process.env.LOCAL_LLM_ENABLED === 'true',
    baseUrl: process.env.LOCAL_LLM_BASEURL || 'http://127.0.0.1:11434/v1',
    model: process.env.LOCAL_LLM_MODEL || 'llama3.2:3b',
    apiKey: process.env.LOCAL_LLM_API_KEY || 'ollama',
  },
};
