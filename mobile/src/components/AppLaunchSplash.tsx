import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { SplashScreen } from '@capacitor/splash-screen';
import { useTheme } from '../context/ThemeContext';
import { isNativeAndroid } from '../utils/serverConfig';
import { EASE_SMOOTH } from '../utils/motion';
import { GovServeRibbonAccent } from './MotionPrimitives';

export const LAUNCH_SPLASH_SEEN_KEY = 'eduscholar_launch_splash_v1';
export const LAUNCH_SPLASH_MIN_MS = 1050;

export function hasSeenLaunchSplash(): boolean {
  try {
    return sessionStorage.getItem(LAUNCH_SPLASH_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markLaunchSplashSeen(): void {
  try {
    sessionStorage.setItem(LAUNCH_SPLASH_SEEN_KEY, '1');
  } catch {
    // ignore storage errors in restricted contexts
  }
}

interface LaunchSplashArtworkProps {
  prefersReduced: boolean;
  statusLabel?: string;
}

/**
 * Pure visual surface of the EduScholar × GovServe launch screen.
 * Theme-adaptive (blends with Light #EEF4FD & Dark #060D1C system bars),
 * GPU-composited at 60fps, and free of generic spinning icons.
 */
const LaunchSplashArtwork: React.FC<LaunchSplashArtworkProps> = ({
  prefersReduced,
  statusLabel,
}) => (
  <div className="relative w-full h-full flex flex-col items-center justify-between px-6 safe-pt-4 safe-pb-8 overflow-hidden select-none">
    {/* Top subtle institutional badge spacer */}
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.36, delay: 0.08, ease: EASE_SMOOTH }}
      className="pt-4"
    >
      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/70 dark:bg-white/6 border border-blue-200/70 dark:border-blue-400/20 text-[10.5px] font-bold tracking-wide text-[#1D4ED8] dark:text-sky-300 shadow-[0_6px_18px_-8px_rgba(29,78,216,0.28)] backdrop-blur-md">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.85)]" />
        <span>GovServe · Quezon City</span>
      </span>
    </motion.div>

    {/* Centerpiece: Luminous Glass Crest Medallion + Orbital Ring + Wordmark */}
    <div className="relative flex flex-col items-center text-center my-auto">
      <div className="relative flex items-center justify-center w-32 h-32">
        {/* Soft ambient breathing halo */}
        <div
          aria-hidden="true"
          className="splash-aura-breathe absolute inset-1 rounded-full bg-[radial-gradient(circle,rgba(37,99,235,0.24)_0%,rgba(96,165,250,0.12)_48%,transparent_74%)] dark:bg-[radial-gradient(circle,rgba(59,130,246,0.36)_0%,rgba(56,189,248,0.14)_50%,transparent_76%)] pointer-events-none"
        />

        {/* Delicate single expanding launch ripple */}
        {!prefersReduced && (
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.72, opacity: 0.55 }}
            animate={{ scale: 1.52, opacity: 0 }}
            transition={{ duration: 0.92, delay: 0.06, ease: EASE_SMOOTH }}
            className="pointer-events-none absolute inset-3 rounded-full border border-blue-500/45 dark:border-sky-400/45"
          />
        )}

        {/* Precision SVG Orbital Progress Arc */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
        >
          <circle
            cx="60"
            cy="60"
            r="52"
            stroke="currentColor"
            strokeWidth="1.5"
            className="text-blue-300/45 dark:text-blue-400/20"
          />
          <motion.circle
            cx="60"
            cy="60"
            r="52"
            stroke="url(#eduscholarSplashRing)"
            strokeWidth="2.6"
            strokeLinecap="round"
            initial={prefersReduced ? { pathLength: 1, opacity: 0.9 } : { pathLength: 0.08, opacity: 0.35 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={
              prefersReduced
                ? { duration: 0 }
                : { duration: 0.88, delay: 0.05, ease: EASE_SMOOTH }
            }
          />
          <defs>
            <linearGradient id="eduscholarSplashRing" x1="8" y1="12" x2="112" y2="108" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#2563EB" />
              <stop offset="0.55" stopColor="#38BDF8" />
              <stop offset="1" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
        </svg>

        {/* Circular Liquid Glass Medallion holding Official QC Seal */}
        <motion.div
          initial={prefersReduced ? false : { scale: 0.76, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { type: 'spring', stiffness: 320, damping: 24, mass: 0.85 }
          }
          className="relative w-[92px] h-[92px] rounded-full p-2 bg-gradient-to-b from-white/95 to-blue-50/85 dark:from-[#162C58]/90 dark:to-[#0C1A36]/95 border border-white/90 dark:border-blue-300/25 shadow-[0_20px_42px_-12px_rgba(29,78,216,0.38),0_4px_14px_-4px_rgba(11,27,56,0.14),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[0_22px_46px_-12px_rgba(0,0,0,0.75),0_0_28px_-8px_rgba(59,130,246,0.45),inset_0_1px_0_rgba(191,219,254,0.28)] flex items-center justify-center"
        >
          <img
            src="/logo-system.webp"
            alt="EduScholar GovServe Official Seal"
            className="w-[74px] h-[74px] rounded-full bg-white object-contain p-0.5 shadow-xs"
          />
        </motion.div>
      </div>

      {/* Brand Wordmark Stagger */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.42, delay: 0.14, ease: EASE_SMOOTH }}
        className="mt-5"
      >
        <h1 className="font-heading font-extrabold text-[27px] leading-none tracking-tight text-[#0A162E] dark:text-white">
          Edu<span className="text-[#1D4ED8] dark:text-sky-400">Scholar</span>
        </h1>
        <p className="text-[12px] font-semibold text-[#526583] dark:text-blue-200/80 mt-2 tracking-tight">
          Quezon City Student Scholarship Portal
        </p>
      </motion.div>

      {/* Sleek Liquid Progress Track (replaces generic spinner) */}
      <motion.div
        initial={prefersReduced ? false : { opacity: 0, scaleX: 0.7 }}
        animate={{ opacity: 1, scaleX: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.34, delay: 0.24, ease: EASE_SMOOTH }}
        className="mt-6 flex flex-col items-center gap-2"
      >
        <div
          role="progressbar"
          aria-label="Launching EduScholar"
          className="relative w-28 h-[3.5px] rounded-full overflow-hidden bg-blue-200/80 dark:bg-blue-950/90 ring-1 ring-blue-300/40 dark:ring-blue-400/15"
        >
          <span
            aria-hidden="true"
            className="splash-progress-beam absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-[#1D4ED8] via-[#38BDF8] to-[#F59E0B]"
          />
        </div>
        {statusLabel && (
          <p className="text-[10.5px] font-semibold text-[#526583] dark:text-blue-200/70">
            {statusLabel}
          </p>
        )}
      </motion.div>
    </div>

    {/* Official Institutional Trust Footer */}
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.38, delay: 0.26, ease: EASE_SMOOTH }}
      className="relative z-10 flex flex-col items-center gap-1 pb-2"
    >
      <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#1D4ED8]/85 dark:text-sky-300/85">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        <span>QCYDO · Official Student App</span>
      </div>
      <p className="text-[10px] font-medium text-[#526583]/85 dark:text-slate-400">
        Quezon City Youth Development Office
      </p>
    </motion.div>

    {/* Signature Living GovServe 3-Layer Flowing Wave Ribbon along bottom edge */}
    <GovServeRibbonAccent className="absolute inset-x-0 bottom-0 h-12 opacity-80 dark:opacity-90" />
  </div>
);

/**
 * Full-screen route boot surface used only when AuthContext is still resolving
 * on a direct protected/public route navigation after cold launch.
 */
export const AppBootSurface: React.FC<{ statusLabel?: string }> = ({ statusLabel }) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);

  return (
    <div
      data-testid="app-boot-surface"
      className="mobile-shell-frame min-h-[100dvh] launch-splash-surface"
    >
      <LaunchSplashArtwork prefersReduced={prefersReduced} statusLabel={statusLabel} />
    </div>
  );
};

