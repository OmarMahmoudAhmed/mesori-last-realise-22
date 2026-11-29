-- ============================================================
-- 027_translation_table_grants.sql
-- ============================================================
-- BUG FIX (runtime smoke test on the real Supabase project):
--   `anon`/`authenticated` could not run `get_content` because the
--   translation tables have no table-level SELECT grant:
--     42501 permission denied for table level_translations
--   (PostgREST needs a real GRANT, RLS alone is not enough — same
--   lesson recorded in BACKEND_GUIDE.md for levels/stages/questions).
--
-- Missing grants found live (anon):
--   level_translations, stage_translations, badge_translations → 42501
--   question_translations already had SELECT → OK
--
-- This migration grants SELECT on ALL FOUR translation tables to
-- anon, authenticated and service_role, and ensures each table has
-- a permissive public-read policy (translations of public content).
-- Idempotent: safe to run more than once. No data changes.
-- ============================================================

GRANT SELECT ON TABLE
  public.level_translations,
  public.stage_translations,
  public.question_translations,
  public.badge_translations
TO anon, authenticated, service_role;

-- RLS must be enabled + have a permissive SELECT policy, otherwise
-- the GRANT above still returns no rows (or errors) for anon.
ALTER TABLE public.level_translations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stage_translations   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badge_translations   ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'level_translations',
    'stage_translations',
    'question_translations',
    'badge_translations'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename  = t
        AND policyname = 'Public translations read'
    ) THEN
      EXECUTE format(
        'CREATE POLICY "Public translations read" ON public.%I FOR SELECT USING (true)',
        t
      );
    END IF;
  END LOOP;
END $$;
