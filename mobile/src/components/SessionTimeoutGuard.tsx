import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ShieldAlert, Clock, Lock } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  getSavedSessionTimeoutMs,
  getLastSessionActivity,
  touchSessionActivity,
  SESSION_WARNING_WINDOW_MS,
  SESSION_TIMEOUT_CONFIG_EVENT,
  SESSION_TIMEOUT_MS_KEY,
  SESSION_LAST_ACTIVE_KEY,
} from '../utils/sessionTimeout';
import { tapHaptic, hapticWarning } from '../utils/serverConfig';
import { playSound } from '../utils/soundManager';
import { EASE_SMOOTH, SPRING_SHEET } from '../utils/motion';
import { MobileButton } from './MobilePrimitives';

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'pointerdown',
  'touchstart',
  'keydown',
  'scroll',
  'mousemove',
  'click',
];

const ACTIVITY_THROTTLE_MS = 1500;

export interface SessionTimeoutGuardProps {
  /** Optional test/override duration in ms (defaults to saved setting: 2 min). */
  timeoutMsOverride?: number;
  /** Optional test/override warning window in ms (defaults to 30 seconds). */
  warningWindowMsOverride?: number;
}

/**
 * Monitors student inactivity while signed in, warns 30 seconds before lock,
 * enforces timeout cleanly across mobile screen-off / tab suspension via wall-clock
 * timestamps, and redirects to `/login` while keeping Quick Unlock (Biometrics/MPIN) ready.
 */
