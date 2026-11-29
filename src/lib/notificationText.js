/*
 * إشعارات السيرفر (الهجرة 023) بتخزّن نص عربي قديم كـ fallback +
 * مفاتيح ترجمة منظّمة (title_key/title_params/body_key/body_params).
 * العميل يفضّل المفاتيح لو موجودة، ويرجع للنص القديم لو لسه صف قديم.
 */

export function notificationTitle(notification, t) {
  if (notification?.title_key) {
    return t(notification.title_key, notification.title_params || {});
  }
  return notification?.title || '';
}

export function notificationBody(notification, t) {
  if (notification?.body_key) {
    return t(notification.body_key, notification.body_params || {});
  }
  return notification?.body || '';
}

/* اسم اللاعب في إشعارات الرسائل/الدعوات — بدون أي بادئة عربية */
export function notificationSenderName(notification) {
  const key = notification?.title_key;
  if (key === 'notifications.newMessageFrom' || key === 'notifications.matchInviteFrom') {
    return notification.title_params?.name || '';
  }
  return String(notification?.title || '').replace('رسالة جديدة من ', '');
}
