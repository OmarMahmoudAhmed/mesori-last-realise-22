import { describe, it, expect } from 'vitest';
import {
  messageErrorCode,
  messageErrorText,
  messageErrorTextAr,
  reportErrorKey,
  reportErrorText,
} from './serverErrors';

const t = (key) => key;

describe('serverErrors — message codes', () => {
  it('detects stable codes from migration 023', () => {
    expect(messageErrorCode(new Error('MESSAGE_SELF'))).toBe('MESSAGE_SELF');
    expect(messageErrorCode(new Error('MESSAGE_EMPTY'))).toBe('MESSAGE_EMPTY');
    expect(messageErrorCode(new Error('MESSAGE_TOO_LONG'))).toBe('MESSAGE_TOO_LONG');
    expect(messageErrorCode(new Error('USER_NOT_FOUND'))).toBe('USER_NOT_FOUND');
    expect(messageErrorCode(new Error('AUTH_REQUIRED'))).toBe('AUTH_REQUIRED');
    expect(messageErrorCode(new Error('INVITE_SELF'))).toBe('INVITE_SELF');
  });

  it('keeps detecting the old message codes', () => {
    expect(messageErrorCode(new Error('TERMS_NOT_ACCEPTED'))).toBe('TERMS_NOT_ACCEPTED');
    expect(messageErrorCode(new Error('MESSAGE_BLOCKED_BY_ME'))).toBe('MESSAGE_BLOCKED_BY_ME');
    expect(messageErrorCode(new Error('MESSAGE_UNAVAILABLE'))).toBe('MESSAGE_UNAVAILABLE');
    expect(messageErrorCode(new Error('RATE_LIMITED'))).toBe('RATE_LIMITED');
  });

  it('maps legacy Arabic errors during rollout', () => {
    expect(messageErrorCode(new Error('مينفعش تبعت رسالة لنفسك'))).toBe('MESSAGE_SELF');
    expect(messageErrorCode(new Error('الرسالة فارغة'))).toBe('MESSAGE_EMPTY');
    expect(messageErrorCode(new Error('الرسالة طويلة'))).toBe('MESSAGE_TOO_LONG');
    expect(messageErrorCode(new Error('اللاعب غير موجود'))).toBe('USER_NOT_FOUND');
  });

  it('returns localized keys and Arabic fallbacks', () => {
    expect(messageErrorText(new Error('MESSAGE_SELF'), t)).toBe('errors.messageSelf');
    expect(messageErrorText(new Error('unknown'), t)).toBeNull();
    expect(messageErrorTextAr(new Error('MESSAGE_SELF'))).toMatch(/نفسك/);
    expect(messageErrorTextAr(new Error('unknown'))).toBeNull();
  });

  it('does not confuse report codes with message codes', () => {
    expect(messageErrorCode(new Error('REPORT_DAILY_LIMIT'))).toBeNull();
    expect(messageErrorCode(new Error('REPORT_TARGET_NOT_FOUND'))).toBeNull();
  });
});

describe('serverErrors — report codes', () => {
  it('detects stable codes from migration 022', () => {
    expect(reportErrorKey(new Error('AUTH_REQUIRED'))).toBe('errors.authRequired');
    expect(reportErrorKey(new Error('REPORT_SELF'))).toBe('errors.reportSelf');
    expect(reportErrorKey(new Error('REPORT_INVALID_REASON'))).toBe('errors.reportInvalidReason');
    expect(reportErrorKey(new Error('REPORT_TARGET_NOT_FOUND'))).toBe('errors.reportUserNotFound');
    expect(reportErrorKey(new Error('REPORT_DAILY_LIMIT'))).toBe('errors.reportDailyLimit');
    expect(reportErrorKey(new Error('REPORT_MESSAGE_NOT_FOUND'))).toBe('errors.reportMessageNotFound');
  });

  it('maps legacy Arabic report errors during rollout', () => {
    expect(reportErrorKey(new Error('وصلت للحد اليومي من البلاغات، حاول بكرة'))).toBe('errors.reportDailyLimit');
    expect(reportErrorKey(new Error('مينفعش تبلّغ عن نفسك'))).toBe('errors.reportSelf');
    expect(reportErrorKey(new Error('سبب البلاغ غير صالح'))).toBe('errors.reportInvalidReason');
    expect(reportErrorKey(new Error('الرسالة غير موجودة'))).toBe('errors.reportMessageNotFound');
  });

  it('returns null for unknown errors so the UI can show a generic message', () => {
    expect(reportErrorKey(new Error('boom'))).toBeNull();
    expect(reportErrorText(new Error('boom'), t)).toBeNull();
    expect(reportErrorText(new Error('REPORT_SELF'), t)).toBe('errors.reportSelf');
  });
});
