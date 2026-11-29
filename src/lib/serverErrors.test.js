import { describe, it, expect } from 'vitest';
import arEG from '../i18n/locales/ar-EG.json';
import enUS from '../i18n/locales/en-US.json';
import {
  SERVER_ERROR_CODES,
  CONTACT_INFO_CODES,
  GAMEPLAY_ERROR_CODES,
  messageErrorCode,
  messageErrorText,
  messageErrorTextAr,
  reportErrorKey,
  reportErrorText,
  serverErrorCode,
  serverErrorText,
} from './serverErrors';

const t = (key) => key;

function hasKey(obj, key) {
  return key.split('.').reduce((acc, part) => acc?.[part], obj) !== undefined;
}

describe('serverErrors — stable server codes', () => {
  it('detects every code from migrations 022/023', () => {
    for (const code of SERVER_ERROR_CODES) {
      expect(serverErrorCode(new Error(code)), code).toBe(code);
      expect(serverErrorText(new Error(code), t), code).toBe(`errors.${code}`);
    }
  });

  it('covers all four contact-info types', () => {
    expect(CONTACT_INFO_CODES).toEqual([
      'CONTACT_INFO_EMAIL',
      'CONTACT_INFO_LINK',
      'CONTACT_INFO_PHONE',
      'CONTACT_INFO_SOCIAL',
    ]);
    for (const code of CONTACT_INFO_CODES) {
      expect(messageErrorCode(new Error(code))).toBeNull();
      expect(serverErrorText(new Error(code), t)).toBe(`errors.${code}`);
    }
  });

  it('covers every gameplay code without collapsing PROGRESS_AUTH_REQUIRED into AUTH_REQUIRED', () => {
    expect(GAMEPLAY_ERROR_CODES).toEqual([
      'NOT_PARTICIPANT',
      'MATCH_NOT_ACTIVE',
      'QUESTION_NOT_OPEN',
      'INVALID_QUESTION_INDEX',
      'QUESTION_NOT_FOUND',
      'PROGRESS_AUTH_REQUIRED',
      'BOT_MATCH_NOT_YOURS',
      'MATCH_STILL_ACTIVE',
    ]);
    for (const code of GAMEPLAY_ERROR_CODES) {
      expect(serverErrorCode(new Error(code)), code).toBe(code);
      expect(serverErrorText(new Error(code), t), code).toBe(`errors.${code}`);
    }
  });

  it('keeps legacy Arabic messages mapped during rollout', () => {
    expect(serverErrorCode(new Error('مينفعش تبعت رسالة لنفسك'))).toBe('MESSAGE_SELF');
    expect(serverErrorCode(new Error('الرسالة فارغة'))).toBe('MESSAGE_EMPTY');
    expect(serverErrorCode(new Error('الرسالة طويلة'))).toBe('MESSAGE_TOO_LONG');
    expect(serverErrorCode(new Error('اللاعب غير موجود'))).toBe('USER_NOT_FOUND');
    expect(serverErrorCode(new Error('مينفعش تحظر نفسك'))).toBe('BLOCK_SELF');
    expect(serverErrorCode(new Error('الدعوة دي مش موجودة أو مش ليك أو اتقبلت/اتلغت قبل كده'))).toBe('INVITE_NOT_FOUND');
    expect(serverErrorCode(new Error('لسه بدري على تفعيل البوت'))).toBe('BOT_TOO_EARLY');
    expect(serverErrorCode(new Error('مفيش حسابات بوت متاحة — شغّل scripts/seed-bots.js الأول'))).toBe('NO_BOTS_AVAILABLE');
    expect(serverErrorCode(new Error('مش طرف في المباراة دي'))).toBe('NOT_PARTICIPANT');
    expect(serverErrorCode(new Error('المباراة دي مش شغالة حالياً'))).toBe('MATCH_NOT_ACTIVE');
    expect(serverErrorCode(new Error('السؤال ده مش مفتوح الحين (السؤال المتاح غير كده)'))).toBe('QUESTION_NOT_OPEN');
    expect(serverErrorCode(new Error('رقم سؤال غير صحيح'))).toBe('INVALID_QUESTION_INDEX');
    expect(serverErrorCode(new Error('السؤال ده مش موجود'))).toBe('QUESTION_NOT_FOUND');
    expect(serverErrorCode(new Error('يجب تسجيل الدخول أولاً لحفظ التقدم'))).toBe('PROGRESS_AUTH_REQUIRED');
    expect(serverErrorCode(new Error('مش مباراة بوت بتخصّك'))).toBe('BOT_MATCH_NOT_YOURS');
    expect(serverErrorCode(new Error('المباراة لسه نشطة، منقدرش نعلن انسحاب دلوقتي'))).toBe('MATCH_STILL_ACTIVE');
    expect(serverErrorCode(new Error('وصلت للحد اليومي من البلاغات، حاول بكرة'))).toBe('REPORT_DAILY_LIMIT');
  });

  it('does not confuse report codes with message codes', () => {
    expect(messageErrorCode(new Error('REPORT_DAILY_LIMIT'))).toBeNull();
    expect(messageErrorCode(new Error('REPORT_TARGET_NOT_FOUND'))).toBeNull();
    expect(messageErrorCode(new Error('TERMS_NOT_ACCEPTED'))).toBe('TERMS_NOT_ACCEPTED');
    expect(messageErrorCode(new Error('MESSAGE_BLOCKED_BY_ME'))).toBe('MESSAGE_BLOCKED_BY_ME');
    expect(messageErrorCode(new Error('MESSAGE_UNAVAILABLE'))).toBe('MESSAGE_UNAVAILABLE');
    expect(messageErrorCode(new Error('RATE_LIMITED'))).toBe('RATE_LIMITED');
  });

  it('returns localized keys and an Arabic alias for old tests', () => {
    expect(messageErrorText(new Error('MESSAGE_SELF'), t)).toBe('errors.MESSAGE_SELF');
    expect(messageErrorText(new Error('unknown'), t)).toBeNull();
    expect(messageErrorTextAr(new Error('MESSAGE_SELF'))).toMatch(/نفسك/);
    expect(messageErrorTextAr(new Error('MESSAGE_BLOCKED_BY_ME'))).toMatch(/حاظر/);
    expect(messageErrorTextAr(new Error('MESSAGE_UNAVAILABLE'))).not.toMatch(/حظر|محظور/);
    expect(messageErrorTextAr(new Error('unknown'))).toBeNull();
  });

  it('has a translation for every server code in both locales', () => {
    for (const code of SERVER_ERROR_CODES) {
      expect(hasKey(arEG, `errors.${code}`), `ar-EG ${code}`).toBe(true);
      expect(hasKey(enUS, `errors.${code}`), `en-US ${code}`).toBe(true);
    }
    expect(hasKey(arEG, 'errors.noSignedInUser')).toBe(true);
    expect(hasKey(enUS, 'errors.noSignedInUser')).toBe(true);
  });
});

