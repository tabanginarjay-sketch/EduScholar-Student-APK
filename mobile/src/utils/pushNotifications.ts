import { PushNotifications } from '@capacitor/push-notifications';
import { isNativeAndroid } from './serverConfig';
import { registerPushToken, unregisterPushToken } from '../api/endpoints';

export interface NotificationPreferences {
  push_enabled: boolean;
  scholarship_updates: boolean;
  application_updates: boolean;
  document_reminders: boolean;
  announcements: boolean;
  support_messages: boolean;
  sound_enabled: boolean;
  vibration_enabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  push_enabled: true,
  scholarship_updates: true,
  application_updates: true,
  document_reminders: true,
  announcements: true,
  support_messages: true,
  sound_enabled: true,
  vibration_enabled: true,
};

export type PushPermissionState = 'granted' | 'denied' | 'prompt' | 'unsupported';

const PUSH_TOKEN_KEY = 'eduscholar_mobile_fcm_token';
const PUSH_PROMPTED_KEY = 'eduscholar_mobile_push_prompted_v1';
const DEVICE_ID_KEY = 'eduscholar_mobile_push_device_id';
// Only invoke native FCM PushNotifications when Firebase google-services.json is bundled
function isNativeFcmEnabled(): boolean {
  return import.meta.env.VITE_ENABLE_NATIVE_FCM === 'true';
}

const SAFE_STUDENT_ROUTES = [
  '/home',
  '/applications',
  '/tracker',
  '/vault',
  '/opportunities',
  '/scholar-id',
  '/notifications',
  '/announcements',
  '/messages',
  '/renewal',
  '/schedule',
  '/history',
  '/settings',
  '/profile',
];

/**
 * Maps a notification's backend `link`, `category`, and `title` to a safe, valid
 * in-app student route so tapping any system or in-app alert opens the right screen.
 */
export function resolveNotificationRoute(
  link?: string | null,
  category?: string | null,
  title?: string | null
): string {
  const rawLink = String(link || '').trim();
  if (rawLink && SAFE_STUDENT_ROUTES.some((r) => rawLink === r || rawLink.startsWith(`${r}?`))) {
    return rawLink;
  }

  const hay = `${category || ''} ${title || ''}`.toLowerCase();
  if (/(document|vault|resubmit|reject|cor|cog|grade|id\s*verification)/.test(hay)) {
    return '/vault';
  }
  if (/(support|ticket|message|chat|reply|help\s*desk)/.test(hay)) {
    return '/messages';
  }
  if (/(announce|advisory|bulletin|memo)/.test(hay)) {
    return '/announcements';
  }
  if (/(renewal)/.test(hay)) {
    return '/renewal';
  }
  if (/(opportunit|bursary|work.?study|new\s+scholarship|deadline)/.test(hay)) {
    return '/opportunities';
  }
  if (/(scholar\s*id|qr)/.test(hay)) {
    return '/scholar-id';
  }
  if (/(award|approv|disburs|application|status|stage|endorse)/.test(hay)) {
    return '/tracker';
  }
  return '/notifications';
}

export function getStoredPushToken(): string | null {
  try {
    return localStorage.getItem(PUSH_TOKEN_KEY);
  } catch {
    return null;
  }
}

function saveStoredPushToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(PUSH_TOKEN_KEY, token);
    else localStorage.removeItem(PUSH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function hasPromptedPushPermission(): boolean {
  try {
    return localStorage.getItem(PUSH_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}

function markPushPermissionPrompted(): void {
  try {
    localStorage.setItem(PUSH_PROMPTED_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function getOrCreatePushDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `android-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return `android-${Date.now().toString(36)}`;
  }
}

export async function checkNativePushPermission(): Promise<PushPermissionState> {
  if (!isNativeAndroid()) return 'unsupported';
  try {
    const perm = await PushNotifications.checkPermissions();
    if (perm.receive === 'granted') return 'granted';
    if (perm.receive === 'denied') return 'denied';
    return 'prompt';
  } catch {
    return 'unsupported';
  }
}

/**
 * Checks Android notification permission and registers with FCM without nagging.
 * - On fresh install, prompts at most once unless `forcePrompt` is explicitly passed
 *   (e.g., when the student taps the Enable Push switch in Settings).
 */
export async function ensureNativePushRegistration(options?: {
  requestIfNeeded?: boolean;
  forcePrompt?: boolean;
}): Promise<{ status: 'registered' | 'denied' | 'unsupported' | 'skipped' | 'error' }> {
  if (!isNativeAndroid() || !isNativeFcmEnabled()) return { status: 'unsupported' };
  try {
    const current = await PushNotifications.checkPermissions();
    let receive = current.receive;

    if (receive !== 'granted') {
      const canAsk =
        Boolean(options?.forcePrompt) ||
        (Boolean(options?.requestIfNeeded) && !hasPromptedPushPermission() && receive !== 'denied');
      if (!canAsk) {
        return { status: receive === 'denied' ? 'denied' : 'skipped' };
      }
      markPushPermissionPrompted();
      const requested = await PushNotifications.requestPermissions();
      receive = requested.receive;
    }

    if (receive !== 'granted') {
      return { status: 'denied' };
    }

    await PushNotifications.register();
    return { status: 'registered' };
  } catch {
    return { status: 'error' };
  }
}

export async function syncPushTokenToBackend(token: string): Promise<boolean> {
  const clean = String(token || '').trim();
  if (!clean || clean.length < 20) return false;
  saveStoredPushToken(clean);
  try {
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const modelMatch = ua.match(/Android [^;]+;\s*([^)]+)\)/i);
    const deviceName = modelMatch?.[1]?.trim()?.slice(0, 80) || 'Android Device';
    await registerPushToken({
      token: clean,
      platform: 'android',
      deviceId: getOrCreatePushDeviceId(),
      deviceName,
    });
    return true;
  } catch {
    return false;
  }
}

export async function unregisterCurrentDevicePush(): Promise<void> {
  const token = getStoredPushToken();
  saveStoredPushToken(null);
  try {
    if (token) {
      await unregisterPushToken(token);
    }
  } catch {
    // ignore network errors during logout
  }
}

export interface NativePushCallbacks {
  onForegroundNotification?: (payload: {
    title: string;
    body: string;
    route: string;
    category?: string;
  }) => void;
  onNotificationTap?: (payload: { route: string; category?: string }) => void;
  onTokenSynced?: (token: string) => void;
}

/**
 * Registers Capacitor PushNotifications listeners for token registration/refresh,
 * foreground delivery, and background/terminated tap deep-linking.
 * Returns a clean teardown callback removing all native listeners.
 */
export async function bindNativePushListeners(
  callbacks: NativePushCallbacks
): Promise<() => void> {
  if (!isNativeAndroid() || !isNativeFcmEnabled()) return () => {};

  const handles: Array<{ remove: () => Promise<void> }> = [];
  const seenNotificationIds = new Set<string>();

  try {
    handles.push(
      await PushNotifications.addListener('registration', (tokenObj) => {
        const value = tokenObj?.value;
        if (!value) return;
        void syncPushTokenToBackend(value).then((ok) => {
          if (ok) callbacks.onTokenSynced?.(value);
        });
      })
    );

    handles.push(
      await PushNotifications.addListener('registrationError', () => {
        // Silently degrade when google-services.json or Google Play Services is unavailable
      })
    );

    handles.push(
      await PushNotifications.addListener('pushNotificationReceived', (notification) => {
        const data = (notification?.data || {}) as Record<string, string>;
        const dedupId = data.dedupKey || data.notificationId || notification.id;
        if (dedupId && seenNotificationIds.has(dedupId)) return;
        if (dedupId) {
          seenNotificationIds.add(dedupId);
          if (seenNotificationIds.size > 40) {
            const first = seenNotificationIds.values().next().value;
            if (first) seenNotificationIds.delete(first);
          }
        }

        const title = notification.title || data.title || 'EduScholar Update';
        const body = notification.body || data.body || '';
        const route = resolveNotificationRoute(data.route || data.link, data.category, title);
        callbacks.onForegroundNotification?.({
          title,
          body,
          route,
          category: data.category,
        });
      })
    );

    handles.push(
      await PushNotifications.addListener('pushNotificationActionPerformed', (action) => {
        const notif = action?.notification;
        const data = (notif?.data || {}) as Record<string, string>;
        const route = resolveNotificationRoute(data.route || data.link, data.category, notif?.title);
        callbacks.onNotificationTap?.({
          route,
          category: data.category,
        });
      })
    );
  } catch {
    // Graceful degradation if native plugin bridge is not active
  }

  return () => {
    for (const h of handles) {
      void h.remove().catch(() => {});
    }
  };
}
