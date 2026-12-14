import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

const STORAGE_KEY = 'eduscholar_mobile_api_origin';
// The shared EduScholar backend that the web portal also uses, so mobile and web read the same data.
// Can be overridden anytime via Settings -> Backend Server.
const DEFAULT_NATIVE_ORIGIN = 'https://eduscholar-app.vercel.app';

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function normalizeOrigin(raw: string): string {
  const cleaned = raw.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
  if (!cleaned) return '';
  return /^https?:\/\//i.test(cleaned) ? cleaned : `http://${cleaned}`;
}

export function getSavedServerOrigin(): string {
  try {
    return normalizeOrigin(localStorage.getItem(STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function saveServerOrigin(raw: string): string {
  const normalized = normalizeOrigin(raw);
  try {
    if (normalized) localStorage.setItem(STORAGE_KEY, normalized);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function resolveApiBaseUrl(): string {
  const saved = getSavedServerOrigin();
  if (saved) return `${saved}/api`;

  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }

  if (isNativeAndroid()) {
    return `${DEFAULT_NATIVE_ORIGIN}/api`;
  }

  return '/api';
}

export function resolveWebSocketUrl(): string {
  const saved = getSavedServerOrigin();
  if (saved) {
    try {
      const u = new URL(saved);
      if (u.hostname.endsWith('.vercel.app')) return '';
      return `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}/ws`;
    } catch {
      return '';
    }
  }

  const envUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    try {
      const u = new URL(envUrl);
      if (u.hostname.endsWith('.vercel.app')) return '';
      return `${u.protocol === 'https:' ? 'wss:' : 'ws:'}//${u.host}/ws`;
    } catch {
      // fall through
    }
  }

  if (isNativeAndroid()) {
    // Default native origin is Vercel serverless (no persistent WebSockets)
    return '';
  }

  if (window.location.hostname.endsWith('.vercel.app')) {
    return '';
  }

  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.hostname === 'localhost' ? 'localhost:5000' : window.location.host;
  return `${proto}//${host}/ws`;
}

const HAPTICS_ENABLED_KEY = 'eduscholar_mobile_haptics_enabled';

export function getSavedHapticsEnabled(): boolean {
  try {
    const raw = localStorage.getItem(HAPTICS_ENABLED_KEY);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function saveHapticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(HAPTICS_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function canVibrate(): boolean {
  if (!isNativeAndroid()) return false;
  if (!getSavedHapticsEnabled()) return false;
  try {
    if (typeof document !== 'undefined' && document.documentElement.getAttribute('data-motion') === 'reduced') {
      return false;
    }
  } catch {
    // ignore
  }
  return true;
}

export function tapHaptic(): void {
  if (!canVibrate()) return;
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

export function hapticSuccess(): void {
  if (!canVibrate()) return;
  Haptics.notification({ type: NotificationType.Success }).catch(() => {});
}

export function hapticWarning(): void {
  if (!canVibrate()) return;
  Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
}

export function hapticError(): void {
  if (!canVibrate()) return;
  Haptics.notification({ type: NotificationType.Error }).catch(() => {});
}

export function hapticSelection(): void {
  if (!canVibrate()) return;
  Haptics.selectionStart()
    .then(() => Haptics.selectionChanged())
    .then(() => Haptics.selectionEnd())
    .catch(() => {
      Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
    });
}