describe('serverErrors — report codes', () => {
  it('maps stable report codes to code-named keys', () => {
    expect(reportErrorKey(new Error('AUTH_REQUIRED'))).toBe('errors.AUTH_REQUIRED');
    expect(reportErrorKey(new Error('REPORT_SELF'))).toBe('errors.REPORT_SELF');
    expect(reportErrorKey(new Error('REPORT_INVALID_REASON'))).toBe('errors.REPORT_INVALID_REASON');
    expect(reportErrorKey(new Error('REPORT_TARGET_NOT_FOUND'))).toBe('errors.REPORT_TARGET_NOT_FOUND');
    expect(reportErrorKey(new Error('REPORT_DAILY_LIMIT'))).toBe('errors.REPORT_DAILY_LIMIT');
    expect(reportErrorKey(new Error('REPORT_MESSAGE_NOT_FOUND'))).toBe('errors.REPORT_MESSAGE_NOT_FOUND');
  });

  it('maps legacy Arabic report errors during rollout', () => {
    expect(reportErrorKey(new Error('وصلت للحد اليومي من البلاغات، حاول بكرة'))).toBe('errors.REPORT_DAILY_LIMIT');
    expect(reportErrorKey(new Error('مينفعش تبلّغ عن نفسك'))).toBe('errors.REPORT_SELF');
    expect(reportErrorKey(new Error('سبب البلاغ غير صالح'))).toBe('errors.REPORT_INVALID_REASON');
    expect(reportErrorKey(new Error('الرسالة غير موجودة'))).toBe('errors.REPORT_MESSAGE_NOT_FOUND');
  });

  it('returns null for unknown errors so the UI can show a generic message', () => {
    expect(reportErrorKey(new Error('boom'))).toBeNull();
    expect(reportErrorText(new Error('boom'), t)).toBeNull();
    expect(reportErrorText(new Error('REPORT_SELF'), t)).toBe('errors.REPORT_SELF');
  });
});
