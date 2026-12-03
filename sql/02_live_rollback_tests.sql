-- ============================================================
-- اختبارات تكامل على الداتابيز. كل اختبار بيعمل RAISE EXCEPTION عمداً
-- عشان كل التغييرات تترجع (rollback). النجاح = السطر "TEST…" فيه القيم المتوقعة.
-- شغّل كل DO block لوحده (مش كلهم مع بعض).
-- ملاحظة: الاختبار الأول بيحتاج الليدربورد فيه 20 لاعب على الأقل.
-- ============================================================

-- ─── T1: ترتيب + إشعار "حد تخطاك" (المتوقع: match=t، expected_n = got_n، outbox = got_n، notifs_on_drop=0)
DO $test$
DECLARE
  v_x_id uuid; v_x_pts int; v_target int; v_x_rank int;
  v_exp uuid[]; v_got uuid[]; v_outbox int; v_c0 int; v_c1 int; v_match boolean;
BEGIN
  CREATE TEMP TABLE b ON COMMIT DROP AS
    SELECT id, total_points, username, rank() OVER (ORDER BY total_points DESC, username) AS r
    FROM public.leaderboard_stats;
  SELECT id, total_points INTO v_x_id, v_x_pts FROM public.leaderboard_stats
    ORDER BY total_points DESC, username OFFSET 19 LIMIT 1;
  SELECT total_points INTO v_target FROM public.leaderboard_stats
    ORDER BY total_points DESC, username OFFSET 14 LIMIT 1;
  SELECT r INTO v_x_rank FROM b WHERE id = v_x_id;
  UPDATE public.profiles SET total_points = v_target + 1 WHERE id = v_x_id;
  CREATE TEMP TABLE a ON COMMIT DROP AS
    SELECT id, rank() OVER (ORDER BY total_points DESC, username) AS r FROM public.leaderboard_stats;
  SELECT array_agg(b.id ORDER BY b.id) INTO v_exp FROM b JOIN a USING (id)
    WHERE b.id <> v_x_id AND a.r > b.r AND b.r <= 50;
  SELECT array_agg(user_id ORDER BY user_id) INTO v_got FROM public.notifications
    WHERE type = 'rank_change' AND created_at = now();
  SELECT count(*) INTO v_outbox FROM public.push_outbox WHERE created_at = now();
  v_match := (v_exp IS NOT DISTINCT FROM v_got);
  SELECT count(*) INTO v_c0 FROM public.notifications WHERE type = 'rank_change';
  UPDATE public.profiles SET total_points = v_x_pts WHERE id = v_x_id;
  SELECT count(*) INTO v_c1 FROM public.notifications WHERE type = 'rank_change';
  RAISE EXCEPTION 'TEST1 | x_rank_before=% | passed_n=% got_n=% match=% | outbox_rows=% | notifs_on_drop=%',
    v_x_rank, coalesce(array_length(v_exp,1),0), coalesce(array_length(v_got,1),0),
    v_match, v_outbox, (v_c1 - v_c0);
END $test$;

-- ─── T2: رسائل + حظر + دعوة مباراة (المتوقع: outbox=true، content_leaks=false، blocked، stale بعد الرفض)
DO $t$
DECLARE
  a uuid; b uuid; n_id bigint; o_id bigint; p jsonb; m_id uuid; r text := ''; n_badge int;
BEGIN
  SELECT id INTO a FROM public.profiles WHERE is_bot = false AND onboarding_completed ORDER BY id LIMIT 1;
  SELECT id INTO b FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id <> a ORDER BY id LIMIT 1;

  INSERT INTO public.notifications (user_id, type, title, body, related_id)
  VALUES (b, 'message', 'رسالة جديدة من test', 'SECRET_CONTENT_XYZ', a::text) RETURNING id INTO n_id;
  SELECT id INTO o_id FROM public.push_outbox WHERE notification_id = n_id;
  p := public.build_push_payload(o_id);
  r := r || 'msg_outbox_created=' || (o_id IS NOT NULL)::text
         || ' msg_ok=' || (p->>'ok')
         || ' content_leaks=' || (position('SECRET_CONTENT_XYZ' in p::text) > 0)::text
         || ' channel=' || coalesce(p->>'channel','-') || ' | ';

  INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES (b, a);
  p := public.build_push_payload(o_id);
  r := r || 'blocked_reason=' || coalesce(p->>'reason','-') || ' | ';
  DELETE FROM public.user_blocks WHERE blocker_id = b AND blocked_id = a;

  INSERT INTO public.matches (mode, player_1_id, player_2_id, question_ids, status)
  VALUES ('friendly', a, b, '[]'::jsonb, 'pending') RETURNING id INTO m_id;
  INSERT INTO public.notifications (user_id, type, title, body, related_id)
  VALUES (b, 'match_invite', 'دعوة مباراة من test', 'اضغط للقبول والبدء فوراً', m_id::text) RETURNING id INTO n_id;
  SELECT id INTO o_id FROM public.push_outbox WHERE notification_id = n_id;
  p := public.build_push_payload(o_id);
  r := r || 'invite_pending_ok=' || (p->>'ok') || ' channel=' || coalesce(p->>'channel','-') || ' | ';
  UPDATE public.matches SET status = 'declined' WHERE id = m_id;
  p := public.build_push_payload(o_id);
  r := r || 'invite_declined_reason=' || coalesce(p->>'reason','-') || ' | ';

  INSERT INTO public.notifications (user_id, type, title, body) VALUES (b, 'badge', 'x', 'y') RETURNING id INTO n_id;
  SELECT count(*) INTO n_badge FROM public.push_outbox WHERE notification_id = n_id;
  r := r || 'badge_outbox_rows=' || n_badge;

  RAISE EXCEPTION 'TEST2 | %', r;
