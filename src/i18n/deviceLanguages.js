/*
 * deviceLanguages.js - قراءة لغات الجهاز
 * ===================================================
 * - على التطبيق (Capacitor): لغة النظام من الـ plugin، وكـ fallback من الـ WebView
 * - على الويب: navigator.languages (قائمة مرتبة حسب تفضيل المستخدم)
 * أي فشل هنا ما يوقفش التطبيق: بنرجّع اللي اتقرأ بس.
 * ===================================================
 */
import { Capacitor } from '@capacitor/core';
import { Device } from '@capacitor/device';

const NATIVE_TIMEOUT_MS = 1000;

function withTimeout(promise) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), NATIVE_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function readNativeLanguage() {
  try {
    const { value } = await withTimeout(Device.getLanguageTag());
    return value ? [value] : [];
  } catch {
    /* الـ plugin مش متزامن مع النيتف بعد، أو مش متاح: نكمل بلغة الـ WebView */
    return [];
  }
}

export async function getDeviceLanguages() {
  const languages = [];

  if (Capacitor.isNativePlatform()) {
    languages.push(...(await readNativeLanguage()));
  }

  if (typeof navigator !== 'undefined') {
    if (Array.isArray(navigator.languages)) languages.push(...navigator.languages);
    else if (navigator.language) languages.push(navigator.language);
  }

  return [...new Set(languages)];
}
