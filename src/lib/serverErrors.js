import i18next from 'i18next';

/*
 * أكواد أخطاء السيرفر ← رسائل مترجمة للمستخدم.
 * الهجرات 022–026 بترمي أكواد ثابتة، والكلاينت ما بيعرضش الكود الخام أبداً.
 * MESSAGE_UNAVAILABLE (الطرف التاني حاظرك) محايدة عمداً: ما بنكشفش الحظر.
 *
 * قوائم LEGACY مؤقتة عشان النسخ القديمة من الدوال اللي لسه بترمي نصوص
 * عربي تشتغل برضه أثناء الـ rollout.
 */

export const MESSAGE_ERROR_CODES = [
  'AUTH_REQUIRED',
  'TERMS_NOT_ACCEPTED',
  'MESSAGE_SELF',
  'MESSAGE_EMPTY',
  'MESSAGE_TOO_LONG',
  'USER_NOT_FOUND',
  'MESSAGE_BLOCKED_BY_ME',
  'MESSAGE_UNAVAILABLE',
  'RATE_LIMITED',
  'INVITE_SELF',
];

export const CONTACT_INFO_CODES = [
  'CONTACT_INFO_EMAIL',
  'CONTACT_INFO_LINK',
  'CONTACT_INFO_PHONE',
  'CONTACT_INFO_SOCIAL',
];

export const ACCOUNT_ERROR_CODES = [
  'BLOCK_SELF',
];

export const VS_ERROR_CODES = [
  'INVITE_NOT_FOUND',
  'BOT_TOO_EARLY',
  'NO_BOTS_AVAILABLE',
];

export const GAMEPLAY_ERROR_CODES = [
  'NOT_PARTICIPANT',
  'MATCH_NOT_ACTIVE',
  'QUESTION_NOT_OPEN',
  'INVALID_QUESTION_INDEX',
  'QUESTION_NOT_FOUND',
  'PROGRESS_AUTH_REQUIRED',
  'BOT_MATCH_NOT_YOURS',
  'MATCH_STILL_ACTIVE',
];

export const REPORT_ERROR_CODES = [
  'REPORT_SELF',
  'REPORT_INVALID_REASON',
  'REPORT_TARGET_NOT_FOUND',
  'REPORT_DAILY_LIMIT',
  'REPORT_MESSAGE_NOT_FOUND',
];

export const SERVER_ERROR_CODES = [
  ...GAMEPLAY_ERROR_CODES,
  ...MESSAGE_ERROR_CODES,
  ...CONTACT_INFO_CODES,
  ...ACCOUNT_ERROR_CODES,
  ...VS_ERROR_CODES,
  ...REPORT_ERROR_CODES,
];

// الترتيب مهم: النصوص الخاصة (زي "لحفظ التقدم") قبل النص العام "يجب تسجيل الدخول أولاً".
const GAMEPLAY_LEGACY_MESSAGES = [
  ['مش طرف في المباراة دي', 'NOT_PARTICIPANT'],
  ['المباراة دي مش شغالة حالياً', 'MATCH_NOT_ACTIVE'],
  ['السؤال ده مش مفتوح الحين', 'QUESTION_NOT_OPEN'],
  ['رقم سؤال غير صحيح', 'INVALID_QUESTION_INDEX'],
  ['السؤال ده مش موجود', 'QUESTION_NOT_FOUND'],
  ['يجب تسجيل الدخول أولاً لحفظ التقدم', 'PROGRESS_AUTH_REQUIRED'],
  ['مش مباراة بوت بتخصّك', 'BOT_MATCH_NOT_YOURS'],
  ['المباراة لسه نشطة، منقدرش نعلن انسحاب دلوقتي', 'MATCH_STILL_ACTIVE'],
];

const LEGACY_MESSAGES = [
  ...GAMEPLAY_LEGACY_MESSAGES,
  ['يجب تسجيل الدخول أولاً', 'AUTH_REQUIRED'],
  ['لازم توافق على شروط الاستخدام', 'TERMS_NOT_ACCEPTED'],
  ['مينفعش تبعت رسالة لنفسك', 'MESSAGE_SELF'],
  ['الرسالة فارغة', 'MESSAGE_EMPTY'],
  ['الرسالة طويلة', 'MESSAGE_TOO_LONG'],
  ['اللاعب غير موجود', 'USER_NOT_FOUND'],
  ['مينفعش تدعو نفسك', 'INVITE_SELF'],
  ['مينفعش تحظر نفسك', 'BLOCK_SELF'],
  ['الدعوة دي مش موجودة أو مش ليك', 'INVITE_NOT_FOUND'],
  ['لسه بدري على تفعيل البوت', 'BOT_TOO_EARLY'],
  ['مفيش حسابات بوت متاحة', 'NO_BOTS_AVAILABLE'],
  ['مينفعش تبلّغ عن نفسك', 'REPORT_SELF'],
  ['سبب البلاغ غير صالح', 'REPORT_INVALID_REASON'],
  ['وصلت للحد اليومي من البلاغات', 'REPORT_DAILY_LIMIT'],
  ['الرسالة غير موجودة', 'REPORT_MESSAGE_NOT_FOUND'],
];

const LEGACY_REPORT_MESSAGES = [
  ['مينفعش تبلّغ عن نفسك', 'REPORT_SELF'],
  ['سبب البلاغ غير صالح', 'REPORT_INVALID_REASON'],
  ['اللاعب غير موجود', 'REPORT_TARGET_NOT_FOUND'],
  ['وصلت للحد اليومي من البلاغات', 'REPORT_DAILY_LIMIT'],
  ['الرسالة غير موجودة', 'REPORT_MESSAGE_NOT_FOUND'],
];

export function serverErrorCode(error) {
  const message = String(error?.message ?? '');
  return SERVER_ERROR_CODES.find((code) => message.includes(code))
    ?? LEGACY_MESSAGES.find(([text]) => message.includes(text))?.[1]
    ?? null;
}

export function serverErrorKey(error) {
  const code = serverErrorCode(error);
  return code ? `errors.${code}` : null;
}

/* الدالة الرئيسية: الكود → مفتاح ترجمة حسب لغة الواجهة */
export function serverErrorText(error, t = i18next.t) {
  const key = serverErrorKey(error);
  return key ? t(key) : null;
}

/* messageErrorCode يفضّل أكواد الرسائل/الدعوات فقط (أكواد البلاغ ليها مفتاح تاني) */
export function messageErrorCode(error) {
  const code = serverErrorCode(error);
  return MESSAGE_ERROR_CODES.includes(code) ? code : null;
}

/* للتوافق مع الاختبارات القديمة؛ الواجهة تستخدم serverErrorText */
export const messageErrorText = serverErrorText;

/* الاختبار القديم بيشتغل في بيئة عربي، فالترجمة هي الرد العربي */
export function messageErrorTextAr(error) {
  return serverErrorText(error);
}

export function reportErrorKey(error) {
  const message = String(error?.message ?? '');
  const code = REPORT_ERROR_CODES.find((c) => message.includes(c));
  if (code) return `errors.${code}`;
  const legacy = LEGACY_REPORT_MESSAGES.find(([text]) => message.includes(text))?.[1];
  if (legacy) return `errors.${legacy}`;
  if (message.includes('AUTH_REQUIRED') || message.includes('يجب تسجيل الدخول أولاً')) {
    return 'errors.AUTH_REQUIRED';
  }
  return null;
}

export function reportErrorText(error, t = i18next.t) {
  const key = reportErrorKey(error);
  return key ? t(key) : null;
}
