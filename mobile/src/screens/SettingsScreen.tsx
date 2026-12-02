import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Type,
  Wifi,
  FileText,
  LogOut,
  CheckCircle2,
  XCircle,
  Sparkles,
  Fingerprint,
  ScanFace,
  KeyRound,
  QrCode,
  ShieldCheck,
  Trash2,
  RefreshCw,
  Accessibility,
  ChevronRight,
  Cloud,
  Volume2,
  VolumeX,
  Vibrate,
  Sliders,
  Clock,
  Lock,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme, type FontScale } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { tapHaptic, hapticSuccess, hapticSelection } from '../utils/serverConfig';
import { playSound, isSoundSupported } from '../utils/soundManager';
import {
  toFriendlyErrorMessage,
  SERVICE_STATUS_META,
  type ServiceStatus,
} from '../utils/friendlyError';
import {
  checkServerHealth,
  getTrustedDevices,
  revokeTrustedDevice,
  getMyPasskeys,
  revokeMyPasskey,
  setupMpin,
  disableMpin,
  type TrustedDeviceRecord,
  type PasskeyRecord,
} from '../api/endpoints';
import {
  getQuickProfile,
  saveQuickProfile,
  clearMpinPairing,
} from '../utils/quickUnlock';
import {
  SESSION_TIMEOUT_OPTIONS,
  getSavedSessionTimeoutMs,
  saveSessionTimeoutMs,
  formatTimeoutLabel,
} from '../utils/sessionTimeout';
import { MpinPinPad } from '../components/QuickUnlockSplitCard';
import {
  checkBiometricCapability,
  enrollCurrentDeviceForQrLogin,
  getLocalEnrollmentMeta,
  getOrCreateDeviceId,
  unenrollCurrentDevice,
  type BiometricCapability,
  type LocalEnrollmentMeta,
} from '../utils/biometricDeviceAuth';
import {
  checkPasskeyCapability,
  enrollDevicePasskey,
  clearLocalPasskeyHint,
  PasskeyCancelledError,
  type PasskeyCapability,
} from '../utils/passkeyAuth';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  BottomSheet,
} from '../components/MobilePrimitives';

