import {
  startRegistration,
  startAuthentication,
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
} from '@simplewebauthn/browser';
import {
  getPasskeyRegisterOptions,
  verifyPasskeyRegistration,
  getPasskeyLoginOptions,
  verifyPasskeyLogin,
  type PasskeyRecord,
} from '../api/endpoints';
import { isNativeAndroid } from './serverConfig';
import type { StudentUser } from '../types';

const PASSKEY_HINT_KEY = 'eduscholar_mobile_passkey_hint';

export type PasskeyPlatformKind = 'ios' | 'android' | 'macos' | 'windows' | 'other';

export interface PasskeyCapability {
  supported: boolean;
  platformAuthenticator: boolean;
  platform: PasskeyPlatformKind;
  biometricLabel: string;
  shortLabel: string;
  buttonLabel: string;
  deviceDefaultName: string;
  reasonIfUnsupported?: string;
}

export interface PasskeyLocalHint {
  enrolledAt: string;
  deviceName: string;
  email?: string;
}

export class PasskeyCancelledError extends Error {
  constructor(message = 'Biometric sign-in was cancelled.') {
    super(message);
    this.name = 'PasskeyCancelledError';
  }
}

export function detectPasskeyPlatform(): {
  platform: PasskeyPlatformKind;
  biometricLabel: string;
  shortLabel: string;
  buttonLabel: string;
  deviceDefaultName: string;
} {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIPadOS =
    typeof navigator !== 'undefined' &&
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;

  if (/iPhone|iPad|iPod/i.test(ua) || isIPadOS) {
    const isIPad = /iPad/i.test(ua) || isIPadOS;
    return {
      platform: 'ios',
      biometricLabel: 'Face ID / Touch ID',
      shortLabel: 'Face ID',
      buttonLabel: 'Sign in with Face ID',
      deviceDefaultName: isIPad ? 'iPad (Face ID / Touch ID)' : 'iPhone (Face ID)',
    };
  }

  if (/Android/i.test(ua) || isNativeAndroid()) {
    const modelMatch = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
    const model = modelMatch?.[1]?.trim();
    return {
      platform: 'android',
      biometricLabel: 'Fingerprint / Face Unlock',
      shortLabel: 'Fingerprint',
      buttonLabel: 'Sign in with Fingerprint',
      deviceDefaultName:
        model && !/^K$/i.test(model)
          ? `${model} (Fingerprint)`
          : 'Android Phone (Fingerprint)',
    };
  }

  if (/Macintosh|Mac OS X/i.test(ua)) {
    return {
      platform: 'macos',
      biometricLabel: 'Touch ID / Passkey',
      shortLabel: 'Touch ID',
      buttonLabel: 'Sign in with Touch ID',
      deviceDefaultName: 'Mac (Touch ID Passkey)',
    };
  }

  if (/Windows/i.test(ua)) {
    return {
      platform: 'windows',
      biometricLabel: 'Windows Hello / Passkey',
      shortLabel: 'Passkey',
      buttonLabel: 'Sign in with Passkey',
      deviceDefaultName: 'Windows PC (Windows Hello)',
    };
  }

  return {
    platform: 'other',
    biometricLabel: 'Biometric Passkey',
    shortLabel: 'Passkey',
    buttonLabel: 'Sign in with Passkey',
    deviceDefaultName: 'Trusted Passkey Device',
  };
}

