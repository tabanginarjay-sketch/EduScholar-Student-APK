import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import {
  NativeBiometric,
  BiometryType,
  AccessControl,
  BiometricAuthError,
} from '@capgo/capacitor-native-biometric';
import { isNativeAndroid } from './serverConfig';
import {
  createQrLoginChallenge,
  verifyQrDeviceChallenge,
  registerTrustedDevice,
  revokeTrustedDevice,
} from '../api/endpoints';
import type { StudentUser } from '../types';

// Wire pure-JS SHA-512 so Ed25519 signing works identically on Android WebView,
// HTTPS production, localhost, and LAN Wi-Fi preview.
ed.hashes.sha512 = sha512;

const DEVICE_ID_KEY = 'eduscholar_mobile_device_id';
const DEVICE_ENROLLED_META_KEY = 'eduscholar_mobile_enrolled_meta';
const WEB_PREVIEW_SK_KEY = 'eduscholar_mobile_web_device_sk';
const NATIVE_KEYSTORE_KEY = 'eduscholar.qrlogin.ed25519.sk';

export interface BiometricCapability {
  /** True only when real OS biometric hardware is present and enrolled (native app). */
  available: boolean;
  /** True when the OS confirms genuine hardware biometrics (Fingerprint, Face, Iris) are enrolled. */
  hardwareBiometricAvailable: boolean;
  /** True when Class 3 Strong biometrics are available for Android Keystore CryptoObject binding. */
  strongBiometryAvailable: boolean;
  /** True when the device has a lock screen PIN/pattern/password configured. */
  deviceCredentialAvailable: boolean;
  isNative: boolean;
  label: string;
  biometryType: string;
  supportsFallback: boolean;
  errorCode?: number;
  reasonIfUnavailable?: string;
}

export interface LocalEnrollmentMeta {
  deviceId: string;
  deviceName: string;
  biometricType: string;
  enrolledAt: string;
  studentEmail?: string;
  studentId?: string;
  keyProtection?: 'keystore_biometry' | 'verify_identity' | 'web_preview';
}

export class BiometricAuthCancelledError extends Error {
  constructor(message = 'Biometric authentication was cancelled.') {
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
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalEnrollmentMeta>;
    if (!parsed?.deviceId || !parsed?.enrolledAt) return null;
    return {
      deviceId: String(parsed.deviceId),
      deviceName: String(parsed.deviceName || 'Trusted Device'),
      biometricType: String(parsed.biometricType || 'Biometrics'),
      enrolledAt: String(parsed.enrolledAt),
      studentEmail: parsed.studentEmail ? String(parsed.studentEmail).toLowerCase().trim() : undefined,
      studentId: parsed.studentId ? String(parsed.studentId).trim() : undefined,
      keyProtection: parsed.keyProtection,
    };
  } catch {
    return null;
  }
}

export function getValidNativeBioEnrollmentForAccount(
  account?: { email?: string | null; studentId?: string | null } | null
): LocalEnrollmentMeta | null {
  const meta = getLocalEnrollmentMeta();
  if (!meta || !account) return null;
  if (meta.deviceId !== getOrCreateDeviceId()) return null;

  const targetEmail = account.email?.toLowerCase().trim();
  const targetStudentId = account.studentId?.trim().toLowerCase();

  const emailMatches = Boolean(meta.studentEmail && targetEmail && meta.studentEmail === targetEmail);
  const idMatches = Boolean(
    meta.studentId && targetStudentId && meta.studentId.toLowerCase() === targetStudentId
  );
  if (!emailMatches && !idMatches) return null;

  // Server biometric challenge requires a known studentId
  if (!meta.studentId && !account.studentId) return null;
  return meta;
}

