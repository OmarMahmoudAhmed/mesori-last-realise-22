-- ============================================================
-- 022_report_error_codes.sql
-- ============================================================
-- المرحلة 5: report_user() كان بيرمي رسائل عربي جاهزة، والواجهة كانت
-- بتطابق نص "الحد اليومي" عشان تعرضه. هنا بنحوّل كل الأخطاء لأكواد
-- ثابتة (stable codes) والعميل هو اللي يترجمها حسب اللغة.
--
-- الأكواد:
--   AUTH_REQUIRED
--   REPORT_SELF
--   REPORT_INVALID_REASON
--   REPORT_TARGET_NOT_FOUND
--   REPORT_DAILY_LIMIT
--   REPORT_MESSAGE_NOT_FOUND
--
-- العميل بيفضل يفهم النصوص العربي القديمة مؤقتاً (rollout)، لكن أي
-- قاعدة بيانات عليها الهجرة دي هترجع الأكواد بس.
-- ============================================================

CREATE OR REPLACE FUNCTION public.report_user(
  p_reported_user_id uuid,
  p_reason           text,
  p_details          text   DEFAULT NULL,
  p_notification_id  bigint DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reporter   uuid := auth.uid();
  v_name       text;
  v_content    text;
  v_message_id bigint;
  v_details    text := nullif(trim(coalesce(p_details, '')), '');
BEGIN
  IF v_reporter IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF v_reporter = p_reported_user_id THEN
    RAISE EXCEPTION 'REPORT_SELF';
  END IF;
  IF p_reason IS NULL OR p_reason NOT IN ('spam','harassment','inappropriate','personal_info','other') THEN
    RAISE EXCEPTION 'REPORT_INVALID_REASON';
  END IF;
  IF v_details IS NOT NULL AND char_length(v_details) > 500 THEN
    v_details := left(v_details, 500);
  END IF;

  SELECT username INTO v_name
  FROM profiles
  WHERE id = p_reported_user_id AND is_bot = false;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPORT_TARGET_NOT_FOUND';
  END IF;

  -- حد يومي لمنع إغراق الجدول ببلاغات وهمية
  IF (SELECT count(*) FROM user_reports
      WHERE reporter_id = v_reporter AND created_at > now() - interval '1 day') >= 10 THEN
    RAISE EXCEPTION 'REPORT_DAILY_LIMIT';
  END IF;

  IF p_notification_id IS NOT NULL THEN
    SELECT body INTO v_content
    FROM notifications
    WHERE id = p_notification_id
      AND user_id = v_reporter
      AND type = 'message'
      AND related_id = p_reported_user_id::text;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'REPORT_MESSAGE_NOT_FOUND';
    END IF;

    SELECT id INTO v_message_id
    FROM messages
    WHERE sender_id = p_reported_user_id
      AND recipient_id = v_reporter
      AND content = v_content
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  INSERT INTO user_reports
    (reporter_id, reported_user_id, reported_username, message_id, reported_content, reason, details)
  VALUES
    (v_reporter, p_reported_user_id, v_name, v_message_id, left(v_content, 500), p_reason, v_details);
END;
$$;
GRANT EXECUTE ON FUNCTION public.report_user(uuid, text, text, bigint) TO authenticated;
