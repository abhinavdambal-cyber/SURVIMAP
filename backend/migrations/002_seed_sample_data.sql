-- =============================================================================
-- SURVIMAP Optional Sample Seed Data (002_seed_sample_data.sql)
-- Run ONLY if you want sample road nodes/edges, shelters, hazards, and contacts
-- in Supabase to test safe routing immediately.
-- =============================================================================

-- Sample Road Nodes (forming a small test network with an alternate safe path)
INSERT INTO public.road_nodes (id, name, latitude, longitude) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Central Junction',      12.9716, 77.5946),
  ('11111111-1111-4111-8111-111111111102', 'Riverfront Bridge',     12.9750, 77.5980),
  ('11111111-1111-4111-8111-111111111103', 'Highland Bypass North', 12.9785, 77.5935),
  ('11111111-1111-4111-8111-111111111104', 'Highland Bypass East',  12.9795, 77.6015),
  ('11111111-1111-4111-8111-111111111105', 'District Relief Hub',   12.9765, 77.6060)
ON CONFLICT (id) DO NOTHING;

-- Sample Road Edges (distance in meters)
-- Direct route: Central -> Riverfront Bridge -> District Relief Hub (shorter, but Riverfront->Hub blocked)
-- Safe route:   Central -> Highland North -> Highland East -> District Relief Hub
INSERT INTO public.road_edges (id, source_node, destination_node, distance, is_blocked, risk_level) VALUES
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102', 520,  false, 6),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111102', '11111111-1111-4111-8111-111111111105', 890,  true,  10),
  ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111103', 780,  false, 1),
  ('22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111103', '11111111-1111-4111-8111-111111111104', 875,  false, 1),
  ('22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111104', '11111111-1111-4111-8111-111111111105', 590,  false, 2)
ON CONFLICT (id) DO NOTHING;

-- Sample Shelters
INSERT INTO public.shelters (name, address, latitude, longitude, capacity, available_capacity, status, contact_number) VALUES
  ('City Convention Relief Center', '12 MG Road, Central Ward', 12.9765, 77.6060, 500, 320, 'open', '+91-80-2222-1001'),
  ('Highland Community School Shelter', '45 Hilltop Avenue', 12.9795, 77.6015, 250, 140, 'open', '+91-80-2222-1002');

-- Sample Hazards
INSERT INTO public.hazards (title, description, latitude, longitude, severity, hazard_type, status) VALUES
  ('Riverfront Underpass Flooding', 'Water level above 1.2 meters; vehicles cannot pass.', 12.9753, 77.5998, 'critical', 'flood', 'verified');

-- Sample Emergency Contacts
INSERT INTO public.emergency_contacts (name, phone_number, department, location) VALUES
  ('State Disaster Response Force', '1070', 'Disaster Management', 'Central Command'),
  ('Emergency Flood Control Room',  '112',  'Fire & Rescue',       'District HQ');
