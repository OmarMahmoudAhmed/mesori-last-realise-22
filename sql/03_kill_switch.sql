-- ⚠️ إيقاف الـ push فوراً من غير ما تلمس الكود (الإشعارات اللي جوه التطبيق بتفضل شغالة):
-- 1) الحد لكل شخص = 0 → مفيش push يتبعت
UPDATE public.app_config SET value = '0' WHERE key = 'push_max_per_user_hour';

-- إعادة التشغيل: UPDATE public.app_config SET value = '10' WHERE key = 'push_max_per_user_hour';

-- 2) (اختياري) إيقاف الـ trigger نفسه:
-- ALTER TABLE public.notifications DISABLE TRIGGER queue_push_for_notification_trg;
-- إعادة: ALTER TABLE public.notifications ENABLE TRIGGER queue_push_for_notification_trg;

-- 3) (اختياري) إيقاف الـ sweep:
-- SELECT cron.unschedule('push-outbox-sweep');