export const SettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const {
    theme,
    setTheme,
    fontScale,
    setFontScale,
    reducedMotion,
    setReducedMotion,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    hapticsEnabled,
    setHapticsEnabled,
  } = useTheme();
  const { user, logout, lockSessionNow } = useAuth();
  const audioSupported = isSoundSupported();
  const [sessionTimeoutMs, setSessionTimeoutMs] = useState<number>(() =>
    getSavedSessionTimeoutMs()
  );

  const [serviceStatus, setServiceStatus] = useState<ServiceStatus>('reconnecting');
  const [testing, setTesting] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);

  // FIDO2 Passkey state (iOS Face ID / Touch ID & Android Fingerprint / Face Unlock)
  const [passkeyCap, setPasskeyCap] = useState<PasskeyCapability | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyRecord[]>([]);
  const [enrollingPasskey, setEnrollingPasskey] = useState(false);
  const [revokingPasskeyId, setRevokingPasskeyId] = useState<number | null>(null);

  // 4-Digit Quick Unlock MPIN state
  const [mpinEnabled, setMpinEnabled] = useState<boolean>(
    () => Boolean(user?.mpinEnabled || getQuickProfile()?.mpinEnabled)
  );
  const [mpinSheetOpen, setMpinSheetOpen] = useState(false);
  const [mpinStep, setMpinStep] = useState<'enter' | 'confirm'>('enter');
  const [firstMpin, setFirstMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [savingMpin, setSavingMpin] = useState(false);
  const [mpinError, setMpinError] = useState('');

  // Scholar ID QR & Biometric trusted device state
  const currentDeviceId = getOrCreateDeviceId();
  const [bioCap, setBioCap] = useState<BiometricCapability | null>(null);
  const [localMeta, setLocalMeta] = useState<LocalEnrollmentMeta | null>(() =>
    getLocalEnrollmentMeta()
  );
  const [trustedDevices, setTrustedDevices] = useState<TrustedDeviceRecord[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(true);
  const [enrollingDevice, setEnrollingDevice] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadSecurityState = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const [pkCap, pkRes, cap, res] = await Promise.all([
        checkPasskeyCapability(),
        getMyPasskeys().catch(() => ({ data: { passkeys: [] as PasskeyRecord[] } })),
        checkBiometricCapability(),
        getTrustedDevices().catch(() => ({ data: { devices: [] as TrustedDeviceRecord[] } })),
      ]);
      setPasskeyCap(pkCap);
      setPasskeys(pkRes.data?.passkeys || []);
      setBioCap(cap);
      setTrustedDevices(res.data?.devices || []);
      setLocalMeta(getLocalEnrollmentMeta());
    } finally {
      setLoadingDevices(false);
    }
  }, []);

  const handleEnrollPasskey = async () => {
    tapHaptic();
    setEnrollingPasskey(true);
    try {
      const created = await enrollDevicePasskey(user?.email);
      hapticSuccess();
      playSound('submitSuccess');
      toast.success(
        `${passkeyCap?.shortLabel || 'Passkey'} enabled (${created.device_name})! You can now sign in with 1 tap.`
      );
      await loadSecurityState();
    } catch (err: any) {
      if (err instanceof PasskeyCancelledError) {
        toast.info(err.message);
      } else {
        playSound('error');
        toast.error(
          toFriendlyErrorMessage(err, 'Could not set up biometric passkey on this device.')
        );
      }
    } finally {
      setEnrollingPasskey(false);
    }
  };

  const handleRevokePasskey = async (passkeyId: number) => {
    tapHaptic();
    setRevokingPasskeyId(passkeyId);
    try {
      await revokeMyPasskey(passkeyId);
      setPasskeys((prev) => {
        const next = prev.filter((p) => p.id !== passkeyId);
        if (next.length === 0) clearLocalPasskeyHint();
        return next;
      });
      toast.success('Passkey removed from your account.');
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not remove passkey right now.'));
    } finally {
      setRevokingPasskeyId(null);
    }
  };

  const openMpinSetup = () => {
    tapHaptic();
    setMpinStep('enter');
    setFirstMpin('');
    setConfirmMpin('');
    setMpinError('');
    setMpinSheetOpen(true);
  };

  const handleFirstMpinInput = (val: string) => {
    setFirstMpin(val);
    setMpinError('');
    if (val.length === 4) {
      setTimeout(() => setMpinStep('confirm'), 140);
    }
  };

  const handleConfirmMpinInput = async (val: string) => {
    setConfirmMpin(val);
    setMpinError('');
    if (val.length === 4) {
      if (val !== firstMpin) {
        playSound('error', { fromUserGesture: true });
        setMpinError('MPINs do not match. Please enter again.');
        setConfirmMpin('');
        return;
      }
      setSavingMpin(true);
      try {
        const res = await setupMpin(val);
        if (user) {
          saveQuickProfile(user, {
            deviceToken: res.data.deviceToken,
            mpinEnabled: true,
          });
        }
        setMpinEnabled(true);
        hapticSuccess();
        playSound('submitSuccess');
        toast.success('4-digit MPIN Quick Unlock activated for this device!');
        setMpinSheetOpen(false);
      } catch (err: any) {
        playSound('error');
        setMpinError(
          toFriendlyErrorMessage(err, 'Choose a stronger 4-digit MPIN (avoid 1234 or repeating digits).')
        );
        setMpinStep('enter');
        setFirstMpin('');
        setConfirmMpin('');
      } finally {
        setSavingMpin(false);
      }
    }
  };

  const handleRemoveMpin = async () => {
    tapHaptic();
    setSavingMpin(true);
    try {
      await disableMpin();
      clearMpinPairing();
      setMpinEnabled(false);
      toast.success('Quick Unlock MPIN removed from this device.');
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not remove MPIN right now.'));
    } finally {
      setSavingMpin(false);
    }
  };

  useEffect(() => {
    void loadSecurityState();
  }, [loadSecurityState]);

  const currentDeviceEnrolledOnServer = trustedDevices.some(
    (d) => d.device_id === currentDeviceId
  );

  const handleEnrollThisDevice = async () => {
    tapHaptic();
    setEnrollingDevice(true);
    try {
      const meta = await enrollCurrentDeviceForQrLogin(user?.email);
      setLocalMeta(meta);
      toast.success('This device is now enrolled for Scholar ID QR + Biometric Quick Login!');
      await loadSecurityState();
    } catch (err: any) {
      toast.error(
        toFriendlyErrorMessage(err, 'Could not enroll biometric login on this device right now.')
      );
    } finally {
      setEnrollingDevice(false);
    }
  };

  const handleRevokeDevice = async (deviceId: string) => {
    tapHaptic();
    setRevokingId(deviceId);
    try {
      if (deviceId === currentDeviceId) {
        await unenrollCurrentDevice();
        setLocalMeta(null);
      } else {
        await revokeTrustedDevice(deviceId);
      }
      setTrustedDevices((prev) => prev.filter((d) => d.device_id !== deviceId));
      toast.success('Trusted device removed. QR login on that device will require Email OTP.');
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not remove device right now.'));
    } finally {
      setRevokingId(null);
    }
  };

  const handleCheckConnection = useCallback(async (showToast = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setServiceStatus('unavailable');
      if (showToast) {
        toast.error('Unable to connect. Please check your internet connection and try again.');
      }
      return;
    }
    setTesting(true);
    setServiceStatus('reconnecting');
    try {
      const res = await checkServerHealth();
      if (res.data?.status === 'online' || res.data?.status === 'ok' || res.status === 200) {
        setServiceStatus('connected');
        if (showToast) toast.success('Connected to EduScholar services.');
      } else {
        setServiceStatus('unavailable');
        if (showToast) {
          toast.error("We're temporarily unable to reach EduScholar services.");
        }
      }
    } catch {
      setServiceStatus('unavailable');
      if (showToast) {
        toast.error('Unable to connect. Please check your internet connection and try again.');
      }
    } finally {
      setTesting(false);
    }
  }, []);

  useEffect(() => {
    void handleCheckConnection(false);
  }, [handleCheckConnection]);

  const statusMeta = SERVICE_STATUS_META[serviceStatus];

  const handleSignOut = () => {
    logout();
    setConfirmLogout(false);
    toast.success('Signed out safely.');
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex flex-col flex-1">
      <SubScreenHeader
        title="Settings"
        subtitle="Appearance, security & account"
        variant="navy"
        onBack={() => navigate(-1)}
      />

      <div className="px-4 py-4 space-y-4">
        {/* 4-Digit Quick Unlock MPIN Card */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  Quick Unlock 4-Digit MPIN
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  Unlock EduScholar instantly with a 4-digit PIN — no email OTP needed every visit
                </p>
              </div>
            </div>
            {mpinEnabled ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-extrabold text-[10.5px] shrink-0">
                Active
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10.5px] shrink-0">
                Not Set
              </span>
            )}
          </div>

          <p className="text-[11px] text-muted leading-relaxed">
            Paired strictly to this device with server-side bcrypt verification and auto-lock after 5 wrong attempts.
          </p>

          {mpinEnabled ? (
            <div className="grid grid-cols-2 gap-2">
              <MobileButton variant="outline" size="sm" onClick={openMpinSetup}>
                Change MPIN
              </MobileButton>
              <MobileButton
                variant="danger"
                size="sm"
                loading={savingMpin}
                onClick={() => void handleRemoveMpin()}
              >
                Remove MPIN
              </MobileButton>
            </div>
          ) : (
            <MobileButton variant="primary" size="md" className="w-full" onClick={openMpinSetup}>
              <KeyRound className="h-4 w-4" /> Set Up 4-Digit MPIN
            </MobileButton>
          )}
        </MobileCard>

        {/* 1-Tap Biometric Passkey Sign-In (Android Fingerprint / Face Unlock & iOS Face ID / Touch ID) */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amber-500/12 border border-amber-500/25 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                {passkeyCap?.platform === 'ios' ? (
                  <ScanFace className="h-5 w-5" />
                ) : passkeyCap?.platform === 'android' ? (
                  <Fingerprint className="h-5 w-5" />
                ) : (
                  <KeyRound className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  Passkey Biometric Sign-In
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  1-tap sign-in with Android Fingerprint, iOS Face ID / Touch ID, or device passkey
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadSecurityState()}
              aria-label="Refresh passkeys"
              className="h-8 w-8 rounded-lg border border-border bg-background inline-flex items-center justify-center text-muted hover:text-foreground shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-background border border-border/80 space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Detected Hardware</span>
              <span className="font-bold text-foreground inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                {passkeyCap?.biometricLabel || 'Checking...'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Passkey Status</span>
              {passkeys.length > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-extrabold text-[10.5px]">
                  Active ({passkeys.length} {passkeys.length === 1 ? 'Passkey' : 'Passkeys'})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10.5px]">
                  Not Set Up Yet
                </span>
              )}
            </div>
          </div>

          {passkeyCap && !passkeyCap.supported ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 leading-relaxed">
              {passkeyCap.reasonIfUnsupported}
            </p>
          ) : (
            <p className="text-[11px] text-muted leading-relaxed">
              Your biometric data never leaves your phone. Enabling a passkey lets you sign in instantly with{' '}
              <span className="font-semibold text-foreground">
                {passkeyCap?.biometricLabel || 'Face ID or Fingerprint'}
              </span>{' '}
              without typing your password or waiting for an email OTP.
            </p>
          )}

          <MobileButton
            variant="primary"
            size="md"
            className="w-full"
            loading={enrollingPasskey}
            disabled={Boolean(passkeyCap && !passkeyCap.supported)}
            onClick={handleEnrollPasskey}
          >
            {passkeyCap?.platform === 'ios' ? (
              <ScanFace className="h-4 w-4" />
            ) : (
              <Fingerprint className="h-4 w-4" />
            )}
            <span>
              {passkeys.length > 0
                ? `Add Another ${passkeyCap?.shortLabel || 'Passkey'}`
                : `Enable ${passkeyCap?.shortLabel || 'Passkey'} Sign-In`}
            </span>
          </MobileButton>

          {/* Registered Passkeys List */}
          {passkeys.length > 0 && (
            <div className="pt-2.5 border-t border-border/70 space-y-2">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">
                Saved Passkeys ({passkeys.length})
              </p>
              <div className="space-y-1.5">
                {passkeys.map((pk) => (
                  <div
                    key={pk.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background border border-border/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-bold text-foreground truncate">
                          {pk.device_name}
                        </p>
                        {pk.backed_up && (
                          <span className="px-1.5 py-0.5 rounded-md bg-blue-500/12 text-primary text-[9.5px] font-bold inline-flex items-center gap-0.5 shrink-0">
                            <Cloud className="h-2.5 w-2.5" /> Synced
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-muted truncate">
                        {pk.last_used_at
                          ? `Last used ${new Date(pk.last_used_at).toLocaleDateString()}`
                          : `Added ${new Date(pk.created_at).toLocaleDateString()}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={revokingPasskeyId === pk.id}
                      onClick={() => void handleRevokePasskey(pk.id)}
                      className="h-8 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </MobileCard>

        {/* Scholar ID QR & Biometric Quick Login */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-primary flex items-center justify-center shrink-0">
                <Fingerprint className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  Scholar ID QR &amp; Biometric Login
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  Scan your Scholar ID QR and unlock with Fingerprint, Face, or Device PIN
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadSecurityState()}
              aria-label="Refresh trusted devices"
              className="h-8 w-8 rounded-lg border border-border bg-background inline-flex items-center justify-center text-muted hover:text-foreground shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="p-3 rounded-xl bg-background border border-border/80 space-y-1.5 text-[11.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">Device Security</span>
              <span className="font-bold text-foreground inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                {bioCap?.label || 'Checking...'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted">This Phone Status</span>
              {currentDeviceEnrolledOnServer && localMeta ? (
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-extrabold text-[10.5px]">
                  Enrolled &amp; Trusted
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10.5px]">
                  Not Enrolled (Uses OTP)
                </span>
              )}
            </div>
          </div>

          <p className="text-[11px] text-muted leading-relaxed">
            Your Scholar ID QR code only identifies your student record. Your device&apos;s encrypted security key stays protected on this phone and never leaves your device.
          </p>

          {currentDeviceEnrolledOnServer && localMeta ? (
            <div className="grid grid-cols-2 gap-2">
              <MobileButton
                variant="outline"
                size="sm"
                loading={enrollingDevice}
                onClick={handleEnrollThisDevice}
              >
                <QrCode className="h-3.5 w-3.5" /> Re-Key Device
              </MobileButton>
              <MobileButton
                variant="danger"
                size="sm"
                loading={revokingId === currentDeviceId}
                onClick={() => void handleRevokeDevice(currentDeviceId)}
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove Device
              </MobileButton>
            </div>
          ) : (
            <MobileButton
              variant="primary"
              size="md"
              className="w-full"
              loading={enrollingDevice}
              onClick={handleEnrollThisDevice}
            >
              <Fingerprint className="h-4 w-4" /> Enroll This Device for QR Login
            </MobileButton>
          )}

          {/* Active Trusted Devices List */}
          {trustedDevices.length > 0 && (
            <div className="pt-2.5 border-t border-border/70 space-y-2">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-muted">
                Trusted Devices ({trustedDevices.length})
              </p>
              <div className="space-y-1.5">
                {trustedDevices.map((dev) => {
                  const isCurrent = dev.device_id === currentDeviceId;
                  return (
                    <div
                      key={dev.device_id}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background border border-border/70"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-foreground truncate">
                          {dev.device_name}
                          {isCurrent && (
                            <span className="ml-1.5 text-[10px] font-extrabold text-primary">
                              (This device)
                            </span>
                          )}
                        </p>
                        <p className="text-[10.5px] text-muted truncate">
                          {dev.platform} • {dev.biometric_type}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={revokingId === dev.device_id}
                        onClick={() => void handleRevokeDevice(dev.device_id)}
                        className="h-8 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" /> Revoke
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </MobileCard>

        {/* Session Auto-Lock Timeout */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  Session Auto-Lock
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  Locks automatically after inactivity (60s warning before lock)
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-blue-500/12 text-[#1D4ED8] dark:text-sky-300 font-extrabold text-[10.5px] shrink-0">
              {formatTimeoutLabel(sessionTimeoutMs)}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Session Auto-Lock Timeout"
            className="grid grid-cols-4 gap-2"
          >
            {SESSION_TIMEOUT_OPTIONS.map((opt) => {
              const active = sessionTimeoutMs === opt.ms;
              return (
                <button
                  key={opt.minutes}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    hapticSelection();
                    playSound('buttonPress', { fromUserGesture: true });
                    const saved = saveSessionTimeoutMs(opt.ms);
                    setSessionTimeoutMs(saved);
                    toast.success(`Session auto-lock set to ${opt.label}.`);
                  }}
                  className={`min-h-[40px] rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-sm'
                      : 'bg-background border-border text-muted hover:text-foreground'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/70">
            <p className="text-[11px] text-muted leading-snug">
              Re-open quickly anytime using Biometrics, MPIN, or Password.
            </p>
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                playSound('modalOpen', { fromUserGesture: true });
                lockSessionNow('manual', '/home');
                toast.info('Session locked. Unlock with Biometrics, MPIN, or Password.');
                navigate('/login', { replace: true });
              }}
              className="min-h-[36px] px-3 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-blue-500/20 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Now
            </button>
          </div>
        </MobileCard>

        {/* Theme & Readability */}
        <MobileCard className="p-4 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Moon className="h-4 w-4 text-primary" />
              ) : (
                <Sun className="h-4 w-4 text-primary" />
              )}
              <h2 className="font-heading font-extrabold text-sm text-foreground">Appearance</h2>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  theme === 'light'
                    ? 'bg-blue-50 border-primary text-primary'
                    : 'bg-background border-border text-muted'
                }`}
              >
                <Sun className="h-4 w-4" /> Light Mode
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`min-h-[44px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-blue-950/60 border-primary text-blue-300'
                    : 'bg-background border-border text-muted'
                }`}
              >
                <Moon className="h-4 w-4" /> Dark Mode
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-border/70 space-y-2">
            <div className="flex items-center gap-2">
              <Type className="h-4 w-4 text-primary" />
              <h2 className="font-heading font-extrabold text-sm text-foreground">Text Size</h2>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'sm', label: 'Compact' },
                { id: 'md', label: 'Default' },
                { id: 'lg', label: 'Large' },
                { id: 'xl', label: 'XL' },
              ] as Array<{ id: FontScale; label: string }>).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFontScale(opt.id)}
                  className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                    fontScale === opt.id
                      ? 'bg-primary text-white border-primary'
                      : 'bg-background border-border text-muted'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigate('/accessibility')}
              className="w-full mt-2 min-h-[44px] px-3 rounded-xl bg-background border border-border flex items-center justify-between gap-2 text-xs font-bold text-foreground cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Accessibility className="h-4 w-4 text-primary" />
                High Contrast, Motion &amp; Touch Settings
              </span>
              <ChevronRight className="h-4 w-4 text-muted" />
            </button>
          </div>
        </MobileCard>

        {/* Sound, Haptics & Motion Preferences */}
        <MobileCard className="p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  Sound, Haptics &amp; Motion
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  Subtle interface audio, tactile feedback &amp; comfort
                </p>
              </div>
            </div>
          </div>

          {!audioSupported && (
            <p className="text-[11px] text-muted bg-background border border-border/80 rounded-xl p-2.5 leading-relaxed">
              Web Audio playback is unavailable in this environment; all visual and status feedback remains active.
            </p>
          )}

          {/* Sound Effects Toggle */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-foreground">Sound Effects</p>
              <p className="text-[11px] text-muted leading-snug">
                Soft confirmations, airy refresh cues &amp; quiet pings
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-label="Sound Effects"
              data-compact-touch="true"
              onClick={() => {
                hapticSelection();
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) {
                  setTimeout(() => playSound('buttonPress', { fromUserGesture: true }), 10);
                }
              }}
              className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer ${
                soundEnabled ? 'bg-primary' : 'bg-surface-2 border border-border'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  soundEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Sound Volume Slider */}
          <div
            className={`space-y-2 pt-3 border-t border-border/70 transition-opacity ${
              soundEnabled ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="eduscholar-sound-volume"
                className="text-xs font-bold text-foreground inline-flex items-center gap-1.5"
              >
                <Sliders className="h-3.5 w-3.5 text-primary" />
                Sound Volume
              </label>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-extrabold text-primary tabular-nums">
                  {Math.round(soundVolume * 100)}%
                </span>
                <button
                  type="button"
                  disabled={!soundEnabled || soundVolume <= 0}
                  onClick={() => {
                    tapHaptic();
                    playSound('submitSuccess', { fromUserGesture: true });
                  }}
                  className="px-2 py-0.5 rounded-lg glass-tile text-[10.5px] font-bold text-[#1D4ED8] dark:text-sky-200 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Preview
                </button>
              </div>
            </div>
            <input
              id="eduscholar-sound-volume"
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={!soundEnabled}
              aria-label="Sound Volume"
              value={Math.round(soundVolume * 100)}
              onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
              onMouseUp={() => playSound('buttonPress', { fromUserGesture: true })}
              onTouchEnd={() => playSound('buttonPress', { fromUserGesture: true })}
              className="w-full accent-[#1D4ED8] h-2 rounded-lg cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          {/* Haptic Feedback Toggle */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/70">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-foreground inline-flex items-center gap-1.5">
                <Vibrate className="h-3.5 w-3.5 text-primary" />
                Haptic Feedback
              </p>
              <p className="text-[11px] text-muted leading-snug">
                Device vibration on key taps &amp; submissions (native mobile)
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hapticsEnabled}
              aria-label="Haptic Feedback"
              data-compact-touch="true"
              onClick={() => {
                const next = !hapticsEnabled;
                setHapticsEnabled(next);
                if (next) {
                  setTimeout(() => hapticSelection(), 10);
                }
                playSound('buttonPress', { fromUserGesture: true });
              }}
              className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer ${
                hapticsEnabled ? 'bg-primary' : 'bg-surface-2 border border-border'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  hapticsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Reduce Motion Toggle */}
          <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/70">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-foreground">Reduce Motion</p>
              <p className="text-[11px] text-muted leading-snug">
                Minimizes transitions and continuous waves; syncs with device setting
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={reducedMotion}
              aria-label="Reduce Motion"
              data-compact-touch="true"
              onClick={() => {
                hapticSelection();
                playSound('buttonPress', { fromUserGesture: true });
                setReducedMotion(!reducedMotion);
              }}
              className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer ${
                reducedMotion ? 'bg-primary' : 'bg-surface-2 border border-border'
              }`}
            >
              <span
                className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                  reducedMotion ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </MobileCard>

        {/* Discreet Service Status (No Internal URLs, IPs, or Backend Details Exposed) */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-primary" />
              <h2 className="font-heading font-extrabold text-sm text-foreground">
                Service Status
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                serviceStatus === 'connected'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : serviceStatus === 'reconnecting'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
              {statusMeta.label}
            </span>
          </div>

          <p className="text-xs text-muted leading-relaxed">{statusMeta.description}</p>

          <MobileButton
            variant="outline"
            size="sm"
            className="w-full"
            loading={testing}
            onClick={() => void handleCheckConnection(true)}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Check Connection
          </MobileButton>

          {serviceStatus === 'connected' && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Connected to EduScholar services.
            </div>
          )}
          {serviceStatus === 'unavailable' && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0" /> Unable to connect. Check your internet and try again.
            </div>
          )}
        </MobileCard>

        {/* Official Resources & App Identity */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center bg-surface-2 p-1.5 rounded-xl shrink-0">
              <img src="/logo-system.webp" alt="GovServe" className="h-9 w-9 object-contain rounded-full" />
            </div>
            <div className="min-w-0">
              <p className="font-heading font-extrabold text-sm text-foreground">
                EduScholar Student
              </p>
              <p className="text-[11px] text-muted truncate">
                Quezon City Youth Development Office • GovServe
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-background border border-border/70 text-[11px] text-muted space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span>Issuing Office</span>
              <span className="font-bold text-foreground">QCYDO • Quezon City</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>App Version</span>
              <span className="font-bold text-foreground">1.0</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a
              href="/citizens_charter.pdf"
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3 rounded-xl bg-background border border-border text-xs font-bold text-foreground inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="h-3.5 w-3.5 text-primary" /> Citizen&apos;s Charter
            </a>
            <button
              type="button"
              onClick={() => navigate('/welcome')}
              className="min-h-[42px] px-3 rounded-xl bg-background border border-border text-xs font-bold text-foreground inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" /> App Tour
            </button>
          </div>
        </MobileCard>

        {/* Sign Out (Soft-Rose Pill matching unified GovTech style) */}
        <button
          type="button"
          onClick={() => {
            tapHaptic();
            setConfirmLogout(true);
          }}
          className="w-full min-h-[50px] px-4 rounded-full bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-rose-100/75 active:scale-[0.98] transition-all cursor-pointer"
        >
          <LogOut className="h-4 w-4" /> Log Out
        </button>
      </div>

      {/* Sign Out Confirmation */}
      <BottomSheet
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Sign out of EduScholar?"
        subtitle={
          mpinEnabled || passkeys.length > 0
            ? 'Your device quick unlock stays ready — next time, unlock in 1 tap with Biometrics or your 4-digit MPIN.'
            : 'You can sign back in with your email, password, and OTP verification code.'
        }
      >
        <div className="grid grid-cols-2 gap-2.5">
          <MobileButton variant="outline" onClick={() => setConfirmLogout(false)}>
            Cancel
          </MobileButton>
          <MobileButton variant="danger" onClick={handleSignOut}>
            Sign Out
          </MobileButton>
        </div>
      </BottomSheet>

      {/* 4-Digit MPIN Setup Bottom Sheet */}
      <BottomSheet
        open={mpinSheetOpen}
        onClose={() => setMpinSheetOpen(false)}
        title={mpinStep === 'enter' ? 'Set Your 4-Digit MPIN' : 'Confirm Your 4-Digit MPIN'}
        subtitle={
          mpinStep === 'enter'
            ? 'Choose a memorable 4-digit code (avoid 1234 or repeating digits)'
            : 'Re-enter your 4-digit MPIN to pair this device'
        }
      >
        <div className="space-y-4 pb-2">
          {mpinError && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold text-center">
              {mpinError}
            </div>
          )}

          <MpinPinPad
            value={mpinStep === 'enter' ? firstMpin : confirmMpin}
            onChange={mpinStep === 'enter' ? handleFirstMpinInput : handleConfirmMpinInput}
            disabled={savingMpin}
          />

          {mpinStep === 'confirm' && (
            <button
              type="button"
              onClick={() => {
                setMpinStep('enter');
                setFirstMpin('');
                setConfirmMpin('');
              }}
              className="w-full text-center text-xs font-bold text-[#1D4ED8] dark:text-sky-300 cursor-pointer"
            >
              Start over
            </button>
          )}
        </div>
      </BottomSheet>
    </div>
  );
};
