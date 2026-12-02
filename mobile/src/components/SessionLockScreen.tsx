import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Lock, Fingerprint, ScanFace, ShieldCheck, LogOut, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { setupMpin } from '../api/endpoints';
import { MpinPinPad } from './QuickUnlockSplitCard';
import { GovServeRibbonAccent, ShakeOnError } from './MotionPrimitives';
import { EASE_SMOOTH } from '../utils/motion';
import {
  getQuickProfile,
  saveQuickProfile,
  maskEmailHint,
  type QuickUnlockProfile,
} from '../utils/quickUnlock';
import {
  checkBiometricCapability,
  verifyNativeBiometricUnlock,
  BiometricAuthCancelledError,
  type BiometricCapability,
} from '../utils/biometricDeviceAuth';
import {
  checkPasskeyCapability,
  getValidPasskeyHintForAccount,
  signInWithPasskey,
  PasskeyCancelledError,
  type PasskeyCapability,
} from '../utils/passkeyAuth';
import { getSavedSessionTimeoutMs, formatTimeoutLabel } from '../utils/sessionTimeout';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { tapHaptic, hapticSuccess, hapticError } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { getInitials } from '../utils/sixStage';

const WEAK_MPINS = new Set([
  '0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999',
  '1234', '4321', '0123', '2580',
]);

/**
 * Full-screen GCash-style Lock Screen displayed on inactivity timeout or manual lock.
 *
 * Security & UX guarantees:
 * - Keeps the student's account signed in on this device (no re-typing email/password/OTP).
 * - Unmounts protected screens while locked so private scholar records are hidden.
 * - Unlocks via server-verified 4-digit MPIN (`POST /api/auth/mpin/login`), native Android
 *   Fingerprint/Face (`NativeBiometric.verifyIdentity`), or WebAuthn Passkey.
 * - If the student hasn't created a 4-digit MPIN yet, lets them set one in 2 quick steps
 *   right on the lock screen (`POST /api/auth/mpin/setup`) and immediately resumes their session.
 */
