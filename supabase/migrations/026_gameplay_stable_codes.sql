-- ============================================================
-- 026_gameplay_stable_codes.sql
-- ============================================================
-- المرحلة 5 (آخر باتش): تحويل آخر 8 دوال بترمي نصوص عربية إلى
-- أكواد ثابتة، بنفس منطق الدوال بالظبط (مفيش أي تغيير غير RAISE).
--   AUTH_REQUIRED | PROGRESS_AUTH_REQUIRED | NOT_PARTICIPANT
--   MATCH_NOT_ACTIVE | QUESTION_NOT_OPEN | INVALID_QUESTION_INDEX
--   QUESTION_NOT_FOUND | BOT_MATCH_NOT_YOURS | MATCH_STILL_ACTIVE
-- AUTH_REQUIRED معروف أصلاً؛ الباقي مضاف في نفس الباتش.
-- لا تعديل على الهجرات القديمة — CREATE OR REPLACE بس.
-- ============================================================

-- ------------------------------------------------------------
-- track_share (003)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.track_share()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  UPDATE profiles SET share_count = share_count + 1 WHERE id = v_user_id;
  PERFORM check_and_award_badges(v_user_id);
END;
$$;

-- ------------------------------------------------------------
-- record_stage_progress (003)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_stage_progress(
  p_level_id integer,
  p_stage_id integer,
  p_score integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id  uuid := auth.uid();
  v_old_score integer;
  v_delta     integer;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'PROGRESS_AUTH_REQUIRED';
  END IF;

  SELECT best_score INTO v_old_score FROM user_progress
    WHERE user_id = v_user_id AND level_id = p_level_id AND stage_id = p_stage_id;
  v_old_score := COALESCE(v_old_score, 0);
  v_delta := GREATEST(p_score, v_old_score) - v_old_score;

  INSERT INTO user_progress (user_id, level_id, stage_id, is_completed, best_score, updated_at)
  VALUES (v_user_id, p_level_id, p_stage_id, true, GREATEST(p_score, v_old_score), now())
  ON CONFLICT (user_id, level_id, stage_id)
  DO UPDATE SET is_completed = true,
                best_score   = GREATEST(user_progress.best_score, p_score),
                updated_at   = now();

  IF v_delta > 0 THEN
    UPDATE profiles SET total_points = total_points + v_delta WHERE id = v_user_id;
  END IF;

  PERFORM check_and_award_badges(v_user_id);
END;
$$;

-- ------------------------------------------------------------
-- forfeit_abandoned_match (004)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.forfeit_abandoned_match(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_match matches%ROWTYPE;
  v_last_activity timestamptz;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id AND status = 'in_progress';
  IF v_match IS NULL THEN RETURN; END IF;
  IF v_match.player_1_id <> v_user_id AND v_match.player_2_id <> v_user_id THEN
    RAISE EXCEPTION 'NOT_PARTICIPANT';
  END IF;

  SELECT GREATEST(v_match.started_at, COALESCE(max(answered_at), v_match.started_at))
    INTO v_last_activity FROM match_answers WHERE match_id = p_match_id;

  IF v_last_activity > now() - INTERVAL '5 minutes' THEN
    RAISE EXCEPTION 'MATCH_STILL_ACTIVE';
  END IF;

  UPDATE matches SET status = 'abandoned', winner_id = v_user_id, finished_at = now()
  WHERE id = p_match_id;

  UPDATE profiles SET vs_wins = vs_wins + 1 WHERE id = v_user_id;
  UPDATE profiles SET vs_losses = vs_losses + 1
    WHERE id = (CASE WHEN v_match.player_1_id = v_user_id THEN v_match.player_2_id ELSE v_match.player_1_id END);
END;
$$;

-- ------------------------------------------------------------
-- get_match_question (019 — التوقيع الجديد بـ p_language)
-- ------------------------------------------------------------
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
    RAISE EXCEPTION 'NOT_PARTICIPANT';
  END IF;

  SELECT question_ids -> p_question_index INTO v_ref FROM matches WHERE id = p_match_id;
  IF v_ref IS NULL THEN
    RAISE EXCEPTION 'INVALID_QUESTION_INDEX';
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

-- ------------------------------------------------------------
-- get_current_match_state (019 — التوقيع الجديد بـ p_language)
-- ------------------------------------------------------------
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
    RAISE EXCEPTION 'NOT_PARTICIPANT';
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

-- ------------------------------------------------------------
-- submit_match_answer (012)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_match_answer(p_match_id uuid, p_question_index integer, p_selected_index integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_match matches%ROWTYPE;
  v_ref jsonb;
  v_correct_index integer;
  v_option_count integer;
  v_original_selected integer;
  v_is_correct boolean;
  v_time_taken_ms integer;
  v_p1_answered boolean;
  v_p2_answered boolean;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match IS NULL OR (v_match.player_1_id <> v_user_id AND v_match.player_2_id <> v_user_id) THEN
    RAISE EXCEPTION 'NOT_PARTICIPANT';
  END IF;
  IF v_match.status <> 'in_progress' THEN
    RAISE EXCEPTION 'MATCH_NOT_ACTIVE';
  END IF;

  IF p_question_index <> v_match.current_question_index THEN
    RAISE EXCEPTION 'QUESTION_NOT_OPEN';
  END IF;

  v_ref := v_match.question_ids -> p_question_index;
  SELECT correct_index, jsonb_array_length(options) INTO v_correct_index, v_option_count FROM questions
    WHERE level_id = (v_ref->>'level_id')::integer
      AND stage_id = (v_ref->>'stage_id')::integer
      AND id       = (v_ref->>'id')::integer;

  v_original_selected := (shuffled_indices(p_match_id::text || ':' || p_question_index::text, v_option_count))[p_selected_index + 1];

  v_is_correct := (v_correct_index = v_original_selected);
  v_time_taken_ms := GREATEST(0, EXTRACT(EPOCH FROM (now() - v_match.question_started_at)) * 1000)::integer;

  INSERT INTO match_answers (match_id, player_id, question_index, selected_index, is_correct, time_taken_ms)
  VALUES (p_match_id, v_user_id, p_question_index, v_original_selected, v_is_correct, v_time_taken_ms)
  ON CONFLICT (match_id, player_id, question_index) DO NOTHING;

  IF v_user_id = v_match.player_1_id THEN
    UPDATE matches SET player_1_answered_at = now(), player_1_last_seen = now() WHERE id = p_match_id;
  ELSE
    UPDATE matches SET player_2_answered_at = now(), player_2_last_seen = now() WHERE id = p_match_id;
  END IF;

  v_p1_answered := EXISTS (SELECT 1 FROM match_answers WHERE match_id = p_match_id AND player_id = v_match.player_1_id AND question_index = p_question_index);
  v_p2_answered := EXISTS (SELECT 1 FROM match_answers WHERE match_id = p_match_id AND player_id = v_match.player_2_id AND question_index = p_question_index);
  IF v_p1_answered AND v_p2_answered THEN
    PERFORM advance_match_round(p_match_id, p_question_index);
  END IF;

  RETURN v_is_correct;
END;
$$;

-- ------------------------------------------------------------
-- submit_bot_answer (006)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_bot_answer(p_match_id uuid, p_question_index integer)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_match matches%ROWTYPE;
  v_chance numeric;
  v_is_correct boolean;
  v_wrong_index integer;
  v_ref jsonb;
  v_correct_index integer;
  v_option_count integer;
BEGIN
  SELECT * INTO v_match FROM matches WHERE id = p_match_id;
  IF v_match IS NULL OR v_match.player_1_id <> v_user_id OR NOT v_match.is_bot_match THEN
    RAISE EXCEPTION 'BOT_MATCH_NOT_YOURS';
  END IF;
  IF v_match.status <> 'in_progress' OR p_question_index <> v_match.current_question_index THEN
    RETURN NULL; -- الجولة اتقدّمت بالفعل قبل ما الـ timer المحلي يوصل — تجاهل بهدوء
  END IF;

  v_chance := CASE v_match.bot_difficulty
    WHEN 'easy' THEN 0.45
    WHEN 'hard' THEN 0.85
    ELSE 0.65
  END;
  v_is_correct := random() < v_chance;

  v_ref := v_match.question_ids -> p_question_index;
  SELECT correct_index, jsonb_array_length(options) INTO v_correct_index, v_option_count
    FROM questions
    WHERE level_id = (v_ref->>'level_id')::integer
      AND stage_id = (v_ref->>'stage_id')::integer
      AND id       = (v_ref->>'id')::integer;

  IF v_is_correct THEN
    v_wrong_index := v_correct_index;
  ELSE
    -- إزاحة عشوائية من 1 لحد (عدد الاختيارات - 1) فوق الإجابة الصح،
    -- بالـ modulo — يضمن نتيجة مختلفة عن الصح من غير أي loop
    v_wrong_index := (v_correct_index + 1 + floor(random() * GREATEST(v_option_count - 1, 1)))::integer % v_option_count;
  END IF;

  INSERT INTO match_answers (match_id, player_id, question_index, selected_index, is_correct, time_taken_ms)
  VALUES (p_match_id, v_match.player_2_id, p_question_index, v_wrong_index, v_is_correct,
          GREATEST(0, EXTRACT(EPOCH FROM (now() - v_match.question_started_at)) * 1000)::integer)
  ON CONFLICT (match_id, player_id, question_index) DO NOTHING;

  UPDATE matches SET player_2_answered_at = now() WHERE id = p_match_id;

  IF EXISTS (SELECT 1 FROM match_answers WHERE match_id = p_match_id AND player_id = v_match.player_1_id AND question_index = p_question_index) THEN
    PERFORM advance_match_round(p_match_id, p_question_index);
  END IF;

  RETURN v_is_correct;
END;
$$;

-- ------------------------------------------------------------
-- submit_quiz_answer (019 — التوقيع الجديد بـ p_language)
-- ------------------------------------------------------------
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
    RAISE EXCEPTION 'QUESTION_NOT_FOUND';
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

-- نفس صلاحيات الهجرات الأصلية (الـ 3 دوال الجديدة بـ p_language زي 019)
REVOKE EXECUTE ON FUNCTION public.track_share() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.record_stage_progress(integer, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.forfeit_abandoned_match(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_match_question(uuid, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_current_match_state(uuid, text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.submit_match_answer(uuid, integer, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.submit_bot_answer(uuid, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_quiz_answer(integer, integer, integer, integer, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.track_share() TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_stage_progress(integer, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.forfeit_abandoned_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_match_question(uuid, integer, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_current_match_state(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_match_answer(uuid, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_bot_answer(uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_quiz_answer(integer, integer, integer, integer, text) TO authenticated, service_role;
