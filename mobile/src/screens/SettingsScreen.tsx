import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sun,
  Moon,
  Type,
  Server,
  Wifi,
  FileText,
  LogOut,
  CheckCircle2,
  XCircle,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTheme, type FontScale } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import {
  getSavedServerOrigin,
  saveServerOrigin,
  resolveApiBaseUrl,
  isNativeAndroid,
} from '../utils/serverConfig';
import { checkServerHealth } from '../api/endpoints';
import {
  SubScreenHeader,
  MobileCard,
  MobileButton,
  BottomSheet,
} from '../components/MobilePrimitives';

export const SettingsScreen: React.FC = () => {
  const navigate = useNavigate();
  const { theme, setTheme, fontScale, setFontScale } = useTheme();
  const { logout } = useAuth();

  const [serverInput, setServerInput] = useState(getSavedServerOrigin());
  const [testing, setTesting] = useState(false);
  const [healthResult, setHealthResult] = useState<'ok' | 'fail' | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  const handleSaveServer = () => {
    const saved = saveServerOrigin(serverInput);
    setServerInput(saved);
    setHealthResult(null);
    toast.success(
      saved ? `Server updated to ${saved}` : 'Reset to default EduScholar backend.'
    );
  };

  const handleTestHealth = async () => {
    setTesting(true);
    setHealthResult(null);
    try {
      const res = await checkServerHealth();
      if (res.data?.status === 'online' || res.data?.status === 'ok' || res.status === 200) {
        setHealthResult('ok');
        toast.success('Connected to EduScholar backend!');
      } else {
        setHealthResult('fail');
        toast.error('Unexpected backend response.');
      }
    } catch {
      setHealthResult('fail');
      toast.error('Cannot reach backend server. Check IP/port or Wi-Fi.');
    } finally {
      setTesting(false);
    }
  };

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
        subtitle="Appearance, server & account"
        variant="navy"
        onBack={() => navigate(-1)}
      />

      <div className="px-4 py-4 space-y-4">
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
            <div className="grid grid-cols-3 gap-2">
              {([
                { id: 'sm', label: 'Compact' },
                { id: 'md', label: 'Default' },
                { id: 'lg', label: 'Large' },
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
          </div>
        </MobileCard>

        {/* Backend API Server Configuration */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Server className="h-4 w-4 text-primary" />
            <h2 className="font-heading font-extrabold text-sm text-foreground">
              EduScholar Backend Server
            </h2>
          </div>

          <p className="text-xs text-muted leading-relaxed">
            Active API endpoint:{' '}
            <span className="font-mono font-bold text-foreground break-all">
              {resolveApiBaseUrl()}
            </span>
          </p>

          <input
            type="url"
            value={serverInput}
            onChange={(e) => setServerInput(e.target.value)}
            placeholder="http://192.168.x.x:5000 or https://api.eduscholar.qc.gov.ph"
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-background border border-border text-xs font-mono text-foreground focus:outline-none focus:border-primary"
          />

          <div className="grid grid-cols-2 gap-2">
            <MobileButton variant="primary" size="sm" onClick={handleSaveServer}>
              Save Server
            </MobileButton>
            <MobileButton
              variant="outline"
              size="sm"
              loading={testing}
              onClick={handleTestHealth}
            >
              <Wifi className="h-3.5 w-3.5" /> Test Health
            </MobileButton>
          </div>

          {healthResult === 'ok' && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Backend API is reachable and healthy.
            </div>
          )}
          {healthResult === 'fail' && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
              <XCircle className="h-4 w-4 shrink-0" /> Could not reach backend API.
            </div>
          )}
        </MobileCard>

        {/* Official Resources & App Identity */}
        <MobileCard className="p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1 bg-surface-2 p-1.5 rounded-xl shrink-0">
              <img src="/logo-system.webp" alt="GovServe" className="h-8 w-8 object-contain" />
              <img src="/qc_seal.webp" alt="Quezon City" className="h-8 w-8 object-contain" />
            </div>
            <div className="min-w-0">
              <p className="font-heading font-extrabold text-sm text-foreground">
                EduScholar Student Mobile
              </p>
              <p className="text-[11px] text-muted truncate">
                Quezon City Youth Development Office • GovServe
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-background border border-border/70 text-[11px] text-muted space-y-1">
            <div className="flex items-center justify-between">
              <span>Package ID</span>
              <span className="font-mono font-bold text-foreground">
                ph.gov.qc.eduscholar.student
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Runtime</span>
              <span className="font-bold text-foreground inline-flex items-center gap-1">
                <Smartphone className="h-3 w-3 text-primary" />
                {isNativeAndroid() ? 'Android Native (Capacitor)' : 'Mobile Preview'}
              </span>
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

        {/* Sign Out */}
        <MobileButton
          variant="danger"
          size="lg"
          className="w-full"
          onClick={() => setConfirmLogout(true)}
        >
          <LogOut className="h-4 w-4" /> Sign Out of EduScholar
        </MobileButton>
      </div>

      {/* Sign Out Confirmation */}
      <BottomSheet
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Sign out of EduScholar?"
        subtitle="You will need your email, password, and OTP verification code to sign back in."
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
    </div>
  );
};
