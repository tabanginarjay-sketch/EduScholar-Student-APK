import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isNativeMobileApp } from '../../utils/nativeMobile';
import { Button } from '../ui/Button';
import type { UserRole } from '../../types';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles }) => {
  const { isAuthenticated, role, user, isSessionLocked, logout } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Prevent accessing or mounting any protected route/dashboard while session is locked
  if (isSessionLocked) {
    return null;
  }

  // Enforce Student-only scope inside the Capacitor Android APK
  if (isNativeMobileApp() && role !== 'student') {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-5">
        <div className="w-full max-w-sm rounded-3xl bg-card border border-border p-6 shadow-soft text-center space-y-4">
          <div className="h-12 w-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-heading font-bold text-lg text-foreground">
              Student Mobile App Only
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              This Android app is dedicated to EduScholar student accounts. Staff, Coordinator, Treasury, and Admin portals remain available on the GovServe Web Portal.
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={logout}
            leftIcon={<LogOut className="h-4 w-4" />}
            className="w-full"
          >
            Sign Out &amp; Switch Account
          </Button>
        </div>
      </div>
    );
  }

  // Redirect new student applicants who have not completed basic form to onboarding
  if (
    role === 'student' &&
    user?.hasCompletedBasicForm === false &&
    location.pathname !== '/basic-form'
  ) {
    return <Navigate to="/basic-form" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
};
