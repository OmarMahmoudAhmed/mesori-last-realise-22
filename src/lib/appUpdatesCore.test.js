import { describe, it, expect, beforeEach } from 'vitest';
import {
  filterUnseen, pickUpdateText, markUpdatesSeen, readSeenIds, SEEN_UPDATES_KEY,
} from './appUpdatesCore';

describe('filterUnseen', () => {
  it('يرجّع اللي مش مقروء بس، وبيقارن الـ id كنص', () => {
    const rows = [{ id: 1 }, { id: '2' }, { id: 3 }];
    expect(filterUnseen(rows, ['2']).map((r) => r.id)).toEqual([1, 3]);
  });
  it('بيتعامل مع القيم الفاضية', () => {
    expect(filterUnseen(null, [])).toEqual([]);
    expect(filterUnseen([{ id: 1 }], null)).toEqual([{ id: 1 }]);
  });
});

describe('pickUpdateText', () => {
  const u = { title_ar: 'عربي', body_ar: 'نص', title_en: 'EN', body_en: 'text' };
  it('الإنجليزي لو اللغة en', () => {
    expect(pickUpdateText(u, 'en-US')).toEqual({ title: 'EN', body: 'text' });
  });
  it('العربي غير كده', () => {
    expect(pickUpdateText(u, 'ar-EG')).toEqual({ title: 'عربي', body: 'نص' });
  });
  it('يرجع للعربي لو الترجمة ناقصة', () => {
    expect(pickUpdateText({ title_ar: 'ع', body_ar: 'ن' }, 'en-US')).toEqual({ title: 'ع', body: 'ن' });
  });
});

describe('seen storage', () => {
  beforeEach(() => localStorage.removeItem(SEEN_UPDATES_KEY));
  it('بيحفظ ويقرأ من غير تكرار', () => {
    markUpdatesSeen([1, 2]);
    markUpdatesSeen([2, 3]);
    expect(readSeenIds()).toEqual(['1', '2', '3']);
  });
});
