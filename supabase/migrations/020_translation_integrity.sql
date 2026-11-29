-- 020: حماية ترتيب الترجمات
-- ===================================================
-- الكلاينت بيخلط الاختيارات ويحسب correctIndex من الأصل،
-- فالترجمة لازم تحافظ على نفس عدد الاختيارات ونفس ترتيبها.
-- 1) عمود correct_index في الترجمة، بيتملّى من الأصل
-- 2) trigger يرفض أي ترجمة عدد اختياراتها مختلف، أو correct_index مختلف عن الأصل
-- 3) trigger على الأسئلة الأصلية يرفض تغيير عدد الاختيارات لو فيه ترجمات مش متطابقة
-- ملحوظة: التحقق بيشوف العدد والإجابة الصح بس. الترجمة لازم تتراجع يدوياً عشان
--         النص عند الإجابة الصح يكون نفس الإجابة الصح في الأصل.
-- ===================================================

ALTER TABLE public.question_translations ADD COLUMN IF NOT EXISTS correct_index integer;

UPDATE public.question_translations t
SET correct_index = q.correct_index
FROM public.questions q
WHERE q.level_id = t.level_id AND q.stage_id = t.stage_id AND q.id = t.question_id
  AND t.correct_index IS DISTINCT FROM q.correct_index;

ALTER TABLE public.question_translations ALTER COLUMN correct_index SET NOT NULL;

CREATE OR REPLACE FUNCTION public.guard_question_translation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  b_options jsonb;
  b_correct integer;
BEGIN
  SELECT options, correct_index INTO b_options, b_correct
  FROM questions
  WHERE level_id = NEW.level_id AND stage_id = NEW.stage_id AND id = NEW.question_id;

  IF jsonb_array_length(NEW.options) <> jsonb_array_length(b_options) THEN
    RAISE EXCEPTION 'translation has % options, base question has %',
      jsonb_array_length(NEW.options), jsonb_array_length(b_options)
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.correct_index <> b_correct THEN
    RAISE EXCEPTION 'translation correct_index (%) must match base (%): keep the option order',
      NEW.correct_index, b_correct
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS question_translations_guard ON public.question_translations;
CREATE TRIGGER question_translations_guard
  BEFORE INSERT OR UPDATE ON public.question_translations
  FOR EACH ROW EXECUTE FUNCTION public.guard_question_translation();

CREATE OR REPLACE FUNCTION public.guard_base_question_options()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM question_translations t
    WHERE t.level_id = NEW.level_id AND t.stage_id = NEW.stage_id AND t.question_id = NEW.id
      AND jsonb_array_length(t.options) <> jsonb_array_length(NEW.options)
  ) THEN
    RAISE EXCEPTION 'this question has translations with a different number of options; update them first'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS questions_guard_translations ON public.questions;
CREATE TRIGGER questions_guard_translations
  BEFORE UPDATE OF options ON public.questions
  FOR EACH ROW EXECUTE FUNCTION public.guard_base_question_options();
