-- =============================================================================
-- SURVIMAP Phase 6 Migration (004_phase6_sos_and_shelters.sql)
-- Expands sos_requests status workflow (pending, assigned, responding, resolved)
-- and adds facilities tracking to shelters.
-- =============================================================================

ALTER TABLE public.sos_requests
  DROP CONSTRAINT IF EXISTS sos_requests_status_check;

ALTER TABLE public.sos_requests
  ADD CONSTRAINT sos_requests_status_check
  CHECK (status IN ('pending', 'assigned', 'responding', 'dispatched', 'resolved', 'cancelled'));

ALTER TABLE public.sos_requests
  ADD COLUMN IF NOT EXISTS assigned_to text NOT NULL DEFAULT '';

ALTER TABLE public.shelters
  ADD COLUMN IF NOT EXISTS facilities text NOT NULL DEFAULT 'Drinking Water, First Aid, Power Backup';