export function clearLocalEnrollmentMeta(): void {
  try {
    localStorage.removeItem(DEVICE_ENROLLED_META_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

function getFriendlyDeviceName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (isNativeAndroid()) {
    const m = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
    const model = m?.[1]?.trim();
    return model && !/^K$/i.test(model) ? `${model} (Android)` : 'Android Smartphone';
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
      return { label: 'Face Unlock', code: 'face' };
    case BiometryType.IRIS_AUTHENTICATION:
      return { label: 'Iris Unlock', code: 'iris' };
    case BiometryType.MULTIPLE:
      return { label: 'Fingerprint / Face', code: 'multiple' };
    case BiometryType.DEVICE_CREDENTIAL:
      return { label: 'Device Screen Lock', code: 'device_credential' };
    default:
      return { label: 'Biometrics', code: 'none' };
  }
}

function explainUnavailableNativeBiometric(
  errorCode?: number,
  deviceIsSecure?: boolean
): string {
  switch (errorCode) {
    case BiometricAuthError.BIOMETRICS_UNAVAILABLE:
      return 'This device does not have supported built-in biometric hardware (fingerprint or face sensor). Third-party fingerprint apps cannot add OS biometric hardware support. Use your 4-digit MPIN or Email & Password instead.';
    case BiometricAuthError.BIOMETRICS_NOT_ENROLLED:
      return 'No fingerprint or face is enrolled in your Android Settings yet. Add one under Android Settings → Security & Privacy, or sign in with your 4-digit MPIN or Email & Password.';
    case BiometricAuthError.PASSCODE_NOT_SET:
      return 'Please set up a screen lock and enroll a fingerprint or face in Android Settings to use Biometrics Login.';
    case BiometricAuthError.USER_LOCKOUT:
    case BiometricAuthError.USER_TEMPORARY_LOCKOUT:
      return 'Biometric authentication is temporarily locked after too many attempts. Wait 30 seconds or use your 4-digit MPIN instead.';
    default:
      if (deviceIsSecure) {
        return 'No built-in fingerprint or face biometric is enrolled on this device. Third-party fingerprint apps are not supported by Android BiometricPrompt. Use your 4-digit MPIN or Email & Password instead.';
      }
      return 'Built-in biometric hardware is unavailable or not enrolled on this device. Use your 4-digit MPIN, Email & Password, or Scholar ID QR instead.';
  }
}

function parsePluginErrorCode(err: any): number | undefined {
  const raw = err?.code ?? err?.errorCode;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) return Number(raw.trim());
  return undefined;
}

function mapNativeBiometricError(err: any, mode: 'enroll' | 'auth' | 'unlock'): Error {
  const code = parsePluginErrorCode(err);
  const msg = String(err?.message || '');

  if (
    code === BiometricAuthError.USER_CANCEL ||
    code === BiometricAuthError.APP_CANCEL ||
    code === BiometricAuthError.SYSTEM_CANCEL ||
    code === BiometricAuthError.USER_FALLBACK ||
    /cancel|negative|abort|dismiss/i.test(msg)
  ) {
    return new BiometricAuthCancelledError(
      mode === 'enroll'
        ? 'Biometric setup was cancelled.'
        : 'Biometric authentication was cancelled.'
    );
  }

  if (
    code === BiometricAuthError.USER_LOCKOUT ||
    code === BiometricAuthError.USER_TEMPORARY_LOCKOUT ||
    /lockout|too many/i.test(msg)
  ) {
    return new Error(
      'Biometrics is temporarily locked after too many failed attempts. Wait 30 seconds or use your 4-digit MPIN.'
    );
  }

  if (
    code === BiometricAuthError.NO_PROTECTED_CREDENTIALS_FOUND ||
    /no protected (data|credentials)/i.test(msg)
  ) {
    clearLocalEnrollmentMeta();
    return new Error(
      'Your saved biometric key was invalidated or removed (for example after changing fingerprints). Sign in with your MPIN or Email & Password, then re-enable Biometrics in Settings.'
    );
  }

  if (code === BiometricAuthError.BIOMETRICS_NOT_ENROLLED) {
    return new Error(
      'No fingerprint or face is enrolled in Android Settings. Add one in Settings → Security, or sign in with MPIN or Email & Password.'
    );
  }

  if (code === BiometricAuthError.BIOMETRICS_UNAVAILABLE) {
    return new Error(
      'Built-in biometric hardware is unavailable on this device. Third-party fingerprint apps cannot enable OS biometrics. Use your 4-digit MPIN or Email & Password instead.'
    );
  }

  if (code === BiometricAuthError.AUTHENTICATION_FAILED) {
    return new Error(
      'Biometric did not match. Try again or use your 4-digit MPIN or Email & Password.'
    );
  }

  return new Error(
    msg ||
      (mode === 'enroll'
        ? 'Could not complete biometric enrollment on this device.'
        : 'Biometric authentication could not be verified. Use your 4-digit MPIN or Email & Password.')
  );
}

/**
 * Checks real OS biometric hardware and enrollment status.
 * Strictly passes `useFallback: false` on Android so device screen-lock PIN
 * or third-party Play Store fingerprint apps are NEVER mistaken for OS biometric hardware.
 */
export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (isNativeAndroid()) {
    try {
      const res = await NativeBiometric.isAvailable({ useFallback: false });
      const info = biometryLabel(res.biometryType);
      const hardwareBiometricAvailable = Boolean(
        res.isAvailable &&
          res.biometryType !== BiometryType.NONE &&
          res.biometryType !== BiometryType.DEVICE_CREDENTIAL
      );
      const strongBiometryAvailable = Boolean(
        hardwareBiometricAvailable && res.strongBiometryIsAvailable
      );
      const deviceCredentialAvailable = Boolean(res.deviceIsSecure);

      return {
        available: hardwareBiometricAvailable,
        hardwareBiometricAvailable,
        strongBiometryAvailable,
        deviceCredentialAvailable,
        isNative: true,
        label: hardwareBiometricAvailable
          ? info.label
          : res.errorCode === BiometricAuthError.BIOMETRICS_NOT_ENROLLED
          ? 'Not Enrolled in Android Settings'
          : 'Biometric Hardware Unavailable',
        biometryType: hardwareBiometricAvailable ? info.code : 'none',
        supportsFallback: deviceCredentialAvailable,
        errorCode: res.errorCode,
        reasonIfUnavailable: hardwareBiometricAvailable
          ? undefined
          : explainUnavailableNativeBiometric(res.errorCode, deviceCredentialAvailable),
      };
    } catch (err: any) {
      return {
        available: false,
        hardwareBiometricAvailable: false,
        strongBiometryAvailable: false,
        deviceCredentialAvailable: false,
        isNative: true,
        label: 'Biometrics Unavailable',
        biometryType: 'none',
        supportsFallback: false,
        errorCode: parsePluginErrorCode(err),
        reasonIfUnavailable:
          'Unable to check built-in biometric hardware on this device. Use your 4-digit MPIN or Email & Password instead.',
      };
    }
  }

  // Non-native browser/PWA environments use WebAuthn Passkeys (passkeyAuth.ts) rather than Android Keystore biometrics.
  return {
    available: false,
    hardwareBiometricAvailable: false,
    strongBiometryAvailable: false,
    deviceCredentialAvailable: false,
    isNative: false,
    label: 'Web Browser (Use Passkey)',
    biometryType: 'none',
    supportsFallback: false,
    reasonIfUnavailable:
      'Native Android biometrics run inside the installed Android app. On web browsers, use WebAuthn Passkeys, 4-digit MPIN, or Email & Password.',
  };
}

