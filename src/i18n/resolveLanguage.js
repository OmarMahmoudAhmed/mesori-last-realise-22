/*
 * resolveLanguage.js - تحديد لغة التطبيق
 * ===================================================
 * الترتيب:
 *   1) اختيار المستخدم المحفوظ (لو لغة جاهزة)
 *   2) أول لغة في لغات الجهاز مدعومة وجاهزة
 *   3) اللغة الافتراضية (DEFAULT_LANGUAGE لو جاهزة، وإلا BASE_LANGUAGE)
 *
 * المطابقة:
 *   - تطابق كامل (ja-JP ← ja-JP)
 *   - وإلا تطابق بالكود الأساسي (en-GB ← en-US، ar-SA ← ar-EG، ar ← ar-EG)
 * ===================================================
 */
import { LANGUAGES, BASE_LANGUAGE, DEFAULT_LANGUAGE } from './languages';

const primary = (tag) => String(tag).toLowerCase().split(/[-_]/)[0];

/* يرجّع كود اللغة المدعومة الأنسب لتاج جهاز، أو null */
export function matchLanguage(tag, supported) {
  if (!tag) return null;
  const normalized = String(tag).replace('_', '-').toLowerCase();

  const exact = supported.find((code) => code.toLowerCase() === normalized);
  if (exact) return exact;

  const base = primary(normalized);
  return supported.find((code) => primary(code) === base) ?? null;
}

export function resolveLanguage({
  saved = null,
  deviceLanguages = [],
  registry = LANGUAGES,
  defaultLanguage = DEFAULT_LANGUAGE,
  baseLanguage = BASE_LANGUAGE,
} = {}) {
  const ready = Object.keys(registry).filter((code) => registry[code].ready);

  if (saved && ready.includes(saved)) return saved;

  for (const tag of deviceLanguages) {
    const match = matchLanguage(tag, ready);
    if (match) return match;
  }

  return ready.includes(defaultLanguage) ? defaultLanguage : baseLanguage;
}
