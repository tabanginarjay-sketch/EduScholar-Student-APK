import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  Circle,
  ArrowRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { MobileButton, SubScreenHeader } from '../components/MobilePrimitives';

export const RegisterScreen: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const rules = [
    { label: '12+ characters', ok: password.length >= 12 },
    { label: 'Uppercase letter', ok: /[A-Z]/.test(password) },
    { label: 'Lowercase letter', ok: /[a-z]/.test(password) },
    { label: 'Number & symbol', ok: /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password) },
  ];
  const score = rules.filter((r) => r.ok).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError('Please complete your full name and email.');
      return;
    }
    if (score < 4) {
      setError('Please meet all password security requirements below.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await register(name, email, password);
      if (res.success) {
        setDone(true);
        toast.success('Account created! Check your email to verify.');
      }
    } catch (err: any) {
      setError(toFriendlyErrorMessage(err, 'Could not complete registration. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      data-testid="register-screen-root"
      className="mobile-shell-frame liquid-glass-canvas w-full h-[100dvh] lg:h-full min-h-0 overflow-x-clip overflow-y-auto no-scrollbar [container-type:size] text-foreground flex flex-col"
    >
      <SubScreenHeader
        title="Create Student Account"
        subtitle="Quezon City GovServe EduScholar"
        variant="navy"
        showWave
        onBack={() => navigate('/login')}
      />

      <div className="flex-1 flex flex-col justify-between px-4 py-[clamp(6px,1.2cqh,12px)] pb-[calc(var(--app-safe-bottom)+clamp(8px,1.4cqh,14px))] gap-[clamp(6px,1.1cqh,12px)] min-h-0">
        {done ? (
          <div className="glass-hero-card rounded-[26px] p-6 text-center space-y-4 my-auto">
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-heading font-extrabold text-lg text-foreground">
                Verify Your Email
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                We sent a verification link to{' '}
                <span className="font-bold text-foreground">{email}</span>. Once verified, return
                here to sign in with your student credentials.
              </p>
            </div>
            <MobileButton size="lg" className="w-full" onClick={() => navigate('/login')}>
              Back to Student Sign In
            </MobileButton>
          </div>
        ) : (
          <div className="rounded-[24px] overflow-hidden bg-gradient-to-br from-white via-[#FAFDFE] to-[#EAF3FF] dark:from-[#0F2248] dark:via-[#0B1834] dark:to-[#081228] border border-blue-200/90 dark:border-blue-400/25 shadow-[0_20px_42px_-14px_rgba(9,24,62,0.3)] my-auto">
            <div className="h-[3.5px] w-full prestige-trim-flow" />
            <div className="p-[clamp(10px,1.7cqh,16px)] space-y-[clamp(6px,1.1cqh,11px)]">
              <div className="flex items-center gap-2.5 pb-[clamp(5px,0.8cqh,8px)] border-b border-blue-200/45 dark:border-blue-400/15">
                <div className="flex items-center justify-center bg-surface-2 p-1 rounded-xl shrink-0">
                  <img
                    src="/logo-system.webp"
                    alt="GovServe"
                    className="h-[clamp(24px,3.5cqh,30px)] w-[clamp(24px,3.5cqh,30px)] object-contain rounded-full"
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-heading font-extrabold text-[clamp(12px,1.7cqh,13.5px)] text-foreground leading-tight truncate">
                    QCYDO Applicant Registration
                  </p>
                  <p className="text-[10px] text-muted leading-tight truncate">
                    One account for scholarships, vault &amp; Scholar ID
                  </p>
                </div>
              </div>

              {error && (
                <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-[11px] text-rose-700 dark:text-rose-300 font-semibold leading-snug">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-[clamp(6px,1.05cqh,10px)]">
                <div className="space-y-0.5">
                  <label className="text-[11px] font-bold text-foreground">Full Name</label>
                  <div className="relative">
                    <User className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Juan Dela Cruz"
                      className="w-full h-[clamp(36px,4.9cqh,44px)] pl-9 pr-3.5 rounded-xl border border-border bg-background text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-0.5">
                  <label className="text-[11px] font-bold text-foreground">Email Address</label>
                  <div className="relative">
                    <Mail className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@email.com"
                      className="w-full h-[clamp(36px,4.9cqh,44px)] pl-9 pr-3.5 rounded-xl border border-border bg-background text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                  </div>
                </div>

                <div className="space-y-0.5">
                  <label className="text-[11px] font-bold text-foreground">Strong Password</label>
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Create a secure password"
                      className="w-full h-[clamp(36px,4.9cqh,44px)] pl-9 pr-10 rounded-xl border border-border bg-background text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      onClick={() => setShowPass((v) => !v)}
                      className="h-8 w-8 absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center text-muted cursor-pointer"
                    >
                      {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  </div>

                  {/* Visual Strength Bar & Compact Live Checklist */}
                  <div className="pt-1 space-y-1">
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((lvl) => (
                        <div
                          key={lvl}
                          className={`h-1 rounded-full transition-colors ${score >= lvl
                            ? score === 4
                              ? 'bg-emerald-500'
                              : score >= 2
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            : 'bg-surface-2'
                            }`}
                        />
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                      {rules.map((r) => (
                        <div
                          key={r.label}
                          className={`flex items-center gap-1 text-[10px] font-medium leading-tight ${r.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted'
                            }`}
                        >
                          {r.ok ? (
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                          ) : (
                            <Circle className="h-3 w-3 shrink-0 opacity-50" />
                          )}
                          <span>{r.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <label className="text-[11px] font-bold text-foreground">Confirm Password</label>
                  <div className="relative">
                    <Lock className="h-3.5 w-3.5 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full h-[clamp(36px,4.9cqh,44px)] pl-9 pr-3.5 rounded-xl border border-border bg-background text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                    />
                  </div>
                </div>

                <MobileButton
                  type="submit"
                  size="sm"
                  loading={loading}
                  className="w-full !min-h-[clamp(38px,5.2cqh,44px)] !rounded-xl mt-0.5"
                >
                  <span>Create Student Account</span>
                  <ArrowRight className="h-4 w-4" />
                </MobileButton>
              </form>
            </div>
          </div>
        )}

        <p className="text-[11.5px] text-center text-muted shrink-0">
          Already registered?{' '}
          <Link to="/login" className="font-extrabold text-primary">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
