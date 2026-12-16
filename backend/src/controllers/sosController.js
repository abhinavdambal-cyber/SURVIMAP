const crypto = require('crypto');
const { getSupabase } = require('../config/supabase');
const {
  AppError,
  validateUUID,
  validateCoordinates,
  validateRequiredString,
  validateOptionalString,
  validatePhoneNumber,
  validateEnum,
  throwOnSupabaseError,
} = require('../utils/validation');

const SOS_STATUSES = ['pending', 'assigned', 'responding', 'dispatched', 'resolved', 'cancelled'];

/**
 * Validates administrative key if ADMIN_API_KEY is configured in environment variables.
 */
function verifyAdminAccess(req) {
  const configuredKey =
    typeof process.env.ADMIN_API_KEY === 'string'
      ? process.env.ADMIN_API_KEY.trim()
      : '';

  if (!configuredKey) {
    return;
  }

  const headerKey =
    typeof req.headers['x-admin-key'] === 'string'
      ? req.headers['x-admin-key'].trim()
      : '';
  const authHeader =
    typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  const bearerKey = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  const providedKey = headerKey || bearerKey;
  if (!providedKey) {
    throw new AppError(
      401,
      'ADMIN_AUTH_REQUIRED',
      'Administrative API key is required to access SOS records.'
    );
  }

  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    throw new AppError(
      403,
      'ADMIN_AUTH_INVALID',
      'Provided administrative API key is invalid.'
    );
  }
}

/**
 * POST /api/sos
 * Creates an emergency SOS request with user coordinates and distress message.
 */
async function createSosRequest(req, res) {
  const body = req.body || {};
  const userName = validateRequiredString(body.user_name, 'user_name', 150);
  const phoneNumber = validatePhoneNumber(body.phone_number, 'phone_number', true);
  const { latitude, longitude } = validateCoordinates(body.latitude, body.longitude);
  const message = validateRequiredString(body.message, 'message', 2000);

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sos_requests')
    .insert({
      user_name: userName,
      phone_number: phoneNumber,
      latitude,
      longitude,
      message,
      status: 'pending',
    })
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to submit SOS request.');

  return res.status(201).json({
    success: true,
    message:
      'SOS request recorded in SURVIMAP. If life is in danger, please also call 112 directly.',
    data,
  });
}

/**
 * GET /api/sos
 * Retrieves SOS requests for authorized administrative dispatch use.
 */
async function getAllSosRequests(req, res) {
  verifyAdminAccess(req);

  const supabase = getSupabase();
  let query = supabase
    .from('sos_requests')
    .select('*')
    .order('created_at', { ascending: false });

  if (req.query.status !== undefined) {
    query = query.eq('status', validateEnum(req.query.status, SOS_STATUSES, 'status'));
  }

  const { data, error } = await query;
  throwOnSupabaseError(error, 'Failed to fetch SOS requests.');

  return res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
}

/**
 * GET /api/sos/contacts
 * Retrieves emergency helpline contacts from Supabase.
 */
async function getEmergencyContacts(req, res) {
  const supabase = getSupabase();
  let query = supabase
    .from('emergency_contacts')
    .select('*')
    .order('department', { ascending: true });

  if (req.query.department !== undefined && String(req.query.department).trim() !== '') {
    query = query.ilike('department', `%${String(req.query.department).trim()}%`);
  }

  const { data, error } = await query;
  throwOnSupabaseError(error, 'Failed to fetch emergency contacts.');

  return res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
}

/**
 * PATCH /api/sos/:id
 * Updates SOS request status (pending, assigned, responding, resolved) and assignee.
 */
async function updateSosStatus(req, res) {
  verifyAdminAccess(req);

  const id = validateUUID(req.params.id, 'id');
  const body = req.body || {};
  const updates = {};

  if (body.status !== undefined) {
    updates.status = validateEnum(body.status, SOS_STATUSES, 'status');
  }
  if (body.assigned_to !== undefined) {
    updates.assigned_to = validateOptionalString(body.assigned_to, 'assigned_to', 150) || '';
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Provide status or assigned_to to update.');
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('sos_requests')
    .update(updates)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  throwOnSupabaseError(error, 'Failed to update SOS request.');
  if (!data) {
    throw new AppError(404, 'SOS_NOT_FOUND', 'SOS request not found.');
  }

  return res.status(200).json({
    success: true,
    message: 'SOS request updated.',
    data,
  });
}

module.exports = {
  verifyAdminAccess,
  createSosRequest,
  getAllSosRequests,
  updateSosStatus,
  getEmergencyContacts,
};
