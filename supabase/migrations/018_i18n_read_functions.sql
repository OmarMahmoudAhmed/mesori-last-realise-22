-- 018: قراءة المحتوى بلغة المستخدم
-- ===================================================
-- localized_question: نص السؤال والاختيارات والشرح بلغة معينة، مع fallback للأساسي
-- get_content: المستويات والمراحل والشارات بلغة معينة، مع fallback للأساسي
-- لغة غير موجودة أو بدون ترجمة ترجع للنص الأساسي (ar-EG) بدون ما تكسر الـ client
-- ===================================================

CREATE OR REPLACE FUNCTION public.localized_question(
  p_level_id integer,
  p_stage_id integer,
  p_question_id integer,
  p_language text DEFAULT 'ar-EG'
)
RETURNS TABLE(question text, options jsonb, explanation text)
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $$
  SELECT
    COALESCE(t.question,    q.question),
    COALESCE(t.options,     q.options),
    COALESCE(t.explanation, q.explanation)
  FROM questions q
  LEFT JOIN question_translations t
    ON  t.level_id    = q.level_id
    AND t.stage_id    = q.stage_id
    AND t.question_id = q.id
    AND t.language    = p_language
  WHERE q.level_id = p_level_id
    AND q.stage_id = p_stage_id
    AND q.id       = p_question_id;
$$;

REVOKE ALL ON FUNCTION public.localized_question(integer, integer, integer, text) FROM PUBLIC;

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

REVOKE ALL ON FUNCTION public.get_content(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_content(text) TO anon, authenticated, service_role;
