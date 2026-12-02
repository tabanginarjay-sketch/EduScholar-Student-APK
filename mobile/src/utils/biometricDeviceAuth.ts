import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import {
  NativeBiometric,
  BiometryType,
  AccessControl,
} from '@capgo/capacitor-native-biometric';
import { isNativeAndroid } from './serverConfig';
import { registerTrustedDevice, revokeTrustedDevice } from '../api/endpoints';

// Wire pure-JS SHA-512 so Ed25519 signing works identically on Android WebView,
// HTTPS production, localhost, and LAN Wi-Fi preview.
ed.hashes.sha512 = sha512;

const DEVICE_ID_KEY = 'eduscholar_mobile_device_id';
const DEVICE_ENROLLED_META_KEY = 'eduscholar_mobile_enrolled_meta';
const WEB_PREVIEW_SK_KEY = 'eduscholar_mobile_web_device_sk';
const NATIVE_KEYSTORE_KEY = 'eduscholar.qrlogin.ed25519.sk';

export interface BiometricCapability {
  available: boolean;
  isNative: boolean;
  label: string;
  biometryType: string;
  supportsFallback: boolean;
}

export interface LocalEnrollmentMeta {
  deviceId: string;
  deviceName: string;
  biometricType: string;
  enrolledAt: string;
  studentEmail?: string;
}

export class BiometricAuthCancelledError extends Error {
  constructor(message = 'Biometric authentication was cancelled or did not match.') {
    super(message);
    this.name = 'BiometricAuthCancelledError';
  }
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{8,128}$/.test(existing)) return existing;
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    const nextId = `dev_${hex}`;
    localStorage.setItem(DEVICE_ID_KEY, nextId);
    return nextId;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function getLocalEnrollmentMeta(): LocalEnrollmentMeta | null {
  try {
    const raw = localStorage.getItem(DEVICE_ENROLLED_META_KEY);
    return raw ? (JSON.parse(raw) as LocalEnrollmentMeta) : null;
  } catch {
    return null;
  }
}

function getFriendlyDeviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (isNativeAndroid()) {
    const m = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
    return m?.[1]?.trim() ? `${m[1].trim()} (Android)` : 'Android Smartphone';
  }
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/iPhone|iPad/i.test(ua)) return 'iOS Mobile Browser';
  return 'Trusted Browser Device';
}

function biometryLabel(type: BiometryType): { label: string; code: string } {
  switch (type) {
    case BiometryType.FINGERPRINT:
    case BiometryType.TOUCH_ID:
      return { label: 'Fingerprint', code: 'fingerprint' };
    case BiometryType.FACE_AUTHENTICATION:
    case BiometryType.FACE_ID:
      return { label: 'Face Authentication', code: 'face' };
    case BiometryType.MULTIPLE:
      return { label: 'Fingerprint / Face', code: 'multiple' };
    case BiometryType.DEVICE_CREDENTIAL:
      return { label: 'Device PIN / Pattern', code: 'device_credential' };
    default:
      return { label: 'Device Security', code: 'biometric' };
  }
}

export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (isNativeAndroid()) {
    try {
      const res = await NativeBiometric.isAvailable({ useFallback: true });
      const info = biometryLabel(res.biometryType);
      const available = Boolean(res.isAvailable || res.deviceIsSecure);
      return {
        available,
        isNative: true,
        label: available ? info.label : 'No screen lock / biometric enrolled',
        biometryType: info.code,
        supportsFallback: Boolean(res.deviceIsSecure),
      };
    } catch {
      return {
        available: false,
        isNative: true,
        label: 'Biometrics unavailable',
        biometryType: 'none',
        supportsFallback: false,
      };
    }
  }

  // Browser preview supports trusted-device key enrollment for testing the full cryptographic flow
  return {
    available: true,
    isNative: false,
    label: 'Trusted Device Security',
    biometryType: 'device_passkey',
    supportsFallback: true,
  };
}

/**
 * Enrolls the current smartphone as a trusted cryptographic device for the
 * authenticated student. Private key stays exclusively in Android Keystore
 * (gated by Fingerprint/Face/PIN); only the Ed25519 public key is sent to backend.
 */
