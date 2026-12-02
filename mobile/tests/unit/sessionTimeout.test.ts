import { describe, it, expect, beforeEach } from 'vitest';
import {
  DEFAULT_SESSION_TIMEOUT_MS,
  SESSION_TIMEOUT_OPTIONS,
  getSavedSessionTimeoutMs,
  saveSessionTimeoutMs,
  formatTimeoutLabel,
  getLastSessionActivity,
  touchSessionActivity,
  clearSessionActivity,
  isSessionIdleExpired,
  getRemainingSessionMs,
  saveSessionTimeoutNotice,
  readSessionTimeoutNotice,
  clearSessionTimeoutNotice,
} from '../../src/utils/sessionTimeout';

describe('Mobile Unit: sessionTimeout config & timestamp helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('defaults to 5 minutes and only persists valid security presets', () => {
    expect(getSavedSessionTimeoutMs()).toBe(DEFAULT_SESSION_TIMEOUT_MS);
    expect(formatTimeoutLabel(DEFAULT_SESSION_TIMEOUT_MS)).toBe('5 minutes');

    const fifteenMin = SESSION_TIMEOUT_OPTIONS.find((o) => o.minutes === 15)!;
    expect(saveSessionTimeoutMs(fifteenMin.ms)).toBe(15 * 60 * 1000);
    expect(getSavedSessionTimeoutMs()).toBe(15 * 60 * 1000);

    // Rejects arbitrary/unsafe values (e.g. 0 or Infinity) and falls back safely
    expect(saveSessionTimeoutMs(0)).toBe(DEFAULT_SESSION_TIMEOUT_MS);
    expect(saveSessionTimeoutMs(999 * 60 * 1000)).toBe(DEFAULT_SESSION_TIMEOUT_MS);
  });

  it('computes idle expiration and remaining duration accurately without false expiry on fresh boot', () => {
    const t0 = 1_700_000_000_000;
    // Missing timestamp should never falsely expire an uninitialized session
    expect(getLastSessionActivity()).toBe(0);
    expect(isSessionIdleExpired(t0, 5 * 60 * 1000)).toBe(false);

    touchSessionActivity(t0);
    expect(getLastSessionActivity()).toBe(t0);
    expect(isSessionIdleExpired(t0 + 4 * 60 * 1000, 5 * 60 * 1000)).toBe(false);
    expect(getRemainingSessionMs(t0 + 4 * 60 * 1000, 5 * 60 * 1000)).toBe(60 * 1000);
    expect(isSessionIdleExpired(t0 + 5 * 60 * 1000, 5 * 60 * 1000)).toBe(true);
    expect(getRemainingSessionMs(t0 + 6 * 60 * 1000, 5 * 60 * 1000)).toBe(0);

    clearSessionActivity();
    expect(getLastSessionActivity()).toBe(0);
  });

  it('stores, reads, and clears session timeout notices in sessionStorage', () => {
    expect(readSessionTimeoutNotice()).toBeNull();
    saveSessionTimeoutNotice({ reason: 'timeout', minutes: 5, at: 123456 });
    expect(readSessionTimeoutNotice()).toEqual({ reason: 'timeout', minutes: 5, at: 123456 });
    clearSessionTimeoutNotice();
    expect(readSessionTimeoutNotice()).toBeNull();
  });
});
