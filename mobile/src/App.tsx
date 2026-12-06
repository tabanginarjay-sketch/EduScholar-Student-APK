import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useNavigationType,
} from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider, useRealtime } from './context/RealtimeContext';
import { MobileShell } from './components/MobileShell';
import { DesktopShowcaseFrame } from './components/DesktopShowcaseFrame';
import { MobileLoading } from './components/MobilePrimitives';
import { SessionTimeoutGuard } from './components/SessionTimeoutGuard';
import { SessionLockScreen } from './components/SessionLockScreen';
import {
  AppLaunchSplash,
  AppBootSurface,
  hasSeenLaunchSplash,
} from './components/AppLaunchSplash';
import { EASE_SMOOTH, DURATION } from './utils/motion';
import {
  bindNativePushListeners,
  ensureNativePushRegistration,
} from './utils/pushNotifications';
import { playSound } from './utils/soundManager';
import { hapticSelection, isNativeAndroid } from './utils/serverConfig';
import { App as CapApp } from '@capacitor/app';

// Eagerly loaded core startup & primary bottom-tab screens for instant 0ms tab switching
import { LoginScreen, POST_LOGIN_TARGET_KEY } from './screens/LoginScreen';
import { HomeScreen } from './screens/HomeScreen';
import { ApplicationsScreen } from './screens/ApplicationsScreen';
import { VaultScreen } from './screens/VaultScreen';
import { ScholarIdScreen } from './screens/ScholarIdScreen';
import { MoreScreen } from './screens/MoreScreen';

// Code-split secondary & sub-screens into lightweight on-demand chunks
const WelcomeScreen = lazy(() =>
  import('./screens/WelcomeScreen').then((m) => ({ default: m.WelcomeScreen }))
);
const QrLoginScreen = lazy(() =>
  import('./screens/QrLoginScreen').then((m) => ({ default: m.QrLoginScreen }))
);
const RegisterScreen = lazy(() =>
  import('./screens/RegisterScreen').then((m) => ({ default: m.RegisterScreen }))
);
const OpportunitiesScreen = lazy(() =>
  import('./screens/OpportunitiesScreen').then((m) => ({ default: m.OpportunitiesScreen }))
);
const TrackerScreen = lazy(() =>
  import('./screens/TrackerScreen').then((m) => ({ default: m.TrackerScreen }))
);
const NotificationsScreen = lazy(() =>
  import('./screens/NotificationsScreen').then((m) => ({ default: m.NotificationsScreen }))
);
const MessagesSupportScreen = lazy(() =>
  import('./screens/MessagesSupportScreen').then((m) => ({ default: m.MessagesSupportScreen }))
);
const ProfileScreen = lazy(() =>
  import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const SettingsScreen = lazy(() =>
  import('./screens/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const ScheduleScreen = lazy(() =>
  import('./screens/ScheduleScreen').then((m) => ({ default: m.ScheduleScreen }))
);
const AnnouncementsScreen = lazy(() =>
  import('./screens/AnnouncementsScreen').then((m) => ({ default: m.AnnouncementsScreen }))
);
const AccessibilityScreen = lazy(() =>
  import('./screens/AccessibilityScreen').then((m) => ({ default: m.AccessibilityScreen }))
);
const RenewalScreen = lazy(() =>
  import('./screens/RenewalScreen').then((m) => ({ default: m.RenewalScreen }))
);
const ScholarshipHistoryScreen = lazy(() =>
  import('./screens/ScholarshipHistoryScreen').then((m) => ({ default: m.ScholarshipHistoryScreen }))
);

const ONBOARDING_KEY = 'eduscholar_mobile_onboarded';

const RouteSkeletonFallback: React.FC = () => (
  <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.16, ease: EASE_SMOOTH }}
    className="px-4 py-4 flex-1"
  >
    <MobileLoading label="Loading screen..." cards={3} />
  </motion.div>
);

const TOP_LEVEL_RANK: Record<string, number> = {
  '/welcome': 0,
  '/login': 1,
  '/register': 2,
  '/qr-login': 2,
};

/**
 * Native directional transition wrapper for top-level non-shell routes
 * (/welcome, /login, /register, /qr-login) with synchronized splash-reveal settle
 * (never changes React key on splash dismiss so form state and effects stay intact).
 */
