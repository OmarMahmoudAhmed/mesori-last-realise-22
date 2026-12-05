/*
 * content.js - قراءة المحتوى من الداتابيز بلغة المستخدم
 * ===================================================
 * get_content بيرجّع المستويات والمراحل والشارات بلغة معينة.
 * النتيجة بتتخزن في cache لكل لغة، فالطلب بيتعمل مرة واحدة في الجلسة.
 * ===================================================
 */
import i18next from 'i18next';
import { supabase } from '../lib/supabaseClient';
import { BASE_LANGUAGE } from './languages';

/* اللغة اللي المحتوى هيتقرأ بيها دلوقتي (ar-EG قبل ما i18n يتهيأ) */
export function getContentLanguage() {
  return i18next.language || BASE_LANGUAGE;
}

const cache = new Map();

export function fetchContent(lang = getContentLanguage()) {
  if (!cache.has(lang)) {
    const request = supabase
      .rpc('get_content', { p_language: lang })
      .then(({ data, error }) => {
        if (error) throw error;
        return data;
      });
    request.catch(() => cache.delete(lang)); /* الفشل ما يتخزنش، نجرب تاني بعدين */
    cache.set(lang, request);
  }
  return cache.get(lang);
}

/* خريطة: id الشارة -> { title, description } باللغة الحالية (الشارات الفعالة بس) */
export async function fetchBadgeCatalog(lang = getContentLanguage()) {
  const content = await fetchContent(lang);
  return Object.fromEntries(
    (content?.badges || []).map((b) => [b.id, { title: b.title, description: b.description }]),
  );
}

/* للاختبارات: تفريغ الـ cache بين الحالات */
export function resetContentCache() {
  cache.clear();
}
