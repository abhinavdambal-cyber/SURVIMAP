const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Operational application error with HTTP status code and machine-readable code.
 */
class AppError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} code
   * @param {string} message
   * @param {unknown} [details]
   */
  constructor(statusCode, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

/**
 * Wraps an async Express route handler so rejected promises reach errorMiddleware.
 * @param {Function} fn
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Validates that a value is a UUID v1-v5 string.
 * @param {unknown} value
 * @param {string} [fieldName='id']
 * @returns {string}
 */
function validateUUID(value, fieldName = 'id') {
  if (typeof value !== 'string' || !UUID_REGEX.test(value.trim())) {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a valid UUID.`);
  }
  return value.trim();
}

/**
 * Validates geographic latitude and longitude coordinates.
 * @param {unknown} latitude
 * @param {unknown} longitude
 * @param {string} [prefix='']
 * @returns {{ latitude: number, longitude: number }}
 */
function validateCoordinates(latitude, longitude, prefix = '') {
  const latLabel = prefix ? `${prefix}latitude` : 'latitude';
  const lngLabel = prefix ? `${prefix}longitude` : 'longitude';

  if (latitude === undefined || latitude === null || latitude === '') {
    throw new AppError(400, 'VALIDATION_ERROR', `${latLabel} is required.`);
  }
  if (longitude === undefined || longitude === null || longitude === '') {
    throw new AppError(400, 'VALIDATION_ERROR', `${lngLabel} is required.`);
  }

  const lat = typeof latitude === 'number' ? latitude : Number(latitude);
  const lng = typeof longitude === 'number' ? longitude : Number(longitude);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${latLabel} must be a finite number between -90 and 90.`
    );
  }
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${lngLabel} must be a finite number between -180 and 180.`
    );
  }

  return { latitude: lat, longitude: lng };
}

/**
 * Validates a required non-empty string field.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} [maxLength=1000]
 * @returns {string}
 */
function validateRequiredString(value, fieldName, maxLength = 1000) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} is required and must be a non-empty string.`
    );
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must not exceed ${maxLength} characters.`
    );
  }
  return trimmed;
}

/**
 * Validates an optional string field.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {number} [maxLength=1000]
 * @returns {string | undefined}
 */
function validateOptionalString(value, fieldName, maxLength = 1000) {
  if (value === undefined) return undefined;
  if (value === null) return '';
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} must be a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must not exceed ${maxLength} characters.`
    );
  }
  return trimmed;
}

/**
 * Validates a non-negative integer field.
 * @param {unknown} value
 * @param {string} fieldName
 * @returns {number}
 */
function validateNonNegativeInteger(value, fieldName) {
  if (value === undefined || value === null || value === '') {
    throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
  }
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num < 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be a non-negative integer.`
    );
  }
  return num;
}

/**
 * Validates that a value belongs to an allowed set of enum strings.
 * @param {unknown} value
 * @param {readonly string[]} allowedValues
 * @param {string} fieldName
 * @returns {string}
 */
function validateEnum(value, allowedValues, fieldName) {
  if (typeof value !== 'string') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be one of: ${allowedValues.join(', ')}.`
    );
  }
  const normalized = value.trim().toLowerCase();
  if (!allowedValues.includes(normalized)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be one of: ${allowedValues.join(', ')}.`
    );
  }
  return normalized;
}

/**
 * Validates a phone/contact number format.
 * @param {unknown} value
 * @param {string} fieldName
 * @param {boolean} [required=true]
 * @returns {string}
 */
function validatePhoneNumber(value, fieldName, required = true) {
  if (value === undefined || value === null || String(value).trim() === '') {
    if (required) {
      throw new AppError(400, 'VALIDATION_ERROR', `${fieldName} is required.`);
    }
    return '';
  }

  const trimmed = String(value).trim();
  if (!/^[+\d][\d\s\-().]{2,24}$/.test(trimmed)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `${fieldName} must be a valid phone number (3-25 digits/standard separators).`
    );
  }
  return trimmed;
}

/**
 * Maps Supabase/PostgreSQL errors into safe operational AppErrors without leaking internals.
 * @param {object | null} error
 * @param {string} [fallbackMessage='Database operation failed.']
 */
function throwOnSupabaseError(error, fallbackMessage = 'Database operation failed.') {
  if (!error) return;

  const code = error.code || '';

  if (code === 'PGRST116') {
    throw new AppError(404, 'NOT_FOUND', 'Requested record was not found.');
  }
  if (code === '22P02') {
    throw new AppError(400, 'INVALID_INPUT', 'Invalid identifier or parameter format.');
  }
  if (code === '23505') {
    throw new AppError(409, 'DUPLICATE_RESOURCE', 'A conflicting record already exists.');
  }
  if (code === '23503') {
    throw new AppError(400, 'INVALID_REFERENCE', 'Referenced resource does not exist.');
  }
  if (code === '23514') {
    throw new AppError(400, 'CONSTRAINT_VIOLATION', 'Submitted data violates database constraints.');
  }
  if (code === '42P01' || code === 'PGRST205') {
    throw new AppError(
      503,
      'DATABASE_SCHEMA_MISSING',
      'Database tables are not initialized. Run backend/migrations/001_init.sql in Supabase.'
    );
  }
  if (error.message && /fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT/i.test(error.message)) {
    throw new AppError(
      503,
      'DATABASE_UNAVAILABLE',
      'Unable to reach the database service. Please try again later.'
    );
  }

  throw new AppError(500, 'DATABASE_ERROR', fallbackMessage);
}

module.exports = {
  AppError,
  asyncHandler,
  validateUUID,
  validateCoordinates,
  validateRequiredString,
  validateOptionalString,
  validateNonNegativeInteger,
  validateEnum,
  validatePhoneNumber,
  throwOnSupabaseError,
};
