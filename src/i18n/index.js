/*
 * index.js - تهيئة i18next للتطبيق
 * ===================================================
 * - initI18n(): يُستدعى مرة واحدة في main.jsx قبل الـ render
 * - setLanguage(code): يغيّر اللغة ويحفظ الاختيار
 * ===================================================
 */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGUAGES, BASE_LANGUAGE, STORAGE_KEY } from './languages';
import { resolveLanguage } from './resolveLanguage';
import { getDeviceLanguages } from './deviceLanguages';
import arEG from './locales/ar-EG.json';
import enUS from './locales/en-US.json';

const resources = {
  'ar-EG': { translation: arEG },
  'en-US': { translation: enUS },
};

export function applyDocumentLanguage(code) {
  const root = document.documentElement;
  root.lang = code;
  root.dir = LANGUAGES[code]?.dir || 'rtl';
}

function readStoredLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEY) || localStorage.getItem('mesori_lang');
  } catch {
    return null;
  }
}

function storeLanguage(code) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
    localStorage.setItem('mesori_lang', code);
  } catch {
    /* التخزين غير متاح */
  }
}

export async function initI18n() {
  let lng = BASE_LANGUAGE;
  try {
    const deviceLanguages = await getDeviceLanguages();
    lng = resolveLanguage({ saved: readStoredLanguage(), deviceLanguages });
  } catch {
    lng = BASE_LANGUAGE;
  }

  if (!resources[lng]) {
    lng = BASE_LANGUAGE;
  }

  await i18next.use(initReactI18next).init({
    lng,
    fallbackLng: BASE_LANGUAGE,
    resources,
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  applyDocumentLanguage(lng);
  return i18next;
}

export async function setLanguage(code) {
  if (!LANGUAGES[code]?.ready) {
    throw new Error(`Language is not ready: ${code}`);
  }
  await i18next.changeLanguage(code);
  applyDocumentLanguage(code);
  storeLanguage(code);
}

export default i18next;
