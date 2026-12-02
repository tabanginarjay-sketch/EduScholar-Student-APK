/**
 * Centralized inactivity session timeout settings & timestamp persistence for EduScholar Mobile.
 *
 * Security design:
 * - Default inactivity timeout is 2 minutes for strict mobile banking-style security.
 * - Allowed user-selectable durations: 2m, 5m, 10m, or 15m (no insecure "Never" option).
 * - Warning countdown appears 30 seconds before automatic lock/sign-out.
 * - Tracks `lastActive` timestamp in localStorage so mobile screen-off / background suspension
 *   still enforces timeout immediately upon returning to the app.
 */

export const SESSION_TIMEOUT_MS_KEY = 'eduscholar_mobile_session_timeout_ms';
export const SESSION_LAST_ACTIVE_KEY = 'eduscholar_mobile_last_active';
export const SESSION_TIMEOUT_NOTICE_KEY = 'eduscholar_mobile_timeout_notice';
export const SESSION_LOCKED_KEY = 'eduscholar_mobile_session_locked';
export const SESSION_LOCK_REASON_KEY = 'eduscholar_mobile_lock_reason';
export const SESSION_TIMEOUT_CONFIG_EVENT = 'eduscholar:session-timeout-config';

export interface SessionTimeoutOption {
  minutes: number;
  ms: number;
  shortLabel: string;
  label: string;
}

export const SESSION_TIMEOUT_OPTIONS: readonly SessionTimeoutOption[] = [
  { minutes: 2, ms: 2 * 60 * 1000, shortLabel: '2m', label: '2 minutes' },
  { minutes: 5, ms: 5 * 60 * 1000, shortLabel: '5m', label: '5 minutes' },
  { minutes: 10, ms: 10 * 60 * 1000, shortLabel: '10m', label: '10 minutes' },
  { minutes: 15, ms: 15 * 60 * 1000, shortLabel: '15m', label: '15 minutes' },
] as const;

export const DEFAULT_SESSION_TIMEOUT_MS = 2 * 60 * 1000;
export const SESSION_WARNING_WINDOW_MS = 30 * 1000;

export interface SessionTimeoutNotice {
  reason: 'timeout' | 'manual';
  minutes: number;
  at: number;
}

const VALID_TIMEOUT_MS = new Set(SESSION_TIMEOUT_OPTIONS.map((o) => o.ms));

export function getSavedSessionTimeoutMs(): number {
  try {
    const raw = Number(localStorage.getItem(SESSION_TIMEOUT_MS_KEY) || 0);
    if (VALID_TIMEOUT_MS.has(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SESSION_TIMEOUT_MS;
}

export function saveSessionTimeoutMs(ms: number): number {
  const normalized = VALID_TIMEOUT_MS.has(ms) ? ms : DEFAULT_SESSION_TIMEOUT_MS;
  try {
    localStorage.setItem(SESSION_TIMEOUT_MS_KEY, String(normalized));
    window.dispatchEvent(
      new CustomEvent(SESSION_TIMEOUT_CONFIG_EVENT, { detail: { timeoutMs: normalized } })
    );
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function formatTimeoutLabel(ms: number): string {
  const match = SESSION_TIMEOUT_OPTIONS.find((o) => o.ms === ms);
  if (match) return match.label;
  const mins = Math.max(1, Math.round(ms / 60000));
  return `${mins} minute${mins === 1 ? '' : 's'}`;
}

export function getLastSessionActivity(): number {
  try {
    const raw = Number(localStorage.getItem(SESSION_LAST_ACTIVE_KEY) || 0);
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  } catch {
    return 0;
  }
}

export function touchSessionActivity(now = Date.now()): number {
  try {
    localStorage.setItem(SESSION_LAST_ACTIVE_KEY, String(now));
  } catch {
    // ignore storage errors
  }
  return now;
}

export function clearSessionActivity(): void {
  try {
    localStorage.removeItem(SESSION_LAST_ACTIVE_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Returns true ONLY if a recorded `lastActive` timestamp exists AND elapsed idle time
 * has reached or exceeded the configured inactivity timeout.
 */
export function isSessionIdleExpired(now = Date.now(), timeoutMs = getSavedSessionTimeoutMs()): boolean {
  const lastActive = getLastSessionActivity();
  if (!lastActive) return false;
  return now - lastActive >= timeoutMs;
}

export function getRemainingSessionMs(now = Date.now(), timeoutMs = getSavedSessionTimeoutMs()): number {
  const lastActive = getLastSessionActivity();
  if (!lastActive) return timeoutMs;
  return Math.max(0, timeoutMs - (now - lastActive));
}

export function saveSessionTimeoutNotice(notice: SessionTimeoutNotice): void {
  try {
    sessionStorage.setItem(SESSION_TIMEOUT_NOTICE_KEY, JSON.stringify(notice));
  } catch {
    // ignore storage errors
  }
}

export function readSessionTimeoutNotice(): SessionTimeoutNotice | null {
  try {
    const raw = sessionStorage.getItem(SESSION_TIMEOUT_NOTICE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SessionTimeoutNotice>;
    if (parsed?.reason !== 'timeout' && parsed?.reason !== 'manual') return null;
    return {
      reason: parsed.reason,
      minutes: Number(parsed.minutes || Math.round(getSavedSessionTimeoutMs() / 60000)),
      at: Number(parsed.at || Date.now()),
    };
  } catch {
    return null;
  }
}

export function clearSessionTimeoutNotice(): void {
  try {
    sessionStorage.removeItem(SESSION_TIMEOUT_NOTICE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isSessionLockedStored(): boolean {
  try {
    return localStorage.getItem(SESSION_LOCKED_KEY) === '1';
  } catch {
    return false;
  }
}

export function getSessionLockReason(): 'timeout' | 'manual' {
  try {
    const raw = localStorage.getItem(SESSION_LOCK_REASON_KEY);
    return raw === 'manual' ? 'manual' : 'timeout';
  } catch {
    return 'timeout';
  }
}

export function setSessionLockedStored(locked: boolean, reason: 'timeout' | 'manual' = 'timeout'): void {
  try {
    if (locked) {
      localStorage.setItem(SESSION_LOCKED_KEY, '1');
      localStorage.setItem(SESSION_LOCK_REASON_KEY, reason);
    } else {
      localStorage.removeItem(SESSION_LOCKED_KEY);
      localStorage.removeItem(SESSION_LOCK_REASON_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
