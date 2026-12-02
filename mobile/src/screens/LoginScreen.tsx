import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Wifi,
  CheckCircle2,
  XCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  UserPlus,
  X,
  QrCode,
  Clock,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { forgotPassword, checkServerHealth } from '../api/endpoints';
import { tapHaptic, hapticSuccess, hapticError, isNativeAndroid } from '../utils/serverConfig';
import {
  checkBiometricCapability,
  getValidNativeBioEnrollmentForAccount,
  clearLocalEnrollmentMeta,
  signInWithNativeBiometric,
  BiometricAuthCancelledError,
  type BiometricCapability,
  type LocalEnrollmentMeta,
} from '../utils/biometricDeviceAuth';
import {
  checkPasskeyCapability,
  getValidPasskeyHintForAccount,
  clearLocalPasskeyHint,
  signInWithPasskey,
  PasskeyCancelledError,
  type PasskeyCapability,
  type PasskeyLocalHint,
} from '../utils/passkeyAuth';
import {
  toFriendlyErrorMessage,
  SERVICE_STATUS_META,
  type ServiceStatus,
} from '../utils/friendlyError';
import { MobileButton, BottomSheet } from '../components/MobilePrimitives';
import {
  EASE_SMOOTH,
  GovServeRibbonAccent,
  ShakeOnError,
} from '../components/MotionPrimitives';
import { QuickUnlockSplitCard, MpinPinPad } from '../components/QuickUnlockSplitCard';
import {
  getQuickProfile,
  hasValidMpinEnrollment,
  clearQuickProfile,
  clearMpinPairing,
  maskEmailHint,
  type QuickUnlockProfile,
} from '../utils/quickUnlock';
import {
  readSessionTimeoutNotice,
  clearSessionTimeoutNotice,
  type SessionTimeoutNotice,
} from '../utils/sessionTimeout';
import { getInitials } from '../utils/sixStage';

type LoginStage = 'credentials' | 'mpin' | 'otp' | 'legacy_reset';

export const POST_LOGIN_TARGET_KEY = 'eduscholar_post_login_target';

