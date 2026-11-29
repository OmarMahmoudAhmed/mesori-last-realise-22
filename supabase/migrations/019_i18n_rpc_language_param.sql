-- 019: تمرير اللغة للـ RPCs الخاصة بالأسئلة
-- ===================================================
-- كل دالة تاخد p_language في آخر الـ parameters بقيمة افتراضية 'ar-EG'.
-- لأن الافتراضي عربي، أي client قديم يكمّل يشتغل بدون تغيير.
-- الأسماء القديمة اتشالت (DROP) عشان PostgREST ما يحصلش له تعارض بين نسختين.
-- المنطق نفسه، بس النص بيتقري من localized_question بدل الجدول الأساسي مباشرة.
-- ===================================================

-- ---------- get_match_question ----------
DROP FUNCTION IF EXISTS public.get_match_question(uuid, integer);

CREATE OR REPLACE FUNCTION public.get_match_question(
  p_match_id uuid,
  p_question_index integer,
  p_language text DEFAULT 'ar-EG'
)
RETURNS TABLE(question text, options jsonb)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_ref jsonb;
  v_question_text text;
  v_options jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM matches
    WHERE id = p_match_id AND (player_1_id = v_user_id OR player_2_id = v_user_id)
  ) THEN
    RAISE EXCEPTION 'مش طرف في المباراة دي';
  END IF;

  SELECT question_ids -> p_question_index INTO v_ref FROM matches WHERE id = p_match_id;
  IF v_ref IS NULL THEN
    RAISE EXCEPTION 'رقم سؤال غير صحيح';
  END IF;

  SELECT lq.question, lq.options INTO v_question_text, v_options
  FROM localized_question(
    (v_ref->>'level_id')::integer,
    (v_ref->>'stage_id')::integer,
    (v_ref->>'id')::integer,
    p_language
  ) AS lq;

  SELECT jsonb_agg(v_options -> perm_idx ORDER BY ord)
    INTO v_options
  FROM unnest(shuffled_indices(p_match_id::text || ':' || p_question_index::text,
                                jsonb_array_length(v_options)))
       WITH ORDINALITY AS t(perm_idx, ord);

  RETURN QUERY SELECT v_question_text, v_options;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_match_question(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_match_question(uuid, integer, text) TO authenticated, service_role;

-- ---------- get_current_match_state ----------
DROP FUNCTION IF EXISTS public.get_current_match_state(uuid);

CREATE OR REPLACE FUNCTION public.get_current_match_state(
  p_match_id uuid,
  p_language text DEFAULT 'ar-EG'
)
RETURNS TABLE(
  status text, current_question_index integer, question_started_at timestamp with time zone,
  question_time_limit_seconds integer, total_questions integer, question text, options jsonb,
  my_answered boolean, opponent_answered boolean, opponent_correct boolean,
  my_correct_count integer, opponent_correct_count integer, winner_id uuid,
  player_1_id uuid, player_2_id uuid, player_1_rating_change integer, player_2_rating_change integer,
  is_bot_match boolean, bot_difficulty text, opponent_username text, opponent_character text,
  opponent_rating integer, opponent_last_seen timestamp with time zone, end_reason text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_match matches%ROWTYPE;
  v_ref jsonb;
  v_opponent_id uuid;
  v_my_correct integer;
  v_opp_correct integer;
  v_opp_correct_now boolean;
  v_opp_username text;
  v_opp_character text;
  v_opp_rating integer;
  v_opp_last_seen timestamptz;
  v_p1_stale boolean;
  v_p2_stale boolean;
  v_question_text text;
  v_options jsonb;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match IS NULL OR (v_match.player_1_id <> v_user_id AND v_match.player_2_id <> v_user_id) THEN
    RAISE EXCEPTION 'مش طرف في المباراة دي';
  END IF;

  IF v_match.status = 'in_progress' THEN
    IF v_match.is_bot_match THEN
      IF COALESCE(v_match.player_1_last_seen, v_match.started_at) < now() - interval '30 seconds' THEN
        PERFORM void_match(p_match_id);
      END IF;
    ELSE
      v_p1_stale := COALESCE(v_match.player_1_last_seen, v_match.started_at) < now() - interval '30 seconds';
      v_p2_stale := COALESCE(v_match.player_2_last_seen, v_match.started_at) < now() - interval '30 seconds';
      IF v_p1_stale AND v_p2_stale THEN
        PERFORM void_match(p_match_id);
      ELSIF v_p1_stale THEN
        PERFORM finalize_match_as_forfeit(p_match_id, v_match.player_1_id);
      ELSIF v_p2_stale THEN
        PERFORM finalize_match_as_forfeit(p_match_id, v_match.player_2_id);
      END IF;
    END IF;
    SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  END IF;

  v_opponent_id := CASE WHEN v_match.player_1_id = v_user_id THEN v_match.player_2_id ELSE v_match.player_1_id END;
  v_ref := v_match.question_ids -> v_match.current_question_index;

  SELECT count(*) FILTER (WHERE is_correct) INTO v_my_correct
    FROM match_answers WHERE match_id = p_match_id AND player_id = v_user_id;
  SELECT count(*) FILTER (WHERE is_correct) INTO v_opp_correct
    FROM match_answers WHERE match_id = p_match_id AND player_id = v_opponent_id;
  SELECT is_correct INTO v_opp_correct_now FROM match_answers
    WHERE match_id = p_match_id AND player_id = v_opponent_id AND question_index = v_match.current_question_index;

  SELECT username, character, rating INTO v_opp_username, v_opp_character, v_opp_rating
    FROM profiles WHERE id = v_opponent_id;

  v_opp_last_seen := CASE WHEN v_match.player_1_id = v_opponent_id THEN v_match.player_1_last_seen ELSE v_match.player_2_last_seen END;

  SELECT lq.question, lq.options INTO v_question_text, v_options
  FROM localized_question(
    (v_ref->>'level_id')::integer,
    (v_ref->>'stage_id')::integer,
    (v_ref->>'id')::integer,
    p_language
  ) AS lq
  WHERE v_ref IS NOT NULL;

  IF FOUND THEN
    -- تبعثر ترتيب الاختيارات — بذرة ثابتة لكل (مباراة، رقم سؤال)
    SELECT jsonb_agg(v_options -> perm_idx ORDER BY ord)
      INTO v_options
    FROM unnest(shuffled_indices(p_match_id::text || ':' || v_match.current_question_index::text,
                                  jsonb_array_length(v_options)))
         WITH ORDINALITY AS t(perm_idx, ord);
  ELSE
    v_question_text := NULL;
    v_options := NULL;
  END IF;

  RETURN QUERY
  SELECT
    v_match.status,
    v_match.current_question_index,
    v_match.question_started_at,
    v_match.question_time_limit_seconds,
    jsonb_array_length(v_match.question_ids),
    v_question_text,
    v_options,
    EXISTS (SELECT 1 FROM match_answers WHERE match_id = p_match_id AND player_id = v_user_id AND question_index = v_match.current_question_index),
    EXISTS (SELECT 1 FROM match_answers WHERE match_id = p_match_id AND player_id = v_opponent_id AND question_index = v_match.current_question_index),
    v_opp_correct_now,
    v_my_correct,
    v_opp_correct,
    v_match.winner_id,
    v_match.player_1_id,
    v_match.player_2_id,
    v_match.player_1_rating_change,
    v_match.player_2_rating_change,
    v_match.is_bot_match,
    v_match.bot_difficulty,
    v_opp_username,
    v_opp_character,
    v_opp_rating,
    v_opp_last_seen,
    v_match.end_reason;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_current_match_state(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_current_match_state(uuid, text) TO authenticated, service_role;

-- ---------- submit_quiz_answer ----------
-- الإجابة الصح (correct_index) بتفضل من الجدول الأساسي، والشرح بيتترجم.
DROP FUNCTION IF EXISTS public.submit_quiz_answer(integer, integer, integer, integer);

CREATE OR REPLACE FUNCTION public.submit_quiz_answer(
  p_level_id integer,
  p_stage_id integer,
  p_question_id integer,
  p_selected_index integer,
  p_language text DEFAULT 'ar-EG'
)
RETURNS TABLE(is_correct boolean, correct_index integer, explanation text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_correct_index integer;
  v_explanation   text;
  v_is_correct    boolean;
BEGIN
  SELECT q.correct_index INTO v_correct_index
  FROM questions q
  WHERE q.level_id = p_level_id AND q.stage_id = p_stage_id AND q.id = p_question_id;

  IF v_correct_index IS NULL THEN
    RAISE EXCEPTION 'السؤال ده مش موجود';
  END IF;

  SELECT lq.explanation INTO v_explanation
  FROM localized_question(p_level_id, p_stage_id, p_question_id, p_language) AS lq;

  v_is_correct := (p_selected_index = v_correct_index);

  IF auth.uid() IS NOT NULL THEN
    INSERT INTO quiz_answers (user_id, level_id, stage_id, question_id, selected_index, is_correct)
    VALUES (auth.uid(), p_level_id, p_stage_id, p_question_id, p_selected_index, v_is_correct)
    ON CONFLICT (user_id, level_id, stage_id, question_id)
    DO UPDATE SET selected_index = EXCLUDED.selected_index,
                  is_correct     = EXCLUDED.is_correct,
                  answered_at    = now();
  END IF;

  RETURN QUERY SELECT v_is_correct, v_correct_index, v_explanation;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_quiz_answer(integer, integer, integer, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_quiz_answer(integer, integer, integer, integer, text) TO authenticated, service_role;
