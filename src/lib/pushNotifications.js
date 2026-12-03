/*
 * =====================================================
 * pushNotifications.js - إشعارات push
 * =====================================================
 * الإشعار بيتولّد على السيرفر وبيتبعت عبر FCM (Edge Function send-push).
 * الملف ده مسؤول عن:
 *   1) طلب الإذن وتسجيل توكن الجهاز في Supabase
 *   2) إلغاء التوكن عند تسجيل الخروج
 *   3) عرض الإشعار لو التطبيق مفتوح (FCM مابيعرضهوش وهو foreground)
 *   4) التوجيه للصفحة المناسبة عند الضغط على الإشعار
 *
 * كل الدوال no-op على المتصفح العادي (الـ push للموبايل بس).
 */

import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { LocalNotifications } from '@capacitor/local-notifications';
import { supabase } from './supabaseClient';

const RANK_CHANNEL = 'rank-updates';
const SOCIAL_CHANNEL = 'social';
const ACHIEVEMENTS_CHANNEL = 'achievements';

const channelFor = (type) => {
  if (type === 'rank_change') return RANK_CHANNEL;
  if (type === 'badge') return ACHIEVEMENTS_CHANNEL;
  return SOCIAL_CHANNEL;
};

let currentToken = null;
let listenersAttached = false;

const isNative = () => Capacitor.isNativePlatform();

async function ensureChannels() {
  if (Capacitor.getPlatform() !== 'android') return;
  const channels = [
    { id: RANK_CHANNEL, name: 'ترتيب الليدربورد', description: 'لما حد يتخطاك في الترتيب' },
    { id: SOCIAL_CHANNEL, name: 'الرسائل ودعوات المباريات', description: 'رسائل اللاعبين ودعوات التحدي' },
    { id: ACHIEVEMENTS_CHANNEL, name: 'الشارات', description: 'لما تكسب شارة جديدة' },
  ];
  for (const c of channels) {
    try {
      await LocalNotifications.createChannel({ ...c, importance: 4, visibility: 1 });
    } catch (err) {
      console.error('❌ فشل إنشاء قناة الإشعارات:', err);
    }
  }
}

async function saveToken(token) {
  currentToken = token;
  const { error } = await supabase.rpc('register_device_token', {
    p_token: token,
    p_platform: Capacitor.getPlatform(),
  });
  if (error) console.warn('⚠️ تسجيل توكن الإشعارات اتأجّل:', error.message);
}

function attachListeners({ onOpenPush }) {
  if (listenersAttached) return;
  listenersAttached = true;

  PushNotifications.addListener('registration', ({ value }) => {
    saveToken(value);
  });

  PushNotifications.addListener('registrationError', (err) => {
    console.error('❌ فشل تسجيل push:', err);
  });

  PushNotifications.addListener('pushNotificationReceived', async (notification) => {
    try {
      const type = notification.data?.type;
      await LocalNotifications.schedule({
        notifications: [{
          id: Date.now() % 1000000,
          title: notification.title || 'إشعار جديد',
          body: notification.body || '',
          channelId: channelFor(type),
          extra: notification.data,
          schedule: { at: new Date(Date.now() + 200) },
        }],
      });
    } catch (err) {
      console.error('❌ فشل عرض إشعار الترتيب:', err);
    }
  });

  PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
    const data = action?.notification?.data ?? {};
    if (data.type) {
      onOpenPush?.({ type: data.type, relatedId: data.related_id || null });
    }
  });
}

export async function initPushNotifications({ onOpenPush } = {}) {
  if (!isNative()) return;

  await ensureChannels();
  attachListeners({ onOpenPush });

  try {
    const perm = await PushNotifications.checkPermissions();
    let receive = perm.receive;
    if (receive === 'prompt' || receive === 'prompt-with-rationale') {
      receive = (await PushNotifications.requestPermissions()).receive;
    }
    if (receive !== 'granted') return;

    await PushNotifications.register();
  } catch (err) {
    console.error('❌ فشل تهيئة الإشعارات:', err);
  }
}

export async function unregisterPushToken() {
  if (!isNative()) return;
  try {
    if (currentToken) {
      await supabase.rpc('unregister_device_token', { p_token: currentToken });
      currentToken = null;
    }
    await PushNotifications.removeAllListeners();
    listenersAttached = false;
  } catch (err) {
    console.warn('⚠️ فشل إلغاء توكن الإشعارات:', err);
  }
}
