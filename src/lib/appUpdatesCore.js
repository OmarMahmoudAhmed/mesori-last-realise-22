/*
 * منطق صفحة التحديثات (من غير أي استدعاء للشبكة) — عشان يتختبر بسهولة.
 */

export const SEEN_UPDATES_KEY = 'mesori_seen_updates';
const MAX_REMEMBERED = 200;

export function readSeenIds() {
  try {
    const raw = localStorage.getItem(SEEN_UPDATES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export function markUpdatesSeen(ids) {
  try {
    const merged = Array.from(new Set([...readSeenIds(), ...ids.map(String)]));
    localStorage.setItem(SEEN_UPDATES_KEY, JSON.stringify(merged.slice(-MAX_REMEMBERED)));
  } catch {
    // لو التخزين مش متاح، الصفحة هتظهر تاني المرة الجاية — مش مشكلة
  }
}

export function filterUnseen(updates, seenIds) {
  const seen = new Set((seenIds || []).map(String));
  return (updates || []).filter((u) => u && u.id != null && !seen.has(String(u.id)));
}

export function isEnglish(language) {
  return String(language || '').toLowerCase().startsWith('en');
}

export function pickUpdateText(update, language) {
  if (isEnglish(language) && (update.title_en || update.body_en)) {
    return {
      title: update.title_en || update.title_ar,
      body: update.body_en || update.body_ar || '',
    };
  }
  return { title: update.title_ar, body: update.body_ar || '' };
}
