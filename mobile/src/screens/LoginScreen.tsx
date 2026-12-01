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
  Sun,
  Moon,
  RotateCcw,
  Compass,
  FolderLock,
  IdCard,
  Sparkles,
  UserPlus,
  X,
  QrCode,
  Fingerprint,
  ScanFace,
  KeyRound,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { forgotPassword, checkServerHealth } from '../api/endpoints';
import { tapHaptic, hapticSuccess } from '../utils/serverConfig';
import {
  checkPasskeyCapability,
  getLocalPasskeyHint,
  signInWithPasskey,
  PasskeyCancelledError,
  type PasskeyCapability,
} from '../utils/passkeyAuth';
import {
  toFriendlyErrorMessage,
  SERVICE_STATUS_META,
  type ServiceStatus,
} from '../utils/friendlyError';
import { MobileButton, BottomSheet } from '../components/MobilePrimitives';
import { EASE_SMOOTH, StaggerList, StaggerItem, GovServeRibbonAccent } from '../components/MotionPrimitives';

type LoginStage = 'credentials' | 'otp' | 'legacy_reset';

export const POST_LOGIN_TARGET_KEY = 'eduscholar_post_login_target';

const QUICK_SHORTCUTS = [
  {
    id: 'tracker',
    path: '/tracker',
    title: 'Live Tracker',
    sub: '6-Stage Status',
    icon: Compass,
    lightCard: 'bg-white border-blue-200/75 hover:border-blue-300',
    darkCard: 'bg-white/[0.06] border-blue-400/20 hover:bg-white/[0.1]',
    iconLight: 'bg-blue-50 text-[#1D4ED8] ring-1 ring-blue-200/70',
    iconDark: 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/30',
    bar: 'bg-[#1D4ED8]',
  },
  {
    id: 'vault',
    path: '/vault',
    title: 'Doc Vault',
    sub: 'Camera Upload',
    icon: FolderLock,
    lightCard: 'bg-white border-teal-200/75 hover:border-teal-300',
    darkCard: 'bg-white/[0.06] border-teal-400/20 hover:bg-white/[0.1]',
    iconLight: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200/70',
    iconDark: 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/30',
    bar: 'bg-teal-500',
  },
  {
    id: 'scholar-id',
    path: '/scholar-id',
    title: 'Scholar ID',
    sub: 'Official QR',
    icon: IdCard,
    lightCard: 'bg-white border-amber-200/80 hover:border-amber-300',
    darkCard: 'bg-white/[0.06] border-amber-400/22 hover:bg-white/[0.1]',
    iconLight: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/80',
    iconDark: 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30',
    bar: 'bg-amber-500',
  },
] as const;

