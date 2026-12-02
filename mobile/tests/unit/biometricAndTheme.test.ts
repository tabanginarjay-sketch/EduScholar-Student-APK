import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BiometryType, BiometricAuthError } from '@capgo/capacitor-native-biometric';

const mocks = vi.hoisted(() => ({
  isNativeAndroid: vi.fn(),
  nativeBiometric: {
    isAvailable: vi.fn(),
    verifyIdentity: vi.fn(),
    setData: vi.fn(),
    getData: vi.fn(),
    getSecureData: vi.fn(),
    deleteData: vi.fn(),
  },
  endpoints: {
    createQrLoginChallenge: vi.fn(),
    verifyQrDeviceChallenge: vi.fn(),
    registerTrustedDevice: vi.fn(),
    revokeTrustedDevice: vi.fn(),
  },
}));

vi.mock('../../src/utils/serverConfig', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/serverConfig')>();
  return {
    ...actual,
    isNativeAndroid: mocks.isNativeAndroid,
  };
});

vi.mock('@capgo/capacitor-native-biometric', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capgo/capacitor-native-biometric')>();
  return {
    ...actual,
    NativeBiometric: mocks.nativeBiometric,
  };
});

vi.mock('../../src/api/endpoints', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/endpoints')>();
  return {
    ...actual,
    createQrLoginChallenge: mocks.endpoints.createQrLoginChallenge,
    verifyQrDeviceChallenge: mocks.endpoints.verifyQrDeviceChallenge,
    registerTrustedDevice: mocks.endpoints.registerTrustedDevice,
    revokeTrustedDevice: mocks.endpoints.revokeTrustedDevice,
  };
});

import {
  checkBiometricCapability,
  enrollCurrentDeviceForQrLogin,
  signInWithNativeBiometric,
  getLocalEnrollmentMeta,
  BiometricAuthCancelledError,
} from '../../src/utils/biometricDeviceAuth';
import { checkPasskeyCapability } from '../../src/utils/passkeyAuth';

