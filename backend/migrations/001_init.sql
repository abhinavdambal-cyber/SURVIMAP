-- =============================================================================
-- SURVIMAP Database Schema Migration (001_init.sql)
-- Target: Supabase (PostgreSQL)
-- Purpose: Creates all tables, constraints, foreign keys, and indexes required
--          for shelters, hazards, citizen reports, road graph routing,
--          emergency contacts, and SOS requests.
-- =============================================================================

-- Enable pgcrypto for gen_random_uuid() if not already enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. shelters
-- Stores emergency relief shelters, capacity tracking, and operational status.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shelters (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(trim(name)) > 0),
  address            text NOT NULL CHECK (char_length(trim(address)) > 0),
  latitude           double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude          double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  capacity           integer NOT NULL CHECK (capacity >= 0),
  available_capacity integer NOT NULL CHECK (available_capacity >= 0 AND available_capacity <= capacity),
  status             text NOT NULL DEFAULT 'open'
                       CHECK (status IN ('open', 'full', 'closed', 'maintenance')),
  contact_number     text NOT NULL DEFAULT '',
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shelters_status ON public.shelters (status);
CREATE INDEX IF NOT EXISTS idx_shelters_location ON public.shelters (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_shelters_created_at ON public.shelters (created_at DESC);

-- -----------------------------------------------------------------------------
-- 2. hazards
-- Stores verified or active disaster hazards used for map display and routing.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hazards (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL CHECK (char_length(trim(title)) > 0),
  description text NOT NULL CHECK (char_length(trim(description)) > 0),
  latitude    double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude   double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  severity    text NOT NULL DEFAULT 'medium'
                CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  hazard_type text NOT NULL
                CHECK (hazard_type IN (
                  'flood',
                  'landslide',
                  'road_collapse',
                  'fallen_tree',
                  'power_line',
                  'fire',
                  'blocked_road',
                  'other'
                )),
  status      text NOT NULL DEFAULT 'active'
                CHECK (status IN ('active', 'verified', 'resolved', 'false_report')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hazards_status ON public.hazards (status);
CREATE INDEX IF NOT EXISTS idx_hazards_severity ON public.hazards (severity);
CREATE INDEX IF NOT EXISTS idx_hazards_type ON public.hazards (hazard_type);
CREATE INDEX IF NOT EXISTS idx_hazards_location ON public.hazards (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_hazards_created_at ON public.hazards (created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. hazard_reports
-- Stores citizen-submitted flood/disaster reports via POST /api/reports.
-- Can optionally link to a promoted record in public.hazards.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hazard_reports (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title          text NOT NULL DEFAULT 'Citizen Hazard Report',
  description    text NOT NULL CHECK (char_length(trim(description)) > 0),
  latitude       double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude      double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  hazard_type    text NOT NULL
                   CHECK (hazard_type IN (
                     'flood',
                     'landslide',
                     'road_collapse',
                     'fallen_tree',
                     'power_line',
                     'fire',
                     'blocked_road',
                     'other'
                   )),
  severity       text NOT NULL DEFAULT 'medium'
                   CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  reporter_name  text NOT NULL DEFAULT 'Anonymous',
  reporter_phone text NOT NULL DEFAULT '',
  status         text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'verified', 'resolved', 'rejected')),
  hazard_id      uuid REFERENCES public.hazards (id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hazard_reports_status ON public.hazard_reports (status);
CREATE INDEX IF NOT EXISTS idx_hazard_reports_type ON public.hazard_reports (hazard_type);
CREATE INDEX IF NOT EXISTS idx_hazard_reports_created_at ON public.hazard_reports (created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. road_nodes
-- Graph vertices representing road intersections / waypoints for Dijkstra routing.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.road_nodes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  latitude   double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude  double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  name       text NOT NULL CHECK (char_length(trim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_road_nodes_location ON public.road_nodes (latitude, longitude);

-- -----------------------------------------------------------------------------
-- 5. road_edges
-- Graph edges connecting road_nodes.
-- distance: segment length in meters (> 0).
-- is_blocked: true if impassable due to flooding, collapse, or authorities.
-- risk_level: integer 0 (safe) to 10 (extreme risk) used to penalize routing.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.road_edges (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_node      uuid NOT NULL REFERENCES public.road_nodes (id) ON DELETE CASCADE,
  destination_node uuid NOT NULL REFERENCES public.road_nodes (id) ON DELETE CASCADE,
  distance         double precision NOT NULL CHECK (distance > 0),
  is_blocked       boolean NOT NULL DEFAULT false,
  risk_level       integer NOT NULL DEFAULT 1 CHECK (risk_level >= 0 AND risk_level <= 10),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_distinct_nodes CHECK (source_node <> destination_node)
);

CREATE INDEX IF NOT EXISTS idx_road_edges_source ON public.road_edges (source_node);
CREATE INDEX IF NOT EXISTS idx_road_edges_destination ON public.road_edges (destination_node);
CREATE INDEX IF NOT EXISTS idx_road_edges_blocked ON public.road_edges (is_blocked);

-- -----------------------------------------------------------------------------
-- 6. emergency_contacts
-- Stores official emergency helpline contacts by department and location.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.emergency_contacts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL CHECK (char_length(trim(name)) > 0),
  phone_number text NOT NULL CHECK (char_length(trim(phone_number)) > 0),
  department   text NOT NULL CHECK (char_length(trim(department)) > 0),
  location     text NOT NULL CHECK (char_length(trim(location)) > 0),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_emergency_contacts_department ON public.emergency_contacts (department);
CREATE INDEX IF NOT EXISTS idx_emergency_contacts_location ON public.emergency_contacts (location);

-- -----------------------------------------------------------------------------
-- 7. sos_requests
-- Stores user distress / SOS requests with coordinates and dispatch status.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sos_requests (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_name    text NOT NULL CHECK (char_length(trim(user_name)) > 0),
  phone_number text NOT NULL CHECK (char_length(trim(phone_number)) > 0),
  latitude     double precision NOT NULL CHECK (latitude >= -90 AND latitude <= 90),
  longitude    double precision NOT NULL CHECK (longitude >= -180 AND longitude <= 180),
  message      text NOT NULL CHECK (char_length(trim(message)) > 0),
  status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'dispatched', 'resolved', 'cancelled')),
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sos_requests_status ON public.sos_requests (status);
CREATE INDEX IF NOT EXISTS idx_sos_requests_created_at ON public.sos_requests (created_at DESC);
