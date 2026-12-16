const { getSupabase } = require('../config/supabase');
const {
  AppError,
  validateUUID,
  validateCoordinates,
  validateRequiredString,
  validateOptionalString,
  validateNonNegativeInteger,
  validateEnum,
  validatePhoneNumber,
  throwOnSupabaseError,
} = require('../utils/validation');

const SHELTER_STATUSES = ['open', 'full', 'closed', 'maintenance'];

/**
 * GET /api/shelters
 * Returns all shelters, optionally filtered by status.
 */
async function getAllShelters(req, res) {
  const supabase = getSupabase();
  let query = supabase
    .from('shelters')
    .select('*')
    .order('created_at', { ascending: false });

  if (req.query.status !== undefined) {
    const status = validateEnum(req.query.status, SHELTER_STATUSES, 'status');
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  throwOnSupabaseError(error, 'Failed to fetch shelters.');

  return res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
}

/**
 * GET /api/shelters/:id
 * Returns a single shelter by UUID.
 */
async function getShelterById(req, res) {
  const id = validateUUID(req.params.id, 'id');
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from('shelters')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwOnSupabaseError(error, 'Failed to fetch shelter details.');

  if (!data) {
    throw new AppError(404, 'SHELTER_NOT_FOUND', 'Shelter not found.');
  }

  return res.status(200).json({
    success: true,
    data,
  });
}

/**
 * POST /api/shelters
 * Creates a new emergency shelter record.
 */
async function createShelter(req, res) {
  const body = req.body || {};
  const name = validateRequiredString(body.name, 'name', 200);
  const address = validateRequiredString(body.address, 'address', 500);
  const { latitude, longitude } = validateCoordinates(body.latitude, body.longitude);
  const capacity = validateNonNegativeInteger(body.capacity, 'capacity');

  const availableCapacity =
    body.available_capacity !== undefined
      ? validateNonNegativeInteger(body.available_capacity, 'available_capacity')
      : capacity;

  if (availableCapacity > capacity) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'available_capacity cannot exceed total capacity.'
    );
  }

  const status =
    body.status !== undefined
      ? validateEnum(body.status, SHELTER_STATUSES, 'status')
      : availableCapacity === 0
        ? 'full'
        : 'open';

  const contactNumber = validatePhoneNumber(body.contact_number, 'contact_number', false);
  const facilities = validateOptionalString(body.facilities, 'facilities', 300);

  const insertPayload = {
    name,
    address,
    latitude,
    longitude,
    capacity,
    available_capacity: availableCapacity,
    status,
    contact_number: contactNumber,
  };
  if (facilities) {
    insertPayload.facilities = facilities;
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('shelters')
    .insert(insertPayload)
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to create shelter.');

  return res.status(201).json({
    success: true,
    message: 'Shelter created successfully.',
    data,
  });
}

/**
 * PATCH /api/shelters/:id
 * Partially updates an existing shelter record.
 */
async function updateShelter(req, res) {
  const id = validateUUID(req.params.id, 'id');
  const body = req.body || {};
  const updates = {};

  if (body.name !== undefined) {
    updates.name = validateRequiredString(body.name, 'name', 200);
  }
  if (body.address !== undefined) {
    updates.address = validateRequiredString(body.address, 'address', 500);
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
  if (body.capacity !== undefined) {
    updates.capacity = validateNonNegativeInteger(body.capacity, 'capacity');
  }
  if (body.available_capacity !== undefined) {
    updates.available_capacity = validateNonNegativeInteger(
      body.available_capacity,
      'available_capacity'
    );
  }
  if (body.status !== undefined) {
    updates.status = validateEnum(body.status, SHELTER_STATUSES, 'status');
  }
  if (body.contact_number !== undefined) {
    updates.contact_number =
      validateOptionalString(body.contact_number, 'contact_number', 30) === ''
        ? ''
        : validatePhoneNumber(body.contact_number, 'contact_number', false);
  }
  if (body.facilities !== undefined) {
    updates.facilities = validateOptionalString(body.facilities, 'facilities', 300) || '';
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'At least one valid updatable field must be provided.'
    );
  }

  const supabase = getSupabase();

  // Verify existence and capacity invariants before patching
  const { data: existing, error: fetchError } = await supabase
    .from('shelters')
    .select('id, capacity, available_capacity')
    .eq('id', id)
    .maybeSingle();

  throwOnSupabaseError(fetchError, 'Failed to verify existing shelter.');

  if (!existing) {
    throw new AppError(404, 'SHELTER_NOT_FOUND', 'Shelter not found.');
  }

  const nextCapacity = updates.capacity ?? existing.capacity;
  const nextAvailable = updates.available_capacity ?? existing.available_capacity;
  if (nextAvailable > nextCapacity) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'available_capacity cannot exceed total capacity.'
    );
  }

  const { data, error } = await supabase
    .from('shelters')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  throwOnSupabaseError(error, 'Failed to update shelter.');

  return res.status(200).json({
    success: true,
    message: 'Shelter updated successfully.',
    data,
  });
}

module.exports = {
  getAllShelters,
  getShelterById,
  createShelter,
  updateShelter,
};
