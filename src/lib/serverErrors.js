/*
 * أكواد أخطاء الرسائل/الدعوات/البلاغات من السيرفر ← رسائل مترجمة للمستخدم.
 * MESSAGE_UNAVAILABLE (الطرف التاني حاظرك) محايدة عمداً: ما بنكشفش الحظر.
 *
 * الهجرات الجديدة بترمي أكواد ثابتة (022/023). قوائم LEGACY تحت مؤقتة
 * عشان النسخ القديمة من الدوال اللي لسه بترمي نصوص عربي تشتغل برضه
 * أثناء الـ rollout.
 */

const MESSAGE_CODES = [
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

const LEGACY_MESSAGE_CODES = [
  ['يجب تسجيل الدخول أولاً', 'AUTH_REQUIRED'],
  ['مينفعش تبعت رسالة لنفسك', 'MESSAGE_SELF'],
  ['الرسالة فارغة', 'MESSAGE_EMPTY'],
  ['الرسالة طويلة', 'MESSAGE_TOO_LONG'],
  ['اللاعب غير موجود', 'USER_NOT_FOUND'],
  ['مينفعش تدعو نفسك', 'INVITE_SELF'],
];

export function messageErrorCode(error) {
  const msg = String(error?.message ?? '');
  return MESSAGE_CODES.find((c) => msg.includes(c))
    ?? LEGACY_MESSAGE_CODES.find(([text]) => msg.includes(text))?.[1]
    ?? null;
}

export const MESSAGE_ERROR_KEYS = {
  AUTH_REQUIRED: 'errors.authRequired',
  TERMS_NOT_ACCEPTED: 'errors.termsNotAccepted',
  MESSAGE_SELF: 'errors.messageSelf',
  MESSAGE_EMPTY: 'errors.messageEmpty',
  MESSAGE_TOO_LONG: 'errors.messageTooLong',
  USER_NOT_FOUND: 'errors.userNotFound',
  MESSAGE_BLOCKED_BY_ME: 'errors.messageBlockedByMe',
  MESSAGE_UNAVAILABLE: 'errors.messageUnavailable',
  RATE_LIMITED: 'errors.rateLimited',
  INVITE_SELF: 'errors.inviteSelf',
};

/* للتوافق مع الاختبارات القديمة؛ الواجهة تستخدم messageErrorText(error, t) */
export const MESSAGE_ERRORS_AR = {
  AUTH_REQUIRED: 'يجب تسجيل الدخول أولاً',
  TERMS_NOT_ACCEPTED: 'لازم توافق على شروط الاستخدام الأول.',
  MESSAGE_SELF: 'مينفعش تبعت رسالة لنفسك',
  MESSAGE_EMPTY: 'الرسالة فارغة',
  MESSAGE_TOO_LONG: 'الرسالة طويلة',
  USER_NOT_FOUND: 'اللاعب غير موجود',
  MESSAGE_BLOCKED_BY_ME: 'أنت حاظر هذا اللاعب. ارفع الحظر من الإعدادات لو عايز تتواصل معاه.',
  MESSAGE_UNAVAILABLE: 'مش قادرين نوصّل الرسالة لهذا اللاعب.',
  RATE_LIMITED: 'بعتّ رسائل كتير. استنى شوية وحاول تاني.',
  INVITE_SELF: 'مينفعش تدعو نفسك',
};

export function messageErrorText(error, t) {
  const code = messageErrorCode(error);
  const key = code ? MESSAGE_ERROR_KEYS[code] : null;
  return key ? t(key) : null;
}

export function messageErrorTextAr(error) {
  const code = messageErrorCode(error);
  return code ? MESSAGE_ERRORS_AR[code] ?? null : null;
}

/*
 * أخطاء report_user() — أكواد ثابتة في الهجرة 022.
 */
const REPORT_CODES = [
  'AUTH_REQUIRED',
  'REPORT_SELF',
  'REPORT_INVALID_REASON',
  'REPORT_TARGET_NOT_FOUND',
  'REPORT_DAILY_LIMIT',
  'REPORT_MESSAGE_NOT_FOUND',
];

const LEGACY_REPORT_KEYS = [
  ['يجب تسجيل الدخول أولاً', 'errors.authRequired'],
  ['مينفعش تبلّغ عن نفسك', 'errors.reportSelf'],
  ['سبب البلاغ غير صالح', 'errors.reportInvalidReason'],
  ['اللاعب غير موجود', 'errors.reportUserNotFound'],
  ['اليومي من البلاغات', 'errors.reportDailyLimit'],
  ['الرسالة غير موجودة', 'errors.reportMessageNotFound'],
];

export const REPORT_ERROR_KEYS = {
  AUTH_REQUIRED: 'errors.authRequired',
  REPORT_SELF: 'errors.reportSelf',
  REPORT_INVALID_REASON: 'errors.reportInvalidReason',
  REPORT_TARGET_NOT_FOUND: 'errors.reportUserNotFound',
  REPORT_DAILY_LIMIT: 'errors.reportDailyLimit',
  REPORT_MESSAGE_NOT_FOUND: 'errors.reportMessageNotFound',
};

export function reportErrorKey(error) {
  const msg = String(error?.message ?? '');
  const code = REPORT_CODES.find((c) => msg.includes(c));
  if (code) return REPORT_ERROR_KEYS[code];
  return LEGACY_REPORT_KEYS.find(([text]) => msg.includes(text))?.[1] ?? null;
}

export function reportErrorText(error, t) {
  const key = reportErrorKey(error);
  return key ? t(key) : null;
}
