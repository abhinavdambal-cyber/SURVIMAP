const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

async function request(path, options = {}) {
  const { headers = {}, ...rest } = options;
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    });
  } catch {
    throw new Error(
      `Cannot reach SURVIMAP backend at ${API_BASE_URL}. Make sure "npm start" is running in backend/.`
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`Unexpected non-JSON response (HTTP ${response.status}).`);
  }

  if (!response.ok || payload?.success === false) {
    const message =
      payload?.error?.message ||
      payload?.message ||
      `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.code = payload?.error?.code;
    err.status = response.status;
    throw err;
  }

  return payload;
}

export const api = {
  getBaseUrl: () => API_BASE_URL,

  // Health
  checkHealth: () => request('/api/health'),

  // Shelters
  getShelters: (status) =>
    request(status ? `/api/shelters?status=${encodeURIComponent(status)}` : '/api/shelters'),
  createShelter: (data) =>
    request('/api/shelters', { method: 'POST', body: JSON.stringify(data) }),
  updateShelter: (id, data) =>
    request(`/api/shelters/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Hazards
  getHazards: (params = {}) => {
    const query = new URLSearchParams();
    if (params.status) query.set('status', params.status);
    if (params.severity) query.set('severity', params.severity);
    if (params.hazard_type) query.set('hazard_type', params.hazard_type);
    const qs = query.toString();
    return request(qs ? `/api/hazards?${qs}` : '/api/hazards');
  },
  createHazard: (data) =>
    request('/api/hazards', { method: 'POST', body: JSON.stringify(data) }),
  updateHazard: (id, data) =>
    request(`/api/hazards/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Citizen Reports
  getReports: () => request('/api/reports'),
  createReport: (data) =>
    request('/api/reports', { method: 'POST', body: JSON.stringify(data) }),

  // Dijkstra Safe Routing
  calculateSafeRoute: (coords) =>
    request('/api/routes/safe', { method: 'POST', body: JSON.stringify(coords) }),

  // SOS & Emergency Contacts
  createSos: (data) =>
    request('/api/sos', { method: 'POST', body: JSON.stringify(data) }),
  getSosRequests: (adminKey) =>
    request('/api/sos', {
      headers: adminKey ? { 'x-admin-key': adminKey } : {},
    }),
  getEmergencyContacts: () => request('/api/sos/contacts'),
};
