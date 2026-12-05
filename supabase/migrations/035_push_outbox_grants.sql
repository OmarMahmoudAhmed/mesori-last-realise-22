-- 035_push_outbox_grants.sql
-- ============================================================
-- منح صلاحيات القراءة والكتابة لدور service_role على جداول الـ push
-- (push_outbox و device_tokens) لضمان عمل Edge Functions بشكل سليم.
-- ============================================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.push_outbox TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.device_tokens TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.push_outbox_id_seq TO service_role;
