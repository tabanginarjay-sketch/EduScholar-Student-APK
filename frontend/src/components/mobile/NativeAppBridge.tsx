import React, { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { isNativeMobileApp } from '../../utils/nativeMobile';
import { useAuth } from '../../context/AuthContext';
import { QCeServicesHomePage } from '../../pages/public/QCeServicesHomePage';

/**
 * Configures native Android status bar, splash screen, and hardware back button
 * when running inside the Capacitor APK. Does nothing on standard web browsers.
 */
export const NativeAppBridge: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!isNativeMobileApp()) return;

    StatusBar.setBackgroundColor({ color: '#0D1F3F' }).catch(() => {});
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    SplashScreen.hide().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isNativeMobileApp()) return;

    let removeListener: (() => Promise<void>) | undefined;

    CapApp.addListener('backButton', ({ canGoBack }) => {
      const rootPaths = ['/dashboard', '/login', '/'];
      if (canGoBack && !rootPaths.includes(location.pathname)) {
        navigate(-1);
      } else {
        CapApp.minimizeApp().catch(() => {
          CapApp.exitApp().catch(() => {});
        });
      }
    })
      .then((handle) => {
        removeListener = () => handle.remove();
      })
      .catch(() => {});

    return () => {
      if (removeListener) {
        removeListener().catch(() => {});
      }
    };
  }, [navigate, location.pathname]);

  return null;
};

/**
 * Root route gate:
 * - Web browser: renders the full GovServe QC eServices homepage unchanged.
 * - Android APK: boots directly into the Student-only flow (/dashboard or /login).
 */
export const NativeEntryGate: React.FC = () => {
  const { isAuthenticated } = useAuth();

  if (isNativeMobileApp()) {
    return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
  }

  return <QCeServicesHomePage />;
};
