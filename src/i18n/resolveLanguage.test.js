import { describe, it, expect } from 'vitest';
import { resolveLanguage, matchLanguage } from './resolveLanguage';
import { applyDocumentLanguage } from './index';
import { LANGUAGES } from './languages';

const bothReady = {
  'ar-EG': { dir: 'rtl', ready: true },
  'en-US': { dir: 'ltr', ready: true },
};

const onlyArabic = {
  'ar-EG': { dir: 'rtl', ready: true },
  'en-US': { dir: 'ltr', ready: false },
};

const supported = ['ar-EG', 'en-US'];

describe('matchLanguage', () => {
  it('تطابق كامل بغض النظر عن حالة الأحرف', () => {
    expect(matchLanguage('EN-us', supported)).toBe('en-US');
  });

  it('تطابق بالكود الأساسي', () => {
    expect(matchLanguage('en-GB', supported)).toBe('en-US');
    expect(matchLanguage('ar-SA', supported)).toBe('ar-EG');
    expect(matchLanguage('ar', supported)).toBe('ar-EG');
  });

  it('يقبل underscore بدل الشرطة', () => {
    expect(matchLanguage('en_US', supported)).toBe('en-US');
  });

  it('لغة غير مدعومة ترجع null', () => {
    expect(matchLanguage('ja-JP', supported)).toBeNull();
    expect(matchLanguage('', supported)).toBeNull();
    expect(matchLanguage(undefined, supported)).toBeNull();
  });
});

describe('resolveLanguage', () => {
  it('اختيار المستخدم المحفوظ يتقدم على لغة الجهاز', () => {
    expect(
      resolveLanguage({ saved: 'en-US', deviceLanguages: ['ar-EG'], registry: bothReady }),
    ).toBe('en-US');
  });

  it('اختيار محفوظ لغة مش جاهزة بيتجاهل', () => {
    expect(
      resolveLanguage({ saved: 'en-US', deviceLanguages: ['ar-EG'], registry: onlyArabic }),
    ).toBe('ar-EG');
  });

  it('لغة الجهاز المدعومة بتتطبق', () => {
    expect(resolveLanguage({ deviceLanguages: ['en-GB'], registry: bothReady })).toBe('en-US');
  });

  it('أول لغة مدعومة في ترتيب الجهاز هي اللي تكسب', () => {
    expect(
      resolveLanguage({ deviceLanguages: ['fr-FR', 'ar-SA', 'en-US'], registry: bothReady }),
    ).toBe('ar-EG');
  });

  it('لغة جهاز غير مدعومة (ياباني) ترجع للإنجليزي لما يكون جاهز', () => {
    expect(resolveLanguage({ deviceLanguages: ['ja-JP'], registry: bothReady })).toBe('en-US');
  });

  it('لغة جهاز غير مدعومة ترجع للعربي لما الإنجليزي مش جاهز', () => {
    expect(resolveLanguage({ deviceLanguages: ['ja-JP'], registry: onlyArabic })).toBe('ar-EG');
  });

  it('مفيش لغات خالص ترجع الافتراضي', () => {
    expect(resolveLanguage({ registry: bothReady })).toBe('en-US');
    expect(resolveLanguage({ registry: onlyArabic })).toBe('ar-EG');
  });

  it('الوضع الحالي للتطبيق: الإنجليزي مش جاهز، فالنتيجة عربي دايماً', () => {
    expect(resolveLanguage({ deviceLanguages: ['en-US'] })).toBe('ar-EG');
    expect(resolveLanguage({ deviceLanguages: ['ja-JP'] })).toBe('ar-EG');
    expect(LANGUAGES['en-US'].ready).toBe(false);
  });
});

describe('applyDocumentLanguage', () => {
  it('يضبط lang و dir على <html> حسب اللغة', () => {
    applyDocumentLanguage('ar-EG');
    expect(document.documentElement.lang).toBe('ar-EG');
    expect(document.documentElement.dir).toBe('rtl');

    applyDocumentLanguage('en-US');
    expect(document.documentElement.lang).toBe('en-US');
    expect(document.documentElement.dir).toBe('ltr');

    applyDocumentLanguage('ar-EG');
  });
});
