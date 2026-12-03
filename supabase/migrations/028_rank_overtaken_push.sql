-- ============================================================
-- 028_rank_overtaken_push.sql
-- ------------------------------------------------------------
-- إشعار "حد تخطاك في الترتيب" (in-app + push).
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_net;   -- إرسال HTTP من الداتابيز
CREATE INDEX IF NOT EXISTS leaderboard_stats_order_idx
  ON public.leaderboard_stats (total_points DESC, username ASC);

-- ① الحساب الدقيق: مين اتخطّى بالصعود ده
CREATE OR REPLACE FUNCTION public.notify_rank_overtaken()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  y RECORD;
  v_old integer := OLD.total_points;
  v_new integer := NEW.total_points;
BEGIN
  IF v_new <= v_old THEN
    RETURN NEW;
  END IF;

  FOR y IN
    SELECT s.id,
           (SELECT count(*) FROM public.leaderboard_stats z
             WHERE z.total_points > s.total_points
                OR (z.total_points = s.total_points AND z.username < s.username)) + 1
             AS new_rank
    FROM public.leaderboard_stats s
    WHERE s.id <> NEW.id
      AND (s.total_points > v_old
           OR (s.total_points = v_old AND s.username < NEW.username))
      AND (v_new > s.total_points
           OR (v_new = s.total_points AND NEW.username < s.username))
  LOOP
    IF y.new_rank - 1 <= 50 THEN
      INSERT INTO public.notifications (user_id, type, title, body)
      VALUES (
        y.id,
        'rank_change',
        'حد تخطاك في الترتيب! 🏆',
        format('نزلت من المركز %s للمركز %s. ارجع العب وخد مكانك تاني!',
               y.new_rank - 1, y.new_rank)
      );
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notify_rank_changes_trigger ON public.leaderboard_stats;
DROP FUNCTION IF EXISTS public.notify_rank_changes();

DROP TRIGGER IF EXISTS notify_rank_overtaken_trigger ON public.leaderboard_stats;
CREATE TRIGGER notify_rank_overtaken_trigger
  AFTER UPDATE OF total_points ON public.leaderboard_stats
  FOR EACH ROW
  WHEN (NEW.total_points > OLD.total_points)
  EXECUTE FUNCTION public.notify_rank_overtaken();

REVOKE ALL ON FUNCTION public.notify_rank_overtaken() FROM PUBLIC, anon, authenticated;

-- ② طابور الـ push (service_role بس — مفيش policies)
CREATE TABLE IF NOT EXISTS public.push_outbox (
  id              bigserial PRIMARY KEY,
  notification_id bigint NOT NULL UNIQUE
                  REFERENCES public.notifications(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status          text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'sent', 'failed', 'skipped')),
  attempts        integer NOT NULL DEFAULT 0,
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  sent_at         timestamptz
);
CREATE INDEX IF NOT EXISTS push_outbox_pending_idx
  ON public.push_outbox (created_at) WHERE status = 'pending';
ALTER TABLE public.push_outbox ENABLE ROW LEVEL SECURITY;

-- ③ السر المشترك بين الـ trigger والـ Edge Function
CREATE OR REPLACE FUNCTION public.push_hook_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT decrypted_secret FROM vault.decrypted_secrets
  WHERE name = 'push_hook_secret' LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.push_hook_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.push_hook_secret() TO service_role;

-- ④ إرسال للـ Edge Function (p_outbox_id = NULL يعني sweep)
CREATE OR REPLACE FUNCTION public.dispatch_push(p_outbox_id bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM net.http_post(
    url     := 'https://nblmltwjkqlcixguiioq.supabase.co/functions/v1/send-push',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-push-secret', public.push_hook_secret()),
    body    := CASE WHEN p_outbox_id IS NULL
                    THEN '{"sweep": true}'::jsonb
                    ELSE jsonb_build_object('outbox_id', p_outbox_id) END,
    timeout_milliseconds := 5000
  );
END;
$$;
REVOKE ALL ON FUNCTION public.dispatch_push(bigint) FROM PUBLIC, anon, authenticated;

-- ⑤ كل إشعار rank_change → صف في الطابور + إرسال فوري
CREATE OR REPLACE FUNCTION public.queue_push_for_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id bigint;
BEGIN
  IF NEW.type <> 'rank_change' THEN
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

DROP TRIGGER IF EXISTS queue_push_for_notification_trg ON public.notifications;
CREATE TRIGGER queue_push_for_notification_trg
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.queue_push_for_notification();
REVOKE ALL ON FUNCTION public.queue_push_for_notification() FROM PUBLIC, anon, authenticated;

-- ⑥ تسجيل / إلغاء توكن الجهاز
CREATE OR REPLACE FUNCTION public.register_device_token(p_token text, p_platform text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF p_platform NOT IN ('android', 'ios') THEN
    RAISE EXCEPTION 'invalid platform';
  END IF;
  INSERT INTO public.device_tokens (token, user_id, platform, updated_at)
  VALUES (p_token, auth.uid(), p_platform, now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        platform = EXCLUDED.platform,
        updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.register_device_token(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_device_token(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.unregister_device_token(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  DELETE FROM public.device_tokens
  WHERE token = p_token AND user_id = auth.uid();
END;
$$;
REVOKE ALL ON FUNCTION public.unregister_device_token(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unregister_device_token(text) TO authenticated;

-- ⑦ sweep كل 5 دقايق
SELECT cron.schedule(
  'push-outbox-sweep',
  '*/5 * * * *',
  $$ SELECT public.dispatch_push(NULL); $$
);
