import { describe, it, expect } from 'vitest';
import { notificationTitle, notificationBody, notificationSenderName } from './notificationText';

const t = (key, params = {}) => `${key}:${params.name ?? ''}`;

describe('notificationText', () => {
  it('prefers i18n keys for new message notifications', () => {
    const n = {
      type: 'message',
      title: 'رسالة جديدة من أحمد',
      body: 'مرحبا',
      title_key: 'notifications.newMessageFrom',
      title_params: { name: 'Ahmed' },
    };
    expect(notificationTitle(n, t)).toBe('notifications.newMessageFrom:Ahmed');
    expect(notificationBody(n, t)).toBe('مرحبا');
    expect(notificationSenderName(n)).toBe('Ahmed');
  });

  it('localizes both title and body for match invites', () => {
    const n = {
      type: 'match_invite',
      title: 'دعوة مباراة من منى',
      body: 'اضغط للقبول والبدء فوراً',
      title_key: 'notifications.matchInviteFrom',
      title_params: { name: 'Mona' },
      body_key: 'notifications.matchInviteBody',
    };
    expect(notificationTitle(n, t)).toBe('notifications.matchInviteFrom:Mona');
    expect(notificationBody(n, t)).toBe('notifications.matchInviteBody:');
    expect(notificationSenderName(n)).toBe('Mona');
  });

  it('falls back to stored Arabic text for old rows', () => {
    const n = { type: 'message', title: 'رسالة جديدة من أحمد', body: 'مرحبا' };
    expect(notificationTitle(n, t)).toBe('رسالة جديدة من أحمد');
    expect(notificationBody(n, t)).toBe('مرحبا');
    expect(notificationSenderName(n)).toBe('أحمد');
  });

  it('handles empty notifications safely', () => {
    expect(notificationTitle(null, t)).toBe('');
    expect(notificationBody(undefined, t)).toBe('');
    expect(notificationSenderName(null)).toBe('');
  });
});