describe('Mobile Unit: Native Biometric Hardware Detection, Keystore Auth & Passkey Separation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.isNativeAndroid.mockReturnValue(true);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('distinguishes genuine enrolled Android fingerprint hardware via useFallback: false', async () => {
    mocks.nativeBiometric.isAvailable.mockResolvedValue({
      isAvailable: true,
      biometryType: BiometryType.FINGERPRINT,
      strongBiometryIsAvailable: true,
      deviceIsSecure: true,
      authenticationStrength: 1,
    });

    const cap = await checkBiometricCapability();
    expect(mocks.nativeBiometric.isAvailable).toHaveBeenCalledWith({ useFallback: false });
    expect(cap.available).toBe(true);
    expect(cap.hardwareBiometricAvailable).toBe(true);
    expect(cap.strongBiometryAvailable).toBe(true);
    expect(cap.label).toBe('Fingerprint');
    expect(cap.reasonIfUnavailable).toBeUndefined();
  });

  it('never fakes biometric support when hardware is absent (even with screen lock or 3rd-party fingerprint app)', async () => {
    mocks.nativeBiometric.isAvailable.mockResolvedValue({
      isAvailable: false,
      biometryType: BiometryType.NONE,
      strongBiometryIsAvailable: false,
      deviceIsSecure: true,
      authenticationStrength: 0,
      errorCode: BiometricAuthError.BIOMETRICS_UNAVAILABLE,
    });

    const cap = await checkBiometricCapability();
    expect(cap.available).toBe(false);
    expect(cap.hardwareBiometricAvailable).toBe(false);
    expect(cap.deviceCredentialAvailable).toBe(true);
    expect(cap.reasonIfUnavailable).toMatch(/Third-party fingerprint apps cannot add OS biometric hardware/i);
  });

  it('reports clear Android Settings enrollment guidance when biometric hardware exists but none enrolled', async () => {
    mocks.nativeBiometric.isAvailable.mockResolvedValue({
      isAvailable: false,
      biometryType: BiometryType.NONE,
      strongBiometryIsAvailable: false,
      deviceIsSecure: true,
      authenticationStrength: 0,
      errorCode: BiometricAuthError.BIOMETRICS_NOT_ENROLLED,
    });

    const cap = await checkBiometricCapability();
    expect(cap.available).toBe(false);
    expect(cap.reasonIfUnavailable).toMatch(/Android Settings/i);
  });

  it('separates browser WebAuthn Passkeys from Native Android Capacitor WebView', async () => {
    mocks.isNativeAndroid.mockReturnValue(true);
    const pkCap = await checkPasskeyCapability();
    expect(pkCap.supported).toBe(false);
    expect(pkCap.platformAuthenticator).toBe(false);
    expect(pkCap.reasonIfUnsupported).toMatch(/Native Android Biometric Login/i);
  });

  it('enrolls Ed25519 key in Android Keystore and completes verified server challenge-response sign-in', async () => {
    let savedKeyHex = '';
    mocks.nativeBiometric.isAvailable.mockResolvedValue({
      isAvailable: true,
      biometryType: BiometryType.FINGERPRINT,
      strongBiometryIsAvailable: true,
      deviceIsSecure: true,
      authenticationStrength: 1,
    });
    mocks.nativeBiometric.setData.mockImplementation(async (opts: { value: string }) => {
      savedKeyHex = opts.value;
    });
    mocks.nativeBiometric.getSecureData.mockImplementation(async () => ({
      value: savedKeyHex,
    }));
    mocks.endpoints.registerTrustedDevice.mockResolvedValue({ data: { success: true } });

    const meta = await enrollCurrentDeviceForQrLogin('scholar@qcu.edu.ph', 'EDU-2026-0042');
    expect(meta.studentId).toBe('EDU-2026-0042');
    expect(meta.keyProtection).toBe('keystore_biometry');
    expect(savedKeyHex).toMatch(/^[0-9a-f]{64}$/i);

    mocks.endpoints.createQrLoginChallenge.mockResolvedValue({
      data: {
        success: true,
        challengeId: 'ch-123',
        nonce: 'nonce-abc',
        verificationMethod: 'biometric_device',
      },
    });
    mocks.endpoints.verifyQrDeviceChallenge.mockResolvedValue({
      data: {
        success: true,
        token: 'verified-jwt-token',
        user: {
          id: 42,
          name: 'Elena Scholar',
          email: 'scholar@qcu.edu.ph',
          role: 'student',
          student_id: 'EDU-2026-0042',
        },
      },
    });

    const result = await signInWithNativeBiometric();
    expect(result.token).toBe('verified-jwt-token');
    expect(result.user.email).toBe('scholar@qcu.edu.ph');
    expect(mocks.endpoints.verifyQrDeviceChallenge).toHaveBeenCalledWith(
      expect.objectContaining({
        challengeId: 'ch-123',
        deviceId: meta.deviceId,
        signature: expect.stringMatching(/^[0-9a-f]{128}$/i),
      })
    );
  });

  it('handles user cancellation and revoked device cleanly without faking authentication', async () => {
    mocks.nativeBiometric.isAvailable.mockResolvedValue({
      isAvailable: true,
      biometryType: BiometryType.FINGERPRINT,
      strongBiometryIsAvailable: true,
      deviceIsSecure: true,
      authenticationStrength: 1,
    });
    mocks.nativeBiometric.setData.mockResolvedValue(undefined);
    mocks.endpoints.registerTrustedDevice.mockResolvedValue({ data: { success: true } });
    await enrollCurrentDeviceForQrLogin('scholar@qcu.edu.ph', 'EDU-2026-0042');

    // Case 1: User cancels BiometricPrompt
    mocks.endpoints.createQrLoginChallenge.mockResolvedValue({
      data: {
        success: true,
        challengeId: 'ch-cancel',
        nonce: 'nonce-1',
        verificationMethod: 'biometric_device',
      },
    });
    mocks.nativeBiometric.getSecureData.mockRejectedValue({
      code: BiometricAuthError.USER_CANCEL,
      message: 'User canceled',
    });

    await expect(signInWithNativeBiometric()).rejects.toBeInstanceOf(BiometricAuthCancelledError);
    expect(mocks.endpoints.verifyQrDeviceChallenge).not.toHaveBeenCalled();

    // Case 2: Server revoked trusted device (returns email_otp instead of biometric_device)
    mocks.endpoints.createQrLoginChallenge.mockResolvedValue({
      data: {
        success: true,
        challengeId: 'ch-revoked',
        nonce: 'nonce-2',
        verificationMethod: 'email_otp',
      },
    });

    await expect(signInWithNativeBiometric()).rejects.toThrow(/no longer enrolled/i);
    expect(getLocalEnrollmentMeta()).toBeNull();
  });
});
