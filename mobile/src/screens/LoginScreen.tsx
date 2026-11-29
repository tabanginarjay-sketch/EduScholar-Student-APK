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
  Server,
  CheckCircle2,
  XCircle,
  Sun,
  Moon,
  RotateCcw,
  Compass,
  FolderLock,
  IdCard,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { forgotPassword, checkServerHealth } from '../api/endpoints';
import {
  getSavedServerOrigin,
  saveServerOrigin,
  resolveApiBaseUrl,
} from '../utils/serverConfig';
import { MobileButton, BottomSheet } from '../components/MobilePrimitives';
import { EASE_SMOOTH, StaggerList, StaggerItem } from '../components/MotionPrimitives';

type LoginStage = 'credentials' | 'otp' | 'legacy_reset';

export const LoginScreen: React.FC = () => {
  const { requestLogin, confirmOtp, resendCode, upgradeLegacyPassword } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [stage, setStage] = useState<LoginStage>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [policyReason, setPolicyReason] = useState('');

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState(getSavedServerOrigin());
  const [testingHealth, setTestingHealth] = useState(false);
  const [healthStatus, setHealthStatus] = useState<'idle' | 'ok' | 'fail'>('idle');

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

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
        navigate('/home', { replace: true });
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
        setTimeout(() => otpRefs.current[0]?.focus(), 140);
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Could not sign in. Check your credentials or Backend Server settings.';
      setError(msg);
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
      if (ok) navigate('/home', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Invalid verification code.');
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
        navigate('/home', { replace: true });
      } else {
        setPassword(newPassword);
        setStage('credentials');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not update password.');
    } finally {
      setLoading(false);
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
      toast.error(err?.response?.data?.message || 'Unable to send reset link.');
    } finally {
      setSendingReset(false);
    }
  };

  const handleTestServer = async () => {
    saveServerOrigin(serverInput);
    setTestingHealth(true);
    setHealthStatus('idle');
    try {
      const res = await checkServerHealth();
      if (res.data?.status === 'online' || res.data?.status === 'ok' || res.status === 200) {
        setHealthStatus('ok');
        toast.success('Connected to EduScholar Express 5 server!');
      } else {
        setHealthStatus('fail');
      }
    } catch {
      setHealthStatus('fail');
      toast.error('Server unreachable. Check IP/port and Wi-Fi connection.');
    } finally {
      setTestingHealth(false);
    }
  };

  return (
    <div className="mobile-shell-frame min-h-[100dvh] bg-background text-foreground flex flex-col">
      {/* Atmospheric Campus Photo + GovServe Navy Hero Header */}
      <div className="hero-navy-mesh text-white px-5 pt-4 pb-13 safe-top rounded-b-[32px] shadow-lg relative overflow-hidden">
        <img
          src="/media/hero-campus.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-25 mix-blend-luminosity pointer-events-none scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#09162F]/80 via-[#0F254E]/75 to-[#15398E]/92 pointer-events-none" />

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-5">
            <button
              type="button"
              onClick={() => setServerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[11px] font-bold text-blue-100 active:bg-white/25 cursor-pointer"
            >
              <Server className="h-3.5 w-3.5 text-amber-300" />
              <span>Server</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/welcome')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/14 backdrop-blur-md border border-white/20 text-[11px] font-bold text-blue-100 active:bg-white/25 cursor-pointer"
              >
                <Sparkles className="h-3 w-3 text-amber-300" />
                <span>App Tour</span>
              </button>
              <button
                type="button"
                aria-label="Toggle theme"
                onClick={toggleTheme}
                className="h-8.5 w-8.5 rounded-full bg-white/14 backdrop-blur-md border border-white/20 inline-flex items-center justify-center active:bg-white/25 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4 text-white" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3.5">
            <div className="flex items-center gap-1.5 bg-white/16 backdrop-blur-md p-2 rounded-2xl border border-white/25 shrink-0 shadow-sm">
              <img
                src="/logo-system.webp"
                alt="GovServe Seal"
                className="h-10 w-10 rounded-full bg-white object-contain p-0.5 shadow-xs"
              />
              <img
                src="/qc_seal.webp"
                alt="Quezon City Seal"
                className="h-10 w-10 rounded-full bg-white object-contain p-0.5 shadow-xs"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold tracking-[0.16em] uppercase text-amber-300">
                Quezon City GovServe
              </p>
              <h1 className="font-heading font-extrabold text-[22px] leading-tight tracking-tight mt-0.5">
                EduScholar Student
              </h1>
              <p className="text-xs text-blue-100/90 mt-0.5">
                Official QCYDO Scholarship Mobile App
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Auth Card & Highlights */}
      <div className="relative z-10 flex-1 flex flex-col justify-between px-4 -mt-7 pb-6 safe-bottom gap-5">
        <div className="space-y-4">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: EASE_SMOOTH }}
            className="bg-surface rounded-[26px] border border-border/80 card-floating p-5 space-y-4 overflow-hidden"
          >
            <AnimatePresence mode="wait">
              {stage === 'credentials' && (
                <motion.div
                  key="credentials"
                  initial={{ opacity: 0, x: -14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 14 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="space-y-0.5">
                    <h2 className="font-heading font-extrabold text-lg text-foreground">
                      Welcome Back, Scholar
                    </h2>
                    <p className="text-xs text-muted leading-relaxed">
                      Sign in to check your 6-stage status, upload documents, and open your Digital Scholar ID.
                    </p>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-semibold leading-snug">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleCredentialsSubmit} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-foreground">Email Address</label>
                      <div className="relative">
                        <Mail className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="student@email.com"
                          className="w-full h-12 pl-10 pr-4 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-foreground">Password</label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(email);
                            setForgotOpen(true);
                          }}
                          className="text-xs font-bold text-primary cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPass ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full h-12 pl-10 pr-11 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                        />
                        <button
                          type="button"
                          aria-label={showPass ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPass((v) => !v)}
                          className="h-10 w-10 absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-muted cursor-pointer"
                        >
                          {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <MobileButton type="submit" size="lg" loading={loading} className="w-full mt-1">
                      <span>Sign In to Portal</span>
                      <ArrowRight className="h-4 w-4" />
                    </MobileButton>
                  </form>
                </motion.div>
              )}

              {stage === 'otp' && (
                <motion.div
                  key="otp"
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -18 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary dark:text-blue-300 text-[11px] font-bold">
                      <ShieldCheck className="h-3.5 w-3.5" /> 2-Step Verification
                    </div>
                    <h2 className="font-heading font-extrabold text-lg text-foreground">
                      Enter 6-Digit Code
                    </h2>
                    <p className="text-xs text-muted">
                      Sent to <span className="font-bold text-foreground">{email}</span>
                    </p>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleOtpSubmit} className="space-y-4">
                    <div className="grid grid-cols-6 gap-2">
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
                          onChange={(e) => handleOtpInput(idx, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Backspace' && !digit && idx > 0) {
                              otpRefs.current[idx - 1]?.focus();
                            }
                          }}
                          className="h-12 rounded-2xl border border-border bg-background text-center font-heading font-extrabold text-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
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
                        className="text-primary font-bold disabled:opacity-50 cursor-pointer"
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
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -18 }}
                  transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h2 className="font-heading font-extrabold text-lg text-foreground">
                      Update Account Password
                    </h2>
                    <p className="text-xs text-muted leading-relaxed">{policyReason}</p>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-700 dark:text-rose-300 font-semibold">
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleLegacyReset} className="space-y-3">
                    <input
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New strong password (12+ chars)"
                      className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
                    />
                    <input
                      type="password"
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm new password"
                      className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/25"
                    />
                    <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                      Save Password &amp; Sign In
                    </MobileButton>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* Student Feature Highlights */}
          <StaggerList className="grid grid-cols-3 gap-2">
            {[
              {
                icon: Compass,
                title: 'Live Tracker',
                sub: '6-Stage Status',
                cls: 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300',
              },
              {
                icon: FolderLock,
                title: 'Doc Vault',
                sub: 'Camera Upload',
                cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300',
              },
              {
                icon: IdCard,
                title: 'Scholar ID',
                sub: 'Official QR',
                cls: 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <StaggerItem
                  key={feat.title}
                  className="p-3 rounded-2xl bg-surface border border-border/80 card-elevated text-center space-y-1.5"
                >
                  <div
                    className={`h-8 w-8 rounded-xl mx-auto flex items-center justify-center ${feat.cls}`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <p className="text-[11px] font-extrabold text-foreground leading-tight">
                    {feat.title}
                  </p>
                  <p className="text-[10px] text-muted leading-none">{feat.sub}</p>
                </StaggerItem>
              );
            })}
          </StaggerList>
        </div>

        {/* Footer Registration & Legal */}
        <div className="text-center space-y-2 pt-2">
          <p className="text-xs text-muted">
            New Quezon City scholar applicant?{' '}
            <Link to="/register" className="font-extrabold text-primary">
              Create Student Account
            </Link>
          </p>
          <p className="text-[10px] text-muted/85">
            Quezon City Youth Development Office • Data Privacy Act (RA 10173)
          </p>
        </div>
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

      {/* Backend Server Connection Sheet */}
      <BottomSheet
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        title="EduScholar Backend Server"
        subtitle="Connect to your local Wi-Fi server or deployed GovServe API."
      >
        <div className="space-y-4">
          <div className="p-3 rounded-2xl bg-background border border-border text-xs space-y-1">
            <p className="font-bold text-foreground">Active Endpoint</p>
            <p className="font-mono text-[11px] text-primary break-all">{resolveApiBaseUrl()}</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-foreground">Server URL</label>
            <input
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder="http://192.168.100.117:5000"
              className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/25"
            />
            <p className="text-[11px] text-muted leading-relaxed">
              Phone on same Wi-Fi: use your PC IP (e.g.{' '}
              <span className="font-mono">http://192.168.100.117:5000</span>). Emulator:{' '}
              <span className="font-mono">http://10.0.2.2:5000</span>.
            </p>
          </div>

          {healthStatus === 'ok' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Connected to EduScholar backend!
            </div>
          )}
          {healthStatus === 'fail' && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold">
              <XCircle className="h-4 w-4 shrink-0" />
              Cannot reach backend server.
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <MobileButton
              variant="outline"
              onClick={() => {
                saveServerOrigin('');
                setServerInput('');
                setHealthStatus('idle');
                toast.info('Reset to default endpoint.');
              }}
            >
              Reset Default
            </MobileButton>
            <MobileButton loading={testingHealth} onClick={handleTestServer}>
              Save &amp; Test
            </MobileButton>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
