const { getSupabase } = require('../config/supabase');
const {
  validateCoordinates,
  validateRequiredString,
  validateOptionalString,
  validateEnum,
  validatePhoneNumber,
  throwOnSupabaseError,
} = require('../utils/validation');
const { HAZARD_TYPES, HAZARD_SEVERITIES } = require('./hazardController');

const REPORT_STATUSES = ['pending', 'verified', 'resolved', 'rejected'];

/**
 * POST /api/reports
 * Allows users to submit flood or disaster hazard reports.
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

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('hazard_reports')
    .insert({
      title,
      description,
      latitude,
      longitude,
      hazard_type: hazardType,
      severity,
      reporter_name: reporterName,
      reporter_phone: reporterPhone,
      status: 'pending',
    })
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to submit hazard report.');

  return res.status(201).json({
    success: true,
    message: 'Hazard report submitted successfully.',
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

module.exports = {
  createReport,
  getAllReports,
};
