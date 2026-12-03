-- ============================================================
-- 029_message_and_invite_push.sql
-- ------------------------------------------------------------
-- push للرسائل ودعوات المباريات.
-- ============================================================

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
    v_title := n.title;
    v_body := 'عندك رسالة جديدة، افتح التطبيق عشان تقراها';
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
  IF NEW.type NOT IN ('rank_change', 'message', 'match_invite') THEN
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
