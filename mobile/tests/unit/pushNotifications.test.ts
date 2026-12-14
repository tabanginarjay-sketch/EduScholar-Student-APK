import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mocks = vi.hoisted(() => ({
  isNativeAndroid: vi.fn(),
  listeners: new Map<string, (payload: any) => void>(),
  pushPlugin: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    register: vi.fn(),
    addListener: vi.fn(),
  },
  endpoints: {
    registerPushToken: vi.fn(),
    unregisterPushToken: vi.fn(),
  },
}));

vi.mock('../../src/utils/serverConfig', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/serverConfig')>();
  return {
    ...actual,
    isNativeAndroid: mocks.isNativeAndroid,
  };
});

vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: mocks.pushPlugin,
}));

vi.mock('../../src/api/endpoints', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/endpoints')>();
  return {
    ...actual,
    registerPushToken: mocks.endpoints.registerPushToken,
    unregisterPushToken: mocks.endpoints.unregisterPushToken,
  };
});

import {
  resolveNotificationRoute,
  ensureNativePushRegistration,
  bindNativePushListeners,
  unregisterCurrentDevicePush,
  getStoredPushToken,
  hasPromptedPushPermission,
} from '../../src/utils/pushNotifications';

describe('Mobile Unit: Native Android Push Notifications & Deep-Link Routing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_ENABLE_NATIVE_FCM', 'true');
    localStorage.clear();
    mocks.listeners.clear();
    mocks.isNativeAndroid.mockReturnValue(true);
    mocks.pushPlugin.addListener.mockImplementation(async (event: string, cb: (p: any) => void) => {
      mocks.listeners.set(event, cb);
      return {
        remove: vi.fn(async () => {
          mocks.listeners.delete(event);
        }),
      };
    });
    mocks.endpoints.registerPushToken.mockResolvedValue({ data: { success: true } });
    mocks.endpoints.unregisterPushToken.mockResolvedValue({ data: { success: true } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    localStorage.clear();
  });

  it('safely skips native FCM calls when VITE_ENABLE_NATIVE_FCM is not enabled', async () => {
    vi.stubEnv('VITE_ENABLE_NATIVE_FCM', 'false');
    const res = await ensureNativePushRegistration({ requestIfNeeded: true });
    expect(res.status).toBe('unsupported');
    expect(mocks.pushPlugin.checkPermissions).not.toHaveBeenCalled();
    expect(mocks.pushPlugin.register).not.toHaveBeenCalled();
  });

  it('routes every notification category safely to the matching student screen and blocks admin routes', () => {
    expect(resolveNotificationRoute('/vault', 'document_review', 'Document Rejected')).toBe('/vault');
    expect(resolveNotificationRoute('/applications', 'scholarship_award', 'Approved')).toBe('/applications');
    expect(resolveNotificationRoute('/admin/review-queue', 'document_review', 'Resubmit COR')).toBe('/vault');
    expect(resolveNotificationRoute(null, 'support_ticket', 'Reply from Aid Desk')).toBe('/messages');
    expect(resolveNotificationRoute(null, 'announcement', 'QCYDO Bulletin')).toBe('/announcements');
    expect(resolveNotificationRoute(null, 'renewal', 'Upcoming Renewal Deadline')).toBe('/renewal');
    expect(resolveNotificationRoute(null, 'scholarship', 'New Scholarship Open')).toBe('/opportunities');
  });

  it('requests notification permission at most once automatically and handles permission denied cleanly', async () => {
    mocks.pushPlugin.checkPermissions.mockResolvedValue({ receive: 'prompt' });
    mocks.pushPlugin.requestPermissions.mockResolvedValue({ receive: 'denied' });

    const first = await ensureNativePushRegistration({ requestIfNeeded: true });
    expect(first.status).toBe('denied');
    expect(hasPromptedPushPermission()).toBe(true);
    expect(mocks.pushPlugin.requestPermissions).toHaveBeenCalledTimes(1);

    // Second automatic attempt must NOT re-prompt the user
    const second = await ensureNativePushRegistration({ requestIfNeeded: true });
    expect(second.status).toBe('skipped');
    expect(mocks.pushPlugin.requestPermissions).toHaveBeenCalledTimes(1);
    expect(mocks.pushPlugin.register).not.toHaveBeenCalled();
  });

  it('syncs refreshed FCM tokens to backend, deduplicates foreground bursts, routes taps, and invalidates token on logout', async () => {
    const onForeground = vi.fn();
    const onTap = vi.fn();
    const onTokenSynced = vi.fn();

    const teardown = await bindNativePushListeners({
      onForegroundNotification: onForeground,
      onNotificationTap: onTap,
      onTokenSynced,
    });

    // Simulate FCM token registration / refresh
    const fakeToken = 'fcm-device-token-android-1234567890abcdef';
    mocks.listeners.get('registration')?.({ value: fakeToken });
    await vi.waitFor(() => {
      expect(mocks.endpoints.registerPushToken).toHaveBeenCalledWith(
        expect.objectContaining({ token: fakeToken, platform: 'android' })
      );
      expect(onTokenSynced).toHaveBeenCalledWith(fakeToken);
    });
    expect(getStoredPushToken()).toBe(fakeToken);

    // Simulate duplicate foreground notifications with identical dedupKey
    const fgPayload = {
      id: 'n-1',
      title: 'Document Approved',
      body: 'Your COR has been verified.',
      data: { route: '/vault', category: 'document_review', dedupKey: 'doc-1-verified' },
    };
    mocks.listeners.get('pushNotificationReceived')?.(fgPayload);
    mocks.listeners.get('pushNotificationReceived')?.(fgPayload);
    expect(onForeground).toHaveBeenCalledTimes(1);
    expect(onForeground).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Document Approved', route: '/vault' })
    );

    // Simulate user tapping notification from background / tray
    mocks.listeners.get('pushNotificationActionPerformed')?.({
      notification: {
        title: 'Scholarship Approved',
        data: { route: '/applications', category: 'application' },
      },
    });
    expect(onTap).toHaveBeenCalledWith({ route: '/applications', category: 'application' });

    // Logout unregisters token cleanly
    await unregisterCurrentDevicePush();
    expect(mocks.endpoints.unregisterPushToken).toHaveBeenCalledWith(fakeToken);
    expect(getStoredPushToken()).toBeNull();

    teardown();
  });
});
