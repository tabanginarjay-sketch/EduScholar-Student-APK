import { Capacitor } from '@capacitor/core';

const NATIVE_API_ORIGIN_STORAGE_KEY = 'eduscholar_native_api_origin';
// Default Android emulator host loopback (points to host PC localhost:5000).
// Users testing on a physical phone over Wi-Fi or cloud server can update this in-app.
const DEFAULT_ANDROID_ORIGIN = 'http://10.0.2.2:5000';

export function isNativeMobileApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function normalizeOrigin(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  const withoutApi = trimmed.replace(/\/api$/i, '');
  if (/^https?:\/\//i.test(withoutApi)) {
    return withoutApi;
  }
  return `http://${withoutApi}`;
}

export function getSavedNativeApiOrigin(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeOrigin(localStorage.getItem(NATIVE_API_ORIGIN_STORAGE_KEY) || '');
  } catch {
    return '';
  }
}

export function setSavedNativeApiOrigin(origin: string): string {
  const normalized = normalizeOrigin(origin);
  if (typeof window !== 'undefined') {
    try {
      if (normalized) {
        localStorage.setItem(NATIVE_API_ORIGIN_STORAGE_KEY, normalized);
      } else {
        localStorage.removeItem(NATIVE_API_ORIGIN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function resolveApiBaseUrl(): string {
  const envUrl = (import.meta as any).env?.VITE_API_URL as string | undefined;

  if (!isNativeMobileApp()) {
    return envUrl || '/api';
  }

  const savedOrigin = getSavedNativeApiOrigin();
  if (savedOrigin) {
    return `${savedOrigin}/api`;
  }

  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }

  return `${DEFAULT_ANDROID_ORIGIN}/api`;
}

export function resolveWebSocketUrl(): string {
  if (!isNativeMobileApp()) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host =
      window.location.hostname === 'localhost' ? 'localhost:5000' : window.location.host;
    return `${protocol}//${host}/ws`;
  }

  const apiBase = resolveApiBaseUrl().replace(/\/api$/i, '');
  try {
    const parsed = new URL(apiBase);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}/ws`;
  } catch {
    return 'ws://10.0.2.2:5000/ws';
  }
}