const TopLevelScreenTransition: React.FC<{
  children: React.ReactNode;
  direction: number;
  splashCovering: boolean;
}> = ({ children, direction, splashCovering }) => {
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);
  const location = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    const inner = document.querySelector('#mobile-viewport-root > div');
    if (inner) inner.scrollTop = 0;
  }, [location.pathname]);

  const initial = prefersReduced
    ? false
    : direction === 0
    ? { opacity: splashCovering ? 0.92 : 0.72, scale: splashCovering ? 0.972 : 0.985 }
    : { opacity: 0.28, x: direction * 28, scale: 0.986 };

  return (
    <motion.div
      key={location.pathname}
      initial={initial}
      animate={
        prefersReduced
          ? { opacity: 1, x: 0, scale: 1 }
          : splashCovering
          ? { opacity: 0.92, x: 0, scale: 0.972 }
          : { opacity: 1, x: 0, scale: 1 }
      }
      transition={
        prefersReduced
          ? { duration: 0 }
          : { duration: direction === 0 ? 0.34 : DURATION.pageStack, ease: EASE_SMOOTH }
      }
      className="min-h-[100dvh] lg:min-h-0 lg:h-full will-change-transform"
    >
      {children}
    </motion.div>
  );
};

function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true;
  }
}

const ProtectedMobileRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, isSessionLocked } = useAuth();
  const { reducedMotion } = useTheme();
  const osReduced = useReducedMotion();
  const prefersReduced = Boolean(osReduced || reducedMotion);

  if (isLoading) return <AppBootSurface statusLabel="Syncing your scholar session..." />;
  if (!isAuthenticated) {
    return <Navigate to={hasSeenOnboarding() ? '/login' : '/welcome'} replace />;
  }
  if (isSessionLocked) {
    return (
      <motion.div
        key="session-lock-reveal"
        initial={prefersReduced ? false : { opacity: 0, scale: 1.03 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={prefersReduced ? { duration: 0 } : { duration: 0.24, ease: EASE_SMOOTH }}
        className="min-h-[100dvh] lg:min-h-0 lg:h-full will-change-transform"
      >
        <SessionLockScreen />
      </motion.div>
    );
  }
  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <AppBootSurface statusLabel="Preparing EduScholar..." />;
  if (isAuthenticated) {
    let target = '/home';
    try {
      const saved = sessionStorage.getItem(POST_LOGIN_TARGET_KEY);
      if (saved) {
        sessionStorage.removeItem(POST_LOGIN_TARGET_KEY);
        target = saved;
      }
    } catch {}
    return <Navigate to={target} replace />;
  }
  return <>{children}</>;
};

const KEEP_ALIVE_TAB_PANELS: Record<string, React.ReactNode> = {
  '/home': <HomeScreen />,
  '/applications': <ApplicationsScreen />,
  '/vault': <VaultScreen />,
  '/scholar-id': <ScholarIdScreen />,
  '/more': <MoreScreen />,
};

const AppStage: React.FC = () => {
  const { isLoading, isAuthenticated, isSessionLocked, user } = useAuth();
  const { refreshUnreadCount } = useRealtime();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const prevPathRef = useRef<string>(location.pathname);
  const [splashCovering, setSplashCovering] = useState<boolean>(() => !hasSeenLaunchSplash());

  // Native Android App Links & Custom Scheme Deep-Link Routing (GCash / Maya OAuth & QR Login)
  useEffect(() => {
    if (!isNativeAndroid()) return;
    let disposed = false;
    let removeListener: (() => void) | undefined;

    const handleIncomingUrl = (rawUrl?: string | null) => {
      if (!rawUrl || disposed) return;
      try {
        const parsed = new URL(rawUrl);
        let targetPath = parsed.pathname || '/home';
        if (parsed.protocol === 'eduscholar:') {
          const hostPart = parsed.host ? `/${parsed.host}` : '';
          targetPath =
            hostPart === '/wallet-callback'
              ? '/tracker'
              : `${hostPart}${parsed.pathname === '/' ? '' : parsed.pathname}` || '/home';
        }
        const search = parsed.search || '';
        const params = new URLSearchParams(search);
        if (params.has('wallet_callback')) {
          navigate(`/tracker${search}`, { replace: true });
          window.dispatchEvent(
            new CustomEvent('eduscholar:wallet-callback', { detail: { search } })
          );
          return;
        }
        navigate(`${targetPath}${search}`, { replace: true });
      } catch {
        // Ignore malformed external intents
      }
    };

    void CapApp.getLaunchUrl()
      .then((res) => {
        if (res?.url) handleIncomingUrl(res.url);
      })
      .catch(() => {});

    void CapApp.addListener('appUrlOpen', (event) => {
      handleIncomingUrl(event.url);
    })
      .then((handle) => {
        if (disposed) {
          void handle.remove();
        } else {
          removeListener = () => {
            void handle.remove();
          };
        }
      })
      .catch(() => {});

    return () => {
      disposed = true;
      removeListener?.();
    };
  }, [navigate]);

  // Native Android FCM Push Registration & Foreground / Tap Deep-Link Handling
  useEffect(() => {
    if (!isAuthenticated || isSessionLocked) return;
    let disposed = false;
    let teardown: (() => void) | undefined;

    void bindNativePushListeners({
      onForegroundNotification: ({ title, body, route }) => {
        if (disposed) return;
        hapticSelection();
        playSound('notificationPing');
        void refreshUnreadCount();
        toast.info(title, {
          description: body || undefined,
          action: route
            ? {
                label: 'Open',
                onClick: () => navigate(route),
              }
            : undefined,
        });
      },
      onNotificationTap: ({ route }) => {
        if (disposed) return;
        void refreshUnreadCount();
        if (route) navigate(route);
      },
    }).then((cleanup) => {
      if (disposed) cleanup();
      else teardown = cleanup;
    });

    // Respects non-nagging rule: asks OS notification permission at most once on first sign-in
    void ensureNativePushRegistration({ requestIfNeeded: true });

    return () => {
      disposed = true;
      teardown?.();
    };
  }, [isAuthenticated, isSessionLocked, navigate, refreshUnreadCount]);

  const prevPath = prevPathRef.current;
  let topDir = 0;
  if (prevPath !== location.pathname) {
    const prevRank = TOP_LEVEL_RANK[prevPath];
    const nextRank = TOP_LEVEL_RANK[location.pathname];
    if (navigationType === 'POP') {
      topDir = -1;
    } else if (prevRank !== undefined && nextRank !== undefined) {
      topDir = nextRank >= prevRank ? 1 : -1;
    } else {
      topDir = 1;
    }
  }

  useEffect(() => {
    prevPathRef.current = location.pathname;
  }, [location.pathname]);

  const handleRevealStart = useCallback(() => {
    setSplashCovering(false);
  }, []);

  return (
    <>
      <AppLaunchSplash isAuthLoading={isLoading} onRevealStart={handleRevealStart} />
      <SessionTimeoutGuard />
      <Toaster
        position="top-center"
        richColors
        toastOptions={{
          className: 'text-xs font-semibold rounded-2xl',
        }}
      />
      <Suspense fallback={<RouteSkeletonFallback />}>
        <Routes>
          <Route
            path="/welcome"
            element={
              <TopLevelScreenTransition direction={topDir} splashCovering={splashCovering}>
                <WelcomeScreen />
              </TopLevelScreenTransition>
            }
          />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <TopLevelScreenTransition direction={topDir} splashCovering={splashCovering}>
                  <LoginScreen />
                </TopLevelScreenTransition>
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/qr-login"
            element={
              <TopLevelScreenTransition direction={topDir} splashCovering={splashCovering}>
                <QrLoginScreen />
              </TopLevelScreenTransition>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <TopLevelScreenTransition direction={topDir} splashCovering={splashCovering}>
                  <RegisterScreen />
                </TopLevelScreenTransition>
              </PublicOnlyRoute>
            }
          />

          <Route
            element={
              <ProtectedMobileRoute>
                <MobileShell
                  key={user?.id || 'student'}
                  splashCovering={splashCovering}
                  keepAliveTabs={KEEP_ALIVE_TAB_PANELS}
                />
              </ProtectedMobileRoute>
            }
          >
            <Route path="/home" element={null} />
            <Route path="/opportunities" element={<OpportunitiesScreen />} />
            <Route path="/applications" element={null} />
            <Route path="/tracker" element={<TrackerScreen />} />
            <Route path="/vault" element={null} />
            <Route path="/scholar-id" element={null} />
            <Route path="/notifications" element={<NotificationsScreen />} />
            <Route path="/messages" element={<MessagesSupportScreen />} />
            <Route path="/profile" element={<ProfileScreen />} />
            <Route path="/settings" element={<SettingsScreen />} />
            <Route path="/schedule" element={<ScheduleScreen />} />
            <Route path="/more" element={null} />
            <Route path="/announcements" element={<AnnouncementsScreen />} />
            <Route path="/accessibility" element={<AccessibilityScreen />} />
            <Route path="/renewal" element={<RenewalScreen />} />
            <Route path="/history" element={<ScholarshipHistoryScreen />} />
          </Route>

          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
      </Suspense>
    </>
  );
};

export const App: React.FC = () => (
  <ThemeProvider>
    <AuthProvider>
      <RealtimeProvider>
        <BrowserRouter>
          <DesktopShowcaseFrame>
            <AppStage />
          </DesktopShowcaseFrame>
        </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
