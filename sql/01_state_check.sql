-- قراءة بس. شغّله قبل أي خطوة وقارن النتيجة بالمتوقع في INSTRUCTIONS.md
SELECT
  (SELECT string_agg(extname, ',' ORDER BY extname) FROM pg_extension
     WHERE extname IN ('pg_net','pg_cron','supabase_vault'))                       AS extensions_expected_all_3,
  (SELECT string_agg(tgname, ',' ORDER BY tgname) FROM pg_trigger
     WHERE NOT tgisinternal AND tgname IN ('notify_rank_overtaken_trigger',
       'queue_push_for_notification_trg','notify_rank_changes_trigger'))           AS triggers_expected_2_no_old,
  (SELECT count(*) FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname IN
     ('notify_rank_overtaken','queue_push_for_notification','dispatch_push',
      'push_hook_secret','build_push_payload','register_device_token',
      'unregister_device_token'))                                                  AS functions_expected_7,
  (SELECT to_regclass('public.push_outbox')::text)                                AS push_outbox_expected_table,
  (SELECT value FROM public.app_config WHERE key='push_max_per_user_hour')        AS push_cap_expected_10,
  (SELECT count(*) FROM vault.decrypted_secrets WHERE name='push_hook_secret')    AS vault_secret_expected_1,
  (SELECT count(*) FROM cron.job WHERE jobname='push-outbox-sweep')               AS sweep_job_expected_1,
  (SELECT pg_get_functiondef('public.send_message(uuid,text)'::regprocedure) LIKE '%>= 10%') AS msg_limit_10_expected_true,
  (SELECT pg_get_functiondef('public.build_push_payload(bigint)'::regprocedure) LIKE '%recipient_cap%') AS cap_live_expected_true,
  (SELECT count(*) FROM public.push_outbox)                                       AS outbox_rows_info,
  (SELECT count(*) FROM public.notifications WHERE type='rank_change')            AS rank_change_rows_info;
