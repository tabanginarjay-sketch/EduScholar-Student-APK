import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { WifiOff, RefreshCw, Bell, AlertCircle } from 'lucide-react';
import {
  tapHaptic,
  hapticSelection,
  hapticSuccess,
  hapticError,
} from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import {
  SPRING_SNAPPY,
  SPRING_GENTLE,
  EASE_SMOOTH,
  DURATION,
  elasticPullDistance,
} from '../utils/motion';

export { SPRING_SNAPPY, SPRING_GENTLE, EASE_SMOOTH, DURATION };

/**
 * Signature GovServe living royal-blue, cerulean & QC warm-gold flowing liquid wave ribbon.
 * Seamless 800px 2-period tiled SVG layers gliding on the GPU at 60fps with opposing wave
 * velocities so crests and troughs continuously undulate with zero visible seams.
 */
export const GovServeRibbonAccent: React.FC<{
  className?: string;
  flip?: boolean;
}> = ({ className = '', flip = false }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const goldFillId = `govserveGoldWaveFill-${uid}`;
  const goldStrokeId = `govserveGoldWaveCrest-${uid}`;
  const midFillId = `govserveMidWaveFill-${uid}`;
  const royalFillId = `govserveRoyalWaveFill-${uid}`;
  const royalStrokeId = `govserveRoyalWaveCrest-${uid}`;

  return (
    <div
      aria-hidden="true"
      data-testid="govserve-animated-ribbon-wave"
      className={`pointer-events-none select-none overflow-hidden [contain:layout_paint] [transform:translateZ(0)] ${flip ? 'scale-x-[-1]' : ''} ${className}`}
    >
      {/* Back Layer: Counter-flowing luminous QC Gold shimmer wave */}
      <svg
        viewBox="0 0 800 64"
        fill="none"
        preserveAspectRatio="none"
        className="govserve-ribbon-back absolute bottom-0 h-full opacity-90"
      >
        <path
          d="M0 30 Q 100 6 200 30 T 400 30 T 600 30 T 800 30 L 800 64 L 0 64 Z"
          fill={`url(#${goldFillId})`}
        />
        <path
          d="M0 30 Q 100 6 200 30 T 400 30 T 600 30 T 800 30"
          stroke={`url(#${goldStrokeId})`}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id={goldFillId} x1="0" y1="8" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FBBF24" stopOpacity="0.44" />
            <stop offset="0.58" stopColor="#F59E0B" stopOpacity="0.26" />
            <stop offset="1" stopColor="#D97706" stopOpacity="0.14" />
          </linearGradient>
          <linearGradient id={goldStrokeId} x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#F59E0B" />
            <stop offset="0.25" stopColor="#FDE68A" />
            <stop offset="0.5" stopColor="#F59E0B" />
            <stop offset="0.75" stopColor="#FDE68A" />
            <stop offset="1" stopColor="#F59E0B" />
          </linearGradient>
        </defs>
      </svg>

      {/* Mid Layer: Cerulean-Sky translucent liquid wave */}
      <svg
        viewBox="0 0 800 64"
        fill="none"
        preserveAspectRatio="none"
        className="govserve-ribbon-mid absolute bottom-0 h-[88%] opacity-85"
      >
        <path
          d="M0 34 Q 100 56 200 34 T 400 34 T 600 34 T 800 34 L 800 64 L 0 64 Z"
          fill={`url(#${midFillId})`}
        />
        <path
          d="M0 34 Q 100 56 200 34 T 400 34 T 600 34 T 800 34"
          stroke="rgba(186, 230, 253, 0.72)"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id={midFillId} x1="0" y1="16" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#38BDF8" stopOpacity="0.46" />
            <stop offset="0.6" stopColor="#2563EB" stopOpacity="0.62" />
            <stop offset="1" stopColor="#1E3A8A" stopOpacity="0.72" />
          </linearGradient>
        </defs>
      </svg>

      {/* Front Layer: Deep GovServe Royal-Blue silk wave */}
      <svg
        viewBox="0 0 800 64"
        fill="none"
        preserveAspectRatio="none"
        className="govserve-ribbon-front absolute bottom-0 h-[76%] opacity-95"
      >
        <path
          d="M0 34 Q 100 12 200 34 T 400 34 T 600 34 T 800 34 L 800 64 L 0 64 Z"
          fill={`url(#${royalFillId})`}
        />
        <path
          d="M0 34 Q 100 12 200 34 T 400 34 T 600 34 T 800 34"
          stroke={`url(#${royalStrokeId})`}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id={royalFillId} x1="0" y1="16" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#2563EB" stopOpacity="0.88" />
            <stop offset="0.52" stopColor="#1D4ED8" stopOpacity="0.94" />
            <stop offset="1" stopColor="#172554" stopOpacity="0.96" />
          </linearGradient>
          <linearGradient id={royalStrokeId} x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#93C5FD" stopOpacity="0.82" />
            <stop offset="0.25" stopColor="#FDE68A" stopOpacity="0.92" />
            <stop offset="0.5" stopColor="#93C5FD" stopOpacity="0.82" />
            <stop offset="0.75" stopColor="#FDE68A" stopOpacity="0.92" />
            <stop offset="1" stopColor="#93C5FD" stopOpacity="0.82" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

/**
 * Seamless dual-layer flowing Liquid Wave inspired by the GovServe ribbon.
 * Tiled 800px period enables buttery-smooth 60fps GPU translate3d drift with zero seams.
 */
export const GovServeLiquidWave: React.FC<{
  className?: string;
}> = ({ className = '' }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const backFillId = `liquidWaveBackFill-${uid}`;
  const crestId = `liquidWaveCrest-${uid}`;
  const frontFillId = `liquidWaveFrontFill-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none overflow-hidden [contain:layout_paint] [transform:translateZ(0)] ${className}`}
    >
      {/* Back subtle sky-to-gold shimmer wave */}
      <svg
        viewBox="0 0 800 56"
        fill="none"
        preserveAspectRatio="none"
        className="govserve-wave-track-slow absolute bottom-0 h-full opacity-60 dark:opacity-50"
      >
        <path
          d="M0 30 Q 100 10 200 30 T 400 30 T 600 30 T 800 30 L 800 56 L 0 56 Z"
          fill={`url(#${backFillId})`}
        />
        <path
          d="M0 30 Q 100 10 200 30 T 400 30 T 600 30 T 800 30"
          stroke={`url(#${crestId})`}
          strokeWidth="2.2"
          strokeOpacity="0.78"
        />
        <defs>
          <linearGradient id={backFillId} x1="0" y1="16" x2="800" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#93C5FD" stopOpacity="0.3" />
            <stop offset="0.5" stopColor="#60A5FA" stopOpacity="0.38" />
            <stop offset="1" stopColor="#93C5FD" stopOpacity="0.3" />
          </linearGradient>
          <linearGradient id={crestId} x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#60A5FA" />
            <stop offset="0.25" stopColor="#FBBF24" />
            <stop offset="0.5" stopColor="#3B82F6" />
            <stop offset="0.75" stopColor="#FBBF24" />
            <stop offset="1" stopColor="#60A5FA" />
          </linearGradient>
        </defs>
      </svg>

      {/* Front GovServe Royal Blue liquid wave */}
      <svg
        viewBox="0 0 800 56"
        fill="none"
        preserveAspectRatio="none"
        className="govserve-wave-track absolute bottom-0 h-[86%] opacity-50 dark:opacity-70"
      >
        <path
          d="M0 34 Q 100 16 200 34 T 400 34 T 600 34 T 800 34 L 800 56 L 0 56 Z"
          fill={`url(#${frontFillId})`}
        />
        <path
          d="M0 34 Q 100 16 200 34 T 400 34 T 600 34 T 800 34"
          stroke="rgba(191, 219, 254, 0.78)"
          strokeWidth="1.4"
        />
        <defs>
          <linearGradient id={frontFillId} x1="0" y1="20" x2="800" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#1D4ED8" stopOpacity="0.34" />
            <stop offset="0.35" stopColor="#2563EB" stopOpacity="0.44" />
            <stop offset="0.7" stopColor="#3B82F6" stopOpacity="0.36" />
            <stop offset="1" stopColor="#1D4ED8" stopOpacity="0.34" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

export const StaggerList: React.FC<{
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
}> = ({ children, className = '', staggerDelay = 0.045 }) => {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : 'hidden'}
      animate="show"
      variants={{
        hidden: {},
        show: {
          transition: {
            staggerChildren: prefersReduced ? 0 : staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      variants={{
        hidden: prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 },
        show: {
          opacity: 1,
          y: 0,
          transition: { duration: prefersReduced ? 0 : 0.28, ease: EASE_SMOOTH },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const AnimatedProgressBar: React.FC<{
  percent: number;
  colorClass?: string;
  trackClass?: string;
  className?: string;
  delay?: number;
}> = ({
  percent,
  colorClass = 'bg-primary',
  trackClass = 'bg-surface-2',
  className = '',
  delay = 0.08,
}) => {
  const prefersReduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <div className={`h-2 w-full rounded-full ${trackClass} overflow-hidden ${className}`}>
      <motion.div
        initial={prefersReduced ? { width: `${clamped}%` } : { width: '0%' }}
        animate={{ width: `${clamped}%` }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.72, delay, ease: EASE_SMOOTH }
        }
        className={`h-full rounded-full ${colorClass}`}
      />
    </div>
  );
};

/**
 * Lightweight, reduced-motion-safe count-up display for real PHP scholarship grant figures.
 * Runs a single smooth cubic ease-out animation without delaying content visibility.
 */
export const AnimatedCurrency: React.FC<{
  amount: number | string | null | undefined;
  className?: string;
  durationMs?: number;
}> = ({ amount, className = '', durationMs = 620 }) => {
  const prefersReduced = useReducedMotion();
  const numericTarget = useMemoNumeric(amount);
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReduced ? numericTarget : 0
  );
  const lastTargetRef = useRef<number>(-1);

  useEffect(() => {
    if (numericTarget <= 0) {
      setDisplayValue(0);
      lastTargetRef.current = 0;
      return;
    }

    if (prefersReduced) {
      setDisplayValue(numericTarget);
      lastTargetRef.current = numericTarget;
      return;
    }

    // Avoid re-running the count-up if the exact same figure was already animated
    if (lastTargetRef.current === numericTarget) {
      setDisplayValue(numericTarget);
      return;
    }

    const startVal = lastTargetRef.current > 0 ? lastTargetRef.current : 0;
    lastTargetRef.current = numericTarget;
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (numericTarget - startVal) * eased);
      setDisplayValue(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplayValue(numericTarget);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [numericTarget, prefersReduced, durationMs]);

  return (
    <span className={`tabular-nums ${className}`}>
      ₱{displayValue.toLocaleString('en-PH', { maximumFractionDigits: 0 })}
    </span>
  );
};

function useMemoNumeric(val: number | string | null | undefined): number {
  const n = typeof val === 'string' ? parseFloat(val) : Number(val ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

const SEEN_UNREAD_SESSION_KEY = 'eduscholar_seen_unread_count';

function getSessionSeenUnread(): number {
  try {
    const raw = sessionStorage.getItem(SEEN_UNREAD_SESSION_KEY);
    const parsed = raw !== null ? parseInt(raw, 10) : -1;
    return Number.isFinite(parsed) ? parsed : -1;
  } catch {
    return -1;
  }
}

function setSessionSeenUnread(count: number): void {
  try {
    sessionStorage.setItem(SEEN_UNREAD_SESSION_KEY, String(count));
  } catch {}
}

/**
 * Notification bell button that plays a single tasteful chime animation ONLY when
 * genuinely new unread notifications arrive — never replaying on dashboard reopen.
 */
export const NotificationBellButton: React.FC<{
  unreadCount: number;
  onClick: () => void;
  className?: string;
  variant?: 'hero' | 'adaptive';
}> = ({ unreadCount, onClick, className = '', variant = 'hero' }) => {
  const prefersReduced = useReducedMotion();
  const [chimeNonce, setChimeNonce] = useState(0);
  const isAdaptive = variant === 'adaptive';

  useEffect(() => {
    const seen = getSessionSeenUnread();
    if (unreadCount <= 0) {
      setSessionSeenUnread(0);
      return;
    }
    if (seen === -1) {
      // First load in this session with unread notices -> gentle one-time visual chime
      setSessionSeenUnread(unreadCount);
      if (!prefersReduced) setChimeNonce((n) => n + 1);
    } else if (unreadCount > seen) {
      // Genuine new notification arrived -> tasteful chime + quiet notification ping (if audio unlocked)
      setSessionSeenUnread(unreadCount);
      if (!prefersReduced) setChimeNonce((n) => n + 1);
      playSound('notificationPing');
    } else if (unreadCount < seen) {
      // User read notifications -> sync lowered baseline without animating
      setSessionSeenUnread(unreadCount);
    }
  }, [unreadCount, prefersReduced]);

  return (
    <motion.button
      whileTap={prefersReduced ? undefined : { scale: 0.92 }}
      type="button"
      data-compact-touch="true"
      aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
      onClick={() => {
        tapHaptic();
        onClick();
      }}
      className={`relative rounded-full backdrop-blur-md border inline-flex items-center justify-center transition-colors cursor-pointer ${
        isAdaptive
          ? 'glass-tile text-[#1D4ED8] dark:text-sky-200 hover:border-blue-400/60'
          : 'bg-white/12 border-white/18 hover:bg-white/20 active:bg-white/25'
      } ${className || 'h-9 w-9'}`}
    >
      <motion.span
        key={`bell-${chimeNonce}`}
        initial={false}
        animate={
          chimeNonce > 0 && !prefersReduced
            ? { rotate: [0, -14, 12, -7, 4, 0] }
            : { rotate: 0 }
        }
        transition={{ duration: 0.52, ease: EASE_SMOOTH }}
        className="inline-flex items-center justify-center"
      >
        <Bell className={`h-4 w-4 ${isAdaptive ? 'text-[#1D4ED8] dark:text-sky-200' : 'text-white'}`} />
      </motion.span>
      {unreadCount > 0 && (
        <motion.span
          key={`badge-${chimeNonce}`}
          initial={chimeNonce > 0 && !prefersReduced ? { scale: 0.6 } : false}
          animate={{ scale: 1 }}
          transition={SPRING_GENTLE}
          className={`absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-500 ring-2 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
            isAdaptive ? 'ring-white dark:ring-[#0A162E]' : 'ring-[#0C2047]'
          }`}
        >
          {unreadCount > 9 ? '9+' : unreadCount}
        </motion.span>
      )}
    </motion.button>
  );
};

export const OfflineBanner: React.FC = () => {
  const [offline, setOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <AnimatePresence>
      {offline && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="bg-amber-500 text-slate-950 text-[11px] font-extrabold px-4 overflow-hidden z-50"
        >
          <div className="py-1.5 flex items-center justify-center gap-1.5">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>Offline mode — showing cached info until reconnected</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Refined SVG stroke-draw checkmark (400-550ms) for confirmed success states.
 */
export const AnimatedCheckmark: React.FC<{
  size?: number;
  className?: string;
  strokeWidth?: number;
}> = ({ size = 18, className = 'text-current', strokeWidth = 2.6 }) => {
  const prefersReduced = useReducedMotion();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <motion.path
        d="M5 12.5l4.2 4.3L19 7"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          prefersReduced
            ? { duration: 0 }
            : { duration: 0.44, ease: EASE_SMOOTH }
        }
      />
    </svg>
  );
};

/**
 * Subtle damped shake wrapper for warning/error states without flashing.
 */
export const ShakeOnError: React.FC<{
  triggerKey: string | number | boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ triggerKey, children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      key={String(triggerKey)}
      initial={prefersReduced ? false : { x: -6 }}
      animate={prefersReduced ? { x: 0 } : { x: [0, -6, 6, -4, 3, 0] }}
      transition={prefersReduced ? { duration: 0 } : { duration: 0.34, ease: EASE_SMOOTH }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/**
 * Smooth accordion/expandable panel (reduced-motion safe).
 */
export const ExpandableSection: React.FC<{
  open: boolean;
  children: React.ReactNode;
  className?: string;
}> = ({ open, children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={prefersReduced ? false : { height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={
            prefersReduced
              ? { duration: 0 }
              : { duration: DURATION.small, ease: EASE_SMOOTH }
          }
          className={`overflow-hidden ${className}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * Native-style elastic Pull-to-Refresh wrapper with Blue Liquid Glass indicator,
 * lock-guarded in-flight protection, completion confirmation, failure state,
 * and coordinated sound/haptic feedback.
 */
export const PullToRefresh: React.FC<{
  onRefresh: () => Promise<boolean | void> | boolean | void;
  children: React.ReactNode;
  className?: string;
}> = ({ onRefresh, children, className = '' }) => {
  const prefersReduced = useReducedMotion();
  const startY = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const thresholdTriggeredRef = useRef(false);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pullY, setPullY] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'pulling' | 'refreshing' | 'success' | 'error'>('idle');

  const THRESHOLD = 68;

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
    };
  }, []);

  const getScrollTop = () => {
    const inner = document.querySelector('#mobile-viewport-root > div') as HTMLElement | null;
    if (inner && inner.scrollHeight > inner.clientHeight + 2) {
      return inner.scrollTop;
    }
    return window.scrollY || document.documentElement.scrollTop || 0;
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (getScrollTop() <= 2 && !inFlightRef.current) {
      startY.current = e.touches[0].clientY;
      thresholdTriggeredRef.current = false;
    } else {
      startY.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || inFlightRef.current) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy > 0 && getScrollTop() <= 2) {
      const damped = prefersReduced
        ? Math.min(THRESHOLD + 6, dy * 0.45)
        : elasticPullDistance(dy, 102);
      setPullY(damped);
      setPhase('pulling');

      if (damped >= THRESHOLD && !thresholdTriggeredRef.current) {
        thresholdTriggeredRef.current = true;
        hapticSelection();
        playSound('refreshPull', { fromUserGesture: true });
      } else if (damped < THRESHOLD * 0.85) {
        thresholdTriggeredRef.current = false;
      }
    } else {
      setPullY(0);
      setPhase('idle');
    }
  };

  const handleTouchEnd = async () => {
    if (startY.current === null) return;
    startY.current = null;

    if (pullY >= THRESHOLD && !inFlightRef.current) {
      inFlightRef.current = true;
      if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
      if (!thresholdTriggeredRef.current) {
        playSound('refreshPull', { fromUserGesture: true });
      }
      tapHaptic();
      setPhase('refreshing');
      setPullY(46);

      let succeeded = true;
      try {
        const result = await onRefresh();
        if (result === false) {
          succeeded = false;
        }
      } catch {
        succeeded = false;
      }

      if (succeeded) {
        setPhase('success');
        hapticSuccess();
        playSound('refreshComplete');
      } else {
        setPhase('error');
        hapticError();
        playSound('error');
      }

      settleTimerRef.current = setTimeout(() => {
        inFlightRef.current = false;
        setPhase('idle');
        setPullY(0);
      }, succeeded ? 620 : 880);
    } else {
      setPullY(0);
      if (!inFlightRef.current) setPhase('idle');
    }
  };

  const visible = pullY > 10 || phase === 'refreshing' || phase === 'success' || phase === 'error';
  const progress = Math.min(1, pullY / THRESHOLD);
  const ringR = 7;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - progress);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative flex-1 flex flex-col ${className}`}
    >
      <AnimatePresence>
        {visible && (
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -24, scale: 0.92 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: phase === 'pulling' ? Math.min(20, pullY * 0.28) : 14,
            }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -20, scale: 0.94 }}
            transition={prefersReduced ? { duration: 0 } : SPRING_SNAPPY}
            className="fixed left-1/2 -translate-x-1/2 z-40 pointer-events-none"
            style={{ top: 'calc(var(--app-safe-top, 0px) + 4.25rem)' }}
          >
            <div
              className={`px-3.5 py-1.5 rounded-full backdrop-blur-xl border flex items-center gap-2 text-[11px] font-extrabold shadow-[0_12px_28px_-10px_rgba(29,78,216,0.45)] ${
                phase === 'error'
                  ? 'bg-rose-50/95 dark:bg-rose-950/90 border-rose-300/80 dark:border-rose-700/70 text-rose-700 dark:text-rose-200'
                  : phase === 'success'
                  ? 'glass-pill-blue text-white'
                  : 'glass-hero-card text-[#1D4ED8] dark:text-sky-200'
              }`}
            >
              {phase === 'success' ? (
                <AnimatedCheckmark size={14} className="text-sky-200 shrink-0" strokeWidth={2.8} />
              ) : phase === 'error' ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              ) : phase === 'refreshing' ? (
                <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${prefersReduced ? '' : 'animate-spin'}`} />
              ) : (
                <span className="relative h-4 w-4 inline-flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4 -rotate-90" viewBox="0 0 18 18" aria-hidden="true">
                    <circle
                      cx="9"
                      cy="9"
                      r={ringR}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.22"
                      strokeWidth="2"
                    />
                    <circle
                      cx="9"
                      cy="9"
                      r={ringR}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                </span>
              )}
              <span>
                {phase === 'success'
                  ? 'Updated'
                  : phase === 'error'
                  ? "Couldn't refresh"
                  : phase === 'refreshing'
                  ? 'Updating...'
                  : pullY >= THRESHOLD
                  ? 'Release to refresh'
                  : 'Pull to refresh'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                y: phase === 'pulling' ? Math.min(24, pullY * 0.25) : 0,
              }
        }
        transition={prefersReduced ? { duration: 0 } : SPRING_GENTLE}
        className="flex-1 flex flex-col"
      >
        {children}
      </motion.div>
    </div>
  );
};
