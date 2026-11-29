import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { Loader2 } from 'lucide-react';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import { MobileShell } from './components/MobileShell';

import { LoginScreen } from './screens/LoginScreen';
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

const BootSplash: React.FC = () => (
  <div className="mobile-shell-frame min-h-[100dvh] bg-navy text-white flex flex-col items-center justify-center gap-4 px-6 text-center">
    <div className="h-18 w-18 rounded-3xl bg-white/10 p-3 flex items-center justify-center">
      <img src="/logo-system.webp" alt="EduScholar" className="h-full w-full object-contain" />
    </div>
    <div>
      <p className="font-heading font-extrabold text-lg">EduScholar</p>
      <p className="text-xs text-blue-200/80 mt-0.5">Quezon City GovServe Student App</p>
    </div>
    <Loader2 className="h-5 w-5 text-blue-300 animate-spin mt-2" />
  </div>
);

const ProtectedMobileRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <BootSplash />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <BootSplash />;
  if (isAuthenticated) return <Navigate to="/home" replace />;
  return <>{children}</>;
};

export const App: React.FC = () => (
  <ThemeProvider>
    <AuthProvider>
      <RealtimeProvider>
        <BrowserRouter>
          <Toaster
            position="top-center"
            richColors
            toastOptions={{
              className: 'text-xs font-medium rounded-2xl',
            }}
          />
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginScreen />
                </PublicOnlyRoute>
              }
            />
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
            </Route>

            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </BrowserRouter>
      </RealtimeProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
