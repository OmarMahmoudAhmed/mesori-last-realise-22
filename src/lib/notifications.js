/*
 * =====================================================
 * notifications.js - إشعارات محلية عبر Capacitor
 * =====================================================
 * تمهيد لإشعارات "حد تخطاك / تخطيت حد في الترتيب" على أندرويد.
 *
 * ⚠️ حدود مهمة: الدالتين هنا بيتصلوا بيهم لما LeaderboardPage
 * تكتشف تغيّر فعلي (سواء لحظة فتح الصفحة، أو لحظياً عبر اشتراك
 * Realtime وانت واقف فيها — راجع LeaderboardPage.jsx). ده تمهيد
 * حقيقي شغّال، لكنه لسه محتاج التطبيق يكون مفتوح (على أي صفحة،
 * مش شرط الليدربورد بالظبط لو حبينا نوسّع الاشتراك لاحقاً) عشان
 * يستقبل حدث الـ Realtime أصلاً. إشعار push حقيقي والتطبيق مقفول
 * تماماً من كذا ساعة محتاج مشروع منفصل: Firebase Cloud Messaging +
 * دالة سيرفر (Supabase Edge Function) بتستمع لتغييرات
 * leaderboard_stats على مستوى قاعدة البيانات نفسها (مش من جهاز
 * المستخدم) وترسل push عبر FCM. الطبقة الحالية (اكتشاف + استدعاء
 * واحد واضح) هتفضل هي نفسها لما تضاف الطبقة دي — بس هيتغيّر جواها
 * LocalNotifications.schedule لإرسال فعلي من السيرفر بدل المحلي.
 */

import i18next from 'i18next';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';

let permissionChecked = false;

async function ensurePermission() {
  if (!Capacitor.isNativePlatform()) return false; // على المتصفح العادي مفيش إشعارات نظام حقيقية
  if (permissionChecked) return true;

  try {
    const { display } = await LocalNotifications.checkPermissions();
    if (display !== 'granted') {
      // لا تطلب الإذن تلقائياً بدون ضغطة زر من المستخدم — امنع ظهور نافذة الأذونات المزعجة عند فتح الليدربورد
      return false;
    }
    permissionChecked = true;
    return true;
  } catch (err) {
    console.error('❌ فشل التحقق من إذن الإشعارات:', err);
    return false;
  }
}

/* حد تخطاك في الترتيب (رقم ترتيبك زاد) */
export async function notifyRankOvertaken({ newRank, previousRank }) {
  const granted = await ensurePermission();
  if (!granted) return;

  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: Date.now() % 1000000,
        title: i18next.t('notifications.rankOvertakenTitle'),
        body: i18next.t('notifications.rankOvertakenBody', { previousRank, newRank }),
        largeIcon: 'ic_notif_large',
        schedule: { at: new Date(Date.now() + 500) },
      }],
    });
  } catch (err) {
    console.error('❌ فشل إطلاق إشعار تخطي الترتيب:', err);
  }
}

/* تخطيت حد في الترتيب (رقم ترتيبك قلّ) */
export async function notifyRankImproved({ newRank, previousRank }) {
  const granted = await ensurePermission();
  if (!granted) return;

  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: Date.now() % 1000000,
        title: i18next.t('notifications.rankImprovedTitle'),
        body: i18next.t('notifications.rankImprovedBody', { previousRank, newRank }),
        largeIcon: 'ic_notif_large',
        schedule: { at: new Date(Date.now() + 500) },
      }],
    });
  } catch (err) {
    console.error('❌ فشل إطلاق إشعار تحسّن الترتيب:', err);
  }
}

/*
 * تذكير عدم النشاط (48 ساعة)
 * ─────────────────────────────
 * id ثابت (مش Date.now() زي الإشعارات فوق) عشان نقدر نلغيه بالظبط
 * لما المستخدم يرجع للتطبيق قبل ما الـ48 ساعة تخلص.
 * scheduleInactivityReminder بتتنادى لما التطبيق يروح الخلفية،
 * cancelInactivityReminder بتتنادى لما يرجع للمقدمة (شوف App.jsx).
 */
const INACTIVITY_REMINDER_ID = 999000;
const INACTIVITY_DELAY_MS = 48 * 60 * 60 * 1000; // 48 ساعة

export async function scheduleInactivityReminder() {
  const granted = await ensurePermission();
  if (!granted) return;

  try {
    // نلغي أي جدولة قديمة الأول عشان ما يتكررش الإشعار لو اتنادت
    // الدالة أكتر من مرة (مثلاً المستخدم فتح وقفل بسرعة كذا مرة)
    await LocalNotifications.cancel({ notifications: [{ id: INACTIVITY_REMINDER_ID }] });

    await LocalNotifications.schedule({
      notifications: [{
        id: INACTIVITY_REMINDER_ID,
        title: i18next.t('notifications.inactivityTitle'),
        body: i18next.t('notifications.inactivityBody'),
        largeIcon: 'ic_notif_large',
        schedule: { at: new Date(Date.now() + INACTIVITY_DELAY_MS) },
      }],
    });
  } catch (err) {
    console.error('❌ فشل جدولة تذكير عدم النشاط:', err);
  }
}

export async function cancelInactivityReminder() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: INACTIVITY_REMINDER_ID }] });
  } catch (err) {
    // مفيش إشعار مجدول أصلاً — تجاهل، مش خطأ فعلي
  }
}
