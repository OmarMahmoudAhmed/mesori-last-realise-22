-- 033_remove_min_age.sql
-- ============================================================
-- إلغاء الحد الأدنى للسن (13). كان trigger enforce_min_age (migration 015)
-- بيرفض أي سن أقل من 13 عند الـ onboarding. الحد ده اتلغى من التطبيق.
-- ============================================================

DROP TRIGGER IF EXISTS enforce_min_age_trigger ON public.profiles;
DROP FUNCTION IF EXISTS public.enforce_min_age();
