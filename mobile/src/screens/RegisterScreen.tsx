import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserRound, Mail, Lock, Eye, EyeOff, ArrowLeft, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { MobileButton } from '../components/MobilePrimitives';

export const RegisterScreen: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setError('Please complete all required fields.');
      return;
    }
    if (password.length < 12) {
      setError('Password must be at least 12 characters with upper, lower, number, and symbol.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!consent) {
      setError('Please accept the Data Privacy Policy (RA 10173).');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await register(name, email, password);
      if (res.success) {
        toast.success('Account created! Check your email to verify, then sign in.');
        navigate('/login', { replace: true });
      } else {
        setError(res.message || 'Unable to register account.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Registration failed. Try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mobile-shell-frame min-h-[100dvh] bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-30 bg-navy text-white safe-top">
        <div className="h-14 px-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/login')}
            aria-label="Back to sign in"
            className="h-10 w-10 rounded-xl inline-flex items-center justify-center active:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="font-heading font-bold text-base leading-tight">
              Create Student Account
            </h1>
            <p className="text-[11px] text-blue-200/80">EduScholar • QC GovServe</p>
          </div>
        </div>
      </header>

      <div className="flex-1 p-5 space-y-5">
        <div className="rounded-3xl bg-surface border border-border p-5 space-y-4 shadow-xs">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">Full Legal Name</label>
              <div className="relative">
                <UserRound className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Juan Dela Cruz"
                  className="w-full h-12 pl-10 pr-4 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">Email Address</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@email.com"
                  className="w-full h-12 pl-10 pr-4 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Password (min 12 chars)
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPwd ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Upper, lower, number & symbol"
                  className="w-full h-12 pl-10 pr-11 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center text-muted cursor-pointer"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="w-full h-12 px-4 rounded-2xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-muted leading-relaxed cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded text-primary shrink-0"
              />
              <span>
                I consent to data processing for Quezon City scholarship verification under the Data Privacy Act (RA 10173).
              </span>
            </label>

            <MobileButton type="submit" size="lg" loading={loading} className="w-full">
              Register Account
            </MobileButton>
          </form>
        </div>

        <p className="text-center text-xs text-muted">
          Already have an account?{' '}
          <Link to="/login" className="font-bold text-primary">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
};
