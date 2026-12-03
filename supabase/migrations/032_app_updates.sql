-- 032_app_updates.sql
-- ============================================================
-- صفحة "تحديثات ميسوري" اللي بتظهر أول ما اللاعب يفتح التطبيق.
-- المحتوى والظهور والترتيب كله من هنا (Supabase)، من غير أي تعديل كود.
--
-- الاستخدام:
--   INSERT INTO app_updates (title_ar, body_ar, title_en, body_en, is_active)
--   VALUES ('...', '...', '...', '...', true);
--   عشان تخفي تحديث: UPDATE app_updates SET is_active = false WHERE id = ...;
--   عشان تحدد فترة: starts_at / ends_at.
--   عشان تعيد عرض تحديث قديم لنفس الناس: ضيف صف جديد (الصف القديم بيتعلّم مقروء على الجهاز).
--
-- الافتراضي is_active = false، يعني مفيش أي حاجة بتظهر لحد ما تفعّل صف.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.app_updates (
  id          bigserial PRIMARY KEY,
  title_ar    text NOT NULL,
  body_ar     text NOT NULL DEFAULT '',
  title_en    text,
  body_en     text,
  is_active   boolean NOT NULL DEFAULT false,
  starts_at   timestamptz NOT NULL DEFAULT now(),
  ends_at     timestamptz,
  sort_order  integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT app_updates_window_check CHECK (ends_at IS NULL OR ends_at > starts_at)
);

ALTER TABLE public.app_updates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active app updates readable" ON public.app_updates;
CREATE POLICY "Active app updates readable" ON public.app_updates
  FOR SELECT TO authenticated
  USING (
    is_active
    AND starts_at <= now()
    AND (ends_at IS NULL OR ends_at > now())
  );

-- العميل بيقرأ بس. الكتابة من داشبورد Supabase (service role) أو SQL editor.
REVOKE ALL ON public.app_updates FROM anon, authenticated;
GRANT SELECT ON public.app_updates TO authenticated;

-- إضافة تحديث افتراضي مفعّل لتجربة شاشة التحديثات
INSERT INTO public.app_updates (title_ar, body_ar, title_en, body_en, is_active)
VALUES (
  'تحديثات جديدة في ميسوري! 🌟',
  'أهلاً بك في ميسوري! تم تحسين تجربة اللعب والنمط التنافسي وإضافة الميزات الجديدة.',
  'New updates in Mesori! 🌟',
  'Welcome to Mesori! Gameplay and competitive mode improvements are live.',
  true
);