END $t$;

-- ─── T3: رسالة بدون اسم المرسل + شارة + حد الرسائل 10 (المتوقع: msg10=ok، msg11=RATE_LIMITED، leaks=false)
DO $t$
DECLARE
  a uuid; b uuid; c uuid; d uuid; uname text; r text := ''; n_id bigint; o_id bigint; p jsonb;
BEGIN
  SELECT id, username INTO a, uname FROM public.profiles
    WHERE is_bot = false AND onboarding_completed AND terms_accepted_at IS NOT NULL
      AND messaging_suspended_until IS NULL ORDER BY id LIMIT 1;
  SELECT id INTO b FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id <> a ORDER BY id LIMIT 1;
  SELECT id INTO c FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id NOT IN (a, b) ORDER BY id LIMIT 1;
  SELECT id INTO d FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id NOT IN (a, b, c) ORDER BY id LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', a::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  INSERT INTO public.messages (sender_id, recipient_id, content)
  SELECT a, CASE WHEN g % 2 = 0 THEN c ELSE d END, 'old' FROM generate_series(1, 9) g;
  PERFORM public.send_message(b, 'hello-secret-text');
  r := r || 'msg10=ok | ';
  BEGIN
    PERFORM public.send_message(b, 'hello2');
    r := r || 'msg11=UNEXPECTED_OK | ';
  EXCEPTION WHEN OTHERS THEN
    r := r || 'msg11=' || SQLERRM || ' | ';
  END;

  SELECT id INTO n_id FROM public.notifications WHERE user_id = b AND type = 'message' ORDER BY id DESC LIMIT 1;
  SELECT id INTO o_id FROM public.push_outbox WHERE notification_id = n_id;
  p := public.build_push_payload(o_id);
  r := r || 'msg_title=' || (p->>'title')
         || ' | title_has_sender=' || (position(uname in (p->>'title')) > 0)::text
         || ' | leaks_content=' || (position('hello-secret-text' in p::text) > 0)::text
         || ' | channel=' || (p->>'channel') || ' | ';

  INSERT INTO public.notifications (user_id, type, title, body)
  VALUES (b, 'badge', 'شارة جديدة! 🏅', 'عاشق الاختبارات') RETURNING id INTO n_id;
  SELECT id INTO o_id FROM public.push_outbox WHERE notification_id = n_id;
  p := public.build_push_payload(o_id);
  r := r || 'badge_ok=' || (p->>'ok') || ' badge_channel=' || (p->>'channel');

  RAISE EXCEPTION 'TEST3 | %', r;
END $t$;

-- ─── T4: حد الـ push على الشخص (المتوقع: cap_10th=true، cap_11th=recipient_cap، other_player=true، cap_setting=10)
DO $t$
DECLARE
  a uuid; b uuid; c uuid; d uuid; s uuid; r text := ''; ids bigint[]; nid bigint; oid bigint; p jsonb; i int;
BEGIN
  SELECT id INTO a FROM public.profiles WHERE is_bot = false AND onboarding_completed AND terms_accepted_at IS NOT NULL AND messaging_suspended_until IS NULL ORDER BY id LIMIT 1;
  SELECT id INTO b FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id <> a ORDER BY id LIMIT 1;
  SELECT id INTO c FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id NOT IN (a, b) ORDER BY id LIMIT 1;
  SELECT id INTO d FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id NOT IN (a, b, c) ORDER BY id LIMIT 1;
  SELECT id INTO s FROM public.profiles WHERE is_bot = false AND onboarding_completed AND id NOT IN (a, b, c, d) ORDER BY id LIMIT 1;
  PERFORM set_config('request.jwt.claim.sub', a::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);

  FOR i IN 1..10 LOOP
    INSERT INTO public.notifications (user_id, type, title, body) VALUES (d, 'badge', 'شارة جديدة! 🏅', 'test ' || i) RETURNING id INTO nid;
    ids := array_append(ids, (SELECT id FROM public.push_outbox WHERE notification_id = nid));
  END LOOP;
  UPDATE public.push_outbox SET status = 'sent', sent_at = now() WHERE id = ANY(ids[1:9]);
  p := public.build_push_payload(ids[10]);
  r := r || 'cap_10th=' || (p->>'ok') || '/' || coalesce(p->>'reason', '-') || ' | ';
  UPDATE public.push_outbox SET status = 'sent', sent_at = now() WHERE id = ids[10];

  INSERT INTO public.notifications (user_id, type, title, body) VALUES (d, 'badge', 'شارة جديدة! 🏅', 'eleventh') RETURNING id INTO nid;
  oid := (SELECT id FROM public.push_outbox WHERE notification_id = nid);
  p := public.build_push_payload(oid);
  r := r || 'cap_11th=' || (p->>'ok') || '/' || coalesce(p->>'reason', '-') || ' | ';

  INSERT INTO public.notifications (user_id, type, title, body) VALUES (s, 'badge', 'شارة جديدة! 🏅', 'other') RETURNING id INTO nid;
  oid := (SELECT id FROM public.push_outbox WHERE notification_id = nid);
  p := public.build_push_payload(oid);
  r := r || 'other_player=' || (p->>'ok') || ' | ';
  r := r || 'cap_setting=' || (SELECT value FROM public.app_config WHERE key = 'push_max_per_user_hour');

  RAISE EXCEPTION 'TEST4 | %', r;
END $t$;