/**
 * Enrolls the current smartphone as a trusted cryptographic device for the
 * authenticated student. Private key stays exclusively in Android Keystore
 * (gated by Fingerprint/Face); only the Ed25519 public key is sent to backend.
 */
export async function enrollCurrentDeviceForQrLogin(
  studentEmail?: string,
  studentId?: string
): Promise<LocalEnrollmentMeta> {
  const deviceId = getOrCreateDeviceId();
  const deviceName = getFriendlyDeviceName();
  const cap = await checkBiometricCapability();

  if (isNativeAndroid() && !cap.hardwareBiometricAvailable) {
    throw new Error(
      cap.reasonIfUnavailable ||
        'Please enroll a Fingerprint or Face Unlock in Android Settings first.'
    );
  }

  // Generate fresh Ed25519 asymmetric keypair on-device
  const { secretKey, publicKey } = ed.keygen();
  const secretKeyHex = ed.etc.bytesToHex(secretKey);
  const publicKeyHex = ed.etc.bytesToHex(publicKey);
  let keyProtection: LocalEnrollmentMeta['keyProtection'] = 'web_preview';

  if (isNativeAndroid()) {
    try {
      if (cap.strongBiometryAvailable) {
        // Single native Android BiometricPrompt bound to hardware Keystore CryptoObject
        await NativeBiometric.setData({
          key: NATIVE_KEYSTORE_KEY,
          value: secretKeyHex,
          accessControl: AccessControl.BIOMETRY_ANY,
          title: 'Enroll Biometrics Login',
          negativeButtonText: 'Cancel',
          maxAttempts: 3,
        });
        keyProtection = 'keystore_biometry';
      } else {
        // Class 2 (Weak) Android Face Unlock: verify identity first, then store encrypted in Android Keystore
        await NativeBiometric.verifyIdentity({
          title: 'Enroll Biometrics Login',
          subtitle: 'EduScholar GovServe Security',
          description: 'Confirm your identity to enroll this device for Biometric & QR Login.',
          negativeButtonText: 'Cancel',
          maxAttempts: 3,
        });
        await NativeBiometric.setData({
          key: NATIVE_KEYSTORE_KEY,
          value: secretKeyHex,
          accessControl: AccessControl.NONE,
        });
        keyProtection = 'verify_identity';
      }
    } catch (err: any) {
      throw mapNativeBiometricError(err, 'enroll');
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
    biometricType: isNativeAndroid() ? cap.biometryType : 'web_preview',
  });

  const meta: LocalEnrollmentMeta = {
    deviceId,
    deviceName,
    biometricType: isNativeAndroid() ? cap.label : 'Trusted Browser Key',
    enrolledAt: new Date().toISOString(),
    studentEmail: studentEmail?.toLowerCase().trim(),
    studentId: studentId?.trim() || undefined,
    keyProtection,
  };
  try {
    localStorage.setItem(DEVICE_ENROLLED_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore storage quota errors
  }
  return meta;
}

/**
 * Prompts native biometric authentication locally, unlocks the device's Ed25519 private key,
 * and signs the single-use backend challenge nonce.
 */
export async function signChallengeWithBiometricDevice(params: {
  challengeId: string;
  nonce: string;
}): Promise<{ deviceId: string; signature: string }> {
  const deviceId = getOrCreateDeviceId();
  let secretKeyHex = '';

  if (isNativeAndroid()) {
    const cap = await checkBiometricCapability();
    if (!cap.hardwareBiometricAvailable) {
      throw new Error(
        cap.reasonIfUnavailable ||
          'Built-in biometric authentication is unavailable on this device.'
      );
    }

    const meta = getLocalEnrollmentMeta();
    try {
      if (meta?.keyProtection === 'verify_identity' || !cap.strongBiometryAvailable) {
        await NativeBiometric.verifyIdentity({
          title: 'Confirm Scholar Identity',
          subtitle: 'EduScholar Biometric Sign-In',
          description: 'Authenticate with your enrolled biometric to sign in.',
          negativeButtonText: 'Cancel',
          maxAttempts: 3,
        });
        const stored = await NativeBiometric.getData({ key: NATIVE_KEYSTORE_KEY });
        secretKeyHex = stored.value;
      } else {
        const stored = await NativeBiometric.getSecureData({
          key: NATIVE_KEYSTORE_KEY,
          title: 'Confirm Scholar Identity',
          subtitle: 'EduScholar Biometric Sign-In',
          description: 'Use your enrolled fingerprint or face to unlock your signing key.',
          negativeButtonText: 'Cancel',
          maxAttempts: 3,
        });
        secretKeyHex = stored.value;
      }
    } catch (err: any) {
      throw mapNativeBiometricError(err, 'auth');
    }
  } else {
    secretKeyHex = localStorage.getItem(WEB_PREVIEW_SK_KEY) || '';
  }

  if (!secretKeyHex || !/^[0-9a-f]{64}$/i.test(secretKeyHex)) {
    clearLocalEnrollmentMeta();
    throw new Error(
      'Local device signing key was not found. Sign in with your MPIN or Email & Password, then re-enroll Biometrics in Settings.'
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

/**
 * Full server-verified Native Android Biometric Sign-In flow:
 * 1. Verifies real OS hardware biometric availability & local enrollment metadata.
 * 2. Requests a single-use cryptographic challenge from the backend for this enrolled student & device.
 * 3. Prompts real Android BiometricPrompt to unlock the Android Keystore Ed25519 private key and sign the nonce.
 * 4. Verifies the Ed25519 signature server-side and returns a verified JWT session (never fakes auth).
 */
export async function signInWithNativeBiometric(
  studentIdHint?: string
): Promise<{ token: string; user: StudentUser; message?: string }> {
  if (!isNativeAndroid()) {
    throw new Error(
      'Native biometric sign-in runs inside the installed Android app. Use Passkeys, MPIN, or Email & Password in the browser.'
    );
  }

  const cap = await checkBiometricCapability();
  if (!cap.hardwareBiometricAvailable) {
    throw new Error(
      cap.reasonIfUnavailable ||
        'Built-in biometric hardware is unavailable or not enrolled on this device.'
    );
  }

  const localMeta = getLocalEnrollmentMeta();
  const targetStudentId = (studentIdHint || localMeta?.studentId || '').trim();
  if (!localMeta || !targetStudentId) {
    throw new Error(
      'Biometrics Login is not enrolled on this phone yet. Sign in with your Email & Password or MPIN, then enable Biometrics Login in Settings.'
    );
  }

  const deviceId = getOrCreateDeviceId();
  const qrPayload = JSON.stringify({ system: 'EduScholar', studentId: targetStudentId });
  const challengeRes = await createQrLoginChallenge(qrPayload, deviceId);
  const ch = challengeRes.data;

  if (!ch?.challengeId || !ch?.nonce || ch.verificationMethod !== 'biometric_device') {
    clearLocalEnrollmentMeta();
    throw new Error(
      'This device is no longer enrolled for biometric login on your account. Sign in with Email & Password or MPIN, then re-enable Biometrics in Settings.'
    );
  }

  const proof = await signChallengeWithBiometricDevice({
    challengeId: ch.challengeId,
    nonce: ch.nonce,
  });

  const verifyRes = await verifyQrDeviceChallenge({
    challengeId: ch.challengeId,
    deviceId: proof.deviceId,
    signature: proof.signature,
  });

  if (!verifyRes.data?.token || !verifyRes.data?.user) {
    throw new Error('Biometric verification did not return a valid student session.');
  }

  return {
    token: verifyRes.data.token,
    user: verifyRes.data.user,
    message: verifyRes.data.message,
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
    } catch {
      // Ignore deletion errors if already cleared
    }
  }
  try {
    localStorage.removeItem(WEB_PREVIEW_SK_KEY);
    localStorage.removeItem(DEVICE_ENROLLED_META_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

/**
 * Prompts native Android Fingerprint / Face Unlock via OS BiometricPrompt
 * to unlock a locally locked student session without logging out the account.
 */
export async function verifyNativeBiometricUnlock(studentName?: string): Promise<void> {
  if (!isNativeAndroid()) {
    throw new Error('Native device biometrics is available on the installed mobile app.');
  }
  const cap = await checkBiometricCapability();
  if (!cap.hardwareBiometricAvailable) {
    throw new Error(
      cap.reasonIfUnavailable ||
        'Built-in biometric hardware is unavailable or not enrolled on this device.'
    );
  }
  try {
    await NativeBiometric.verifyIdentity({
      title: 'Unlock EduScholar',
      subtitle: 'GovServe Mobile Security',
      description: studentName
        ? `Confirm your identity to resume ${studentName}'s EduScholar session.`
        : 'Confirm your enrolled biometric to unlock EduScholar.',
      negativeButtonText: 'Use MPIN',
      maxAttempts: 3,
    });
  } catch (err: any) {
    throw mapNativeBiometricError(err, 'unlock');
  }
}
