import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { WifiOff, RefreshCw, Bell } from 'lucide-react';
import { tapHaptic } from '../utils/serverConfig';

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 32,
  mass: 0.9,
};

export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

/**
 * Signature GovServe flowing royal-blue & warm-gold decorative wave ribbon.
 * Pure lightweight SVG (zero image assets, crisp at any DPI, pointer-events-none).
 */
export const GovServeRibbonAccent: React.FC<{
  className?: string;
  flip?: boolean;
}> = ({ className = '', flip = false }) => (
  <svg
    viewBox="0 0 430 64"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className={`pointer-events-none select-none w-full ${flip ? 'scale-x-[-1]' : ''} ${className}`}
  >
    <path
      d="M0 44C76 14 166 8 258 28C326 42 384 40 430 16V64H0V44Z"
      fill="url(#govserveGoldWave)"
      fillOpacity="0.9"
    />
    <path
      d="M0 50C84 22 174 18 264 36C332 50 388 46 430 24V64H0V50Z"
      fill="url(#govserveRoyalWave)"
      fillOpacity="0.95"
    />
    <defs>
      <linearGradient id="govserveGoldWave" x1="0" y1="20" x2="430" y2="54" gradientUnits="userSpaceOnUse">
        <stop stopColor="#F59E0B" />
        <stop offset="0.52" stopColor="#FBBF24" />
        <stop offset="1" stopColor="#D97706" />
      </linearGradient>
      <linearGradient id="govserveRoyalWave" x1="0" y1="24" x2="430" y2="64" gradientUnits="userSpaceOnUse">
        <stop stopColor="#1D4ED8" />
        <stop offset="0.55" stopColor="#2563EB" />
        <stop offset="1" stopColor="#1E3A8A" />
      </linearGradient>
    </defs>
  </svg>
);

/**
 * Seamless dual-layer flowing Liquid Wave inspired by the GovServe ribbon.
 * Tiled 800px period enables buttery-smooth 60fps GPU translate3d drift with zero seams.
 */
export const GovServeLiquidWave: React.FC<{
  className?: string;
}> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`pointer-events-none select-none overflow-hidden ${className}`}
  >
    {/* Back subtle sky-to-gold shimmer wave */}
    <svg
      viewBox="0 0 800 56"
      fill="none"
      preserveAspectRatio="none"
      className="govserve-wave-track-slow absolute inset-x-0 bottom-0 h-full opacity-55 dark:opacity-45"
    >
      <path
        d="M0 30 Q 100 10 200 30 T 400 30 T 600 30 T 800 30 L 800 56 L 0 56 Z"
        fill="url(#liquidWaveBackFill)"
      />
      <path
        d="M0 30 Q 100 10 200 30 T 400 30 T 600 30 T 800 30"
        stroke="url(#liquidWaveCrest)"
        strokeWidth="2.2"
        strokeOpacity="0.7"
      />
      <defs>
        <linearGradient id="liquidWaveBackFill" x1="0" y1="16" x2="800" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#93C5FD" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#60A5FA" stopOpacity="0.34" />
          <stop offset="1" stopColor="#93C5FD" stopOpacity="0.28" />
        </linearGradient>
        <linearGradient id="liquidWaveCrest" x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#60A5FA" />
          <stop offset="0.28" stopColor="#FBBF24" />
          <stop offset="0.62" stopColor="#3B82F6" />
          <stop offset="0.88" stopColor="#FBBF24" />
          <stop offset="1" stopColor="#60A5FA" />
        </linearGradient>
      </defs>
    </svg>

    {/* Front GovServe Royal Blue liquid wave */}
    <svg
      viewBox="0 0 800 56"
      fill="none"
      preserveAspectRatio="none"
      className="govserve-wave-track absolute inset-x-0 bottom-0 h-[86%] opacity-45 dark:opacity-65"
    >
      <path
        d="M0 34 Q 100 16 200 34 T 400 34 T 600 34 T 800 34 L 800 56 L 0 56 Z"
        fill="url(#liquidWaveFrontFill)"
      />
      <path
        d="M0 34 Q 100 16 200 34 T 400 34 T 600 34 T 800 34"
        stroke="rgba(191, 219, 254, 0.72)"
        strokeWidth="1.25"
      />
      <defs>
        <linearGradient id="liquidWaveFrontFill" x1="0" y1="20" x2="800" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#1D4ED8" stopOpacity="0.32" />
          <stop offset="0.35" stopColor="#2563EB" stopOpacity="0.4" />
          <stop offset="0.7" stopColor="#3B82F6" stopOpacity="0.34" />
          <stop offset="1" stopColor="#1D4ED8" stopOpacity="0.32" />
        </linearGradient>
      </defs>
    </svg>
  </div>
);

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
      // First load in this session with unread notices -> gentle one-time chime
      setSessionSeenUnread(unreadCount);
      if (!prefersReduced) setChimeNonce((n) => n + 1);
    } else if (unreadCount > seen) {
      // Genuine new notification arrived -> tasteful chime
      setSessionSeenUnread(unreadCount);
      if (!prefersReduced) setChimeNonce((n) => n + 1);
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
 * Native-style touch Pull-to-Refresh wrapper for mobile screens.
 */
export const PullToRefresh: React.FC<{
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
  className?: string;
}> = ({ onRefresh, children, className = '' }) => {
  const startY = useRef<number | null>(null);
  const [pullY, setPullY] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const THRESHOLD = 68;

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY <= 2 && !refreshing) {
      startY.current = e.touches[0].clientY;
    } else {
      startY.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startY.current === null || refreshing) return;
    const dy = e.touches[0].clientY - startY.current;
    if (dy > 0 && window.scrollY <= 2) {
      const damped = Math.min(96, dy * 0.45);
      setPullY(damped);
    } else {
      setPullY(0);
    }
  };

  const handleTouchEnd = async () => {
    if (startY.current === null) return;
    startY.current = null;
    if (pullY >= THRESHOLD && !refreshing) {
      tapHaptic();
      setRefreshing(true);
      setPullY(46);
      try {
        await onRefresh();
      } finally {
        setTimeout(() => {
          setRefreshing(false);
          setPullY(0);
        }, 320);
      }
    } else {
      setPullY(0);
    }
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative flex-1 flex flex-col ${className}`}
    >
      <AnimatePresence>
        {(pullY > 10 || refreshing) && (
          <motion.div
            initial={{ opacity: 0, y: -24 }}
            animate={{ opacity: 1, y: Math.min(18, pullY * 0.3) }}
            exit={{ opacity: 0, y: -24 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-40 pointer-events-none"
          >
            <div className="px-3.5 py-1.5 rounded-full bg-surface border border-border card-floating flex items-center gap-2 text-[11px] font-bold text-primary">
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
                style={
                  !refreshing
                    ? { transform: `rotate(${Math.min(360, pullY * 4)}deg)` }
                    : undefined
                }
              />
              <span>
                {refreshing
                  ? 'Updating...'
                  : pullY >= THRESHOLD
                  ? 'Release to refresh'
                  : 'Pull to refresh'}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {children}
    </div>
  );
};
