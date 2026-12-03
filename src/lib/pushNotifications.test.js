import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false, getPlatform: () => 'web' },
}));
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    register: vi.fn(),
    addListener: vi.fn(),
    removeAllListeners: vi.fn(),
  },
}));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: { createChannel: vi.fn(), schedule: vi.fn() },
}));
vi.mock('./supabaseClient', () => ({
  supabase: { rpc: vi.fn(() => Promise.resolve({ error: null })) },
}));

import { PushNotifications } from '@capacitor/push-notifications';
import { supabase } from './supabaseClient';
import { initPushNotifications, unregisterPushToken } from './pushNotifications';

describe('pushNotifications على المتصفح (no-op)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('initPushNotifications ما تطلبش إذن ولا تسجّلش على الويب', async () => {
    await initPushNotifications({ onOpenPush: () => {} });
    expect(PushNotifications.checkPermissions).not.toHaveBeenCalled();
    expect(PushNotifications.register).not.toHaveBeenCalled();
  });

  it('unregisterPushToken ما تكلمش السيرفر على الويب', async () => {
    await unregisterPushToken();
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(PushNotifications.removeAllListeners).not.toHaveBeenCalled();
  });
});
