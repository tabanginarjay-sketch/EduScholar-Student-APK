import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  UserRound,
  ArrowLeft,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AuthBrandPanel } from '../../components/shared/AuthBrandPanel';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { PasswordStrengthIndicator } from '../../components/common/PasswordStrengthIndicator';
import { validateStandardPassword } from '../../utils/passwordValidation';

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get('redirect');
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const update = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.password || form.password !== form.confirm) {
      setError(
        form.password !== form.confirm
          ? 'Passwords do not match.'
          : 'Please complete all required fields.'
      );
      return;
    }

    const validation = validateStandardPassword(form.password, {
      name: form.name,
      email: form.email,
    });
    if (!validation.isValid) {
      setError(
        'Please fulfill all standard password security requirements (min 12 characters, uppercase, lowercase, number, symbol).'
      );
      toast.error('Password does not meet standard security requirements.');
      return;
    }

    setError('');
    setIsLoading(true);
    try {
      const res = await register(form.name, form.email, form.password, 'student');
      if (res.success) {
        toast.success('Registration successful! Please check your email.');
        const verifyUrl = `/verify-email?email=${encodeURIComponent(form.email)}${
          redirectParam ? `&redirect=${encodeURIComponent(redirectParam)}` : ''
        }`;
        navigate(verifyUrl, { replace: true });
      } else {
        setError(res.message || 'Unable to create your account.');
      }
    } catch (err: any) {
      const serverMsg = err?.response?.data?.message || err?.message;
      setError(serverMsg || 'Unable to create your account. Email may already be in use.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-background text-foreground font-sans relative transition-colors duration-200">
      <AuthBrandPanel />

      <div className="flex w-full flex-col items-center justify-center p-4 sm:p-6 md:w-1/2 lg:w-[54%] md:p-10">
        {/* Top Nav + Theme Toggle */}
        <div className="w-full max-w-md mb-4 flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-card text-foreground hover:text-primary text-xs font-semibold border border-border transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-border bg-card text-foreground hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-600" />
            )}
          </button>
        </div>

        {/* Mobile Official Brand Strip */}
        <div className="md:hidden w-full max-w-md mb-4 flex items-center gap-3 px-4 py-3 rounded-2xl bg-[#0D1F3F] text-white">
          <img src="/logo-system.webp" alt="EduScholar Logo" className="h-8 w-8 object-contain" />
          <div className="min-w-0">
            <p className="font-heading font-bold text-sm leading-tight">EduScholar Student Portal</p>
            <p className="text-[11px] text-blue-200/80">Quezon City GovServe • QCYDO</p>
          </div>
        </div>

        {/* Registration Card */}
        <div className="w-full max-w-md rounded-3xl bg-card p-6 sm:p-8 shadow-soft border border-border space-y-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-primary text-[11px] font-semibold">
              <Sparkles className="h-3 w-3" />
              <span>Student Registration</span>
            </div>
            <h1 className="font-heading text-2xl font-bold text-foreground">Create Account</h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Register your student applicant portal account. A verification link will be sent to your email to activate your account.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-xs font-medium text-rose-700 dark:text-rose-200 space-y-1.5 leading-relaxed">
              <p>{error}</p>
              {(error.includes('already') ||
                error.includes('exists') ||
                error.includes('sign in')) && (
                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <Link
                    to={`/login?email=${encodeURIComponent(form.email)}`}
                    className="font-bold underline text-primary"
                  >
                    Go to Sign In →
                  </Link>
                  {(error.includes('awaiting') ||
                    error.includes('authorization') ||
                    error.includes('verification')) && (
                    <Link
                      to={`/verify-email?email=${encodeURIComponent(form.email)}`}
                      className="font-bold underline text-primary"
                    >
                      Verify Email →
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}

          <form onSubmit={submit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="name"
                className="block text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
              >
                Full Name
              </label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
                placeholder="e.g. Juan Dela Cruz"
                leftIcon={<UserRound className="h-4 w-4 text-muted-foreground" />}
                className="bg-slate-50 dark:bg-slate-800/80 border-border text-foreground rounded-xl h-11"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="email"
                className="block text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
              >
                Email Address
              </label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => update('email', e.target.value)}
                placeholder="student@university.edu"
                leftIcon={<Mail className="h-4 w-4 text-muted-foreground" />}
                className="bg-slate-50 dark:bg-slate-800/80 border-border text-foreground rounded-xl h-11"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="password"
                className="block text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
              >
                Password
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={show ? 'text' : 'password'}
                  value={form.password}
                  onChange={(e) => update('password', e.target.value)}
                  placeholder="••••••••••••"
                  leftIcon={<Lock className="h-4 w-4 text-muted-foreground" />}
                  className="bg-slate-50 dark:bg-slate-800/80 border-border text-foreground rounded-xl h-11 pr-11"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow(!show)}
                  aria-label={show ? 'Hide Password' : 'Show Password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <PasswordStrengthIndicator
                password={form.password}
                userContext={{ name: form.name, email: form.email }}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm"
                className="block text-[11px] font-semibold tracking-wider uppercase text-muted-foreground"
              >
                Confirm Password
              </label>
              <Input
                id="confirm"
                type="password"
                value={form.confirm}
                onChange={(e) => update('confirm', e.target.value)}
                placeholder="••••••••••••"
                className="bg-slate-50 dark:bg-slate-800/80 border-border text-foreground rounded-xl h-11"
                required
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-muted-foreground cursor-pointer select-none py-1">
              <input
                type="checkbox"
                required
                className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary/25 shrink-0"
              />
              <span className="leading-relaxed">
                I agree to the{' '}
                <Link to="/terms" target="_blank" className="text-primary hover:underline font-semibold">
                  Terms of Service
                </Link>{' '}
                and consent to data processing under the{' '}
                <Link to="/privacy" target="_blank" className="text-primary hover:underline font-semibold">
                  Data Privacy Policy (RA 10173)
                </Link>
                .
              </span>
            </label>

            <div className="pt-1">
              <Button type="submit" variant="primary" size="lg" isLoading={isLoading} className="w-full">
                Create Student Account
              </Button>
            </div>
          </form>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-5">
          Already have an account?{' '}
          <Link
            to={redirectParam ? `/login?redirect=${encodeURIComponent(redirectParam)}` : '/login'}
            className="font-bold text-primary hover:underline"
          >
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
