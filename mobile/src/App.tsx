import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { MobileShell } from './components/MobileShell';
import { DesktopShowcaseFrame } from './components/DesktopShowcaseFrame';
import { MobileLoading } from './components/MobilePrimitives';
import { SessionTimeoutGuard } from './components/SessionTimeoutGuard';
import { SessionLockScreen } from './components/SessionLockScreen';

// Eagerly loaded core startup screens for instant first paint
import { LoginScreen, POST_LOGIN_TARGET_KEY } from './screens/LoginScreen';
import { HomeScreen } from './screens/HomeScreen';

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
const ApplicationsScreen = lazy(() =>
  import('./screens/ApplicationsScreen').then((m) => ({ default: m.ApplicationsScreen }))
);
const TrackerScreen = lazy(() =>
  import('./screens/TrackerScreen').then((m) => ({ default: m.TrackerScreen }))
);
const VaultScreen = lazy(() =>
  import('./screens/VaultScreen').then((m) => ({ default: m.VaultScreen }))
);
const ScholarIdScreen = lazy(() =>
  import('./screens/ScholarIdScreen').then((m) => ({ default: m.ScholarIdScreen }))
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
const MoreScreen = lazy(() =>
  import('./screens/MoreScreen').then((m) => ({ default: m.MoreScreen }))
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
  <div className="px-4 py-4 flex-1">
    <MobileLoading label="Loading screen..." cards={3} />
  </div>
);

const BootSplash: React.FC = () => (
  <div className="mobile-shell-frame min-h-[100dvh] hero-navy-mesh text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
    <div className="p-2.5 rounded-3xl bg-white/12 border border-white/22 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.4)]">
      <img
        src="/logo-system.webp"
        alt="GovServe"
        className="h-14 w-14 rounded-full bg-white object-contain p-0.5"
      />
    </div>
    <div>
      <p className="font-heading font-extrabold text-xl tracking-tight">EduScholar</p>
      <p className="text-xs text-blue-200/85 mt-0.5">GovServe • Quezon City Student App</p>
    </div>
    <Loader2 className="h-5 w-5 text-amber-300 animate-spin mt-2" />
  </div>
);

function hasSeenOnboarding(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === '1';
  } catch {
    return true;
  }
}

const ProtectedMobileRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, isSessionLocked } = useAuth();
  if (isLoading) return <BootSplash />;
  if (!isAuthenticated) {
    return <Navigate to={hasSeenOnboarding() ? '/login' : '/welcome'} replace />;
  }
  if (isSessionLocked) {
    return <SessionLockScreen />;
  }
  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <BootSplash />;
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

export const App: React.FC = () => (
  <ThemeProvider>
    <AuthProvider>
      <RealtimeProvider>
        <BrowserRouter>
          <DesktopShowcaseFrame>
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
                <Route path="/welcome" element={<WelcomeScreen />} />
                <Route
                  path="/login"
                  element={
                    <PublicOnlyRoute>
                      <LoginScreen />
                    </PublicOnlyRoute>
                  }
                />
                <Route path="/qr-login" element={<QrLoginScreen />} />
                <Route
                  path="/register"
                  element={
                    <PublicOnlyRoute>
                      <RegisterScreen />
                    </PublicOnlyRoute>
                  }
                />

                <Route
                  element={
                    <ProtectedMobileRoute>
                      <MobileShell />
                    </ProtectedMobileRoute>
                  }
                >
                  <Route path="/home" element={<HomeScreen />} />
                  <Route path="/opportunities" element={<OpportunitiesScreen />} />
                  <Route path="/applications" element={<ApplicationsScreen />} />
                  <Route path="/tracker" element={<TrackerScreen />} />
                  <Route path="/vault" element={<VaultScreen />} />
                  <Route path="/scholar-id" element={<ScholarIdScreen />} />
                  <Route path="/notifications" element={<NotificationsScreen />} />
                  <Route path="/messages" element={<MessagesSupportScreen />} />
                  <Route path="/profile" element={<ProfileScreen />} />
                  <Route path="/settings" element={<SettingsScreen />} />
                  <Route path="/schedule" element={<ScheduleScreen />} />
                  <Route path="/more" element={<MoreScreen />} />
                  <Route path="/announcements" element={<AnnouncementsScreen />} />
                  <Route path="/accessibility" element={<AccessibilityScreen />} />
                  <Route path="/renewal" element={<RenewalScreen />} />
                  <Route path="/history" element={<ScholarshipHistoryScreen />} />
                </Route>

                <Route path="*" element={<Navigate to="/home" replace />} />
              </Routes>
            </Suspense>
          </DesktopShowcaseFrame>
        </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
