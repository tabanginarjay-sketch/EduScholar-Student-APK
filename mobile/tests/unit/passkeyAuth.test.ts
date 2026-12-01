import { describe, it, expect, afterEach } from 'vitest';
import {
  detectPasskeyPlatform,
  getLocalPasskeyHint,
  saveLocalPasskeyHint,
  clearLocalPasskeyHint,
  checkPasskeyCapability,
} from '../../src/utils/passkeyAuth';

describe('Mobile Unit: passkeyAuth platform detection & local hint persistence', () => {
  const originalUA = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
  const originalTouch = Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');
  const originalSecure = Object.getOwnPropertyDescriptor(window, 'isSecureContext');

  afterEach(() => {
    if (originalUA) Object.defineProperty(navigator, 'userAgent', originalUA);
    if (originalTouch) Object.defineProperty(navigator, 'maxTouchPoints', originalTouch);
    if (originalSecure) Object.defineProperty(window, 'isSecureContext', originalSecure);
    localStorage.clear();
  });

  it('detects iPhone / iPadOS Face ID & Touch ID branding accurately', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15',
      configurable: true,
    });
    expect(detectPasskeyPlatform()).toMatchObject({
      platform: 'ios',
      shortLabel: 'Face ID',
      buttonLabel: 'Sign in with Face ID',
    });

    // iPadOS desktop-class Safari UA (Macintosh + maxTouchPoints > 1)
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      configurable: true,
    });
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
    expect(detectPasskeyPlatform()).toMatchObject({
      platform: 'ios',
      deviceDefaultName: 'iPad (Face ID / Touch ID)',
    });
  });

  it('detects Android Fingerprint / Face Unlock and extracts device model cleanly', () => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/128.0.0.0 Mobile',
      configurable: true,
    });
    expect(detectPasskeyPlatform()).toMatchObject({
      platform: 'android',
      shortLabel: 'Fingerprint',
      buttonLabel: 'Sign in with Fingerprint',
      deviceDefaultName: 'SM-S918B (Fingerprint)',
    });
  });

  it('saves, reads, and clears local passkey enrollment hints', () => {
    expect(getLocalPasskeyHint()).toBeNull();
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-01T12:00:00Z',
      deviceName: 'iPhone (Face ID)',
      email: 'synthetic.scholar@qcu.edu.ph',
    });
    expect(getLocalPasskeyHint()).toMatchObject({
      deviceName: 'iPhone (Face ID)',
      email: 'synthetic.scholar@qcu.edu.ph',
    });
    clearLocalPasskeyHint();
    expect(getLocalPasskeyHint()).toBeNull();
  });

  it('reports unsupported cleanly when running in an insecure HTTP context', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true });
    const cap = await checkPasskeyCapability();
    expect(cap.supported).toBe(false);
    expect(cap.platformAuthenticator).toBe(false);
    expect(cap.reasonIfUnsupported).toMatch(/HTTPS/i);
  });
});
