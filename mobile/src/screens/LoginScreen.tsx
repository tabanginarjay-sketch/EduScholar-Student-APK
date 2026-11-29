import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  Server,
  Sun,
  Moon,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { checkServerHealth, forgotPassword } from '../api/endpoints';
import {
  getSavedServerOrigin,
  resolveApiBaseUrl,
  saveServerOrigin,
} from '../utils/serverConfig';
import { BottomSheet, MobileButton } from '../components/MobilePrimitives';

type AuthStage = 'credentials' | 'otp' | 'legacy_reset';

export const LoginScreen: React.FC = () => {
  const { requestLogin, confirmOtp, resendCode, upgradeLegacyPassword } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [stage, setStage] = useState<AuthStage>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // OTP state
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [countdown, setCountdown] = useState(60);

  // Legacy password upgrade
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [policyReason, setPolicyReason] = useState('');

  // Sheets
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);

  const [serverOpen, setServerOpen] = useState(false);
  const [serverInput, setServerInput] = useState(
    () => getSavedServerOrigin() || resolveApiBaseUrl().replace(/\/api$/i, '')
  );
  const [healthStatus, setHealthStatus] = useState<'idle' | 'ok' | 'fail'>('idle');
  const [testingHealth, setTestingHealth] = useState(false);

  useEffect(() => {
    if (stage !== 'otp' || countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [stage, countdown]);

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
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
        setTimeout(() => otpRefs.current[0]?.focus(), 120);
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
    if (newPassword !== confirmPassword) {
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
        setStage('credentials');
        setPassword('');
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
      if (res.data?.status === 'online') {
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
      {/* Native GovServe Navy Header */}
      <div className="bg-gradient-to-br from-[#0D1F3F] via-[#132C59] to-[#1D4ED8] text-white px-5 pt-4 pb-10 safe-top rounded-b-[28px] shadow-md">
        <div className="flex items-center justify-between mb-6">
          <button
            type="button"
            onClick={() => setServerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/12 border border-white/20 text-[11px] font-semibold text-blue-100 active:bg-white/20 cursor-pointer"
          >
            <Server className="h-3.5 w-3.5" />
            <span>Server</span>
          </button>

          <button
            type="button"
            aria-label="Toggle theme"
            onClick={toggleTheme}
            className="h-9 w-9 rounded-full bg-white/12 border border-white/20 inline-flex items-center justify-center active:bg-white/20 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-white" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="flex items-center gap-1.5 bg-white/12 border border-white/20 rounded-2xl p-2 backdrop-blur-xs">
            <img src="/logo-system.webp" alt="EduScholar Logo" className="h-10 w-10 object-contain" />
            <img src="/lgu_qc_seal.webp" alt="QC Seal" className="h-9 w-9 object-contain" />
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-wider font-semibold text-blue-200">
              Quezon City GovServe
            </p>
            <h1 className="font-heading font-extrabold text-xl leading-tight">
              EduScholar Student
            </h1>
            <p className="text-xs text-blue-100/80 mt-0.5">Official Scholarship Mobile App</p>
          </div>
        </div>
      </div>

      {/* Auth Form Area */}
      <div className="flex-1 px-5 -mt-5 pb-8 flex flex-col justify-between gap-6">
        <div className="rounded-3xl bg-surface border border-border p-5 shadow-sm space-y-5">
          {stage === 'credentials' && (
            <>
              <div className="space-y-1">
                <h2 className="font-heading font-bold text-lg text-foreground">Student Sign In</h2>
                <p className="text-xs text-muted">
                  Access your applications, Document Vault, and Digital Scholar ID.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="m-email" className="text-xs font-semibold text-foreground block">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="m-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@email.com"
                      className="w-full h-12 pl-10 pr-4 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="m-pass" className="text-xs font-semibold text-foreground">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setForgotEmail(email);
                        setForgotOpen(true);
                      }}
                      className="text-xs font-semibold text-primary cursor-pointer"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="m-pass"
                      type={showPwd ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-12 pl-10 pr-11 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label={showPwd ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center text-muted cursor-pointer"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                  <span>Sign In</span>
                  <ArrowRight className="h-4 w-4" />
                </MobileButton>
              </form>
            </>
          )}

          {stage === 'otp' && (
            <>
              <div className="text-center space-y-1.5">
                <div className="h-12 w-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-primary flex items-center justify-center mx-auto">
                  <ShieldCheck className="h-6 w-6" />
                </div>
                <h2 className="font-heading font-bold text-lg text-foreground">
                  Verification Code
                </h2>
                <p className="text-xs text-muted">
                  Enter the 6-digit code sent to <strong className="text-foreground">{email}</strong>
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200 text-center">
                  {error}
                </div>
              )}

              <form onSubmit={handleOtpSubmit} className="space-y-5">
                <div className="grid grid-cols-6 gap-2">
                  {otpDigits.map((d, i) => (
                    <input
                      key={i}
                      ref={(el) => {
                        otpRefs.current[i] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={i === 0 ? 6 : 1}
                      value={d}
                      onChange={(e) => handleOtpInput(i, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otpDigits[i] && i > 0) {
                          otpRefs.current[i - 1]?.focus();
                        }
                      }}
                      className="h-12 text-center text-lg font-bold rounded-xl border border-border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                  ))}
                </div>

                <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Verify &amp; Continue</span>
                </MobileButton>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStage('credentials');
                      setError('');
                    }}
                    className="text-muted font-medium cursor-pointer"
                  >
                    ← Change email
                  </button>
                  {countdown > 0 ? (
                    <span className="text-muted">Resend in {countdown}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await resendCode(email);
                          setCountdown(60);
                        } catch {
                          toast.error('Could not resend code.');
                        }
                      }}
                      className="inline-flex items-center gap-1 font-semibold text-primary cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> Resend
                    </button>
                  )}
                </div>
              </form>
            </>
          )}

          {stage === 'legacy_reset' && (
            <>
              <div className="space-y-1">
                <h2 className="font-heading font-bold text-lg text-foreground">Update Password</h2>
                <p className="text-xs text-muted leading-relaxed">{policyReason}</p>
              </div>
              {error && (
                <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}
              <form onSubmit={handleLegacyReset} className="space-y-3.5">
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New strong password (12+ chars)"
                  className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm text-foreground"
                />
                <input
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm text-foreground"
                />
                <MobileButton type="submit" size="lg" loading={loading} className="w-full">
                  Update &amp; Sign In
                </MobileButton>
                <button
                  type="button"
                  onClick={() => setStage('credentials')}
                  className="w-full text-center text-xs text-muted py-1 cursor-pointer"
                >
                  Cancel
                </button>
              </form>
            </>
          )}
        </div>

        <div className="text-center space-y-3">
          <p className="text-xs text-muted">
            New scholar applicant?{' '}
            <Link to="/register" className="font-bold text-primary">
              Create Student Account
            </Link>
          </p>
          <p className="text-[11px] text-muted/80">
            Quezon City Youth Development Office • RA 10173 Protected
          </p>
        </div>
      </div>

      {/* Forgot Password Bottom Sheet */}
      <BottomSheet
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Password"
        subtitle="We will email a password reset link to your registered account."
      >
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={forgotEmail}
            onChange={(e) => setForgotEmail(e.target.value)}
            placeholder="Enter registered email"
            className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm text-foreground"
          />
          <MobileButton type="submit" size="lg" loading={sendingReset} className="w-full">
            Send Reset Link
          </MobileButton>
        </form>
      </BottomSheet>

      {/* Backend Server Settings Sheet (for LAN Wi-Fi or Cloud Express 5) */}
      <BottomSheet
        open={serverOpen}
        onClose={() => setServerOpen(false)}
        title="Backend Server Connection"
        subtitle="Point this mobile app to your live EduScholar Express 5 backend."
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Server Origin URL
            </label>
            <input
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder="http://192.168.100.117:5000"
              className="w-full h-12 px-3.5 rounded-2xl border border-border bg-background text-xs font-mono text-foreground"
            />
            <p className="text-[11px] text-muted leading-relaxed">
              Use <code className="font-mono">http://10.0.2.2:5000</code> on Android Emulator, your PC Wi-Fi IP on a physical phone, or your HTTPS backend URL.
            </p>
          </div>

          {healthStatus === 'ok' && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Server online and reachable
            </div>
          )}
          {healthStatus === 'fail' && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" /> Could not reach `/api/health`
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <MobileButton
              type="button"
              variant="outline"
              loading={testingHealth}
              onClick={handleTestServer}
            >
              Test Server
            </MobileButton>
            <MobileButton
              type="button"
              variant="primary"
              onClick={() => {
                saveServerOrigin(serverInput);
                toast.success('Server URL saved.');
                setServerOpen(false);
              }}
            >
              Save URL
            </MobileButton>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
