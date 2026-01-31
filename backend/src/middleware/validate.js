/**
 * Lightweight request validation helpers to avoid repeating checks.
 * Keep intentionally minimal to stay dependency-free.
 */
const badRequest = (details) => ({
  status: 400,
  body: { error: 'Validation failed', details },
});

const requireString = (field, { min = 1, max = 500 } = {}) => (req) => {
  const value = req.body?.[field];
  if (typeof value !== 'string' || value.trim().length < min) {
    return `${field} is required and must be a string${min ? ` (min ${min} chars)` : ''}`;
  }
  if (value.trim().length > max) {
    return `${field} must be <= ${max} characters`;
  }
  return null;
};

const optionalObject = (field) => (req) => {
  const value = req.body?.[field];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) {
    return `${field} must be an object`;
  }
  return null;
};

const requireNumeric = (field) => (req) => {
  const value = req.body?.[field];
  if (value === undefined || value === null || value === '') {
    return `${field} is required and must be numeric`;
  }
  const num = Number(value);
  if (Number.isNaN(num)) {
    return `${field} must be a valid number`;
  }
  return null;
};

const optionalArray = (field) => (req) => {
  const value = req.body?.[field];
  if (value === undefined || value === null) return null;
  if (!Array.isArray(value)) {
    return `${field} must be an array`;
  }
  return null;
};

/**
 * Vital sign range constants (physiologically plausible ranges)
 */
const VITAL_RANGES = {
  heartRate: { min: 30, max: 250, unit: 'bpm' },
  systolicBp: { min: 50, max: 250, unit: 'mmHg' },
  diastolicBp: { min: 30, max: 150, unit: 'mmHg' },
  temperature: { min: 90, max: 110, unit: '°F' }, // Fahrenheit
  temperatureCelsius: { min: 32, max: 43, unit: '°C' }, // Celsius
  oxygenSaturation: { min: 50, max: 100, unit: '%' },
  respiratoryRate: { min: 5, max: 60, unit: 'breaths/min' },
};

/**
 * Validate vital sign is within physiologically plausible range
 */
const validateVitalRange = (field, value, ranges = VITAL_RANGES) => {
  if (value === undefined || value === null || value === '') {
    return null; // Optional vital, skip validation
  }
  
  const num = Number(value);
  if (Number.isNaN(num)) {
    return `${field} must be a valid number`;
  }
  
  const range = ranges[field];
  if (!range) {
    return null; // Unknown vital, skip range validation
  }
  
  if (num < range.min || num > range.max) {
    return `${field} must be between ${range.min}-${range.max} ${range.unit}. Please check your input.`;
  }
  
  return null;
};

/**
 * Middleware to validate vital signs in request body
 */
const validateVitals = (req, res, next) => {
  const { heartRate, systolicBp, diastolicBp, temperature, oxygenSaturation, respiratoryRate } = req.body || {};
  
  const errors = [
    validateVitalRange('heartRate', heartRate),
    validateVitalRange('systolicBp', systolicBp),
    validateVitalRange('diastolicBp', diastolicBp),
    validateVitalRange('temperature', temperature),
    validateVitalRange('oxygenSaturation', oxygenSaturation),
    validateVitalRange('respiratoryRate', respiratoryRate),
  ].filter(Boolean);
  
  // Additional logic check: diastolic should be less than systolic
  if (systolicBp && diastolicBp) {
    const sys = Number(systolicBp);
    const dia = Number(diastolicBp);
    if (!Number.isNaN(sys) && !Number.isNaN(dia) && dia >= sys) {
      errors.push('Diastolic blood pressure must be less than systolic blood pressure');
    }
  }
  
  if (errors.length > 0) {
    return res.status(400).json({ error: 'Validation failed', details: errors });
  }
  
  next();
};

/**
 * Apply a list of validators; if any return a string, respond 400.
 */
const validate = (...validators) => (req, res, next) => {
  const errors = validators
    .map((fn) => fn(req))
    .filter(Boolean);

  if (errors.length > 0) {
    const { status, body } = badRequest(errors);
    return res.status(status).json(body);
  }

  return next();
};

module.exports = {
  validate,
  requireString,
  optionalObject,
  requireNumeric,
  optionalArray,
  validateVitals,
  validateVitalRange,
  VITAL_RANGES,
};

