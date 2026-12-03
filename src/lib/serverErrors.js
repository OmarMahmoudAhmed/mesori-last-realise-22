/*
 * serverErrors.js - أكواد أخطاء السيرفر → نص مترجم
 * ===================================================
 * السيرفر (migrations 016 و022 و023) بيرمي أكواد ثابتة بس.
 * الواجهة بتترجمها عن طريق مفتاح errors.<CODE> في ملفات الترجمة.
 * ===================================================
 */
import i18next from 'i18next';

export const SERVER_ERROR_CODES = [
  'AUTH_REQUIRED',
  'TERMS_NOT_ACCEPTED',
  'MESSAGE_SELF',
  'MESSAGE_EMPTY',
  'MESSAGE_TOO_LONG',
  'USER_NOT_FOUND',
  'MESSAGE_BLOCKED_BY_ME',
  'MESSAGE_UNAVAILABLE',
  'RATE_LIMITED',
  'CONTACT_INFO_EMAIL',
  'CONTACT_INFO_LINK',
  'CONTACT_INFO_PHONE',
  'CONTACT_INFO_SOCIAL',
  'INVITE_SELF',
  'REPORT_SELF',
  'REPORT_INVALID_REASON',
  'REPORT_TARGET_NOT_FOUND',
  'REPORT_DAILY_LIMIT',
  'REPORT_MESSAGE_NOT_FOUND',
  'ATTEMPT_CLOSED',
  'ATTEMPT_NOT_STARTED',
  'STAGE_INCOMPLETE',
  'STAGE_CONFIG_INVALID',
  'STAGE_NOT_FOUND',
  'QUESTION_NOT_FOUND',
  'INVALID_OPTION',
  'PROGRESS_AUTH_REQUIRED',
];

/* MESSAGE_UNAVAILABLE محايدة عمداً: ما بنكشفش الحظر من الطرف التاني */
export function messageErrorCode(error) {
  const msg = String(error?.message ?? '');
  return SERVER_ERROR_CODES.find((code) => msg.includes(code)) ?? null;
}

export function serverErrorText(error) {
  const code = messageErrorCode(error);
  return code ? i18next.t(`errors.${code}`) : null;
}

/* اسم قديم محفوظ للتوافق: بيرجّع النص المترجم حسب لغة الواجهة الحالية */
export const messageErrorTextAr = serverErrorText;
