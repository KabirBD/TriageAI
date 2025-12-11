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
      // Build request body matching ML service schema
      const requestBody = {
        text,
        age: params.age || null,
        gender: params.gender || null,
        use_structured_vitals: true,
        // Vitals object
        vitals: {
          temperature: params.temperature || null,
          hr: params.hr || null,
          sbp: params.sbp || null,
          dbp: params.dbp || null,
          rr: params.rr || null,
          o2: params.spo2 || null,
        },
        // Patient profile data
        medical_history: params.medical_history || null,
        medications: params.medications || null,
        allergies: params.allergies || null,
      };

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
