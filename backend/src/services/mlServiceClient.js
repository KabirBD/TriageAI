const axios = require('axios');
const config = require('../config');

/**
 * ML Service Client - Communicates with Python FastAPI microservice
 */
class MLServiceClient {
  constructor() {
    this.baseUrl = config.mlService.url;
    this.client = axios.create({
      baseURL: this.baseUrl,
      timeout: 15000,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }

  /**
   * Check ML service health
   */
  async healthCheck() {
    try {
      const response = await this.client.get('/health');
      return response.data;
    } catch (error) {
      const message = this.formatError(error);
      console.error('[ML Service] Health check failed:', message);
      return { status: 'unhealthy', error: message };
    }
  }

  /**
   * Extract features from clinical text
   * @param {string} text - Clinical text to extract features from
   */
  async extractFeatures(text) {
    try {
      const response = await this.client.post('/extract', { text });
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      const message = this.formatError(error);
      console.error('[ML Service] Feature extraction failed:', message);
      return {
        success: false,
        error: message,
      };
    }
  }

  /**
   * Get triage prediction
   * @param {string} text - Clinical text
   * @param {object} params - Triage parameters including vitals, demographics, and medical profile
   */
  async getTriage(text, params = {}) {
    try {
      // Extract vitals from triage_vital_* keys or direct keys
      const extractVital = (key, prefixedKey) => {
        if (params[prefixedKey] !== undefined && params[prefixedKey] !== null) {
          return params[prefixedKey];
        }
        if (params[key] !== undefined && params[key] !== null) {
          return params[key];
        }
        return null;
      };

      // Build request body matching ML service schema
      const requestBody = {
        text,
        age: params.triage_age || params.age || null,
        gender: params.triage_gender_male === 1 ? 'male' : (params.gender || null),
        use_structured_vitals: true,
        // Vitals object - extract from triage_vital_* or direct keys
        vitals: {
          temperature: extractVital('temperature', 'triage_vital_temp'),
          hr: extractVital('hr', 'triage_vital_hr'),
          sbp: extractVital('sbp', 'triage_vital_sbp'),
          dbp: extractVital('dbp', 'triage_vital_dbp'),
          rr: extractVital('rr', 'triage_vital_rr'),
          o2: extractVital('o2', 'triage_vital_o2'),
        },
        // Patient profile data
        medical_history: params.medical_history || null,
        medications: params.medications || null,
        allergies: params.allergies || null,
      };

      console.log('[ML Client] Sending to triage endpoint:', JSON.stringify(requestBody, null, 2));

      const response = await this.client.post('/triage', requestBody);
      return {
        success: true,
        data: response.data,
      };
    } catch (error) {
      const message = this.formatError(error);
      console.error('[ML Service] Triage prediction failed:', message);
      return {
        success: false,
        error: message,
      };
    }
  }

  /**
   * Standardize axios error messaging for clients and logs.
   */
  formatError(error) {
    if (error.response?.data?.detail) return error.response.data.detail;
    if (error.response?.data?.error) return error.response.data.error;
    if (error.code === 'ECONNABORTED') return 'ML service timeout';
    return error.message || 'Unknown ML service error';
  }
}

module.exports = new MLServiceClient();
