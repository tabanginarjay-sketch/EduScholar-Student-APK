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
  <div className="relative flex-1 w-full h-full hero-navy-mesh text-white flex flex-col items-center justify-between px-6 pt-[calc(var(--app-safe-top)+24px)] pb-[calc(var(--app-safe-bottom)+60px)] overflow-hidden select-none">
    {/* Living GPU-Composited Sapphire, Cerulean & QC Gold Aurora Orbs */}
    <div
      aria-hidden="true"
      className="hero-orb-sky pointer-events-none absolute -top-16 -right-14 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.42)_0%,rgba(37,99,235,0.16)_52%,transparent_74%)] blur-[3px]"
    />
    <div
      aria-hidden="true"
      className="hero-orb-gold pointer-events-none absolute -bottom-16 -left-14 h-56 w-56 rounded-full bg-[radial-gradient(circle,rgba(251,191,36,0.3)_0%,rgba(245,158,11,0.1)_48%,transparent_72%)] blur-[3px]"
    />
    <div
      aria-hidden="true"
      className="hero-orb-cerulean pointer-events-none absolute top-1/3 left-1/4 h-44 w-64 rounded-full bg-[radial-gradient(ellipse,rgba(96,165,250,0.22)_0%,rgba(29,78,216,0.08)_55%,transparent_76%)] blur-[5px]"
    />
    <div
      aria-hidden="true"
      className="hero-prism-sheen pointer-events-none absolute inset-y-0 -left-1/3 w-2/5 bg-gradient-to-r from-transparent via-sky-200/14 to-transparent"
    />

    {/* Top subtle institutional badge */}
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.36, delay: 0.08, ease: EASE_SMOOTH }}
      className="relative z-10 pt-2"
    >
      <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/12 border border-white/20 text-[10.5px] font-extrabold tracking-wide text-sky-100 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.45)] backdrop-blur-md">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
        <span>GovServe · Quezon City</span>
      </span>
    </motion.div>

    {/* Centerpiece: Luminous Glass Crest Medallion + Orbital Ring + Wordmark */}
    <div className="relative z-10 flex flex-col items-center text-center my-auto">
      <div className="relative flex items-center justify-center w-32 h-32">
        {/* Soft ambient breathing halo */}
        <div
          aria-hidden="true"
          className="splash-aura-breathe absolute inset-1 rounded-full bg-[radial-gradient(circle,rgba(56,189,248,0.38)_0%,rgba(251,191,36,0.16)_52%,transparent_76%)] pointer-events-none"
        />

        {/* Delicate single expanding launch ripple */}
        {!prefersReduced && (
          <motion.span
            aria-hidden="true"
            initial={{ scale: 0.72, opacity: 0.55 }}
            animate={{ scale: 1.52, opacity: 0 }}
            transition={{ duration: 0.92, delay: 0.06, ease: EASE_SMOOTH }}
            className="pointer-events-none absolute inset-3 rounded-full border border-sky-300/50"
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
            className="text-sky-300/25"
          />
          <motion.circle
            cx="60"
            cy="60"
            r="52"
            stroke="url(#eduscholarSplashRing)"
            strokeWidth="2.8"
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
              <stop offset="0" stopColor="#38BDF8" />
              <stop offset="0.52" stopColor="#FBBF24" />
              <stop offset="1" stopColor="#60A5FA" />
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
          className="relative w-[92px] h-[92px] rounded-full p-2 bg-white/95 ring-2 ring-amber-300/70 shadow-[0_22px_46px_-10px_rgba(0,0,0,0.65),0_0_30px_-6px_rgba(56,189,248,0.45)] flex items-center justify-center"
        >
          <img
            src="/logo-system.webp"
            alt="EduScholar GovServe Official Seal"
            className="w-[74px] h-[74px] rounded-full bg-white object-contain p-0.5"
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
        <h1 className="font-heading font-extrabold text-[28px] leading-none tracking-tight text-white">
          Edu<span className="gold-text-shimmer">Scholar</span>
        </h1>
        <p className="text-[12px] font-semibold text-blue-100/85 mt-2 tracking-tight">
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
          className="relative w-32 h-[4px] rounded-full overflow-hidden bg-white/15 ring-1 ring-white/20"
        >
          <span
            aria-hidden="true"
            className="splash-progress-beam absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-[#38BDF8] via-[#FBBF24] to-[#60A5FA]"
          />
        </div>
        {statusLabel && (
          <p className="text-[10.5px] font-semibold text-sky-200/85">
            {statusLabel}
          </p>
        )}
      </motion.div>
    </div>

    {/* Official Institutional Trust Footer (cleanly anchored above the bottom wave) */}
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.38, delay: 0.26, ease: EASE_SMOOTH }}
      className="relative z-10 flex flex-col items-center gap-1 pb-2"
    >
      <div className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-200/95">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
        <span>QCYDO · Official Student App</span>
      </div>
      <p className="text-[10px] font-medium text-blue-100/75">
        Quezon City Youth Development Office
      </p>
    </motion.div>

    {/* Signature Living GovServe 3-Layer Flowing Wave Ribbon pinned flush at bottom edge */}
    <GovServeRibbonAccent className="absolute inset-x-0 bottom-0 h-14 opacity-95" />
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
      className="mobile-shell-frame relative h-[100dvh] lg:h-full w-full flex flex-col overflow-hidden launch-splash-surface"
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
          className="fixed inset-0 z-[150] w-full h-full flex flex-col overflow-hidden launch-splash-surface will-change-transform"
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
