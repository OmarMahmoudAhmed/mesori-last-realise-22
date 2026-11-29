-- ============================================================
-- 024_account_errors_stable_codes.sql
-- ============================================================
-- المرحلة 5 (متابعة): تحويل أكواد أخطاء الحساب/الحظر/الشروط/البحث
-- من نصوص عربية إلى أكواد ثابتة، بنفس منطق الدوال بالظبط.
--   AUTH_REQUIRED | BLOCK_SELF | USER_NOT_FOUND
-- AUTH_REQUIRED وUSER_NOT_FOUND معروفين أصلاً في serverErrors.js؛
-- BLOCK_SELF مضاف في نفس الباتش.
-- لا تعديل على الهجرات القديمة — CREATE OR REPLACE بس.
-- ============================================================

-- ------------------------------------------------------------
-- accept_terms
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.accept_terms(p_version text DEFAULT '2026-10-03')
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  UPDATE profiles
  SET terms_accepted_at = now(),
      terms_version = left(coalesce(nullif(trim(p_version), ''), '2026-10-03'), 32)
  WHERE id = auth.uid();
END;
$$;

-- ------------------------------------------------------------
-- block_user
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.block_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF v_me = p_user_id THEN
    RAISE EXCEPTION 'BLOCK_SELF';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user_id AND is_bot = false) THEN
    RAISE EXCEPTION 'USER_NOT_FOUND';
  END IF;

  INSERT INTO user_blocks (blocker_id, blocked_id)
  VALUES (v_me, p_user_id)
  ON CONFLICT DO NOTHING;

  -- شيل رسائل ودعوات اللاعب المحظور من إشعاراتي
  DELETE FROM notifications
  WHERE user_id = v_me
    AND related_id = p_user_id::text
    AND type IN ('message', 'match_invite');

  -- دعوات التحدي المعلّقة بينا (في الاتجاهين) تتلغي
  UPDATE matches SET status = 'declined'
  WHERE mode = 'friendly' AND status = 'pending'
    AND ((player_1_id = v_me AND player_2_id = p_user_id)
      OR (player_1_id = p_user_id AND player_2_id = v_me));
END;
$$;

-- ------------------------------------------------------------
-- unblock_user
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unblock_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  DELETE FROM user_blocks WHERE blocker_id = auth.uid() AND blocked_id = p_user_id;
END;
$$;

-- ------------------------------------------------------------
-- list_blocked_users
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_blocked_users()
RETURNS TABLE(id uuid, username text, avatar text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  RETURN QUERY
  SELECT p.id, p.username, p.character AS avatar
  FROM user_blocks b
  JOIN profiles p ON p.id = b.blocked_id
  WHERE b.blocker_id = auth.uid()
  ORDER BY b.created_at DESC;
END;
$$;

-- ------------------------------------------------------------
-- search_users_by_username
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_users_by_username(p_query text)
RETURNS TABLE(id uuid, username text, avatar text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;
  IF length(trim(coalesce(p_query, ''))) < 2 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT p.id, p.username, p.character AS avatar
  FROM profiles p
  WHERE p.onboarding_completed = true
    AND p.id <> auth.uid()
    AND p.username ILIKE '%' || trim(p_query) || '%'
    AND NOT EXISTS (
      SELECT 1 FROM user_blocks b
      WHERE (b.blocker_id = auth.uid() AND b.blocked_id = p.id)
         OR (b.blocker_id = p.id AND b.blocked_id = auth.uid())
    )
  ORDER BY p.username
  LIMIT 10;
END;
$$;

-- نفس صلاحيات الهجرة 016
REVOKE EXECUTE ON FUNCTION public.accept_terms(text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.block_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.unblock_user(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.list_blocked_users() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.search_users_by_username(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.accept_terms(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.block_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unblock_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_blocked_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_users_by_username(text) TO authenticated;