export const SessionLockScreen: React.FC = () => {
  const {
    user,
    lockReason,
    unlockWithMpin,
    unlockLockedSession,
    completeSession,
    refreshUser,
    forgetDeviceProfile,
  } = useAuth();
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);

  const [quickProfile, setQuickProfile] = useState<QuickUnlockProfile | null>(() =>
    getQuickProfile()
  );
  const hasMpin = Boolean(quickProfile?.mpinEnabled && quickProfile?.deviceToken);

  // Unlock mode (existing MPIN)
  const [mpin, setMpin] = useState('');
  // First-time MPIN creation mode (when student hasn't configured MPIN yet)
  const [setupStep, setSetupStep] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const [busy, setBusy] = useState(false);
  const submittingRef = useRef(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [error, setError] = useState('');
  const [shakeTrigger, setShakeTrigger] = useState(0);

  const [bioCap, setBioCap] = useState<BiometricCapability | null>(null);
  const [passkeyCap, setPasskeyCap] = useState<PasskeyCapability | null>(null);

  useEffect(() => {
    let active = true;
    checkBiometricCapability()
      .then((cap) => {
        if (active) setBioCap(cap);
      })
      .catch(() => {});
    checkPasskeyCapability()
      .then((cap) => {
        if (active) setPasskeyCap(cap);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const studentName = user?.name || quickProfile?.name || 'Scholar';
  const firstName = studentName.split(' ')[0];
  const studentEmail = user?.email || quickProfile?.email || '';
  const hasPasskeyHint = Boolean(getValidPasskeyHintForAccount(studentEmail));
  const avatarUrl = user?.avatar || quickProfile?.avatar;
  const timeoutLabel = formatTimeoutLabel(getSavedSessionTimeoutMs());

  const showError = (msg: string) => {
    setError(msg);
    setShakeTrigger((n) => n + 1);
    hapticError();
    playSound('error', { fromUserGesture: true });
  };

  // Unlock with existing 4-digit MPIN (verifies bcrypt hash + device token on backend)
  const handleUnlockPinInput = async (val: string) => {
    setMpin(val);
    if (error) setError('');
    if (val.length !== 4) return;
    if (submittingRef.current) return;
    if (!quickProfile?.email || !quickProfile.deviceToken) {
      setQuickProfile(getQuickProfile());
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    try {
      const ok = await unlockWithMpin(quickProfile.email, val, quickProfile.deviceToken);
      if (ok) {
        playSound('submitSuccess', { fromUserGesture: true });
        setMpin('');
      }
    } catch (err: any) {
      setMpin('');
      if (err?.response?.data?.requiresReEnroll) {
        setQuickProfile(getQuickProfile());
        showError('MPIN pairing reset on server. Create a new 4-digit MPIN below to continue.');
      } else {
        showError(toFriendlyErrorMessage(err, 'Incorrect 4-digit MPIN. Please try again.'));
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  // First-time 4-digit MPIN creation right on the lock screen (step 1: choose PIN)
  const handleCreateFirstPin = (val: string) => {
    setFirstPin(val);
    if (error) setError('');
    if (val.length === 4) {
      if (WEAK_MPINS.has(val)) {
        setFirstPin('');
        showError('Choose a stronger 4-digit MPIN (avoid 1234 or repeating digits).');
        return;
      }
      setSetupStep('confirm');
      setConfirmPin('');
    }
  };

  // First-time 4-digit MPIN creation (step 2: confirm PIN & save on backend)
  const handleConfirmNewPin = async (val: string) => {
    setConfirmPin(val);
    if (error) setError('');
    if (val.length !== 4) return;
    if (submittingRef.current) return;

    if (val !== firstPin) {
      setConfirmPin('');
      showError('MPINs did not match. Please re-enter to confirm.');
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    try {
      const res = await setupMpin(val);
      if (res.data?.deviceToken && user) {
        const updated = saveQuickProfile(
          { ...user, mpinEnabled: true },
          { deviceToken: res.data.deviceToken, mpinEnabled: true }
        );
        setQuickProfile(updated);
      }
      hapticSuccess();
      playSound('submitSuccess', { fromUserGesture: true });
      toast.success('4-digit MPIN enabled! Session unlocked.');
      unlockLockedSession();
    } catch (err: any) {
      setFirstPin('');
      setConfirmPin('');
      setSetupStep('create');
      showError(toFriendlyErrorMessage(err, 'Could not save your 4-digit MPIN. Try again.'));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  // 1-Tap Biometrics Unlock (Native Android Hardware Fingerprint/Face OR Web FIDO2 Passkey)
  const canUseNativeBiometric = Boolean(bioCap?.isNative && bioCap?.hardwareBiometricAvailable);
  const canUseWebPasskey = Boolean(
    !bioCap?.isNative && passkeyCap?.supported && passkeyCap?.platformAuthenticator && hasPasskeyHint
  );
  const showBiometricOption = canUseNativeBiometric || canUseWebPasskey;

  const handleBiometricUnlock = async () => {
    tapHaptic();
    setError('');
    setBioBusy(true);
    try {
      if (canUseNativeBiometric) {
        await verifyNativeBiometricUnlock(firstName);
        await refreshUser();
        hapticSuccess();
        playSound('submitSuccess', { fromUserGesture: true });
        toast.success(`Welcome back, ${firstName}!`);
        unlockLockedSession();
      } else if (canUseWebPasskey) {
        const res = await signInWithPasskey(studentEmail || undefined);
        completeSession(res.token, res.user);
        hapticSuccess();
        playSound('submitSuccess', { fromUserGesture: true });
        toast.success(`Welcome back, ${res.user.name}!`);
      }
    } catch (err: any) {
      if (err instanceof BiometricAuthCancelledError || err instanceof PasskeyCancelledError) {
        setError('');
      } else {
        showError(toFriendlyErrorMessage(err, 'Biometric unlock could not be verified. Use your 4-digit MPIN.'));
      }
    } finally {
      setBioBusy(false);
    }
  };

  const handleSwitchAccount = () => {
    tapHaptic();
    playSound('buttonPress', { fromUserGesture: true });
    forgetDeviceProfile();
  };

  return (
    <div
      data-testid="session-lock-screen"
      className="mobile-shell-frame min-h-[100dvh] flex flex-col bg-[#EEF4FF] dark:bg-[#050C1D] text-foreground overflow-x-hidden"
    >
      {/* Compact Theme-Matched GovServe Header */}
      <header className="relative overflow-hidden bg-gradient-to-b from-[#EEF4FD] via-[#E5EFFD] to-[#DCE9FC] dark:from-[#060D1C] dark:via-[#0B1C3D] dark:to-[#112B66] text-[#0B1B38] dark:text-white px-5 safe-pt-4 pb-10 shrink-0 border-b border-blue-200/70 dark:border-blue-400/20">
        <div className="relative z-10 flex items-center justify-between gap-2 mb-4">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/80 dark:bg-white/12 border border-blue-200/80 dark:border-white/20 text-[11px] font-bold text-[#1D4ED8] dark:text-sky-200 shadow-xs">
            <Lock className="h-3.5 w-3.5 text-[#1D4ED8] dark:text-sky-300" />
            <span>
              {lockReason === 'timeout'
                ? `Auto-Locked • ${timeoutLabel} idle`
                : 'Session Locked'}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#334E7B] dark:text-blue-100/90">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
            <span>GovServe Secured</span>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-3.5">
          <div className="h-14 w-14 rounded-full bg-gradient-to-br from-[#1D4ED8] to-[#2563EB] dark:bg-white/15 border-2 border-white dark:border-white/35 text-white font-heading font-extrabold text-base flex items-center justify-center shrink-0 overflow-hidden shadow-md">
            {avatarUrl ? (
              <img src={avatarUrl} alt={studentName} className="h-full w-full object-cover" />
            ) : (
              getInitials(studentName)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-[#1D4ED8] dark:text-sky-200/90">
              Account Stays Signed In
            </p>
            <h1 className="font-heading font-extrabold text-[20px] leading-tight text-[#0B1B38] dark:text-white truncate">
              Hi, {firstName}
            </h1>
            {studentEmail && (
              <p className="text-[12px] text-[#475569] dark:text-blue-100/80 truncate mt-0.5">
                {maskEmailHint(studentEmail)}
              </p>
            )}
          </div>
        </div>

        <GovServeRibbonAccent className="absolute bottom-0 left-0 right-0 h-8 opacity-45 dark:opacity-85" />
      </header>

      {/* Main Frosted Glass PIN / Biometrics Unlock Card */}
      <main className="relative z-10 flex-1 flex flex-col justify-between px-4 -mt-5 safe-pb-8 gap-4">
        <motion.section
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: prefersReduced ? 0.1 : 0.24, ease: EASE_SMOOTH }}
          aria-label="Unlock EduScholar Session"
          className="rounded-[28px] overflow-hidden glass-hero-card border border-blue-200/75 dark:border-blue-400/25 shadow-[0_20px_50px_-16px_rgba(7,20,48,0.28)]"
        >
          <div className="h-[3px] w-full bg-gradient-to-r from-[#1D4ED8] via-[#60A5FA] to-[#1D4ED8]" />

          <div className="p-5 space-y-4">
            <div className="text-center space-y-1">
              <h2 className="font-heading font-extrabold text-[17px] text-foreground">
                {hasMpin
                  ? 'Enter your 4-digit MPIN'
                  : setupStep === 'create'
                  ? 'Create Your 4-Digit MPIN'
                  : 'Confirm Your 4-Digit MPIN'}
              </h2>
              <p className="text-[12px] text-muted leading-snug">
                {hasMpin
                  ? 'Unlock right where you left off — no password or OTP needed.'
                  : setupStep === 'create'
                  ? 'Set a quick 4-digit PIN once so timeouts only ask for your PIN (like GCash).'
                  : 'Re-enter your 4-digit MPIN to finish and unlock your session.'}
              </p>
            </div>

            {error && (
              <ShakeOnError triggerKey={shakeTrigger}>
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300 font-semibold text-center leading-snug"
                >
                  {error}
                </div>
              </ShakeOnError>
            )}

            {/* 4-Digit GCash-Style MPIN Pad */}
            {hasMpin ? (
              <MpinPinPad
                value={mpin}
                onChange={(val) => void handleUnlockPinInput(val)}
                disabled={busy || bioBusy}
                loading={busy}
                loadingLabel="Verifying MPIN..."
                enableKeyboard
              />
            ) : (
              <div className="space-y-2.5">
                <MpinPinPad
                  value={setupStep === 'create' ? firstPin : confirmPin}
                  onChange={(val) =>
                    setupStep === 'create'
                      ? handleCreateFirstPin(val)
                      : void handleConfirmNewPin(val)
                  }
                  disabled={busy || bioBusy}
                  loading={busy}
                  loadingLabel="Saving 4-digit MPIN..."
                  enableKeyboard
                />
                {setupStep === 'confirm' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      tapHaptic();
                      setSetupStep('create');
                      setFirstPin('');
                      setConfirmPin('');
                      setError('');
                    }}
                    className="w-full py-1 text-center text-xs font-bold text-[#1D4ED8] dark:text-sky-300 inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Start over
                  </button>
                )}
              </div>
            )}

            {/* 1-Tap Biometrics Unlock Option */}
            {showBiometricOption && (
              <div className="pt-2 border-t border-border/70">
                <button
                  type="button"
                  disabled={busy || bioBusy}
                  onClick={() => void handleBiometricUnlock()}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-blue-500/10 hover:bg-blue-500/18 border border-blue-400/35 text-[#1D4ED8] dark:text-sky-200 font-heading font-bold text-xs inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {passkeyCap?.platform === 'ios' ? (
                    <ScanFace className="h-4.5 w-4.5" />
                  ) : (
                    <Fingerprint className="h-4.5 w-4.5" />
                  )}
                  <span>
                    {bioBusy
                      ? 'Verifying...'
                      : `Unlock with ${bioCap?.isNative ? bioCap.label : passkeyCap?.shortLabel || 'Biometrics'}`}
                  </span>
                </button>
              </div>
            )}
          </div>
        </motion.section>

        {/* Explicit Account Switch / Sign Out (ONLY place that logs out) */}
        <div className="text-center">
          <button
            type="button"
            disabled={busy || bioBusy}
            onClick={handleSwitchAccount}
            className="text-xs font-bold text-muted hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center gap-1.5 py-2 px-3 rounded-xl cursor-pointer transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Not {firstName}? Log Out / Switch Account</span>
          </button>
        </div>
      </main>
    </div>
  );
};
