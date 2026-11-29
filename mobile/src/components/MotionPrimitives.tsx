import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { WifiOff, RefreshCw } from 'lucide-react';
import { tapHaptic } from '../utils/serverConfig';

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

export const StaggerList: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    initial="hidden"
    animate="show"
    variants={{
      hidden: {},
      show: {
        transition: {
          staggerChildren: 0.045,
        },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 12 },
      show: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.28, ease: EASE_SMOOTH },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const AnimatedProgressBar: React.FC<{
  percent: number;
  colorClass?: string;
  className?: string;
}> = ({ percent, colorClass = 'bg-primary', className = '' }) => {
  const clamped = Math.max(6, Math.min(100, percent));
  return (
    <div className={`h-2 w-full rounded-full bg-surface-2 overflow-hidden ${className}`}>
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.7, ease: EASE_SMOOTH }}
        className={`h-full rounded-full ${colorClass}`}
      />
    </div>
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
