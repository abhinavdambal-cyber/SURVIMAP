const { getSupabase } = require('../config/supabase');
const {
  AppError,
  validateUUID,
  validateCoordinates,
  validateRequiredString,
  validateEnum,
  throwOnSupabaseError,
} = require('../utils/validation');

const HAZARD_SEVERITIES = ['low', 'medium', 'high', 'critical'];
const HAZARD_TYPES = [
  'flood',
  'landslide',
  'road_collapse',
  'fallen_tree',
  'power_line',
  'fire',
  'blocked_road',
  'other',
];
const HAZARD_STATUSES = ['active', 'verified', 'resolved', 'false_report'];

/**
 * GET /api/hazards
 * Returns hazards, optionally filtered by status, severity, or hazard_type.
 */
async function getAllHazards(req, res) {
  const supabase = getSupabase();
  let query = supabase
    .from('hazards')
    .select('*')
    .order('created_at', { ascending: false });

  if (req.query.status !== undefined) {
    query = query.eq('status', validateEnum(req.query.status, HAZARD_STATUSES, 'status'));
  }
  if (req.query.severity !== undefined) {
    query = query.eq(
      'severity',
      validateEnum(req.query.severity, HAZARD_SEVERITIES, 'severity')
    );
  }
  if (req.query.hazard_type !== undefined) {
    query = query.eq(
      'hazard_type',
      validateEnum(req.query.hazard_type, HAZARD_TYPES, 'hazard_type')
    );
  }

  const { data, error } = await query;
  throwOnSupabaseError(error, 'Failed to fetch hazards.');

  return res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
}

/**
 * GET /api/hazards/:id
 * Returns details for a single hazard.
 */
async function getHazardById(req, res) {
  const id = validateUUID(req.params.id, 'id');
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('hazards')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwOnSupabaseError(error, 'Failed to fetch hazard details.');

  if (!data) {
    throw new AppError(404, 'HAZARD_NOT_FOUND', 'Hazard not found.');
  }

  return res.status(200).json({
    success: true,
    data,
  });
}

/**
 * POST /api/hazards
 * Submits a new hazard record.
 */
async function createHazard(req, res) {
  const body = req.body || {};
  const title = validateRequiredString(body.title, 'title', 200);
  const description = validateRequiredString(body.description, 'description', 2000);
  const { latitude, longitude } = validateCoordinates(body.latitude, body.longitude);
  const hazardType = validateEnum(body.hazard_type, HAZARD_TYPES, 'hazard_type');
  const severity =
    body.severity !== undefined
      ? validateEnum(body.severity, HAZARD_SEVERITIES, 'severity')
      : 'medium';
  const status =
    body.status !== undefined
      ? validateEnum(body.status, HAZARD_STATUSES, 'status')
      : 'active';

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('hazards')
    .insert({
      title,
      description,
      latitude,
      longitude,
      severity,
      hazard_type: hazardType,
      status,
    })
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to create hazard.');

  return res.status(201).json({
    success: true,
    message: 'Hazard submitted successfully.',
    data,
  });
}

/**
 * PATCH /api/hazards/:id
 * Updates hazard status or details.
 */
async function updateHazard(req, res) {
  const id = validateUUID(req.params.id, 'id');
  const body = req.body || {};
  const updates = {};

  if (body.title !== undefined) {
    updates.title = validateRequiredString(body.title, 'title', 200);
  }
  if (body.description !== undefined) {
    updates.description = validateRequiredString(body.description, 'description', 2000);
  }
  if (body.latitude !== undefined || body.longitude !== undefined) {
    if (body.latitude === undefined || body.longitude === undefined) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Both latitude and longitude must be provided when updating coordinates.'
      );
    }
    const coords = validateCoordinates(body.latitude, body.longitude);
    updates.latitude = coords.latitude;
    updates.longitude = coords.longitude;
  }
  if (body.severity !== undefined) {
    updates.severity = validateEnum(body.severity, HAZARD_SEVERITIES, 'severity');
  }
  if (body.hazard_type !== undefined) {
    updates.hazard_type = validateEnum(body.hazard_type, HAZARD_TYPES, 'hazard_type');
  }
  if (body.status !== undefined) {
    updates.status = validateEnum(body.status, HAZARD_STATUSES, 'status');
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'At least one valid updatable field must be provided.'
    );
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('hazards')
    .update(updates)
    .eq('id', id)
    .select('*')
    .maybeSingle();

  throwOnSupabaseError(error, 'Failed to update hazard.');

  if (!data) {
    throw new AppError(404, 'HAZARD_NOT_FOUND', 'Hazard not found.');
  }

  return res.status(200).json({
    success: true,
    message: 'Hazard updated successfully.',
    data,
  });
}

module.exports = {
  HAZARD_SEVERITIES,
  HAZARD_TYPES,
  HAZARD_STATUSES,
  getAllHazards,
  getHazardById,
  createHazard,
  updateHazard,
};
