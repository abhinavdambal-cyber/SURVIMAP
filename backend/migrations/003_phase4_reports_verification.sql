-- =============================================================================
-- SURVIMAP Phase 4 Migration (003_phase4_reports_verification.sql)
-- Adds optional image attachment & review notes to hazard_reports and
-- creates an audit table report_verifications.
-- =============================================================================

ALTER TABLE public.hazard_reports
  ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS review_note text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS public.report_verifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id  uuid NOT NULL REFERENCES public.hazard_reports (id) ON DELETE CASCADE,
  action     text NOT NULL CHECK (action IN ('approved', 'rejected', 'resolved')),
  note       text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_report_verifications_report_id
  ON public.report_verifications (report_id);
