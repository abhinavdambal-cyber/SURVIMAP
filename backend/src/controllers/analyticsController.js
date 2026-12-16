const { getSupabase } = require('../config/supabase');
const { throwOnSupabaseError } = require('../utils/validation');

/**
 * GET /api/analytics/summary
 * Computes live disaster monitoring statistics directly from Supabase tables.
 */
async function getDashboardSummary(req, res) {
  const supabase = getSupabase();

  const [sheltersRes, hazardsRes, reportsRes, sosRes] = await Promise.all([
    supabase.from('shelters').select('id, status, capacity, available_capacity'),
    supabase.from('hazards').select('id, hazard_type, severity, status, created_at, title'),
    supabase.from('hazard_reports').select('id, status, hazard_type, created_at'),
    supabase.from('sos_requests').select('id, status, created_at'),
  ]);

  throwOnSupabaseError(sheltersRes.error, 'Failed to load shelter analytics.');
  throwOnSupabaseError(hazardsRes.error, 'Failed to load hazard analytics.');
  throwOnSupabaseError(reportsRes.error, 'Failed to load report analytics.');
  throwOnSupabaseError(sosRes.error, 'Failed to load SOS analytics.');

  const shelters = sheltersRes.data || [];
  const hazards = hazardsRes.data || [];
  const reports = reportsRes.data || [];
  const sos = sosRes.data || [];

  const activeHazards = hazards.filter((h) => h.status === 'active' || h.status === 'verified');
  const resolvedHazards = hazards.filter((h) => h.status === 'resolved');

  const categoryCounts = {
    flood: 0,
    fire: 0,
    landslide: 0,
    roadblock: 0,
    other: 0,
  };

  for (const h of activeHazards) {
    if (h.hazard_type === 'flood') categoryCounts.flood += 1;
    else if (h.hazard_type === 'fire') categoryCounts.fire += 1;
    else if (h.hazard_type === 'landslide') categoryCounts.landslide += 1;
    else if (h.hazard_type === 'blocked_road' || h.hazard_type === 'road_collapse') {
      categoryCounts.roadblock += 1;
    } else {
      categoryCounts.other += 1;
    }
  }

  const totalCapacity = shelters.reduce((sum, s) => sum + (Number(s.capacity) || 0), 0);
  const availableBeds = shelters.reduce(
    (sum, s) => sum + (Number(s.available_capacity) || 0),
    0
  );

  return res.status(200).json({
    success: true,
    data: {
      active_hazards: activeHazards.length,
      resolved_incidents: resolvedHazards.length,
      total_shelters: shelters.length,
      open_shelters: shelters.filter((s) => s.status === 'open').length,
      total_capacity: totalCapacity,
      available_beds: availableBeds,
      active_sos_requests: sos.filter((x) => x.status !== 'resolved' && x.status !== 'cancelled')
        .length,
      total_reported_incidents: reports.length,
      hazard_categories: categoryCounts,
    },
  });
}

module.exports = {
  getDashboardSummary,
};