export const LoginScreen: React.FC = () => {
  const { requestLogin, confirmOtp, resendCode, upgradeLegacyPassword, completeSession } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const isDark = theme === 'dark';

  const [stage, setStage] = useState<LoginStage>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // FIDO2 Passkey (iOS Face ID / Touch ID & Android Fingerprint / Face Unlock)
  const [passkeyCap, setPasskeyCap] = useState<PasskeyCapability | null>(null);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [hasPasskeyHint] = useState(() => Boolean(getLocalPasskeyHint()));

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingShortcut, setPendingShortcut] = useState<{
    path: string;
    title: string;
  } | null>(() => {
    try {
      const saved = sessionStorage.getItem(POST_LOGIN_TARGET_KEY);
      const found = QUICK_SHORTCUTS.find((s) => s.path === saved);
      return found ? { path: found.path, title: found.title } : null;
    } catch {
      return null;
    }
  });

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
    void checkPasskeyCapability().then(setPasskeyCap);
    const onOnline = () => void runHealthCheck(false);
    const onOffline = () => setServiceStatus('unavailable');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const resolveDestination = (): string => {
    try {
      const target = sessionStorage.getItem(POST_LOGIN_TARGET_KEY);
      if (target) {
        sessionStorage.removeItem(POST_LOGIN_TARGET_KEY);
        return target;
      }
    } catch {}
    return '/home';
  };

  const handleShortcutTap = (shortcut: (typeof QUICK_SHORTCUTS)[number]) => {
    tapHaptic();
    try {
      sessionStorage.setItem(POST_LOGIN_TARGET_KEY, shortcut.path);
    } catch {}
    setPendingShortcut({ path: shortcut.path, title: shortcut.title });
    toast.info(`Sign in to open ${shortcut.title} — we'll take you right there.`);
    emailInputRef.current?.focus();
    emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const clearPendingShortcut = () => {
    try {
      sessionStorage.removeItem(POST_LOGIN_TARGET_KEY);
    } catch {}
    setPendingShortcut(null);
  };

  const handleInputFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setTimeout(() => {
      e.target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 260);
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handlePasskeySignIn = async () => {
    tapHaptic();
    if (passkeyCap && !passkeyCap.supported) {
      toast.error(passkeyCap.reasonIfUnsupported || 'Passkeys are not available on this browser.');
      return;
    }
    setError('');
    setPasskeyLoading(true);
    try {
      const res = await signInWithPasskey(email.trim() || undefined);
      completeSession(res.token, res.user);
      hapticSuccess();
      toast.success(`Welcome back, ${res.user.name}!`);
      navigate(resolveDestination(), { replace: true });
    } catch (err: any) {
      if (err instanceof PasskeyCancelledError) {
        toast.info(err.message);
      } else {
        const msg = toFriendlyErrorMessage(
          err,
          'No saved passkey found yet. Sign in once with email, then enable Face ID / Fingerprint in Settings.'
        );
        setError(msg);
      }
    } finally {
      setPasskeyLoading(false);
    }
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

  return (
    <div
      className={`mobile-shell-frame min-h-[100dvh] flex flex-col transition-colors duration-300 ${
        isDark
          ? 'bg-gradient-to-b from-[#07132B] via-[#091936] to-[#050E20] text-white'
          : 'bg-[#EEF3FA] text-[#0B162C]'
      }`}
    >
      {/* POLISHED GOVSERVE NAVY-TO-ROYAL HERO HEADER */}
      <header className="relative overflow-hidden text-white px-4 pt-3.5 pb-14 safe-top rounded-b-[34px] shadow-[0_14px_38px_-14px_rgba(7,20,46,0.55)]">
        {/* Multi-layer rich navy & royal gradient */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(110% 85% at 88% 12%, rgba(56, 189, 248, 0.28) 0%, transparent 54%), radial-gradient(80% 70% at 12% 92%, rgba(251, 191, 36, 0.18) 0%, transparent 56%), linear-gradient(155deg, #07132C 0%, #0E2554 50%, #1B46B5 100%)',
          }}
        />
        {/* Preserved Campus Photography Texture */}
        <img
          src="/media/hero-campus.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-[0.17] mix-blend-luminosity pointer-events-none scale-105"
        />
        {/* Subtle Architectural Dot Pattern */}
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.14] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.55) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        />

        <div className="relative z-10 space-y-5">
          {/* Compact, Unobtrusive Top Action Controls */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                tapHaptic();
                setStatusSheetOpen(true);
              }}
              aria-label={`Service status: ${statusMeta.label}`}
              className="h-8 px-2.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] active:scale-95 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-blue-100 inline-flex items-center gap-1.5 transition-all cursor-pointer max-w-[175px]"
            >
              <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${statusMeta.dotClass}`} />
              <span className="truncate">{statusMeta.label}</span>
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  tapHaptic();
                  navigate('/welcome');
                }}
                className="h-8 px-2.5 rounded-full bg-white/[0.10] hover:bg-white/[0.16] active:scale-95 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-blue-100 inline-flex items-center gap-1 transition-all cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-amber-300" />
                <span>App Tour</span>
              </button>

              <button
                type="button"
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={() => {
                  tapHaptic();
                  toggleTheme();
                }}
                className="h-8 w-8 rounded-full bg-white/[0.10] hover:bg-white/[0.16] active:scale-95 backdrop-blur-md border border-white/15 inline-flex items-center justify-center transition-all cursor-pointer"
              >
                {isDark ? (
                  <Sun className="h-3.5 w-3.5 text-amber-300" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-blue-100" />
                )}
              </button>
            </div>
          </div>

          {/* Prominent Official GovServe Brand Lockup */}
          <div className="flex items-center gap-3.5 pt-0.5">
            <div className="p-1.5 rounded-[20px] bg-white/[0.14] backdrop-blur-md border border-white/25 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.45)] shrink-0">
              <img
                src="/logo-system.webp"
                alt="GovServe Official Seal"
                className="h-12 w-12 rounded-full bg-white object-contain p-0.5 shadow-xs"
              />
            </div>

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" />
                <p className="text-[10px] font-extrabold tracking-[0.18em] uppercase text-[#FCD34D] truncate">
                  Quezon City GovServe
                </p>
              </div>
              <h1 className="font-heading font-extrabold text-[22px] leading-[1.15] tracking-tight text-white mt-0.5">
                EduScholar Student
              </h1>
              <p className="text-[12px] text-blue-100/85 font-medium mt-0.5 leading-snug">
                Official QCYDO Scholarship Mobile App
              </p>
            </div>
          </div>
        </div>
        <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-9 opacity-85" />
      </header>

      {/* MAIN SCROLLABLE CONTENT AREA (Natural mobile scroll, keyboard-safe) */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-4 -mt-8 pb-8 safe-bottom gap-5">
        <div className="space-y-4">
          {/* PRIMARY VISUAL FOCUS: LUMINOUS SOFT-WHITE / PORCELAIN LOGIN CARD */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_SMOOTH }}
            aria-label="Student Sign In"
            className={`rounded-[28px] overflow-hidden border transition-shadow ${
              isDark
                ? 'bg-[#F8FAFE] text-[#0B162C] border-white/80 shadow-[0_26px_64px_-16px_rgba(0,0,0,0.68)]'
                : 'bg-[#FFFFFF] text-[#0B162C] border-[#DCE5F2] shadow-[0_22px_52px_-16px_rgba(11,27,56,0.16)]'
            }`}
          >
            {/* Subtle Royal Blue to Gold Brand Accent Line */}
            <div className="h-[3.5px] w-full bg-gradient-to-r from-[#1E40AF] via-[#2563EB] to-[#F59E0B]" />

            <div className="p-5 sm:p-6">
              <AnimatePresence mode="wait">
                {stage === 'credentials' && (
                  <motion.div
                    key="credentials"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                    className="space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="font-heading font-extrabold text-[19px] leading-snug tracking-tight text-[#0B162C]">
                        Welcome Back, Scholar
                      </h2>
                      <p className="text-[12.5px] text-[#52627A] leading-relaxed">
                        Sign in to check your 6-stage status, upload documents, and open your Digital Scholar ID.
                      </p>
                    </div>

                    {/* Active Post-Login Shortcut Destination Pill */}
                    {pendingShortcut && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200/80 text-[#1E40AF] text-[11.5px] font-bold">
                        <span className="truncate">
                          Opening <span className="underline">{pendingShortcut.title}</span> right after sign-in
                        </span>
                        <button
                          type="button"
                          onClick={clearPendingShortcut}
                          aria-label="Clear destination"
                          className="h-6 w-6 rounded-full hover:bg-blue-100 inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {error && (
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold leading-snug">
                        {error}
                      </div>
                    )}

                    <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="login-email"
                          className="block text-[12px] font-bold text-[#1E293B]"
                        >
                          Email Address
                        </label>
                        <div className="relative">
                          <Mail className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                            className="w-full h-[50px] pl-10.5 pr-4 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-[14px] text-[#0B162C] placeholder:text-[#8A98AE] transition-all focus:bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-4 focus:ring-blue-500/15"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="login-password"
                            className="text-[12px] font-bold text-[#1E293B]"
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
                            className="text-[12px] font-bold text-[#1D4ED8] hover:text-[#1E40AF] active:opacity-70 py-0.5 cursor-pointer"
                          >
                            Forgot password?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="h-4 w-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="login-password"
                            type={showPass ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onFocus={handleInputFocus}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your password"
                            className="w-full h-[50px] pl-10.5 pr-12 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-[14px] text-[#0B162C] placeholder:text-[#8A98AE] transition-all focus:bg-white focus:outline-none focus:border-[#1D4ED8] focus:ring-4 focus:ring-blue-500/15"
                          />
                          <button
                            type="button"
                            aria-label={showPass ? 'Hide password' : 'Show password'}
                            onClick={() => {
                              tapHaptic();
                              setShowPass((v) => !v);
                            }}
                            className="h-11 w-11 absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-[#64748B] hover:text-[#0B162C] rounded-xl cursor-pointer"
                          >
                            {showPass ? (
                              <EyeOff className="h-4.5 w-4.5" />
                            ) : (
                              <Eye className="h-4.5 w-4.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      <motion.button
                        whileTap={{ scale: 0.985 }}
                        type="submit"
                        disabled={loading}
                        className="w-full h-[52px] px-5 mt-1 rounded-2xl bg-gradient-to-r from-[#1E3A8A] via-[#1D4ED8] to-[#2563EB] text-white font-heading font-bold text-[14.5px] shadow-[0_14px_28px_-10px_rgba(29,78,216,0.62)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                      >
                        {loading ? (
                          <span>Verifying credentials...</span>
                        ) : (
                          <>
                            <span>Sign In to Portal</span>
                            <ArrowRight className="h-4.5 w-4.5" />
                          </>
                        )}
                      </motion.button>
                    </form>

                    {/* Subtle OR Divider */}
                    <div className="relative flex items-center py-0.5" aria-hidden="true">
                      <div className="flex-1 h-px bg-[#DCE5F2]" />
                      <span className="px-3 text-[11px] font-extrabold tracking-[0.16em] uppercase text-[#7C8BA1]">
                        OR
                      </span>
                      <div className="flex-1 h-px bg-[#DCE5F2]" />
                    </div>

                    {/* Quick Biometric Passkey & Scholar ID QR Login Actions */}
                    <div className="space-y-2.5">
                      {/* 1-Tap Native OS Passkey Sign-In (iOS Face ID / Touch ID & Android Fingerprint) */}
                      <motion.button
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        disabled={passkeyLoading || loading}
                        onClick={handlePasskeySignIn}
                        className="w-full h-[52px] px-4 rounded-2xl bg-[#0B1C3D] hover:bg-[#102754] text-white border border-[#1E3A8A]/45 shadow-[0_12px_24px_-12px_rgba(11,28,61,0.58)] inline-flex items-center justify-center gap-2.5 font-heading font-bold text-[14.5px] transition-all cursor-pointer disabled:opacity-65"
                      >
                        <span className="h-7 w-7 rounded-lg bg-[#FBBF24]/18 border border-[#FBBF24]/35 text-[#FCD34D] inline-flex items-center justify-center shrink-0">
                          {passkeyCap?.platform === 'ios' ? (
                            <ScanFace className="h-4 w-4" />
                          ) : passkeyCap?.platform === 'android' ? (
                            <Fingerprint className="h-4 w-4" />
                          ) : (
                            <KeyRound className="h-4 w-4" />
                          )}
                        </span>
                        <span className="truncate">
                          {passkeyLoading
                            ? `Verifying ${passkeyCap?.shortLabel || 'Passkey'}...`
                            : passkeyCap?.buttonLabel || 'Sign in with Passkey'}
                        </span>
                        <span className="ml-0.5 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-bold tracking-wide text-blue-100 inline-flex items-center gap-1 shrink-0">
                          {hasPasskeyHint ? (
                            <>
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              Ready
                            </>
                          ) : (
                            'Passkey'
                          )}
                        </span>
                      </motion.button>

                      {/* Scholar ID QR Quick Login Secondary CTA */}
                      <motion.button
                        whileTap={{ scale: 0.985 }}
                        type="button"
                        onClick={() => {
                          tapHaptic();
                          navigate('/qr-login');
                        }}
                        className="w-full h-[46px] px-4 rounded-2xl bg-[#EEF4FF] hover:bg-[#E1ECFF] text-[#0B1C3D] border border-[#C7D7F5] inline-flex items-center justify-center gap-2 font-heading font-bold text-[13.5px] transition-all cursor-pointer"
                      >
                        <QrCode className="h-4 w-4 text-[#1D4ED8] shrink-0" />
                        <span>Scan Scholar ID QR</span>
                      </motion.button>

                      <p className="text-[11px] text-center text-[#64748B] leading-snug px-1">
                        {passkeyCap?.platform === 'ios'
                          ? 'Use Face ID / Touch ID passkey (set up once in Settings) or scan your Scholar ID QR'
                          : passkeyCap?.platform === 'android'
                            ? 'Use Android Fingerprint / Face passkey (set up once in Settings) or scan your Scholar ID QR'
                            : 'Sign in with Passkey (Face ID / Fingerprint / Windows Hello) or scan your Scholar ID QR'}
                      </p>
                    </div>
                  </motion.div>
                )}

                {stage === 'otp' && (
                  <motion.div
                    key="otp"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -16 }}
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                    className="space-y-4"
                  >
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-[#1D4ED8] text-[11px] font-bold">
                        <ShieldCheck className="h-3.5 w-3.5" /> 2-Step Email Verification
                      </div>
                      <h2 className="font-heading font-extrabold text-[19px] text-[#0B162C]">
                        Enter 6-Digit Code
                      </h2>
                      <p className="text-xs text-[#52627A]">
                        Sent to <span className="font-bold text-[#0B162C]">{email}</span>
                      </p>
                    </div>

                    {error && (
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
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
                            className="h-12 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-center font-heading font-extrabold text-lg text-[#0B162C] focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 focus:border-[#1D4ED8]"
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
                          className="text-[#52627A] font-semibold inline-flex items-center gap-1 cursor-pointer"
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
                          className="text-[#1D4ED8] font-bold disabled:opacity-50 cursor-pointer"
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
                    transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                    className="space-y-4"
                  >
                    <div className="space-y-1">
                      <h2 className="font-heading font-extrabold text-[19px] text-[#0B162C]">
                        Update Account Password
                      </h2>
                      <p className="text-xs text-[#52627A] leading-relaxed">{policyReason}</p>
                    </div>

                    {error && (
                      <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-semibold">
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
                        className="w-full h-[50px] px-4 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
                      />
                      <input
                        type="password"
                        required
                        value={confirmNewPassword}
                        onFocus={handleInputFocus}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder="Confirm new password"
                        className="w-full h-[50px] px-4 rounded-2xl border border-[#D8E2F0] bg-[#F4F7FC] text-sm text-[#0B162C] focus:bg-white focus:outline-none focus:border-[#1D4ED8]"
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

          {/* COMPACT QUICK ACCESS SHORTCUTS (Blue / Teal / Gold Individual Accents) */}
          <div className="space-y-2 pt-0.5">
            <p
              className={`text-[10.5px] font-bold uppercase tracking-[0.14em] px-1 ${
                isDark ? 'text-blue-200/65' : 'text-[#64748B]'
              }`}
            >
              Student Portal Highlights
            </p>

            <StaggerList className="grid grid-cols-3 gap-2">
              {QUICK_SHORTCUTS.map((feat) => {
                const Icon = feat.icon;
                const isSelected = pendingShortcut?.path === feat.path;
                return (
                  <StaggerItem key={feat.id}>
                    <motion.button
                      whileTap={{ scale: 0.96 }}
                      type="button"
                      onClick={() => handleShortcutTap(feat)}
                      className={`w-full relative overflow-hidden px-2 py-3 rounded-2xl border text-center flex flex-col items-center justify-center gap-1.5 min-h-[88px] transition-all cursor-pointer ${
                        isDark ? feat.darkCard : `${feat.lightCard} shadow-xs`
                      } ${isSelected ? 'ring-2 ring-primary/60' : ''}`}
                    >
                      <span className={`absolute top-0 inset-x-4 h-[2.5px] rounded-b-full ${feat.bar}`} />
                      <div
                        className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                          isDark ? feat.iconDark : feat.iconLight
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5" />
                      </div>
                      <div className="w-full space-y-0.5">
                        <p
                          className={`text-[11.5px] font-extrabold leading-tight truncate ${
                            isDark ? 'text-white' : 'text-[#0B162C]'
                          }`}
                        >
                          {feat.title}
                        </p>
                        <p
                          className={`text-[10px] font-medium leading-tight truncate ${
                            isDark ? 'text-slate-300/80' : 'text-[#64748B]'
                          }`}
                        >
                          {feat.sub}
                        </p>
                      </div>
                    </motion.button>
                  </StaggerItem>
                );
              })}
            </StaggerList>
          </div>
        </div>

        {/* CLEAR REGISTRATION CTA & SECONDARY OFFICIAL FOOTER */}
        <footer className="space-y-2.5 pt-0.5">
          <div
            className={`rounded-2xl px-4 py-3 border flex flex-col items-center text-center gap-2 ${
              isDark
                ? 'bg-white/[0.06] border-white/12'
                : 'bg-white/90 border-[#DCE5F2]'
            }`}
          >
            <p
              className={`text-[12px] font-medium leading-tight ${
                isDark ? 'text-blue-100/85' : 'text-[#52627A]'
              }`}
            >
              New Quezon City scholar applicant?
            </p>
            <Link
              to="/register"
              onClick={() => tapHaptic()}
              className={`w-full min-h-[42px] px-4 rounded-xl text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                isDark
                  ? 'bg-[#FBBF24] text-[#0B162C] shadow-sm'
                  : 'bg-blue-50 text-[#1D4ED8] border border-blue-200/80'
              }`}
            >
              <UserPlus className="h-4 w-4" />
              <span>Create Student Account</span>
            </Link>
          </div>

          <p
            className={`text-[10.5px] text-center leading-relaxed ${
              isDark ? 'text-slate-400/80' : 'text-[#64748B]'
            }`}
          >
            Quezon City Youth Development Office • Data Privacy Act (RA 10173)
          </p>
        </footer>
      </div>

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
