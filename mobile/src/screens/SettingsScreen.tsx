import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  AlertTriangle,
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
  Smartphone,
  Check,
  Bell,
  BellOff,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme, type FontScale, type ThemePreference } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { tapHaptic, hapticSuccess, hapticSelection, isNativeAndroid } from '../utils/serverConfig';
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
  getPushStatus,
  updateNotificationPreferences,
  type TrustedDeviceRecord,
  type PasskeyRecord,
} from '../api/endpoints';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  checkNativePushPermission,
  ensureNativePushRegistration,
  unregisterCurrentDevicePush,
  type NotificationPreferences,
  type PushPermissionState,
} from '../utils/pushNotifications';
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
  clearLocalEnrollmentMeta,
  getOrCreateDeviceId,
  unenrollCurrentDevice,
  BiometricAuthCancelledError,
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
    themePreference,
    systemTheme,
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

  // 4-Digit Quick Unlock MPIN state (distinguish paired on THIS device vs set on another device)
  const nativeAndroid = isNativeAndroid();
  const isLocallyPairedForUser = useCallback(() => {
    const qp = getQuickProfile();
    if (!qp?.mpinEnabled || !qp?.deviceToken) return false;
    if (user?.email && qp.email !== user.email.toLowerCase().trim()) return false;
    return true;
  }, [user?.email]);

  const [mpinPairedHere, setMpinPairedHere] = useState<boolean>(() => isLocallyPairedForUser());
  const [mpinEnabledOnServer, setMpinEnabledOnServer] = useState<boolean>(() =>
    Boolean(user?.mpinEnabled || isLocallyPairedForUser())
  );
  const mpinEnabled = mpinPairedHere;
  const [mpinSheetOpen, setMpinSheetOpen] = useState(false);
  const [mpinStep, setMpinStep] = useState<'enter' | 'confirm'>('enter');
  const [firstMpin, setFirstMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [savingMpin, setSavingMpin] = useState(false);
  const savingMpinRef = useRef(false);
  const [mpinError, setMpinError] = useState('');

  useEffect(() => {
    const paired = isLocallyPairedForUser();
    setMpinPairedHere(paired);
    setMpinEnabledOnServer(Boolean(user?.mpinEnabled || paired));
  }, [isLocallyPairedForUser, user?.mpinEnabled]);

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

  // Native Android Push & Notification Preferences state (reflects real backend & OS capability)
  const [pushLoading, setPushLoading] = useState(true);
  const [fcmConfigured, setFcmConfigured] = useState(false);
  const [activePushDevices, setActivePushDevices] = useState(0);
  const [pushPermission, setPushPermission] = useState<PushPermissionState>('unsupported');
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [savingNotifKey, setSavingNotifKey] = useState<string | null>(null);

  const loadNotificationSettings = useCallback(async () => {
    setPushLoading(true);
    try {
      const [perm, statusRes] = await Promise.all([
        checkNativePushPermission(),
        getPushStatus().catch(() => null),
      ]);
      setPushPermission(perm);
      if (statusRes?.data) {
        setFcmConfigured(Boolean(statusRes.data.fcmConfigured));
        setActivePushDevices(Number(statusRes.data.activeDevices || 0));
        if (statusRes.data.preferences) {
          setNotifPrefs({
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            ...statusRes.data.preferences,
          });
        }
      }
    } finally {
      setPushLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotificationSettings();
  }, [loadNotificationSettings]);

  const handleToggleNotificationPref = async (
    key: keyof NotificationPreferences,
    nextVal: boolean
  ) => {
    hapticSelection();
    playSound('buttonPress', { fromUserGesture: true });

    if (key === 'push_enabled') {
      if (!nativeAndroid) {
        toast.info('System push notifications are available in the EduScholar Android APK.');
        return;
      }
      if (!fcmConfigured) {
        toast.info('Firebase Cloud Messaging (FCM) is not configured on the server yet.');
        return;
      }
      if (nextVal) {
        setSavingNotifKey(key);
        const reg = await ensureNativePushRegistration({ forcePrompt: true });
        const freshPerm = await checkNativePushPermission();
        setPushPermission(freshPerm);
        if (reg.status !== 'registered') {
          setSavingNotifKey(null);
          toast.error(
            freshPerm === 'denied'
              ? 'Notification permission is blocked in Android Settings. Enable it under App Info > Notifications.'
              : 'Could not enable Android push notifications right now.'
          );
          return;
        }
      } else {
        await unregisterCurrentDevicePush();
        setActivePushDevices((c) => Math.max(0, c - 1));
      }
    }

    const prevPrefs = notifPrefs;
    const optimistic = { ...notifPrefs, [key]: nextVal };
    setNotifPrefs(optimistic);
    setSavingNotifKey(key);

    if (key === 'sound_enabled') setSoundEnabled(nextVal);
    if (key === 'vibration_enabled') setHapticsEnabled(nextVal);

    try {
      const res = await updateNotificationPreferences({ [key]: nextVal });
      if (res.data?.preferences) {
        setNotifPrefs({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...res.data.preferences });
      }
      if (key === 'push_enabled' && nextVal) {
        void loadNotificationSettings();
      }
    } catch {
      setNotifPrefs(prevPrefs);
      toast.error('Could not save notification preference. Please try again.');
    } finally {
      setSavingNotifKey(null);
    }
  };

  const loadSecurityState = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const [pkCap, pkRes, cap, devRes] = await Promise.all([
        checkPasskeyCapability(),
        getMyPasskeys()
          .then((r) => ({ ok: true, passkeys: r.data?.passkeys || ([] as PasskeyRecord[]) }))
          .catch(() => ({ ok: false, passkeys: [] as PasskeyRecord[] })),
        checkBiometricCapability(),
        getTrustedDevices()
          .then((r) => ({ ok: true, devices: r.data?.devices || ([] as TrustedDeviceRecord[]) }))
          .catch(() => ({ ok: false, devices: [] as TrustedDeviceRecord[] })),
      ]);
      setPasskeyCap(pkCap);
      setPasskeys(pkRes.passkeys);
      // Sync local hint with authoritative server state so revoked/removed passkeys are never shown
      if (pkRes.ok && pkRes.passkeys.length === 0) {
        clearLocalPasskeyHint();
      }
      setBioCap(cap);
      setTrustedDevices(devRes.devices);
      // Sync local device enrollment with authoritative server state
      if (devRes.ok && !devRes.devices.some((d) => d.device_id === currentDeviceId)) {
        clearLocalEnrollmentMeta();
      }
      setLocalMeta(getLocalEnrollmentMeta());
    } finally {
      setLoadingDevices(false);
    }
  }, [currentDeviceId]);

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
      if (savingMpinRef.current) return;
      if (val !== firstMpin) {
        playSound('error', { fromUserGesture: true });
        setMpinError('MPINs do not match. Please enter again.');
        setConfirmMpin('');
        return;
      }
      savingMpinRef.current = true;
      setSavingMpin(true);
      try {
        const res = await setupMpin(val);
        if (user) {
          saveQuickProfile(user, {
            deviceToken: res.data.deviceToken,
            mpinEnabled: true,
          });
        }
        setMpinPairedHere(true);
        setMpinEnabledOnServer(true);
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
        savingMpinRef.current = false;
        setSavingMpin(false);
      }
    }
  };

  const handleRemoveMpin = async () => {
    tapHaptic();
    if (savingMpinRef.current) return;
    savingMpinRef.current = true;
    setSavingMpin(true);
    try {
      await disableMpin();
      clearMpinPairing();
      setMpinPairedHere(false);
      setMpinEnabledOnServer(false);
      toast.success('Quick Unlock MPIN removed from this device.');
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Could not remove MPIN right now.'));
    } finally {
      savingMpinRef.current = false;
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
      const meta = await enrollCurrentDeviceForQrLogin(
        user?.email,
        user?.student_id || user?.studentId
      );
      setLocalMeta(meta);
      hapticSuccess();
      playSound('submitSuccess');
      toast.success(
        nativeAndroid
          ? 'Biometrics & Scholar ID QR Login enabled on this phone!'
          : 'This device is now enrolled for Scholar ID QR Quick Login!'
      );
      await loadSecurityState();
    } catch (err: any) {
      if (err instanceof BiometricAuthCancelledError) {
        toast.info(err.message);
      } else {
        playSound('error');
        toast.error(
          toFriendlyErrorMessage(err, 'Could not enroll biometric login on this device right now.')
        );
      }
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
        variant="surface"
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
            {mpinPairedHere ? (
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-extrabold text-[10.5px] shrink-0">
                Active
              </span>
            ) : mpinEnabledOnServer ? (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10.5px] shrink-0">
                Not Paired Here
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold text-[10.5px] shrink-0">
                Not Set
              </span>
            )}
          </div>

          <p className="text-[11px] text-muted leading-relaxed">
            {mpinPairedHere
              ? 'Paired strictly to this device with server-side bcrypt verification and auto-lock after 5 wrong attempts.'
              : mpinEnabledOnServer
              ? 'Your account has an MPIN configured on another device. Set a 4-digit MPIN below to pair this phone for quick unlock.'
              : 'Paired strictly to this device with server-side bcrypt verification and auto-lock after 5 wrong attempts.'}
          </p>

          {mpinPairedHere ? (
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
              <KeyRound className="h-4 w-4" />{' '}
              {mpinEnabledOnServer ? 'Pair 4-Digit MPIN on This Device' : 'Set Up 4-Digit MPIN'}
            </MobileButton>
          )}
        </MobileCard>

        {/* WebAuthn Passkey Sign-In (Shown on Web/Mobile Browser/PWA; Native Android uses OS BiometricPrompt card below) */}
        {!nativeAndroid && (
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
                    Browser WebAuthn passkey with Face ID, Touch ID, Fingerprint, or Windows Hello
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
                  {passkeyCap && (!passkeyCap.supported || !passkeyCap.platformAuthenticator) ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  )}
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

            {passkeyCap && (!passkeyCap.supported || !passkeyCap.platformAuthenticator) ? (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 leading-relaxed">
                {passkeyCap.reasonIfUnsupported ||
                  'No built-in platform authenticator was detected in this browser. You can still use 4-digit MPIN or Email & Password.'}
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
        )}

        {/* Native Android Biometrics & Scholar ID QR Trusted Device */}
        <MobileCard className="p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-primary flex items-center justify-center shrink-0">
                <Fingerprint className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-heading font-extrabold text-sm text-foreground">
                  {nativeAndroid
                    ? 'Native Biometrics & QR Login'
                    : 'Scholar ID QR Trusted Device'}
                </h2>
                <p className="text-[11px] text-muted leading-snug">
                  {nativeAndroid
                    ? '1-tap Fingerprint or Face Unlock via Android Keystore & Scholar ID QR'
                    : 'Enroll this device for passwordless Scholar ID QR Quick Login'}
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
              <span className="text-muted">Biometric Hardware</span>
              <span className="font-bold text-foreground inline-flex items-center gap-1">
                {nativeAndroid ? (
                  bioCap?.hardwareBiometricAvailable ? (
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  )
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                )}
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
                  Not Enrolled
                </span>
              )}
            </div>
          </div>

          {nativeAndroid && bioCap && !bioCap.hardwareBiometricAvailable ? (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-2.5 leading-relaxed">
              {bioCap.reasonIfUnavailable}
            </p>
          ) : (
            <p className="text-[11px] text-muted leading-relaxed">
              {nativeAndroid
                ? 'Your private Ed25519 signing key is hardware-protected inside Android Keystore and unlocked only by your OS Fingerprint or Face sensor.'
                : 'Your Scholar ID QR code only identifies your student record. Enrolling this browser lets you verify QR scans without an email OTP.'}
            </p>
          )}

          {currentDeviceEnrolledOnServer && localMeta ? (
            <div className="grid grid-cols-2 gap-2">
              <MobileButton
                variant="outline"
                size="sm"
                loading={enrollingDevice}
                disabled={Boolean(nativeAndroid && bioCap && !bioCap.hardwareBiometricAvailable)}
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
              disabled={Boolean(nativeAndroid && bioCap && !bioCap.hardwareBiometricAvailable)}
              onClick={handleEnrollThisDevice}
            >
              <Fingerprint className="h-4 w-4" />{' '}
              {nativeAndroid
                ? 'Enable Biometrics on This Device'
                : 'Enroll This Device for QR Login'}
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
                  Locks automatically after inactivity (30s warning before lock)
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
              Your account stays signed in — just enter your 4-digit MPIN or Biometrics to resume.
            </p>
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                playSound('modalOpen', { fromUserGesture: true });
                lockSessionNow('manual');
                toast.info('Session locked. Enter your 4-digit MPIN to resume.');
              }}
              className="min-h-[36px] px-3 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:bg-blue-500/20 transition-colors"
            >
              <Lock className="h-3.5 w-3.5" /> Lock Now
            </button>
          </div>
        </MobileCard>

        {/* Theme & Readability */}
        <MobileCard className="p-4 space-y-4">
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                  {themePreference === 'system' ? (
                    <Smartphone className="h-4.5 w-4.5" />
                  ) : theme === 'dark' ? (
                    <Moon className="h-4.5 w-4.5" />
                  ) : (
                    <Sun className="h-4.5 w-4.5" />
                  )}
                </div>
                <div>
                  <h2 className="font-heading font-extrabold text-sm text-foreground">Appearance</h2>
                  <p className="text-[11px] text-muted leading-snug">
                    {themePreference === 'system'
                      ? `Following device (${systemTheme === 'dark' ? 'Dark' : 'Light'})`
                      : themePreference === 'dark'
                      ? 'Always using Dark Mode'
                      : 'Always using Light Mode'}
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-blue-500/12 text-[#1D4ED8] dark:text-sky-300 font-extrabold text-[10.5px] shrink-0">
                {themePreference === 'system'
                  ? 'System'
                  : themePreference === 'dark'
                  ? 'Dark'
                  : 'Light'}
              </span>
            </div>

            <div role="radiogroup" aria-label="App Theme" className="grid grid-cols-1 gap-2">
              {([
                {
                  id: 'light' as ThemePreference,
                  label: 'Light Mode',
                  desc: 'Default GovServe Blue Liquid Glass interface',
                  icon: Sun,
                },
                {
                  id: 'dark' as ThemePreference,
                  label: 'Dark Mode',
                  desc: 'Deep midnight sapphire theme for low-light comfort',
                  icon: Moon,
                },
                {
                  id: 'system' as ThemePreference,
                  label: 'System Default',
                  desc: `Automatically matches your device (${systemTheme === 'dark' ? 'Dark' : 'Light'} right now)`,
                  icon: Smartphone,
                },
              ]).map((opt) => {
                const Icon = opt.icon;
                const active = themePreference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      hapticSelection();
                      playSound('buttonPress', { fromUserGesture: true });
                      setTheme(opt.id);
                    }}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-50/90 dark:bg-blue-950/60 border-[#1D4ED8] dark:border-sky-400/70 shadow-xs'
                        : 'bg-background/80 border-border hover:border-blue-300/60 dark:hover:border-blue-400/35'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-[#1D4ED8] text-white shadow-xs'
                            : 'bg-surface-2 text-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-extrabold leading-tight ${
                            active ? 'text-[#1D4ED8] dark:text-sky-200' : 'text-foreground'
                          }`}
                        >
                          {opt.label}
                        </p>
                        <p className="text-[11px] text-muted leading-snug mt-0.5">
                          {opt.desc}
                        </p>
                      </div>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#1D4ED8] text-white'
                          : 'border-2 border-border bg-transparent'
                      }`}
                    >
                      {active && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                  </button>
                );
              })}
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

        {/* Notification & Push Preferences */}
        <MobileCard className="p-4 space-y-3.5">
          {(() => {
            const pushCapable = nativeAndroid && fcmConfigured;
            const pushActuallyActive =
              pushCapable && pushPermission === 'granted' && notifPrefs.push_enabled;
            const badgeText = pushLoading
              ? 'Checking...'
              : pushActuallyActive
              ? 'Android Push Active'
              : !nativeAndroid
              ? 'In-App Alerts Only'
              : !fcmConfigured
              ? 'FCM Setup Required'
              : pushPermission === 'denied'
              ? 'Permission Blocked'
              : 'Push Paused';
            const badgeTone = pushActuallyActive
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : !nativeAndroid || !fcmConfigured
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : pushPermission === 'denied'
              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
              : 'bg-blue-500/12 text-[#1D4ED8] dark:text-sky-300';

            return (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                      {pushActuallyActive ? (
                        <Bell className="h-4.5 w-4.5" />
                      ) : (
                        <BellOff className="h-4.5 w-4.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-heading font-extrabold text-sm text-foreground">
                        Notifications &amp; Alerts
                      </h2>
                      <p className="text-[11px] text-muted leading-snug">
                        {pushActuallyActive
                          ? `System alerts active${activePushDevices > 0 ? ` • ${activePushDevices} device${activePushDevices === 1 ? '' : 's'}` : ''}`
                          : 'Choose which scholarship alerts you want to receive'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-extrabold text-[10px] shrink-0 whitespace-nowrap ${badgeTone}`}
                  >
                    {badgeText}
                  </span>
                </div>

                {/* Honest capability / OS permission notice */}
                {!pushLoading && !pushActuallyActive && (
                  <p className="text-[11px] text-muted bg-background border border-border/80 rounded-xl p-2.5 leading-relaxed">
                    {!nativeAndroid
                      ? 'Android system push notifications work inside the EduScholar Android APK. Your category preferences below still apply to your account.'
                      : !fcmConfigured
                      ? 'Firebase Cloud Messaging (FCM) is not configured on the server yet, so system push notifications cannot be enabled. In-app Notification Center alerts remain active.'
                      : pushPermission === 'denied'
                      ? 'Android notification permission is currently denied. Enable notifications in Android Settings > Apps > EduScholar > Notifications.'
                      : 'Android system push notifications are paused. Turn on the switch below to receive system tray alerts.'}
                  </p>
                )}

                {/* Master Native Android Push Switch */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-foreground">
                      Android Push Notifications
                    </p>
                    <p className="text-[11px] text-muted leading-snug">
                      System shade alerts with lock-screen privacy
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={pushActuallyActive}
                    aria-label="Android Push Notifications"
                    disabled={!pushCapable || savingNotifKey === 'push_enabled'}
                    data-compact-touch="true"
                    onClick={() =>
                      void handleToggleNotificationPref('push_enabled', !pushActuallyActive)
                    }
                    className={`relative h-7 w-12 rounded-full transition-colors shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
                      pushActuallyActive
                        ? 'bg-primary cursor-pointer'
                        : 'bg-surface-2 border border-border cursor-pointer'
                    }`}
                  >
                    <span
                      className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                        pushActuallyActive ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Category & Alert Channel Toggles */}
                <div className="pt-2.5 border-t border-border/70 space-y-3">
                  {([
                    {
                      key: 'scholarship_updates' as const,
                      label: 'Scholarship Updates',
                      desc: 'New opportunities, bursaries & renewal deadlines',
                    },
                    {
                      key: 'application_updates' as const,
                      label: 'Application Status Updates',
                      desc: '6-stage progress, approvals & payout notices',
                    },
                    {
                      key: 'document_reminders' as const,
                      label: 'Document Reminders',
                      desc: 'Vault verification results & resubmission requests',
                    },
                    {
                      key: 'announcements' as const,
                      label: 'Announcements',
                      desc: 'Official QCYDO advisories & schedule bulletins',
                    },
                    {
                      key: 'support_messages' as const,
                      label: 'Support Messages',
                      desc: 'Financial Aid Desk replies & ticket updates',
                    },
                    {
                      key: 'sound_enabled' as const,
                      label: 'Notification Sounds',
                      desc: 'Play sound cues when new alerts arrive',
                    },
                    {
                      key: 'vibration_enabled' as const,
                      label: 'Notification Vibration',
                      desc: 'Vibrate device for priority scholarship alerts',
                    },
                  ]).map((item) => {
                    const checked = Boolean(notifPrefs[item.key]);
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground">{item.label}</p>
                          <p className="text-[10.5px] text-muted leading-snug">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={item.label}
                          disabled={savingNotifKey === item.key}
                          data-compact-touch="true"
                          onClick={() => void handleToggleNotificationPref(item.key, !checked)}
                          className={`relative h-7 w-12 rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                            checked ? 'bg-primary' : 'bg-surface-2 border border-border'
                          }`}
                        >
                          <span
                            className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                              checked ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            );
          })()}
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
              <span className="font-bold text-foreground">1.3.0</span>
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
            loading={savingMpin}
            loadingLabel="Saving 4-digit MPIN..."
            enableKeyboard={mpinSheetOpen}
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
