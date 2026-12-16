const { getSupabase } = require('../config/supabase');
const {
  AppError,
  validateUUID,
  validateCoordinates,
  validateRequiredString,
  validateOptionalString,
  validateEnum,
  validatePhoneNumber,
  throwOnSupabaseError,
} = require('../utils/validation');
const { HAZARD_TYPES, HAZARD_SEVERITIES } = require('./hazardController');
const { verifyAdminAccess } = require('./sosController');

const REPORT_STATUSES = ['pending', 'verified', 'resolved', 'rejected'];
const VERIFY_ACTIONS = ['approve', 'reject', 'resolve'];
const MAX_IMAGE_DATA_LENGTH = 1_500_000; // ~1.1 MB binary image encoded as base64 data URL

/**
 * Validates an optional uploaded image (base64 data URL or HTTPS URL).
 */
function validateOptionalImage(imageInput) {
  if (imageInput === undefined || imageInput === null || imageInput === '') {
    return '';
  }
  if (typeof imageInput !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'image_url must be a string.');
  }
  const trimmed = imageInput.trim();
  if (trimmed.startsWith('data:image/')) {
    if (!/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Uploaded image must be a valid PNG, JPEG, or WebP file.'
      );
    }
    if (trimmed.length > MAX_IMAGE_DATA_LENGTH) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Uploaded image is too large (maximum ~1 MB).'
      );
    }
    return trimmed;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(400, 'VALIDATION_ERROR', 'image_url must be a valid HTTPS URL.');
  }
  if (parsed.protocol !== 'https:') {
    throw new AppError(400, 'VALIDATION_ERROR', 'image_url must use HTTPS.');
  }
  return trimmed;
}

/**
 * POST /api/reports
 * Allows users to submit flood or disaster hazard reports (with optional photo).
 */
async function createReport(req, res) {
  const body = req.body || {};
  const { latitude, longitude } = validateCoordinates(body.latitude, body.longitude);
  const description = validateRequiredString(body.description, 'description', 2000);
  const hazardType = validateEnum(body.hazard_type, HAZARD_TYPES, 'hazard_type');

  const severity =
    body.severity !== undefined
      ? validateEnum(body.severity, HAZARD_SEVERITIES, 'severity')
      : 'medium';

  const title =
    validateOptionalString(body.title, 'title', 200) ||
    `${hazardType.replace(/_/g, ' ')} report`;

  const reporterName =
    validateOptionalString(body.reporter_name, 'reporter_name', 120) || 'Anonymous';
  const reporterPhone = validatePhoneNumber(body.reporter_phone, 'reporter_phone', false);
  const imageUrl = validateOptionalImage(body.image_url);

  const insertPayload = {
    title,
    description,
    latitude,
    longitude,
    hazard_type: hazardType,
    severity,
    reporter_name: reporterName,
    reporter_phone: reporterPhone,
    status: 'pending',
  };
  if (imageUrl) {
    insertPayload.image_url = imageUrl;
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('hazard_reports')
    .insert(insertPayload)
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to submit hazard report.');

  return res.status(201).json({
    success: true,
    message: 'Hazard report submitted successfully (pending verification).',
    data,
  });
}

/**
 * GET /api/reports
 * Retrieves submitted hazard reports, optionally filtered by status or hazard_type.
 */
async function getAllReports(req, res) {
  const supabase = getSupabase();
  let query = supabase
    .from('hazard_reports')
    .select('*')
    .order('created_at', { ascending: false });

  if (req.query.status !== undefined) {
    query = query.eq('status', validateEnum(req.query.status, REPORT_STATUSES, 'status'));
  }
  if (req.query.hazard_type !== undefined) {
    query = query.eq(
      'hazard_type',
      validateEnum(req.query.hazard_type, HAZARD_TYPES, 'hazard_type')
    );
  }

  const { data, error } = await query;
  throwOnSupabaseError(error, 'Failed to fetch hazard reports.');

  return res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
}

/**
 * PATCH /api/reports/:id/verify
 * Allows an authorized administrator to approve, reject, or resolve a citizen report.
 */
async function verifyReport(req, res) {
  verifyAdminAccess(req);

  const id = validateUUID(req.params.id, 'id');
  const body = req.body || {};
  const action = validateEnum(body.action, VERIFY_ACTIONS, 'action');
  const note = validateOptionalString(body.note, 'note', 500) || '';

  const supabase = getSupabase();
  const { data: report, error: fetchError } = await supabase
    .from('hazard_reports')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwOnSupabaseError(fetchError, 'Failed to load report.');
  if (!report) {
    throw new AppError(404, 'REPORT_NOT_FOUND', 'Hazard report not found.');
  }

  let nextStatus = 'pending';
  let linkedHazardId = report.hazard_id || null;
  let auditAction = 'approved';

  if (action === 'approve') {
    nextStatus = 'verified';
    auditAction = 'approved';
    if (!linkedHazardId) {
      const { data: newHazard, error: hazErr } = await supabase
        .from('hazards')
        .insert({
          title: report.title || `${report.hazard_type.replace(/_/g, ' ')} alert`,
          description: report.description,
          latitude: report.latitude,
          longitude: report.longitude,
          severity: report.severity,
          hazard_type: report.hazard_type,
          status: 'verified',
        })
        .select('id')
        .single();
      throwOnSupabaseError(hazErr, 'Failed to promote report to active hazard.');
      linkedHazardId = newHazard.id;
    }
  } else if (action === 'reject') {
    nextStatus = 'rejected';
    auditAction = 'rejected';
  } else if (action === 'resolve') {
    nextStatus = 'resolved';
    auditAction = 'resolved';
    if (linkedHazardId) {
      await supabase.from('hazards').update({ status: 'resolved' }).eq('id', linkedHazardId);
    }
  }

  const updateFields = { status: nextStatus, hazard_id: linkedHazardId };
  const { data: updated, error: updateErr } = await supabase
    .from('hazard_reports')
    .update(updateFields)
    .eq('id', id)
    .select('*')
    .single();

  throwOnSupabaseError(updateErr, 'Failed to update report status.');

  // Record verification audit log (non-blocking if migration 003 hasn't been applied yet)
  await supabase.from('report_verifications').insert({
    report_id: id,
    action: auditAction,
    note,
  });

  return res.status(200).json({
    success: true,
    message: `Report ${auditAction} successfully.`,
    data: updated,
  });
}

module.exports = {
  createReport,
  getAllReports,
  verifyReport,
};