export async function enrollCurrentDeviceForQrLogin(
  studentEmail?: string
): Promise<LocalEnrollmentMeta> {
  const deviceId = getOrCreateDeviceId();
  const deviceName = getFriendlyDeviceName();
  const cap = await checkBiometricCapability();

  if (isNativeAndroid() && !cap.available) {
    throw new Error(
      'Please enable Fingerprint, Face Unlock, or a Screen Lock PIN in Android Settings first.'
    );
  }

  // Generate fresh Ed25519 asymmetric keypair on-device
  const { secretKey, publicKey } = ed.keygen();
  const secretKeyHex = ed.etc.bytesToHex(secretKey);
  const publicKeyHex = ed.etc.bytesToHex(publicKey);

  if (isNativeAndroid()) {
    try {
      // Prompt native biometric authorization & store private key hardware-encrypted in Android Keystore
      await NativeBiometric.verifyIdentity({
        reason: 'Confirm your identity to enable Scholar ID QR Quick Login',
        title: 'Enroll Biometric QR Login',
        subtitle: 'EduScholar GovServe Security',
        description: 'Your fingerprint, face, or device PIN unlocks your local signing key.',
        useFallback: true,
        maxAttempts: 3,
      });

      await NativeBiometric.setData({
        key: NATIVE_KEYSTORE_KEY,
        value: secretKeyHex,
        accessControl:
          cap.biometryType === 'device_credential'
            ? AccessControl.NONE
            : AccessControl.BIOMETRY_ANY,
        title: 'Protect EduScholar Key',
        negativeButtonText: 'Cancel',
        maxAttempts: 3,
      });
    } catch (err: any) {
      throw new BiometricAuthCancelledError(
        err?.message || 'Biometric enrollment was cancelled.'
      );
    }
  } else {
    localStorage.setItem(WEB_PREVIEW_SK_KEY, secretKeyHex);
  }

  // Register ONLY the public key with the backend (authenticated via existing Student JWT)
  await registerTrustedDevice({
    deviceId,
    deviceName,
    platform: isNativeAndroid() ? 'android' : 'web-preview',
    publicKeyHex,
    biometricType: cap.biometryType,
  });

  const meta: LocalEnrollmentMeta = {
    deviceId,
    deviceName,
    biometricType: cap.label,
    enrolledAt: new Date().toISOString(),
    studentEmail,
  };
  try {
    localStorage.setItem(DEVICE_ENROLLED_META_KEY, JSON.stringify(meta));
  } catch {}
  return meta;
}

/**
 * Prompts biometric authentication locally, unlocks the device's Ed25519 private key,
 * and signs the single-use backend challenge nonce.
 */
export async function signChallengeWithBiometricDevice(params: {
  challengeId: string;
  nonce: string;
}): Promise<{ deviceId: string; signature: string }> {
  const deviceId = getOrCreateDeviceId();
  let secretKeyHex = '';

  if (isNativeAndroid()) {
    try {
      const cap = await checkBiometricCapability();
      if (cap.biometryType === 'device_credential') {
        await NativeBiometric.verifyIdentity({
          reason: 'Verify device PIN to sign in to EduScholar',
          title: 'Confirm Scholar Identity',
          subtitle: 'EduScholar QR Quick Login',
          useFallback: true,
          maxAttempts: 3,
        });
        const stored = await NativeBiometric.getData({ key: NATIVE_KEYSTORE_KEY });
        secretKeyHex = stored.value;
      } else {
        const stored = await NativeBiometric.getSecureData({
          key: NATIVE_KEYSTORE_KEY,
          title: 'Confirm Scholar Identity',
          subtitle: 'EduScholar QR Quick Login',
          description: 'Authenticate to authorize your Scholar ID sign-in.',
          negativeButtonText: 'Use Manual Login',
          maxAttempts: 3,
        });
        secretKeyHex = stored.value;
      }
    } catch (err: any) {
      throw new BiometricAuthCancelledError(
        err?.message || 'Biometric verification failed or was cancelled.'
      );
    }
  } else {
    secretKeyHex = localStorage.getItem(WEB_PREVIEW_SK_KEY) || '';
  }

  if (!secretKeyHex || !/^[0-9a-f]{64}$/i.test(secretKeyHex)) {
    throw new Error(
      'Local device signing key was not found. Please sign in normally and re-enroll this device.'
    );
  }

  const message = `eduscholar-qr-login:${params.challengeId}:${params.nonce}:${deviceId}`;
  const msgBytes = new TextEncoder().encode(message);
  const sigBytes = ed.sign(msgBytes, ed.etc.hexToBytes(secretKeyHex));
  return {
    deviceId,
    signature: ed.etc.bytesToHex(sigBytes),
  };
}

export async function unenrollCurrentDevice(): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  try {
    await revokeTrustedDevice(deviceId);
  } catch {
    // Allow local cleanup even if already revoked server-side
  }
  if (isNativeAndroid()) {
    try {
      await NativeBiometric.deleteData({ key: NATIVE_KEYSTORE_KEY });
    } catch {}
  }
  try {
    localStorage.removeItem(WEB_PREVIEW_SK_KEY);
    localStorage.removeItem(DEVICE_ENROLLED_META_KEY);
  } catch {}
}

/**
 * Prompts native Android/iOS Fingerprint, Face Unlock, or Device Screen Lock PIN
 * to unlock a locally locked student session without logging out the account.
 */
export async function verifyNativeBiometricUnlock(studentName?: string): Promise<void> {
  if (!isNativeAndroid()) {
    throw new Error('Native device biometrics is available on the installed mobile app.');
  }
  try {
    await NativeBiometric.verifyIdentity({
      reason: studentName
        ? `Confirm your identity to resume ${studentName}'s EduScholar session`
        : 'Confirm your identity to unlock EduScholar',
      title: 'Unlock EduScholar',
      subtitle: 'GovServe Mobile Security',
      description: 'Use your Fingerprint, Face Unlock, or Device PIN to continue.',
      useFallback: true,
      maxAttempts: 3,
    });
  } catch (err: any) {
    throw new BiometricAuthCancelledError(
      err?.message || 'Biometric verification was cancelled or did not match.'
    );
  }
}
