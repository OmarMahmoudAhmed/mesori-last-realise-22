/*
 * setup.js
 * إعداد بيئة الاختبارات
 * -------------------------------------------------
 * تضمين مكتبة matchers الخاصة بـ @testing-library/jest-dom
 * لإتاحة تأكيدات مثل: toBeInTheDocument()
 */

import '@testing-library/jest-dom/vitest';

/* تهيئة i18n للاختبارات بالعربي (نفس الافتراضي في التطبيق) */
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import arEG from '../i18n/locales/ar-EG.json';

i18next.use(initReactI18next).init({
  lng: 'ar-EG',
  fallbackLng: 'ar-EG',
  resources: { 'ar-EG': { translation: arEG } },
  interpolation: { escapeValue: false },
  returnNull: false,
});
