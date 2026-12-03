-- ============================================================
-- 030_badge_push_and_message_limit.sql
-- ------------------------------------------------------------
-- ① حد الرسائل من 30 لـ 20 في الساعة.
-- ② push لرسائل: العنوان "رسالة جديدة" بس، من غير اسم المرسل.
-- ③ push لما تتكسب شارة (channel منفصل 'achievements').
-- ============================================================

CREATE OR REPLACE FUNCTION public.send_message(p_recipient_id uuid, p_content text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_sender_id   uuid := auth.uid();
  v_sender_name text;
  v_terms       timestamptz;
  v_suspended   timestamptz;
  v_dir         text;
  v_contact     text;
  v_recent      text;
BEGIN
  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً';
  END IF;
  IF v_sender_id = p_recipient_id THEN
    RAISE EXCEPTION 'مينفعش تبعت رسالة لنفسك';
  END IF;
  IF length(trim(coalesce(p_content, ''))) = 0 THEN
    RAISE EXCEPTION 'الرسالة فارغة';
  END IF;
  IF length(p_content) > 500 THEN
    RAISE EXCEPTION 'الرسالة طويلة';
  END IF;
  SELECT username, terms_accepted_at, messaging_suspended_until
    INTO v_sender_name, v_terms, v_suspended
  FROM profiles WHERE id = v_sender_id;
  IF v_terms IS NULL THEN
    RAISE EXCEPTION 'TERMS_NOT_ACCEPTED';
  END IF;
  IF v_suspended IS NOT NULL AND v_suspended > now() THEN
    RAISE EXCEPTION 'MESSAGING_SUSPENDED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_recipient_id AND is_bot = false) THEN
    RAISE EXCEPTION 'اللاعب غير موجود';
  END IF;
  v_dir := public._block_direction(v_sender_id, p_recipient_id);
  IF v_dir = 'me' THEN
    RAISE EXCEPTION 'MESSAGE_BLOCKED_BY_ME';
  ELSIF v_dir = 'them' THEN
    RAISE EXCEPTION 'MESSAGE_UNAVAILABLE';
  END IF;
  IF (SELECT count(*) FROM messages
      WHERE sender_id = v_sender_id AND created_at > now() - interval '1 hour') >= 20 THEN
    RAISE EXCEPTION 'RATE_LIMITED';
  END IF;
  IF (SELECT count(*) FROM messages
      WHERE sender_id = v_sender_id AND recipient_id = p_recipient_id
        AND created_at > now() - interval '1 hour') >= 10 THEN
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
  INSERT INTO notifications (user_id, type, title, body, related_id)
  VALUES (p_recipient_id, 'message', 'رسالة جديدة من ' || v_sender_name, trim(p_content), v_sender_id::text);
END;
$function$;

CREATE OR REPLACE FUNCTION public.build_push_payload(p_outbox_id bigint)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  o public.push_outbox%ROWTYPE;
  n public.notifications%ROWTYPE;
  v_match public.matches%ROWTYPE;
  v_sender uuid;
  v_title text;
  v_body text;
  v_channel text;
BEGIN
  SELECT * INTO o FROM public.push_outbox WHERE id = p_outbox_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'outbox_missing');
  END IF;

  SELECT * INTO n FROM public.notifications WHERE id = o.notification_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'notification_missing');
  END IF;

  IF n.type = 'rank_change' THEN
    v_title := n.title;
    v_body := n.body;
    v_channel := 'rank-updates';

  ELSIF n.type = 'message' THEN
    v_sender := n.related_id::uuid;
    IF public._block_direction(v_sender, n.user_id) IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'blocked');
    END IF;
    v_title := 'رسالة جديدة';
    v_body := 'افتح التطبيق عشان تقرا الرسالة';
    v_channel := 'social';

  ELSIF n.type = 'match_invite' THEN
    SELECT * INTO v_match FROM public.matches WHERE id = n.related_id::uuid;
    IF NOT FOUND OR v_match.status <> 'pending' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'stale');
    END IF;
    IF public._block_direction(v_match.player_1_id, n.user_id) IS NOT NULL THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'blocked');
    END IF;
    v_title := n.title;
    v_body := 'اضغط للقبول والبدء فوراً';
    v_channel := 'social';

  ELSIF n.type = 'badge' THEN
    v_title := n.title;
    v_body := n.body;
    v_channel := 'achievements';

  ELSE
    RETURN jsonb_build_object('ok', false, 'reason', 'unsupported_type');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'title', v_title,
    'body', v_body,
    'channel', v_channel,
    'data', jsonb_build_object(
      'type', n.type,
      'related_id', coalesce(n.related_id, ''),
      'notification_id', n.id::text
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.build_push_payload(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.build_push_payload(bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.queue_push_for_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id bigint;
BEGIN
  IF NEW.type NOT IN ('rank_change', 'message', 'match_invite', 'badge') THEN
    RETURN NEW;
  END IF;

  BEGIN
    INSERT INTO public.push_outbox (notification_id, user_id)
    VALUES (NEW.id, NEW.user_id)
    ON CONFLICT (notification_id) DO NOTHING
    RETURNING id INTO v_id;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'push_outbox insert failed: %', SQLERRM;
    RETURN NEW;
  END;

  IF v_id IS NOT NULL THEN
    BEGIN
      PERFORM public.dispatch_push(v_id);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'push dispatch failed (sweep will retry): %', SQLERRM;
    END;
  END IF;

  RETURN NEW;
END;
$$;
