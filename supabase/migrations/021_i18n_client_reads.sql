-- 021: قراءة المحتوى من الكلاينت باللغة المختارة
-- ===================================================
-- 1) get_content يرجّع الأسماء الأساسية (name_ar / name_en) مع الاسم المترجم
--    عشان الكود الحالي يفضل يعرض نفس النصوص من غير تغيير في الواجهة
-- 2) get_stage_questions: أسئلة مرحلة معينة بلغة معينة (بدل select من جدول questions)
-- 3) تمكين localized_question للـ anon/authenticated لأن الدالة الجديدة SECURITY INVOKER
-- ===================================================

GRANT EXECUTE ON FUNCTION public.localized_question(integer, integer, integer, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_content(p_language text DEFAULT 'ar-EG')
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'language', p_language,
    'levels', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id',         l.id,
        'name_ar',    l.name_ar,
        'name_en',    l.name_en,
        'name',       COALESCE(lt.name, l.name_ar),
        'difficulty', COALESCE(lt.name, l.difficulty),
        'max_points', l.max_points
      ) ORDER BY l.id), '[]'::jsonb)
      FROM levels l
      LEFT JOIN level_translations lt
        ON lt.level_id = l.id AND lt.language = p_language
    ),
    'stages', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'level_id',    s.level_id,
        'id',          s.id,
        'order_index', s.order_index,
        'emoji',       s.emoji,
        'title',       COALESCE(st.title, s.title),
        'description', COALESCE(st.description, s.description)
      ) ORDER BY s.level_id, s.order_index), '[]'::jsonb)
      FROM stages s
      LEFT JOIN stage_translations st
        ON st.level_id = s.level_id AND st.stage_id = s.id AND st.language = p_language
    ),
    'badges', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id',          b.id,
        'icon',        b.icon,
        'title',       COALESCE(bt.title, b.title_ar),
        'description', COALESCE(bt.description, b.description_ar)
      ) ORDER BY b.id), '[]'::jsonb)
      FROM badges b
      LEFT JOIN badge_translations bt
        ON bt.badge_id = b.id AND bt.language = p_language
      WHERE b.is_active
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.get_stage_questions(
  p_level_id integer,
  p_stage_id integer,
  p_language text DEFAULT 'ar-EG'
)
RETURNS TABLE(id integer, question text, options jsonb, correct_index integer, explanation text)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT q.id, lq.question, lq.options, q.correct_index, lq.explanation
  FROM questions q
  CROSS JOIN LATERAL localized_question(q.level_id, q.stage_id, q.id, p_language) AS lq
  WHERE q.level_id = p_level_id AND q.stage_id = p_stage_id
  ORDER BY q.id;
$$;

REVOKE ALL ON FUNCTION public.get_stage_questions(integer, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_stage_questions(integer, integer, text) TO anon, authenticated, service_role;