export function getLocalPasskeyHint(): PasskeyLocalHint | null {
  try {
    const raw = localStorage.getItem(PASSKEY_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PasskeyLocalHint>;
    if (!parsed?.enrolledAt || !parsed?.deviceName) return null;
    return {
      enrolledAt: String(parsed.enrolledAt),
      deviceName: String(parsed.deviceName),
      email: parsed.email ? String(parsed.email).toLowerCase().trim() : undefined,
    };
  } catch {
    return null;
  }
}

export function getValidPasskeyHintForAccount(email?: string | null): PasskeyLocalHint | null {
  const hint = getLocalPasskeyHint();
  const normalized = email?.toLowerCase().trim();
  if (!hint || !hint.email || !normalized) return null;
  return hint.email === normalized ? hint : null;
}

export function saveLocalPasskeyHint(hint: PasskeyLocalHint): void {
  try {
    localStorage.setItem(
      PASSKEY_HINT_KEY,
      JSON.stringify({
        ...hint,
        email: hint.email ? hint.email.toLowerCase().trim() : undefined,
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function clearLocalPasskeyHint(): void {
  try {
    localStorage.removeItem(PASSKEY_HINT_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function checkPasskeyCapability(): Promise<PasskeyCapability> {
  const info = detectPasskeyPlatform();

  // Inside the native Android Capacitor WebView (http://localhost), WebAuthn browser passkeys
  // cannot match the remote HTTPS Relying Party ID; native Android uses BiometricPrompt + Keystore instead.
  if (isNativeAndroid()) {
    return {
      ...info,
      supported: false,
      platformAuthenticator: false,
      reasonIfUnsupported:
        'Browser WebAuthn passkeys are not used inside the Android app. Use Native Android Biometric Login instead.',
    };
  }

  const isSecure = typeof window !== 'undefined' && Boolean(window.isSecureContext);

  if (!isSecure) {
    return {
      ...info,
      supported: false,
      platformAuthenticator: false,
      reasonIfUnsupported: 'Passkeys require a secure HTTPS connection.',
    };
  }

  const supported = browserSupportsWebAuthn();
  if (!supported) {
    return {
      ...info,
      supported: false,
      platformAuthenticator: false,
      reasonIfUnsupported: 'This browser does not support biometric passkeys yet.',
    };
  }

  let platformAuthenticator = false;
  try {
    platformAuthenticator = await platformAuthenticatorIsAvailable();
  } catch {
    platformAuthenticator = false;
  }

  return {
    ...info,
    supported: true,
    platformAuthenticator,
    reasonIfUnsupported: platformAuthenticator
      ? undefined
      : `Enable ${info.biometricLabel} or a screen lock in your device settings to use passkeys.`,
  };
}

function mapWebAuthnError(err: any, mode: 'register' | 'login', label: string): Error {
  const name = String(err?.name || '');
  const code = String(err?.code || '');
  const msg = String(err?.message || '');

  if (
    name === 'NotAllowedError' ||
    name === 'AbortError' ||
    code === 'ERROR_CEREMONY_ABORTED' ||
    /cancel|abort|not allowed|timed out/i.test(msg)
  ) {
    return new PasskeyCancelledError(
      mode === 'register'
        ? `${label} setup was cancelled.`
        : `${label} sign-in was cancelled or no saved passkey was selected.`
    );
  }

  if (name === 'InvalidStateError' || code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED') {
    return new Error(
      'This device already has an active EduScholar passkey. You can use it right away on the Sign In screen.'
    );
  }

  if (name === 'SecurityError' || /rp id|origin|insecure/i.test(msg)) {
    return new Error('Passkeys require opening EduScholar over its official HTTPS link.');
  }

  if (err?.response?.data?.message) {
    return new Error(err.response.data.message);
  }

  return new Error(
    mode === 'register'
      ? `Could not enable ${label} on this device right now. Please try again.`
      : `Could not complete ${label} sign-in. Sign in with your email first, then enable Passkey in Settings.`
  );
}

/**
 * Enrolls the authenticated student's current device with a hardware-backed FIDO2 Passkey:
 * - iPhone / iPad -> Apple Face ID / Touch ID (iCloud Keychain passkey)
 * - Android -> Fingerprint Scanner / Face Unlock (Google Password Manager passkey)
 * - Desktop -> Windows Hello / macOS Touch ID
 */
export async function enrollDevicePasskey(studentEmail?: string): Promise<PasskeyRecord> {
  // Keep synchronous checks only before WebAuthn to preserve iOS Safari user-gesture token
  const info = detectPasskeyPlatform();
  if (isNativeAndroid()) {
    throw new Error(
      'Use Native Android Biometric Login inside the Android app instead of browser passkeys.'
    );
  }
  if (typeof window === 'undefined' || !window.isSecureContext) {
    throw new Error('Passkeys require a secure HTTPS connection.');
  }
  if (!browserSupportsWebAuthn()) {
    throw new Error('This browser does not support biometric passkeys yet.');
  }

  try {
    const optRes = await getPasskeyRegisterOptions();
    const { challengeId, options } = optRes.data;
    if (!challengeId || !options) {
      throw new Error('Could not initialize passkey setup.');
    }

    const credential = await startRegistration({ optionsJSON: options });

    const verifyRes = await verifyPasskeyRegistration({
      challengeId,
      credential,
      deviceName: info.deviceDefaultName,
    });

    const saved = verifyRes.data.passkey;
    saveLocalPasskeyHint({
      enrolledAt: saved.created_at || new Date().toISOString(),
      deviceName: saved.device_name || info.deviceDefaultName,
      email: studentEmail,
    });

    return saved;
  } catch (err: any) {
    throw mapWebAuthnError(err, 'register', info.biometricLabel);
  }
}

/**
 * Authenticates a student directly via 1-tap hardware biometric Passkey (Face ID / Fingerprint).
 * Works passwordless & usernameless (no email needed!) or optionally scoped to an entered email.
 */
export async function signInWithPasskey(
  optionalEmail?: string
): Promise<{ token: string; user: StudentUser; message?: string }> {
  // Keep synchronous checks only before WebAuthn to preserve iOS Safari user-gesture token
  const info = detectPasskeyPlatform();
  if (isNativeAndroid()) {
    throw new Error(
      'Use Native Android Biometric Login inside the Android app instead of browser passkeys.'
    );
  }
  if (typeof window === 'undefined' || !window.isSecureContext) {
    throw new Error('Passkeys require a secure HTTPS connection.');
  }
  if (!browserSupportsWebAuthn()) {
    throw new Error('This browser does not support biometric passkeys yet.');
  }

  try {
    const optRes = await getPasskeyLoginOptions(optionalEmail?.trim() || undefined);
    const { challengeId, options } = optRes.data;
    if (!challengeId || !options) {
      throw new Error('Could not start biometric sign-in.');
    }

    const credential = await startAuthentication({ optionsJSON: options });

    const verifyRes = await verifyPasskeyLogin({
      challengeId,
      credential,
    });

    if (!verifyRes.data?.token || !verifyRes.data?.user) {
      throw new Error('Biometric verification did not return a valid session.');
    }

    saveLocalPasskeyHint({
      enrolledAt: new Date().toISOString(),
      deviceName: info.deviceDefaultName,
      email: verifyRes.data.user.email,
    });

    return {
      token: verifyRes.data.token,
      user: verifyRes.data.user,
      message: verifyRes.data.message,
    };
  } catch (err: any) {
    throw mapWebAuthnError(err, 'login', info.biometricLabel);
  }
}
