-- ============================================================
-- 023_notification_i18n_keys.sql
-- ============================================================
-- المرحلة 5: إشعارات الرسائل ودعوات المباريات كانت بتتخزّن كنص عربي
-- جاهز ("رسالة جديدة من X" / "دعوة مباراة من X")، والعميل كان بيقصّ
-- البادئة العربي عشان يعرف اسم اللاعب. هنا بنضيف أعمدة مفاتيح ترجمة
-- منظّمة، ونفضّل النص العربي القديم كـ fallback للنسخ القديمة.
--
-- كمان بنحوّل أخطاء send_message / invite_friendly_match لأكواد ثابتة:
--   AUTH_REQUIRED | TERMS_NOT_ACCEPTED | MESSAGE_SELF | MESSAGE_EMPTY
--   MESSAGE_TOO_LONG | USER_NOT_FOUND | MESSAGE_BLOCKED_BY_ME
--   MESSAGE_UNAVAILABLE | RATE_LIMITED | CONTACT_INFO_* | INVITE_SELF
-- ============================================================

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS title_key text,
  ADD COLUMN IF NOT EXISTS title_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS body_key text,
  ADD COLUMN IF NOT EXISTS body_params jsonb NOT NULL DEFAULT '{}'::jsonb;

-- تعبئة الصفوف القديمة: نحتفظ بـ title/body العربي، ونضيف المفتاح
-- والبارامترات اللي العميل يفضّلها لما اللغة تكون الإنجليزية.
UPDATE public.notifications
SET title_key = 'notifications.newMessageFrom',
    title_params = jsonb_build_object('name', replace(title, 'رسالة جديدة من ', ''))
WHERE type = 'message'
  AND title LIKE 'رسالة جديدة من %'
  AND title_key IS NULL;

UPDATE public.notifications
SET title_key = 'notifications.matchInviteFrom',
    title_params = jsonb_build_object('name', replace(title, 'دعوة مباراة من ', '')),
    body_key = 'notifications.matchInviteBody'
WHERE type = 'match_invite'
  AND title LIKE 'دعوة مباراة من %'
  AND title_key IS NULL;

-- ------------------------------------------------------------
-- send_message: أكواد ثابتة + مفاتيح ترجمة للإشعار
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.send_message(p_recipient_id uuid, p_content text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender_id   uuid := auth.uid();
  v_sender_name text;
  v_terms       timestamptz;
  v_dir         text;
  v_contact     text;
  v_recent      text;
BEGIN
  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF v_sender_id = p_recipient_id THEN
    RAISE EXCEPTION 'MESSAGE_SELF';
  END IF;
  IF length(trim(coalesce(p_content, ''))) = 0 THEN
    RAISE EXCEPTION 'MESSAGE_EMPTY';
  END IF;
  IF length(p_content) > 500 THEN
    RAISE EXCEPTION 'MESSAGE_TOO_LONG';
  END IF;

  SELECT username, terms_accepted_at INTO v_sender_name, v_terms
  FROM profiles WHERE id = v_sender_id;
  IF v_terms IS NULL THEN
    RAISE EXCEPTION 'TERMS_NOT_ACCEPTED';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_recipient_id AND is_bot = false) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  v_dir := public._block_direction(v_sender_id, p_recipient_id);
  IF v_dir = 'me' THEN
    RAISE EXCEPTION 'MESSAGE_BLOCKED_BY_ME';
  ELSIF v_dir = 'them' THEN
    RAISE EXCEPTION 'MESSAGE_UNAVAILABLE';
  END IF;

  IF (SELECT count(*) FROM messages
      WHERE sender_id = v_sender_id AND created_at > now() - interval '1 hour') >= 30 THEN
    RAISE EXCEPTION 'RATE_LIMITED';
  END IF;

  v_contact := public.detect_contact_info(p_content);
  IF v_contact IS NOT NULL THEN
    RAISE EXCEPTION 'CONTACT_INFO_%', upper(v_contact);
  END IF;

  IF public._contact_digit_count(p_content) >= 3 THEN
    SELECT string_agg(content, ' ') INTO v_recent
    FROM (
      SELECT content
      FROM messages
      WHERE sender_id = v_sender_id
        AND recipient_id = p_recipient_id
        AND created_at > now() - interval '15 minutes'
      ORDER BY created_at DESC
      LIMIT 5
    ) r;
    IF v_recent IS NOT NULL
       AND public._contact_digit_count(v_recent || ' ' || p_content) >= 11 THEN
      RAISE EXCEPTION 'CONTACT_INFO_PHONE';
    END IF;
  END IF;

  INSERT INTO messages (sender_id, recipient_id, content)
  VALUES (v_sender_id, p_recipient_id, trim(p_content));

  -- title/body القديمة لسه مكتوبة بالعربي عشان العملاء القدامى،
  -- والعميل الجديد يقرأ title_key/title_params حسب لغته.
  INSERT INTO notifications (user_id, type, title, body, related_id, title_key, title_params)
  VALUES (p_recipient_id, 'message', 'رسالة جديدة من ' || v_sender_name, trim(p_content),
          v_sender_id::text, 'notifications.newMessageFrom',
          jsonb_build_object('name', v_sender_name));
END;
$$;
GRANT EXECUTE ON FUNCTION public.send_message(uuid, text) TO authenticated;

-- ------------------------------------------------------------
-- invite_friendly_match: أكواد ثابتة + مفاتيح ترجمة للإشعار
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.invite_friendly_match(p_opponent_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id  uuid := auth.uid();
  v_match_id uuid;
  v_questions jsonb;
  v_inviter_name text;
  v_dir text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF v_user_id = p_opponent_id THEN
    RAISE EXCEPTION 'INVITE_SELF';
  END IF;

  v_dir := public._block_direction(v_user_id, p_opponent_id);
  IF v_dir = 'me' THEN
    RAISE EXCEPTION 'MESSAGE_BLOCKED_BY_ME';
  ELSIF v_dir = 'them' THEN
    RAISE EXCEPTION 'MESSAGE_UNAVAILABLE';
  END IF;

  -- فيه دعوة/مباراة معلّقة بالفعل بين نفس الاثنين؟ رجّعها بدل تكرار
  SELECT id INTO v_match_id FROM matches
    WHERE mode = 'friendly' AND status IN ('pending', 'in_progress')
      AND ((player_1_id = v_user_id AND player_2_id = p_opponent_id)
        OR (player_1_id = p_opponent_id AND player_2_id = v_user_id))
    LIMIT 1;
  IF v_match_id IS NOT NULL THEN
    RETURN v_match_id;
  END IF;

  v_questions := pick_random_match_questions();
  INSERT INTO matches (mode, player_1_id, player_2_id, question_ids, status)
  VALUES ('friendly', v_user_id, p_opponent_id, v_questions, 'pending')
  RETURNING id INTO v_match_id;

  SELECT username INTO v_inviter_name FROM profiles WHERE id = v_user_id;
  INSERT INTO notifications (user_id, type, title, body, related_id, title_key, title_params, body_key)
  VALUES (p_opponent_id, 'match_invite', 'دعوة مباراة من ' || v_inviter_name,
          'اضغط للقبول والبدء فوراً', v_match_id::text,
          'notifications.matchInviteFrom', jsonb_build_object('name', v_inviter_name),
          'notifications.matchInviteBody');

  RETURN v_match_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.invite_friendly_match(uuid) TO authenticated;
