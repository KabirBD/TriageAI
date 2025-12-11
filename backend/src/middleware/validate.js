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
};

