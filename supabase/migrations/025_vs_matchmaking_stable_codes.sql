-- ============================================================
-- 025_vs_matchmaking_stable_codes.sql
-- ============================================================
-- المرحلة 5 (متابعة): أكواد ثابتة لأخطاء دعوات المباريات والطابور،
-- بنفس منطق الدوال بالظبط.
--   AUTH_REQUIRED | INVITE_NOT_FOUND | BOT_TOO_EARLY | NO_BOTS_AVAILABLE
-- AUTH_REQUIRED معروف أصلاً في serverErrors.js؛ الباقي مضاف في نفس الباتش.
-- لا تعديل على الهجرات القديمة — CREATE OR REPLACE بس.
-- ============================================================

-- ------------------------------------------------------------
-- accept_friendly_match (آخر تعريف في 005)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_friendly_match(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  UPDATE matches SET status = 'in_progress', started_at = now(),
                      current_question_index = 0, question_started_at = now()
  WHERE id = p_match_id AND player_2_id = v_user_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- decline_friendly_match (آخر تعريف في 004)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.decline_friendly_match(p_match_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  UPDATE matches SET status = 'declined', finished_at = now()
  WHERE id = p_match_id AND player_2_id = v_user_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'INVITE_NOT_FOUND';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- find_or_create_match (آخر تعريف في 008)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.find_or_create_match()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_opponent_id uuid;
  v_match_id uuid;
  v_questions jsonb;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT id INTO v_match_id FROM matches
    WHERE (player_1_id = v_user_id OR player_2_id = v_user_id)
      AND status = 'in_progress'
    LIMIT 1;
  IF v_match_id IS NOT NULL THEN
    RETURN v_match_id;
  END IF;

  SELECT player_id INTO v_opponent_id FROM matchmaking_queue
    WHERE player_id <> v_user_id
      AND joined_at > now() - interval '2 minutes'
    ORDER BY joined_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1;

  IF v_opponent_id IS NULL THEN
    INSERT INTO matchmaking_queue (player_id) VALUES (v_user_id)
      ON CONFLICT (player_id) DO UPDATE SET joined_at = now();
    RETURN NULL;
  END IF;

  v_questions := pick_random_match_questions();
  INSERT INTO matches (mode, player_1_id, player_2_id, question_ids, status, started_at, current_question_index, question_started_at)
  VALUES ('random', v_opponent_id, v_user_id, v_questions, 'in_progress', now(), 0, now())
  RETURNING id INTO v_match_id;

  DELETE FROM matchmaking_queue WHERE player_id IN (v_user_id, v_opponent_id);

  RETURN v_match_id;
END;
$$;

-- ------------------------------------------------------------
-- request_bot_match (آخر تعريف في 006)
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_bot_match()
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_queue_row matchmaking_queue%ROWTYPE;
  v_bot_id uuid;
  v_match_id uuid;
  v_questions jsonb;
  v_difficulty text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  -- لو فعلاً اتقابل بخصم حقيقي في نفس اللحظة تقريباً، رجّع مباراته
  -- بدل ما تلفّق بوت فوقها
  SELECT id INTO v_match_id FROM matches
    WHERE (player_1_id = v_user_id OR player_2_id = v_user_id) AND status = 'in_progress'
    LIMIT 1;
  IF v_match_id IS NOT NULL THEN
    RETURN v_match_id;
  END IF;

  SELECT * INTO v_queue_row FROM matchmaking_queue WHERE player_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    -- مش واقف في الطابور أصلاً (يمكن اتقابل ولسه الـ Realtime في
    -- طريقه، أو ألغى البحث) — سيب الكلاينت يستنى قناته
    RETURN NULL;
  END IF;

  -- هامش أمان 5 ثواني تحت الـ30 بتاعة الكلاينت (اختلاف ساعة المتصفح
  -- عن السيرفر ميرفضش طلب شرعي بالغلط)
  IF v_queue_row.joined_at > now() - interval '25 seconds' THEN
    RAISE EXCEPTION 'BOT_TOO_EARLY';
  END IF;

  SELECT id INTO v_bot_id FROM profiles WHERE is_bot = true ORDER BY random() LIMIT 1;
  IF v_bot_id IS NULL THEN
    RAISE EXCEPTION 'NO_BOTS_AVAILABLE';
  END IF;

  v_difficulty := (ARRAY['easy','medium','hard'])[floor(random() * 3 + 1)];
  v_questions := pick_random_match_questions();

  INSERT INTO matches (
    mode, player_1_id, player_2_id, question_ids, status, started_at,
    current_question_index, question_started_at, is_bot_match, bot_difficulty
  )
  VALUES (
    'random', v_user_id, v_bot_id, v_questions, 'in_progress', now(),
    0, now(), true, v_difficulty
  )
  RETURNING id INTO v_match_id;

  DELETE FROM matchmaking_queue WHERE player_id = v_user_id;

  RETURN v_match_id;
END;
$$;

-- نفس صلاحيات الهجرات 004/005/006
REVOKE EXECUTE ON FUNCTION public.accept_friendly_match(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.decline_friendly_match(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.find_or_create_match() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.request_bot_match() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_friendly_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_friendly_match(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_or_create_match() TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_bot_match() TO authenticated;
