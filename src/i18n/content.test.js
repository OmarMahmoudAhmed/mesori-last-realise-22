import { describe, it, expect, vi, beforeEach } from 'vitest';

const rpc = vi.fn();
vi.mock('../lib/supabaseClient', () => ({ supabase: { rpc: (...args) => rpc(...args) } }));

import { fetchContent, fetchBadgeCatalog, getContentLanguage, resetContentCache } from './content';

beforeEach(() => {
  rpc.mockReset();
  resetContentCache();
});

describe('getContentLanguage', () => {
  it('يرجع ar-EG قبل ما i18n يتهيأ', () => {
    expect(getContentLanguage()).toBe('ar-EG');
  });
});

describe('fetchContent', () => {
  it('ينادي get_content مرة واحدة لكل لغة ويخزن النتيجة', async () => {
    rpc.mockResolvedValue({ data: { levels: [] }, error: null });

    await fetchContent('ar-EG');
    await fetchContent('ar-EG');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('get_content', { p_language: 'ar-EG' });

    await fetchContent('en-US');
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenLastCalledWith('get_content', { p_language: 'en-US' });
  });

  it('الطلب الفاشل ما يتخزنش، والطلب التاني يتعمل من جديد', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: new Error('network down') });
    await expect(fetchContent('ar-EG')).rejects.toThrow('network down');

    rpc.mockResolvedValueOnce({ data: { levels: [] }, error: null });
    await fetchContent('ar-EG');
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

describe('fetchBadgeCatalog', () => {
  it('يحوّل الشارات لخريطة id -> title / description', async () => {
    rpc.mockResolvedValue({
      data: { badges: [{ id: 'quiz_10', title: 'Quiz Lover', description: 'You completed 10 quizzes' }] },
      error: null,
    });

    expect(await fetchBadgeCatalog('en-US')).toEqual({
      quiz_10: { title: 'Quiz Lover', description: 'You completed 10 quizzes' },
    });
  });
});