export const SessionTimeoutGuard: React.FC<SessionTimeoutGuardProps> = ({
  timeoutMsOverride,
  warningWindowMsOverride,
}) => {
  const { isAuthenticated, lockSessionNow } = useAuth();
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const location = useLocation();
  const navigate = useNavigate();

  const [timeoutMs, setTimeoutMs] = useState<number>(
    () => timeoutMsOverride ?? getSavedSessionTimeoutMs()
  );
  const warningWindowMs = Math.min(
    warningWindowMsOverride ?? SESSION_WARNING_WINDOW_MS,
    Math.max(5000, Math.floor(timeoutMs / 2))
  );

  const [warningOpen, setWarningOpen] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState<number>(
    Math.ceil(warningWindowMs / 1000)
  );

  const warningOpenRef = useRef(false);
  const lastActivityWriteRef = useRef(0);
  const hasExpiredRef = useRef(false);
  const locationRef = useRef(`${location.pathname}${location.search}`);

  useEffect(() => {
    locationRef.current = `${location.pathname}${location.search}`;
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (timeoutMsOverride !== undefined) {
      setTimeoutMs(timeoutMsOverride);
    }
  }, [timeoutMsOverride]);

  // Listen for Settings changes to auto-lock timeout
  useEffect(() => {
    if (timeoutMsOverride !== undefined) return;
    const onConfigChange = (evt: Event) => {
      const detailMs = (evt as CustomEvent<{ timeoutMs?: number }>)?.detail?.timeoutMs;
      setTimeoutMs(detailMs || getSavedSessionTimeoutMs());
      if (isAuthenticated) {
        touchSessionActivity(Date.now());
        setWarningOpen(false);
        warningOpenRef.current = false;
      }
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === SESSION_TIMEOUT_MS_KEY) {
        setTimeoutMs(getSavedSessionTimeoutMs());
      } else if (evt.key === SESSION_LAST_ACTIVE_KEY && evt.newValue && warningOpenRef.current) {
        const nextLast = Number(evt.newValue);
        if (Number.isFinite(nextLast) && Date.now() - nextLast < timeoutMs - warningWindowMs) {
          setWarningOpen(false);
          warningOpenRef.current = false;
        }
      }
    };
    window.addEventListener(SESSION_TIMEOUT_CONFIG_EVENT, onConfigChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SESSION_TIMEOUT_CONFIG_EVENT, onConfigChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [isAuthenticated, timeoutMs, timeoutMsOverride, warningWindowMs]);

  const expireSession = useCallback(
    (reason: 'timeout' | 'manual') => {
      if (hasExpiredRef.current) return;
      hasExpiredRef.current = true;
      warningOpenRef.current = false;
      setWarningOpen(false);

      hapticWarning();
      playSound(reason === 'timeout' ? 'error' : 'modalOpen', {
        fromUserGesture: reason === 'manual',
      });

      lockSessionNow(reason, locationRef.current);

      if (reason === 'timeout') {
        toast.warning('Session timed out due to inactivity. Unlock with Biometrics, MPIN, or Password.');
      } else {
        toast.info('Session locked. Unlock with Biometrics, MPIN, or Password.');
      }

      navigate('/login', { replace: true });
    },
    [lockSessionNow, navigate]
  );

  const handleStaySignedIn = useCallback(() => {
    tapHaptic();
    playSound('buttonPress', { fromUserGesture: true });
    const now = Date.now();
    lastActivityWriteRef.current = now;
    touchSessionActivity(now);
    warningOpenRef.current = false;
    setWarningOpen(false);
    toast.success('Session extended.');
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      hasExpiredRef.current = false;
      warningOpenRef.current = false;
      setWarningOpen(false);
      return;
    }

    hasExpiredRef.current = false;

    // Initialize activity timestamp on mount if absent
    const existingLast = getLastSessionActivity();
    if (!existingLast) {
      const now = Date.now();
      lastActivityWriteRef.current = now;
      touchSessionActivity(now);
    }

    const evaluateIdleState = () => {
      if (hasExpiredRef.current) return;
      const now = Date.now();
      const lastActive = getLastSessionActivity() || now;
      const elapsed = now - lastActive;
      const remaining = timeoutMs - elapsed;

      if (remaining <= 0) {
        expireSession('timeout');
        return;
      }

      if (remaining <= warningWindowMs) {
        const secs = Math.max(1, Math.ceil(remaining / 1000));
        setSecondsRemaining(secs);
        if (!warningOpenRef.current) {
          warningOpenRef.current = true;
          setWarningOpen(true);
          hapticWarning();
          playSound('modalOpen');
        }
      } else if (warningOpenRef.current) {
        warningOpenRef.current = false;
        setWarningOpen(false);
      }
    };

    const handleUserActivity = () => {
      // Once the warning prompt is shown, require explicit "Stay Signed In" confirmation
      if (warningOpenRef.current || hasExpiredRef.current) return;
      const now = Date.now();
      if (now - lastActivityWriteRef.current < ACTIVITY_THROTTLE_MS) return;
      lastActivityWriteRef.current = now;
      touchSessionActivity(now);
    };

    const handleResumeCheck = () => {
      if (document.visibilityState === 'hidden') return;
      evaluateIdleState();
    };

    evaluateIdleState();
    const intervalId = window.setInterval(evaluateIdleState, 1000);

    ACTIVITY_EVENTS.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });
    document.addEventListener('visibilitychange', handleResumeCheck);
    window.addEventListener('focus', handleResumeCheck);
    window.addEventListener('pageshow', handleResumeCheck);

    return () => {
      window.clearInterval(intervalId);
      ACTIVITY_EVENTS.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleResumeCheck);
      window.removeEventListener('focus', handleResumeCheck);
      window.removeEventListener('pageshow', handleResumeCheck);
    };
  }, [isAuthenticated, timeoutMs, warningWindowMs, expireSession]);

  const progressPct = Math.max(
    0,
    Math.min(100, (secondsRemaining / Math.max(1, Math.ceil(warningWindowMs / 1000))) * 100)
  );

  return (
    <AnimatePresence>
      {isAuthenticated && warningOpen && (
        <motion.div
          key="session-timeout-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15, ease: EASE_SMOOTH } }}
          transition={{ duration: prefersReduced ? 0.08 : 0.2, ease: EASE_SMOOTH }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="session-timeout-title"
          aria-describedby="session-timeout-desc"
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-[#06122A]/75 backdrop-blur-md"
        >
          <motion.div
            key="session-timeout-dialog"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReduced
                ? { opacity: 0, transition: { duration: 0.08 } }
                : { opacity: 0, scale: 0.96, y: 8, transition: { duration: 0.15, ease: EASE_SMOOTH } }
            }
            transition={prefersReduced ? { duration: 0.1 } : SPRING_SHEET}
            className="w-full max-w-[360px] rounded-[28px] overflow-hidden glass-hero-card border border-blue-200/80 dark:border-blue-400/30 shadow-[0_24px_60px_-14px_rgba(7,20,48,0.55)] text-foreground"
          >
            {/* GovServe Sapphire Top Specular Accent */}
            <div className="h-[3px] w-full bg-gradient-to-r from-[#1D4ED8] via-[#60A5FA] to-[#1D4ED8]" />

            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-2xl bg-blue-500/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 flex items-center justify-center shrink-0">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="session-timeout-title"
                      className="font-heading font-extrabold text-[16px] text-foreground leading-tight"
                    >
                      Session Expiring Soon
                    </h2>
                    <span
                      data-testid="session-timeout-countdown"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600/12 border border-blue-500/25 text-[#1D4ED8] dark:text-sky-300 font-heading font-extrabold text-xs tabular-nums shrink-0"
                    >
                      <Clock className="h-3 w-3" />
                      {secondsRemaining}s
                    </span>
                  </div>
                  <p
                    id="session-timeout-desc"
                    className="text-xs text-muted leading-relaxed mt-1.5"
                  >
                    For your security, your EduScholar session will automatically lock in{' '}
                    <span className="font-extrabold text-foreground tabular-nums">
                      {secondsRemaining} second{secondsRemaining === 1 ? '' : 's'}
                    </span>{' '}
                    due to inactivity.
                  </p>
                </div>
              </div>

              {/* Smooth Countdown Bar */}
              <div className="h-1.5 w-full rounded-full bg-blue-100/80 dark:bg-blue-950/70 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6] transition-[width] duration-700 ease-linear"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <MobileButton
                  variant="outline"
                  size="md"
                  onClick={() => expireSession('manual')}
                >
                  <Lock className="h-3.5 w-3.5" /> Lock Now
                </MobileButton>
                <MobileButton
                  variant="primary"
                  size="md"
                  onClick={handleStaySignedIn}
                >
                  Stay Signed In
                </MobileButton>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