export const LoginScreen: React.FC = () => {
  const {
    requestLogin,
    confirmOtp,
    resendCode,
    upgradeLegacyPassword,
    unlockWithMpin,
    completeSession,
  } = useAuth();
  const navigate = useNavigate();

  const nativeAndroid = isNativeAndroid();

  const [quickProfile, setQuickProfile] = useState<QuickUnlockProfile | null>(() =>
    getQuickProfile()
  );
  const [timeoutNotice, setTimeoutNotice] = useState<SessionTimeoutNotice | null>(() =>
    readSessionTimeoutNotice()
  );

  // Strict account-scoped local enrollment records (never leaked across accounts)
  const [nativeBioCap, setNativeBioCap] = useState<BiometricCapability | null>(null);
  const [localBioMeta, setLocalBioMeta] = useState<LocalEnrollmentMeta | null>(() =>
    getValidNativeBioEnrollmentForAccount(getQuickProfile())
  );
  const [passkeyCap, setPasskeyCap] = useState<PasskeyCapability | null>(null);
  const [passkeyHint, setPasskeyHint] = useState<PasskeyLocalHint | null>(() =>
    getValidPasskeyHintForAccount(getQuickProfile()?.email)
  );

  // Start on Quick Unlock ONLY when this recognized account actually has an enrolled quick method on this device
  const [useEmailForm, setUseEmailForm] = useState<boolean>(() => {
    const qp = getQuickProfile();
    if (!qp) return true;
    const hasMpin = hasValidMpinEnrollment(qp);
    const hasBio = nativeAndroid
      ? Boolean(getValidNativeBioEnrollmentForAccount(qp))
      : Boolean(getValidPasskeyHintForAccount(qp.email));
    return !(hasMpin || hasBio);
  });

  const [stage, setStage] = useState<LoginStage>('credentials');
  const [email, setEmail] = useState(() => getQuickProfile()?.email || '');
  const [password, setPassword] = useState('');
  const [mpin, setMpin] = useState('');
  const [mpinShakeKey, setMpinShakeKey] = useState(0);
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [biometricsLoading, setBiometricsLoading] = useState(false);

  // Synchronous mutex to prevent duplicate MPIN or biometric submissions
  const mpinSubmittingRef = useRef(false);
  const biometricsSubmittingRef = useRef(false);

  const emailInputRef = useRef<HTMLInputElement | null>(null);

  // Discreet live service status for top status pill (never exposes backend URLs/internals)
  const [serviceStatus, setServiceStatus] = useState<ServiceStatus>('reconnecting');
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);

  // OTP state
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Legacy password reset state
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [policyReason, setPolicyReason] = useState('');

  // Forgot password sheet
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const syncAccountCredentials = (profile: QuickUnlockProfile | null) => {
    setQuickProfile(profile);
    setLocalBioMeta(getValidNativeBioEnrollmentForAccount(profile));
    setPasskeyHint(getValidPasskeyHintForAccount(profile?.email));
  };

  const runHealthCheck = async (showToast = false) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setServiceStatus('unavailable');
      if (showToast) {
        toast.error('Unable to connect. Please check your internet connection and try again.');
      }
      return;
    }
    setCheckingStatus(true);
    setServiceStatus('reconnecting');
    try {
      const res = await checkServerHealth();
      const ok = res.data?.status === 'online' || res.data?.status === 'ok' || res.status === 200;
      setServiceStatus(ok ? 'connected' : 'unavailable');
      if (showToast) {
        if (ok) toast.success('Connected to EduScholar services.');
        else toast.error('Services are temporarily unavailable. Please try again shortly.');
      }
    } catch {
      setServiceStatus('unavailable');
      if (showToast) {
        toast.error('Unable to connect. Please check your internet connection and try again.');
      }
    } finally {
      setCheckingStatus(false);
    }
  };

  useEffect(() => {
    void runHealthCheck(false);
    const currentProfile = getQuickProfile();
    syncAccountCredentials(currentProfile);

    if (nativeAndroid) {
      void checkBiometricCapability().then(setNativeBioCap);
    } else {
      void checkPasskeyCapability().then(setPasskeyCap);
    }
    const onOnline = () => void runHealthCheck(false);
    const onOffline = () => setServiceStatus('unavailable');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [nativeAndroid]);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  // Strict account-scoped, hardware-verified Quick Login visibility
  const isTypingDifferentAccount = Boolean(
    useEmailForm &&
      quickProfile &&
      email.trim().length > 0 &&
      email.trim().toLowerCase() !== quickProfile.email.toLowerCase()
  );

  const showMpin = Boolean(
    !isTypingDifferentAccount && hasValidMpinEnrollment(quickProfile)
  );

  const hasStoredBiometricsForAccount = Boolean(
    !isTypingDifferentAccount &&
      quickProfile &&
      (nativeAndroid
        ? Boolean(localBioMeta && (localBioMeta.studentId || quickProfile.studentId))
        : Boolean(passkeyHint))
  );

  const biometricCapChecked = nativeAndroid ? nativeBioCap !== null : passkeyCap !== null;
  const biometricHardwareSupported = nativeAndroid
    ? Boolean(nativeBioCap?.hardwareBiometricAvailable)
    : Boolean(passkeyCap?.supported && passkeyCap?.platformAuthenticator);

  // Biometrics is shown ONLY when BOTH:
  // 1) Verified credential was previously enrolled for THIS recognized account on THIS device, AND
  // 2) Current device actually supports and has biometric/platform authenticator available.
  const showBiometrics = Boolean(hasStoredBiometricsForAccount && biometricHardwareSupported);
  const hasAnyQuickMethod = showBiometrics || showMpin;

  // Fallback notice ONLY when this returning student previously enrolled biometrics on this device
  // but hardware/authenticator is no longer supported or enrolled at the OS level.
  const biometricFallbackNotice =
    hasStoredBiometricsForAccount && biometricCapChecked && !biometricHardwareSupported
      ? nativeAndroid
        ? nativeBioCap?.reasonIfUnavailable ||
          'Built-in biometric hardware is unavailable on this device. Sign in with your MPIN or Email & Password instead.'
        : passkeyCap?.reasonIfUnsupported ||
          'Biometric passkeys are currently unavailable in this browser. Sign in with your MPIN or Email & Password instead.'
      : null;

  // Never stay stranded on the MPIN screen if MPIN enrollment was invalidated or removed
  useEffect(() => {
    if (stage === 'mpin' && !showMpin) {
      setStage('credentials');
      setUseEmailForm(true);
      setMpin('');
    }
  }, [stage, showMpin]);

  const resolveDestination = (): string => {
    try {
      const target = sessionStorage.getItem(POST_LOGIN_TARGET_KEY);
      if (target) {
        sessionStorage.removeItem(POST_LOGIN_TARGET_KEY);
        return target;
      }
    } catch {
      // Ignore storage access errors
    }
    return '/home';
  };

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setTimeout(() => {
      e.target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 260);
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!email.trim() || !password) {
      setError('Please enter your email address and password.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await requestLogin(email, password);
      if (res.signedIn) {
        navigate(resolveDestination(), { replace: true });
        return;
      }
      if (res.mustResetPassword) {
        setPolicyReason(
          res.reason ||
            'Create a stronger password (12+ chars, uppercase, lowercase, number, symbol).'
        );
        setStage('legacy_reset');
        return;
      }
      if (res.requireOtp) {
        setStage('otp');
        setOtpDigits(['', '', '', '', '', '']);
        setCountdown(60);
        toast.success('6-digit verification code sent to your email.');
        setTimeout(() => otpRefs.current[0]?.focus(), 160);
      }
    } catch (err: any) {
      setError(
        toFriendlyErrorMessage(
          err,
          'Could not sign in. Please check your email and password and try again.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOtpInput = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (clean.length === 6) {
      setOtpDigits(clean.split(''));
      otpRefs.current[5]?.focus();
      return;
    }
    const next = [...otpDigits];
    next[idx] = clean.slice(-1);
    setOtpDigits(next);
    if (clean && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const code = otpDigits.join('');
    if (code.length !== 6) {
      setError('Enter the complete 6-digit verification code.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const ok = await confirmOtp(email, code);
      if (ok) navigate(resolveDestination(), { replace: true });
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, 'Invalid or expired verification code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleLegacyReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (newPassword.length < 12) {
      setError('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const signedIn = await upgradeLegacyPassword(email, password, newPassword);
      if (signedIn) {
        navigate(resolveDestination(), { replace: true });
      } else {
        setPassword(newPassword);
        setStage('credentials');
      }
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, 'Could not update your password right now.'));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verified Biometric Sign-In handler (only reachable when enrolled for this account & hardware-supported).
   */
  const handleBiometricSignIn = async () => {
    tapHaptic();
    if (biometricsSubmittingRef.current || biometricsLoading || !showBiometrics) return;

    if (nativeAndroid) {
      const cap = await checkBiometricCapability();
      setNativeBioCap(cap);
      if (!cap.hardwareBiometricAvailable) {
        setError(
          cap.reasonIfUnavailable ||
            'Built-in biometric hardware is unavailable on this device. Sign in with MPIN or Email & Password instead.'
        );
        return;
      }

      const freshMeta = getValidNativeBioEnrollmentForAccount(quickProfile);
      setLocalBioMeta(freshMeta);
      const enrolledStudentId = freshMeta?.studentId || quickProfile?.studentId;
      if (!freshMeta || !enrolledStudentId) {
        clearLocalEnrollmentMeta();
        setLocalBioMeta(null);
        setUseEmailForm(true);
        setError('Biometrics enrollment on this device is no longer valid. Please sign in with your password.');
        return;
      }

      setError('');
      biometricsSubmittingRef.current = true;
      setBiometricsLoading(true);
      try {
        const res = await signInWithNativeBiometric(enrolledStudentId);
        completeSession(res.token, res.user);
        hapticSuccess();
        toast.success(`Welcome back, ${res.user.name}!`);
        navigate(resolveDestination(), { replace: true });
      } catch (err: any) {
        const refreshedMeta = getValidNativeBioEnrollmentForAccount(getQuickProfile());
        setLocalBioMeta(refreshedMeta);
        if (!refreshedMeta && !showMpin) {
          setUseEmailForm(true);
        }
        if (err instanceof BiometricAuthCancelledError) {
          toast.info(err.message);
        } else {
          hapticError();
          setError(
            toFriendlyErrorMessage(
              err,
              'Biometric sign-in could not be verified. Sign in with your MPIN or Email & Password.'
            )
          );
        }
      } finally {
        biometricsSubmittingRef.current = false;
        setBiometricsLoading(false);
      }
      return;
    }

    // Web / Mobile Browser / PWA: FIDO2 WebAuthn Passkeys scoped to the recognized student
    const cap = await checkPasskeyCapability();
    setPasskeyCap(cap);
    if (!cap.supported || !cap.platformAuthenticator) {
      setError(
        cap.reasonIfUnsupported ||
          'Biometric passkeys are unavailable in this browser. Sign in with your MPIN or Email & Password instead.'
      );
      return;
    }

    setError('');
    biometricsSubmittingRef.current = true;
    setBiometricsLoading(true);
    try {
      const targetEmail = quickProfile?.email || email.trim() || undefined;
      const res = await signInWithPasskey(targetEmail);
      completeSession(res.token, res.user);
      hapticSuccess();
      toast.success(`Welcome back, ${res.user.name}!`);
      navigate(resolveDestination(), { replace: true });
    } catch (err: any) {
      if (err instanceof PasskeyCancelledError) {
        toast.info(err.message);
      } else {
        const status = Number(err?.response?.status || 0);
        const msgText = String(err?.response?.data?.message || err?.message || '');
        // If credential was removed/invalidated on server, clear stale hint and hide Biometrics immediately
        if (
          status === 400 ||
          status === 401 ||
          status === 404 ||
          /no saved passkey|not registered|revoked|not found|unknown passkey/i.test(msgText)
        ) {
          clearLocalPasskeyHint();
          setPasskeyHint(null);
          if (!showMpin) setUseEmailForm(true);
        }
        hapticError();
        setError(
          toFriendlyErrorMessage(
            err,
            'Saved passkey is no longer valid on this device. Please sign in with Email & Password.'
          )
        );
      }
    } finally {
      biometricsSubmittingRef.current = false;
      setBiometricsLoading(false);
    }
  };

  const handleMpinTileClick = () => {
    const refreshed = getQuickProfile();
    syncAccountCredentials(refreshed);
    if (!hasValidMpinEnrollment(refreshed)) {
      setUseEmailForm(true);
      setStage('credentials');
      setError('MPIN pairing is no longer active on this device. Please sign in with Email & Password.');
      return;
    }
    setError('');
    setMpin('');
    setStage('mpin');
  };

  const submitMpinCode = async (code: string) => {
    if (mpinSubmittingRef.current || loading) return;
    const activeProfile = getQuickProfile();
    syncAccountCredentials(activeProfile);
    if (!hasValidMpinEnrollment(activeProfile) || !activeProfile?.deviceToken) {
      setMpin('');
      setStage('credentials');
      setUseEmailForm(true);
      setError('MPIN pairing is no longer active on this device. Please sign in with Email & Password.');
      return;
    }

    mpinSubmittingRef.current = true;
    setError('');
    setLoading(true);
    try {
      const ok = await unlockWithMpin(activeProfile.email, code, activeProfile.deviceToken);
      if (ok) {
        hapticSuccess();
        navigate(resolveDestination(), { replace: true });
      }
    } catch (err: any) {
      setMpin('');
      hapticError();
      setMpinShakeKey((k) => k + 1);
      const status = Number(err?.response?.status || 0);
      const requiresReEnroll = Boolean(err?.response?.data?.requiresReEnroll);
      if (requiresReEnroll || status === 403 || status === 404) {
        clearMpinPairing();
        const refreshed = getQuickProfile();
        syncAccountCredentials(refreshed);
        setStage('credentials');
        setUseEmailForm(true);
        setError(
          toFriendlyErrorMessage(
            err,
            'Your MPIN pairing is no longer valid. Sign in with Email & Password to pair this device again.'
          )
        );
      } else {
        setError(
          toFriendlyErrorMessage(
            err,
            'Incorrect 4-digit MPIN. Please check your PIN and try again.'
          )
        );
      }
    } finally {
      mpinSubmittingRef.current = false;
      setLoading(false);
    }
  };

  const handleMpinDigitChange = (next: string) => {
    if (mpinSubmittingRef.current || loading) return;
    const clean = next.replace(/\D/g, '').slice(0, 4);
    setMpin(clean);
    if (error) setError('');
    if (clean.length === 4) {
      void submitMpinCode(clean);
    }
  };

  /**
   * Account switching / forgetting on this device:
   * Wipes ALL local quick-unlock credentials (MPIN pairing, passkey hint, and native biometric metadata)
   * so another student's authentication options are NEVER exposed.
   */
  const handleSwitchAccount = () => {
    tapHaptic();
    clearQuickProfile();
    clearLocalPasskeyHint();
    clearLocalEnrollmentMeta();
    setQuickProfile(null);
    setPasskeyHint(null);
    setLocalBioMeta(null);
    setUseEmailForm(true);
    setEmail('');
    setPassword('');
    setMpin('');
    setError('');
    setStage('credentials');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setSendingReset(true);
    try {
      await forgotPassword(forgotEmail.trim());
      toast.success('Password reset instructions sent to your email.');
      setForgotOpen(false);
    } catch (err: any) {
      toast.error(toFriendlyErrorMessage(err, 'Unable to send reset instructions right now.'));
    } finally {
      setSendingReset(false);
    }
  };

  const statusMeta = SERVICE_STATUS_META[serviceStatus];

  const biometricsAriaLabel = nativeAndroid
    ? nativeBioCap?.hardwareBiometricAvailable
      ? `Sign in with ${nativeBioCap.label}`
      : 'Biometrics Login'
    : passkeyCap?.buttonLabel || 'Biometrics Login';
  const biometricsSubLabel = nativeAndroid
    ? `${nativeBioCap?.label || 'Biometrics'} Ready`
    : `${passkeyCap?.shortLabel || 'Passkey'} Ready`;

  const renderQuickUnlockLanding = Boolean(quickProfile && hasAnyQuickMethod && !useEmailForm);

  return (
    <div
      data-testid="login-screen-root"
      className="mobile-shell-frame liquid-glass-canvas w-full h-[100dvh] lg:h-full min-h-0 overflow-x-clip overflow-y-auto no-scrollbar [container-type:size] text-foreground flex flex-col transition-colors duration-300"
    >
      {/* PRESTIGE LIVING ROYAL NAVY AURORA HEADER (Matching Home Page Aesthetic) */}
      <header className="relative overflow-hidden shrink-0 hero-navy-mesh text-white pt-[calc(var(--app-safe-top)+clamp(8px,1.4cqh,14px))] pb-[clamp(20px,3.4cqh,32px)] px-4 sm:px-5 rounded-b-[28px] shadow-[0_16px_38px_-14px_rgba(8,20,52,0.55)] border-b border-blue-400/25">
        {/* Living GPU-Composited Sapphire, Cerulean & QC Gold Aurora Orbs */}
        <div
          aria-hidden="true"
          className="hero-orb-sky pointer-events-none absolute -top-14 -right-10 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_50%,transparent_74%)] blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="hero-orb-gold pointer-events-none absolute -bottom-12 -left-10 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.32)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)] blur-[2px]"
        />
        <div
          aria-hidden="true"
          className="hero-prism-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-2/5 bg-gradient-to-r from-transparent via-sky-200/15 to-transparent"
        />

        <div className="relative z-10 space-y-[clamp(8px,1.5cqh,14px)]">
          {/* Compact Top Utility Row (No Theme Toggle, No Refresh Button) */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setStatusSheetOpen(true);
              }}
              aria-label={`Service status: ${statusMeta.label}`}
              className="h-7 px-2.5 rounded-full bg-white/12 hover:bg-white/18 active:scale-95 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-blue-100 inline-flex items-center gap-1.5 transition-all cursor-pointer max-w-[180px] shadow-xs"
            >
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
              <span className="truncate">{statusMeta.label}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                tapHaptic();
                navigate('/welcome');
              }}
              className="verified-gold-shimmer h-7 px-2.5 rounded-full bg-amber-400/18 hover:bg-amber-400/26 active:scale-95 backdrop-blur-md border border-amber-300/45 text-[11px] font-extrabold text-amber-200 inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
            >
              <Sparkles className="h-3 w-3 text-amber-300" />
              <span>App Tour</span>
            </button>
          </div>

          {/* Official GovServe Brand Lockup */}
          <div className="flex items-center gap-3">
            <div className="p-0.5 rounded-full bg-white ring-2 ring-amber-300/65 shadow-[0_10px_24px_-8px_rgba(0,0,0,0.5)] shrink-0">
              <img
                src="/logo-system.webp"
                alt="GovServe Official Seal"
                className="h-[clamp(34px,5cqh,44px)] w-[clamp(34px,5cqh,44px)] rounded-full bg-white object-contain p-0.5"
              />
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                <p className="text-[9.5px] font-extrabold tracking-[0.18em] uppercase text-amber-300 truncate">
                  Quezon City GovServe
                </p>
              </div>
              <h1 className="font-heading font-extrabold text-[clamp(18px,2.6cqh,21px)] leading-[1.12] tracking-tight text-white mt-0.5">
                EduScholar <span className="gold-text-shimmer">Student</span>
              </h1>
              <p className="text-[clamp(10.5px,1.5cqh,12px)] text-blue-100/85 font-medium mt-0.5 leading-tight truncate">
                Official QCYDO Scholarship Mobile App
              </p>
            </div>
          </div>
        </div>
        <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-6 opacity-70" />
      </header>

      {/* MAIN CONTENT AREA (Fluid zero-scroll vertical rhythm from compact 320x568 to flagship phones) */}
      <main className="relative z-10 flex-1 flex flex-col justify-between px-4 -mt-[clamp(12px,2cqh,18px)] pb-[calc(var(--app-safe-bottom)+clamp(10px,1.6cqh,18px))] gap-[clamp(8px,1.5cqh,16px)]">
        {/* PRIMARY FOCUS: SIGN-IN / QUICK UNLOCK / MPIN / OTP CARD */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: EASE_SMOOTH }}
          aria-label="Student Sign In"
          className="rounded-[26px] overflow-hidden bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_22px_46px_-14px_rgba(9,24,62,0.34)] dark:shadow-[0_24px_50px_-14px_rgba(0,0,0,0.78)] text-foreground transition-shadow my-auto"
        >
          {/* Flowing Royal-Blue to QC-Gold Top Specular Hairline */}
          <div className="h-[3.5px] w-full prestige-trim-flow" />

          <div className="p-[clamp(13px,2.2cqh,20px)]">
            <AnimatePresence mode="wait">
              {stage === 'credentials' && (
                <motion.div
                  key="credentials"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                  className="space-y-[clamp(9px,1.6cqh,14px)]"
                >
                  {timeoutNotice && (
                    <div
                      role="status"
                      data-testid="session-timeout-notice"
                      className="flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-blue-500/12 border border-blue-400/35 text-[#1D4ED8] dark:text-sky-200 text-[11.5px] leading-snug"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <Clock className="h-4 w-4 shrink-0 mt-0.5" />
                        <p className="font-semibold">
                          {timeoutNotice.reason === 'timeout'
                            ? `Session timed out after ${timeoutNotice.minutes} min of inactivity. Sign in to continue.`
                            : 'Session locked for your security. Sign in to continue.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label="Dismiss session timeout notice"
                        onClick={() => {
                          clearSessionTimeoutNotice();
                          setTimeoutNotice(null);
                        }}
                        className="h-6 w-6 rounded-full hover:bg-blue-500/15 inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {renderQuickUnlockLanding && quickProfile ? (
                    <>
                      {/* Returning Student Quick Unlock Header (Shown ONLY when >= 1 enrolled method is active) */}
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] text-white font-heading font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden ring-2 ring-blue-300/50 dark:ring-sky-400/35">
                          {quickProfile.avatar ? (
                            <img
                              src={quickProfile.avatar}
                              alt={quickProfile.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            getInitials(quickProfile.name)
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-300">
                            Quick Unlock Ready
                          </p>
                          <h2 className="font-heading font-extrabold text-[19px] leading-tight text-foreground truncate">
                            Welcome back, {quickProfile.name.split(' ')[0]}
                          </h2>
                          <p className="text-[11.5px] text-muted truncate">
                            {maskEmailHint(quickProfile.email)}
                          </p>
                        </div>
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold leading-snug"
                        >
                          {error}
                        </div>
                      )}

                      {biometricFallbackNotice && (
                        <div
                          role="status"
                          data-testid="biometric-fallback-notice"
                          className="flex items-start gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11.5px] text-amber-800 dark:text-amber-200 font-medium leading-snug"
                        >
                          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                          <span>{biometricFallbackNotice}</span>
                        </div>
                      )}

                      {/* Adaptive Quick Unlock Card (1 tile if 1 enrolled, 2-column split if both enrolled) */}
                      <QuickUnlockSplitCard
                        showBiometrics={showBiometrics}
                        showMpin={showMpin}
                        onBiometricsClick={handleBiometricSignIn}
                        onMpinClick={handleMpinTileClick}
                        biometricsLoading={biometricsLoading}
                        disabled={loading}
                        isIos={!nativeAndroid && passkeyCap?.platform === 'ios'}
                        biometricsAriaLabel={biometricsAriaLabel}
                        biometricsSubLabel={biometricsSubLabel}
                        biometricsReady={showBiometrics}
                        mpinReady={showMpin}
                      />

                      <p className="text-[11.5px] text-center text-muted leading-snug">
                        {showBiometrics && showMpin
                          ? 'Unlock in 1 tap with Biometrics or your 4-digit MPIN — no OTP needed.'
                          : showBiometrics
                          ? 'Unlock in 1 tap with your enrolled Biometrics — no OTP needed.'
                          : 'Unlock instantly with your enrolled 4-digit MPIN — no OTP needed.'}
                      </p>

                      <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            setUseEmailForm(true);
                            setError('');
                          }}
                          className="h-11 px-3 rounded-2xl glass-tile text-[12px] font-bold text-foreground inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-sky-300" />
                          <span>Password &amp; OTP</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            tapHaptic();
                            navigate('/qr-login');
                          }}
                          className="h-11 px-3 rounded-2xl glass-tile text-[12px] font-bold text-[#1D4ED8] dark:text-sky-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          <span>Scholar ID QR</span>
                        </button>
                      </div>

                      <div className="text-center pt-0.5">
                        <button
                          type="button"
                          onClick={handleSwitchAccount}
                          className="text-[11.5px] font-semibold text-muted hover:text-[#1D4ED8] dark:hover:text-sky-300 underline-offset-2 hover:underline cursor-pointer"
                        >
                          Switch or forget account on this device
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-0.5">
                          <h2 className="font-heading font-extrabold text-[clamp(16px,2.3cqh,19px)] leading-tight tracking-tight text-foreground">
                            Welcome Back, Scholar
                          </h2>
                          <p className="text-[clamp(11px,1.5cqh,12px)] text-muted leading-snug">
                            Track your scholarship, documents &amp; Digital Scholar ID.
                          </p>
                        </div>
                        {quickProfile && hasAnyQuickMethod && (
                          <button
                            type="button"
                            onClick={() => {
                              tapHaptic();
                              setUseEmailForm(false);
                              setError('');
                            }}
                            className="px-2.5 py-1 rounded-full glass-tile text-[11px] font-bold text-[#1D4ED8] dark:text-sky-300 shrink-0 cursor-pointer"
                          >
                            Quick Unlock
                          </button>
                        )}
                      </div>

                      {error && (
                        <div
                          role="alert"
                          className="p-2.5 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold leading-snug"
                        >
                          {error}
                        </div>
                      )}

                      {biometricFallbackNotice && (
                        <div
                          role="status"
                          data-testid="biometric-fallback-notice"
                          className="flex items-start gap-2 p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200 font-medium leading-snug"
                        >
                          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                          <span>{biometricFallbackNotice}</span>
                        </div>
                      )}

                      <form onSubmit={handleCredentialsSubmit} className="space-y-[clamp(9px,1.5cqh,13px)]">
                        <div className="space-y-1">
                          <label
                            htmlFor="login-email"
                            className="block text-[11.5px] font-bold text-foreground"
                          >
                            Email Address
                          </label>
                          <div className="relative">
                            <Mail className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="login-email"
                              ref={emailInputRef}
                              type="email"
                              required
                              autoComplete="email"
                              inputMode="email"
                              value={email}
                              onFocus={handleInputFocus}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="student@email.com"
                              className="w-full h-[clamp(42px,5.6cqh,48px)] pl-10 pr-4 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/80 text-[13.5px] text-foreground placeholder:text-muted/70 transition-all focus:bg-white dark:focus:bg-[#0B1933] focus:outline-none focus:border-[#1D4ED8] focus:ring-4 focus:ring-blue-500/15"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="login-password"
                              className="text-[11.5px] font-bold text-foreground"
                            >
                              Password
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                tapHaptic();
                                setForgotEmail(email);
                                setForgotOpen(true);
                              }}
                              className="text-[11.5px] font-bold text-[#1D4ED8] dark:text-sky-300 hover:opacity-80 active:opacity-70 cursor-pointer"
                            >
                              Forgot password?
                            </button>
                          </div>
                          <div className="relative">
                            <Lock className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              id="login-password"
                              type={showPass ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={password}
                              onFocus={handleInputFocus}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Enter your password"
                              className="w-full h-[clamp(42px,5.6cqh,48px)] pl-10 pr-11 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/80 text-[13.5px] text-foreground placeholder:text-muted/70 transition-all focus:bg-white dark:focus:bg-[#0B1933] focus:outline-none focus:border-[#1D4ED8] focus:ring-4 focus:ring-blue-500/15"
                            />
                            <button
                              type="button"
                              aria-label={showPass ? 'Hide password' : 'Show password'}
                              onClick={() => {
                                tapHaptic();
                                setShowPass((v) => !v);
                              }}
                              className="h-10 w-10 absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-muted hover:text-foreground rounded-xl cursor-pointer"
                            >
                              {showPass ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Eye className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <motion.button
                          whileTap={{ scale: 0.985 }}
                          type="submit"
                          disabled={loading}
                          className="w-full h-[clamp(42px,5.8cqh,48px)] px-5 rounded-2xl glass-pill-blue glass-sheen text-white font-heading font-bold text-[14px] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                        >
                          {loading ? (
                            <span>Verifying credentials...</span>
                          ) : (
                            <>
                              <span>Sign In to Portal</span>
                              <ArrowRight className="h-4 w-4" />
                            </>
                          )}
                        </motion.button>
                      </form>

                      {/* Conditional Quick Login Section — rendered ONLY when >= 1 enrolled method is active */}
                      {hasAnyQuickMethod ? (
                        <>
                          <div className="relative flex items-center" aria-hidden="true">
                            <div className="flex-1 h-px bg-blue-200/70 dark:bg-blue-400/20" />
                            <span className="px-3 text-[10px] font-extrabold tracking-[0.16em] uppercase text-muted">
                              Quick Login
                            </span>
                            <div className="flex-1 h-px bg-blue-200/70 dark:bg-blue-400/20" />
                          </div>

                          <div className="space-y-2">
                            <QuickUnlockSplitCard
                              showBiometrics={showBiometrics}
                              showMpin={showMpin}
                              onBiometricsClick={handleBiometricSignIn}
                              onMpinClick={handleMpinTileClick}
                              biometricsLoading={biometricsLoading}
                              disabled={loading}
                              isIos={!nativeAndroid && passkeyCap?.platform === 'ios'}
                              biometricsAriaLabel={biometricsAriaLabel}
                              biometricsSubLabel={biometricsSubLabel}
                              biometricsReady={showBiometrics}
                              mpinReady={showMpin}
                            />

                            <motion.button
                              whileTap={{ scale: 0.985 }}
                              type="button"
                              onClick={() => {
                                tapHaptic();
                                navigate('/qr-login');
                              }}
                              className="w-full h-[clamp(38px,5.2cqh,44px)] px-4 rounded-2xl glass-tile glass-sheen text-[#1D4ED8] dark:text-sky-200 inline-flex items-center justify-center gap-2 font-heading font-bold text-[13px] transition-all cursor-pointer"
                            >
                              <QrCode className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                              <span>Scan Scholar ID QR</span>
                            </motion.button>
                          </div>
                        </>
                      ) : (
                        /* Fresh Install / First Login State: Clean QR alternative with zero Quick Login clutter */
                        <div className="space-y-[clamp(7px,1.2cqh,10px)]">
                          <div className="relative flex items-center" aria-hidden="true">
                            <div className="flex-1 h-px bg-blue-200/65 dark:bg-blue-400/20" />
                            <span className="px-3 text-[10px] font-bold tracking-[0.14em] uppercase text-muted">
                              Or
                            </span>
                            <div className="flex-1 h-px bg-blue-200/65 dark:bg-blue-400/20" />
                          </div>

                          <motion.button
                            whileTap={{ scale: 0.985 }}
                            type="button"
                            onClick={() => {
                              tapHaptic();
                              navigate('/qr-login');
                            }}
                            className="w-full h-[clamp(40px,5.4cqh,46px)] px-4 rounded-2xl glass-tile glass-sheen text-[#1D4ED8] dark:text-sky-200 inline-flex items-center justify-center gap-2 font-heading font-bold text-[13px] transition-all cursor-pointer"
                          >
                            <QrCode className="h-4 w-4 text-[#1D4ED8] dark:text-sky-300 shrink-0" />
                            <span>Scan Scholar ID QR</span>
                          </motion.button>
                        </div>
                      )}
                    </>
                  )}
                </motion.div>
              )}

              {stage === 'mpin' && showMpin && (
                <motion.div
                  key="mpin"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="text-center space-y-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/12 border border-blue-400/35 text-[#1D4ED8] dark:text-sky-300 text-[10.5px] font-extrabold uppercase tracking-wider">
                      <ShieldCheck className="h-3.5 w-3.5" /> Secured MPIN Unlock
                    </span>
                    <h2 className="font-heading font-extrabold text-[19px] text-foreground pt-1">
                      Enter Your 4-Digit MPIN
                    </h2>
                    <p className="text-xs text-muted">
                      Unlocking{' '}
                      <span className="font-bold text-foreground">
                        {maskEmailHint(quickProfile?.email)}
                      </span>
                    </p>
                  </div>

                  {error && (
                    <ShakeOnError triggerKey={mpinShakeKey}>
                      <div
                        role="alert"
                        className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold text-center leading-snug"
                      >
                        {error}
                      </div>
                    </ShakeOnError>
                  )}

                  <MpinPinPad
                    value={mpin}
                    onChange={handleMpinDigitChange}
                    disabled={loading}
                    loading={loading}
                    loadingLabel="Verifying MPIN..."
                    enableKeyboard
                  />

                  <div className="flex items-center justify-between text-xs pt-2 border-t border-border/60">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        tapHaptic();
                        setStage('credentials');
                        setMpin('');
                        setError('');
                      }}
                      className="text-muted font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Back
                    </button>

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        tapHaptic();
                        setStage('credentials');
                        setUseEmailForm(true);
                        setMpin('');
                        setError('');
                      }}
                      className="text-[#1D4ED8] dark:text-sky-300 font-bold cursor-pointer disabled:opacity-50"
                    >
                      Use Password &amp; OTP
                    </button>
                  </div>
                </motion.div>
              )}

              {stage === 'otp' && (
                <motion.div
                  key="otp"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-500/12 border border-blue-400/35 text-[#1D4ED8] dark:text-sky-300 text-[11px] font-bold">
                      <ShieldCheck className="h-3.5 w-3.5" /> 2-Step Email Verification
                    </div>
                    <h2 className="font-heading font-extrabold text-[19px] text-foreground">
                      Enter 6-Digit Code
                    </h2>
                    <p className="text-xs text-muted">
                      Sent to <span className="font-bold text-foreground">{email}</span>
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleOtpSubmit} className="space-y-4">
                    <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                      {otpDigits.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => {
                            otpRefs.current[idx] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={digit}
                          onFocus={handleInputFocus}
                          onChange={(e) => handleOtpInput(idx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Backspace' && !digit && idx > 0) {
                              otpRefs.current[idx - 1]?.focus();
                            }
                          }}
                          className="h-12 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/80 text-center font-heading font-extrabold text-lg text-foreground focus:bg-white dark:focus:bg-[#0B1933] focus:outline-none focus:ring-4 focus:ring-blue-500/15 focus:border-[#1D4ED8]"
                        />
                      ))}
                    </div>

                    <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                      Verify &amp; Continue
                    </MobileButton>

                    <div className="flex items-center justify-between text-xs pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setStage('credentials');
                          setError('');
                        }}
                        className="text-muted font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Change email
                      </button>

                      <button
                        type="button"
                        disabled={countdown > 0}
                        onClick={async () => {
                          await resendCode(email);
                          setCountdown(60);
                        }}
                        className="text-[#1D4ED8] dark:text-sky-300 font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {countdown > 0 ? `Resend in ${countdown}s` : 'Resend code'}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {stage === 'legacy_reset' && (
                <motion.div
                  key="legacy_reset"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="font-heading font-extrabold text-[19px] text-foreground">
                      Update Account Password
                    </h2>
                    <p className="text-xs text-muted leading-relaxed">{policyReason}</p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold"
                    >
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleLegacyReset} className="space-y-3">
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onFocus={handleInputFocus}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New strong password (12+ chars)"
                      className="w-full h-[50px] px-4 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/80 text-sm text-foreground focus:bg-white dark:focus:bg-[#0B1933] focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <input
                      type="password"
                      required
                      value={confirmNewPassword}
                      onFocus={handleInputFocus}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="w-full h-[50px] px-4 rounded-2xl border border-blue-200/80 dark:border-blue-400/25 bg-white/90 dark:bg-[#081327]/80 text-sm text-foreground focus:bg-white dark:focus:bg-[#0B1933] focus:outline-none focus:border-[#1D4ED8]"
                    />
                    <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                      Save Password &amp; Sign In
                    </MobileButton>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.section>

        {/* STREAMLINED REGISTRATION CTA & OFFICIAL FOOTER */}
        <footer className="space-y-[clamp(6px,1.2cqh,10px)] px-1 shrink-0">
          <div className="flex flex-col items-center text-center gap-[clamp(4px,0.8cqh,7px)]">
            <p className="text-[11.5px] font-medium text-muted">
              New Quezon City scholar applicant?
            </p>
            <Link
              to="/register"
              onClick={() => tapHaptic()}
              className="w-full h-[clamp(38px,5.2cqh,44px)] px-4 rounded-2xl glass-tile text-[#1D4ED8] dark:text-sky-200 text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98]"
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Student Account</span>
            </Link>
          </div>

          <p className="text-[10px] text-center leading-tight text-muted">
            Quezon City Youth Development Office • Data Privacy Act (RA 10173)
          </p>
        </footer>
      </main>

      {/* Forgot Password Sheet */}
      <BottomSheet
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Your Password"
        subtitle="Enter your registered student email to receive a reset link."
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            placeholder="student@email.com"
            className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
          <MobileButton type="submit" size="lg" loading={sendingReset} className="w-full">
            Send Reset Link
          </MobileButton>
        </form>
      </BottomSheet>

      {/* Discreet Student-Friendly Service Status Sheet (Zero Internal URLs or Backend Details) */}
      <BottomSheet
        open={statusSheetOpen}
        onClose={() => setStatusSheetOpen(false)}
        title="Service Status"
        subtitle="EduScholar Quezon City Student Portal"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-background border border-border flex items-start gap-3">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                serviceStatus === 'connected'
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                  : serviceStatus === 'reconnecting'
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
              }`}
            >
              {serviceStatus === 'connected' ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : serviceStatus === 'reconnecting' ? (
                <Wifi className="h-5 w-5 animate-pulse" />
              ) : (
                <XCircle className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-extrabold text-foreground">{statusMeta.label}</p>
              <p className="text-xs text-muted leading-relaxed">{statusMeta.description}</p>
            </div>
          </div>

          <MobileButton
            size="lg"
            className="w-full"
            loading={checkingStatus}
            onClick={() => void runHealthCheck(true)}
          >
            <RefreshCw className="h-4 w-4" /> Check Connection
          </MobileButton>
        </div>
      </BottomSheet>
    </div>
  );
};