interface AppLaunchSplashProps {
  /** Keeps splash visible until initial auth hydration completes. */
  isAuthLoading: boolean;
  /** Minimum display duration for the flagship cold-launch choreography (ms). */
  minDurationMs?: number;
  /** Fired the moment the splash begins dissolving so the app stage can zoom-settle in sync. */
  onRevealStart?: () => void;
  /** Fired once the exit animation finishes and the splash unmounts. */
  onDismissed?: () => void;
}

/**
 * Flagship cold-launch splash screen for EduScholar Mobile.
 *
 * - Plays once per app session (`sessionStorage` flag) with a crisp 60fps crest reveal.
 * - Matches Light (#EEF4FD) and Dark (#060D1C) system themes seamlessly.
 * - Hands off directly from Android's Capacitor native SplashScreen with zero flash.
 * - Dissolves with a gentle upward depth-scale reveal (`scale: 1.055, opacity: 0`) while
 *   immediately releasing pointer events so taps are never blocked.
 */
export const AppLaunchSplash: React.FC<AppLaunchSplashProps> = ({
  isAuthLoading,
  minDurationMs = LAUNCH_SPLASH_MIN_MS,
  onRevealStart,
  onDismissed,
}) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);

  const [shouldShow, setShouldShow] = useState<boolean>(() => !hasSeenLaunchSplash());
  const [minBeatDone, setMinBeatDone] = useState<boolean>(() => prefersReduced || hasSeenLaunchSplash());
  const [showSyncHint, setShowSyncHint] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(() =>
    typeof document !== 'undefined' ? document.getElementById('mobile-viewport-root') : null
  );

  // Resolve #mobile-viewport-root synchronously before first paint so the splash always mounts
  // inside the phone screen on desktop mockups and full-screen on actual mobile devices.
  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;
    const target = document.getElementById('mobile-viewport-root') || document.body;
    setPortalTarget(target);
  }, []);

  // Seamlessly hand off from Capacitor's native Android SplashScreen on first painted frame
  useEffect(() => {
    if (!isNativeAndroid()) return;
    let rafId = requestAnimationFrame(() => {
      SplashScreen.hide({ fadeOutDuration: 220 }).catch(() => {});
    });
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Honor minimum choreographed beat on cold launch (instant when reduced motion is active)
  useEffect(() => {
    if (!shouldShow) return;
    if (prefersReduced || minDurationMs <= 0) {
      setMinBeatDone(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setMinBeatDone(true);
    }, minDurationMs);
    return () => window.clearTimeout(timer);
  }, [shouldShow, prefersReduced, minDurationMs]);

  // Show a gentle status caption only if auth takes longer than the normal splash beat
  useEffect(() => {
    if (!shouldShow || !isAuthLoading || !minBeatDone) {
      setShowSyncHint(false);
      return;
    }
    const hintTimer = window.setTimeout(() => setShowSyncHint(true), 220);
    return () => window.clearTimeout(hintTimer);
  }, [shouldShow, isAuthLoading, minBeatDone]);

  // Dismiss once both the graceful beat AND initial auth check have finished
  useEffect(() => {
    if (!shouldShow) return;
    if (minBeatDone && !isAuthLoading) {
      markLaunchSplashSeen();
      onRevealStart?.();
      setShouldShow(false);
    }
  }, [shouldShow, minBeatDone, isAuthLoading, onRevealStart]);

  const splashOverlay = (
    <AnimatePresence onExitComplete={() => onDismissed?.()}>
      {shouldShow && (
        <motion.div
          key="eduscholar-launch-splash"
          data-testid="app-launch-splash"
          role="status"
          aria-live="polite"
          aria-label="Launching EduScholar"
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={
            prefersReduced
              ? { opacity: 0, transition: { duration: 0.08 } }
              : {
                  opacity: 0,
                  scale: 1.055,
                  pointerEvents: 'none' as const,
                  transition: { duration: 0.34, ease: EASE_SMOOTH },
                }
          }
          className="fixed inset-0 z-[150] launch-splash-surface will-change-transform"
        >
          <LaunchSplashArtwork
            prefersReduced={prefersReduced}
            statusLabel={showSyncHint ? 'Syncing your scholar session...' : undefined}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!portalTarget) return null;
  return createPortal(splashOverlay, portalTarget);
};
