import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { MobileShell } from './components/MobileShell';
import { DesktopShowcaseFrame } from './components/DesktopShowcaseFrame';

import { WelcomeScreen, ONBOARDING_KEY } from './screens/WelcomeScreen';
import { LoginScreen, POST_LOGIN_TARGET_KEY } from './screens/LoginScreen';
import { QrLoginScreen } from './screens/QrLoginScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { HomeScreen } from './screens/HomeScreen';
import { OpportunitiesScreen } from './screens/OpportunitiesScreen';
import { ApplicationsScreen } from './screens/ApplicationsScreen';
import { TrackerScreen } from './screens/TrackerScreen';
import { VaultScreen } from './screens/VaultScreen';
import { ScholarIdScreen } from './screens/ScholarIdScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { MessagesSupportScreen } from './screens/MessagesSupportScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { MoreScreen } from './screens/MoreScreen';
import { AnnouncementsScreen } from './screens/AnnouncementsScreen';
import { AccessibilityScreen } from './screens/AccessibilityScreen';
import { RenewalScreen } from './screens/RenewalScreen';
import { ScholarshipHistoryScreen } from './screens/ScholarshipHistoryScreen';

const BootSplash: React.FC = () => (
  <div className="mobile-shell-frame min-h-[100dvh] hero-navy-mesh text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
    <div className="flex items-center gap-2 bg-white/12 p-3 rounded-3xl border border-white/20">
      <img
        src="/logo-system.webp"
        alt="GovServe"
        className="h-12 w-12 rounded-full bg-white object-contain p-0.5"
      />
      <img
        src="/qc_seal.webp"
        alt="Quezon City"
        className="h-12 w-12 rounded-full bg-white object-contain p-0.5"
      />
    </div>
    <div>
      <p className="font-heading font-extrabold text-xl tracking-tight">EduScholar</p>
      <p className="text-xs text-blue-200/85 mt-0.5">Quezon City GovServe Student App</p>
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
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <BootSplash />;
  if (!isAuthenticated) {
    return <Navigate to={hasSeenOnboarding() ? '/login' : '/welcome'} replace />;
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
            <Toaster
              position="top-center"
              richColors
              toastOptions={{
                className: 'text-xs font-semibold rounded-2xl',
              }}
            />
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
          </DesktopShowcaseFrame>
        </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
