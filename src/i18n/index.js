/*
 * index.js - تهيئة i18next للتطبيق
 * ===================================================
 * - initI18n(): يُستدعى مرة واحدة في main.jsx قبل الـ render
 * - setLanguage(code): يغيّر اللغة ويحفظ الاختيار (هيتستخدم من الإعدادات)
 *
 * ملفات الترجمة بتتحمّل عند الحاجة بس (dynamic import)، فكل لغة
 * بتتحوّل لـ chunk منفصل، والموبايل ما يحمّلش كل اللغات.
 * ===================================================
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, BASE_LANGUAGE, STORAGE_KEY } from './languages';
import { resolveLanguage } from './resolveLanguage';
import { getDeviceLanguages } from './deviceLanguages';

const loaders = {
  'ar-EG': () => import('./locales/ar-EG.json'),
  'en-US': () => import('./locales/en-US.json'),
};

export async function loadLanguage(code) {
  if (i18next.hasResourceBundle(code, 'translation')) return;
  const mod = await loaders[code]();
  i18next.addResourceBundle(code, 'translation', mod.default, true, true);
}

export function applyDocumentLanguage(code) {
  const root = document.documentElement;
  root.lang = code;
  root.dir = LANGUAGES[code].dir;
}

function readStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeLanguage(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* التخزين غير متاح (مثلاً وضع خاص): الاختيار يفضل للجلسة الحالية بس */
  }
}

export async function initI18n() {
  let lng = BASE_LANGUAGE;
  try {
    const deviceLanguages = await getDeviceLanguages();
    lng = resolveLanguage({ saved: readStoredLanguage(), deviceLanguages });
  } catch {
    /* أي فشل في الاكتشاف: نفتح باللغة الأساسية */
  }

  await i18next.use(initReactI18next).init({
    lng,
    fallbackLng: BASE_LANGUAGE,
    resources: {},
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  await loadLanguage(lng);
  if (lng !== BASE_LANGUAGE) await loadLanguage(BASE_LANGUAGE);

  applyDocumentLanguage(lng);
  return i18next;
}

export async function setLanguage(code) {
  if (!LANGUAGES[code]?.ready) {
    throw new Error(`Language is not ready: ${code}`);
  }
  await loadLanguage(code);
  await i18next.changeLanguage(code);
  applyDocumentLanguage(code);
  storeLanguage(code);
}

export default i18next;
