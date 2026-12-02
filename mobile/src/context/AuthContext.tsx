import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { TOKEN_KEY, SESSION_EXPIRED_EVENT } from '../api/client';
import { toFriendlyErrorMessage } from '../utils/friendlyError';
import { hapticSuccess, hapticError } from '../utils/serverConfig';
import {
  getCurrentUser,
  loginRequest as apiLoginRequest,
  verifyLoginOtp,
  resendOtp as apiResendOtp,
  registerStudent,
  updateStudentProfile,
  updateLegacyPassword as apiUpdateLegacyPassword,
  loginWithMpin as apiLoginWithMpin,
} from '../api/endpoints';
import { saveQuickProfile, clearMpinPairing, clearQuickProfile } from '../utils/quickUnlock';
import {
  touchSessionActivity,
  clearSessionActivity,
  isSessionIdleExpired,
  getSavedSessionTimeoutMs,
  saveSessionTimeoutNotice,
  clearSessionTimeoutNotice,
} from '../utils/sessionTimeout';
import type { StudentUser } from '../types';

const USER_KEY = 'eduscholar_mobile_user';
const POST_LOGIN_TARGET_STORAGE_KEY = 'eduscholar_post_login_target';

function readInitialSession(): { token: string | null; user: StudentUser | null } {
  try {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (!savedToken) return { token: null, user: null };

    // Enforce inactivity timeout immediately on app open/resume before mounting any protected route
    if (isSessionIdleExpired()) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      localStorage.setItem('eduscholar_mobile_onboarded', '1');
      clearSessionActivity();
      saveSessionTimeoutNotice({
        reason: 'timeout',
        minutes: Math.round(getSavedSessionTimeoutMs() / 60000),
        at: Date.now(),
      });
      return { token: null, user: null };
    }

    const savedUserRaw = localStorage.getItem(USER_KEY);
    const savedUser = savedUserRaw ? (JSON.parse(savedUserRaw) as StudentUser) : null;
    return { token: savedToken, user: savedUser };
  } catch {
    return { token: null, user: null };
  }
}

interface LoginResult {
  requireOtp?: boolean;
  mustResetPassword?: boolean;
  reason?: string;
  signedIn?: boolean;
  message?: string;
}

interface AuthContextValue {
  user: StudentUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  requestLogin: (email: string, password: string) => Promise<LoginResult>;
  confirmOtp: (email: string, otp: string) => Promise<boolean>;
  resendCode: (email: string) => Promise<boolean>;
  register: (name: string, email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  upgradeLegacyPassword: (email: string, currentPassword: string, newPassword: string) => Promise<boolean>;
  unlockWithMpin: (email: string, mpin: string, deviceToken: string) => Promise<boolean>;
  completeSession: (nextToken: string, nextUser: StudentUser) => void;
  refreshUser: () => Promise<void>;
  saveProfile: (payload: Partial<StudentUser>) => Promise<boolean>;
  logout: () => void;
  lockSessionNow: (reason?: 'manual' | 'timeout', returnPath?: string) => void;
  forgetDeviceProfile: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialSessionRef = useRef<{ token: string | null; user: StudentUser | null } | null>(null);
  if (initialSessionRef.current === null) {
    initialSessionRef.current = readInitialSession();
  }

  const [token, setToken] = useState<string | null>(initialSessionRef.current.token);
  const [user, setUser] = useState<StudentUser | null>(initialSessionRef.current.user);

  const [isLoading, setIsLoading] = useState<boolean>(Boolean(initialSessionRef.current.token));
  const expiredToastGuardRef = useRef<number>(0);

  const persistSession = useCallback((nextToken: string, nextUser: StudentUser) => {
    if (nextUser.role && nextUser.role !== 'student') {
      throw new Error(
        'This Android app is for EduScholar Student accounts only. Please use the GovServe Web Portal for Staff/Admin roles.'
      );
    }
    localStorage.setItem(TOKEN_KEY, nextToken);
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    localStorage.setItem('eduscholar_mobile_onboarded', '1');
    touchSessionActivity();
    clearSessionTimeoutNotice();
    saveQuickProfile(nextUser);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch { }
    clearSessionActivity();
    setToken(null);
    setUser(null);
  }, []);

  const lockSessionNow = useCallback(
    (reason: 'manual' | 'timeout' = 'manual', returnPath?: string) => {
      try {
        localStorage.setItem('eduscholar_mobile_onboarded', '1');
        if (
          returnPath &&
          returnPath.startsWith('/') &&
          !['/login', '/welcome', '/register', '/qr-login'].some((p) => returnPath.startsWith(p))
        ) {
          sessionStorage.setItem(POST_LOGIN_TARGET_STORAGE_KEY, returnPath);
        }
      } catch {
        // ignore storage errors
      }
      saveSessionTimeoutNotice({
        reason,
        minutes: Math.round(getSavedSessionTimeoutMs() / 60000),
        at: Date.now(),
      });
      logout();
    },
    [logout]
  );

  const forgetDeviceProfile = useCallback(() => {
    clearQuickProfile();
    logout();
  }, [logout]);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await getCurrentUser();
      if (res.data?.user) {
        if (res.data.user.role !== 'student') {
          logout();
          return;
        }
        setUser(res.data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
        saveQuickProfile(res.data.user);
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        logout();
      }
    } finally {
      setIsLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const onSessionExpired = () => {
      try {
        localStorage.setItem('eduscholar_mobile_onboarded', '1');
      } catch {}
      logout();
      const now = Date.now();
      if (now - expiredToastGuardRef.current > 3000) {
        expiredToastGuardRef.current = now;
        toast.error('Your session has expired. Please sign in again.');
      }
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onSessionExpired);
  }, [logout]);

  const requestLogin = async (email: string, password: string): Promise<LoginResult> => {
    const res = await apiLoginRequest(email.trim(), password);
    const data = res.data;

    if (data.requirePasswordReset || data.mustResetPassword) {
      return {
        mustResetPassword: true,
        reason: data.reason,
        message: data.message,
      };
    }

    if (data.token && data.user && !data.requireOtp) {
      persistSession(data.token, data.user);
      return { signedIn: true, message: data.message };
    }

    return { requireOtp: true, message: data.message };
  };

  const confirmOtp = async (email: string, otp: string): Promise<boolean> => {
    const res = await verifyLoginOtp(email.trim(), otp.trim());
    if (res.data?.token && res.data?.user) {
      persistSession(res.data.token, res.data.user);
      hapticSuccess();
      toast.success(`Welcome back, ${res.data.user.name}!`);
      return true;
    }
    return false;
  };

  const resendCode = async (email: string): Promise<boolean> => {
    await apiResendOtp(email.trim(), 'login');
    toast.success('Verification code resent to your email.');
    return true;
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await registerStudent(name.trim(), email.trim(), password);
    return {
      success: Boolean(res.data?.success ?? true),
      message: res.data?.message,
    };
  };

  const upgradeLegacyPassword = async (
    email: string,
    currentPassword: string,
    newPassword: string
  ) => {
    const res = await apiUpdateLegacyPassword(email.trim(), currentPassword, newPassword);
    if (res.data?.token && res.data?.user) {
      persistSession(res.data.token, res.data.user);
      toast.success('Password updated! Signed in.');
      return true;
    }
    toast.success('Password updated! Please sign in.');
    return false;
  };

  const unlockWithMpin = async (email: string, mpin: string, deviceToken: string): Promise<boolean> => {
    try {
      const res = await apiLoginWithMpin({
        email: email.trim(),
        mpin: mpin.trim(),
        deviceToken: deviceToken.trim(),
      });
      if (res.data?.token && res.data?.user) {
        persistSession(res.data.token, res.data.user);
        hapticSuccess();
        toast.success(`Welcome back, ${res.data.user.name}!`);
        return true;
      }
      return false;
    } catch (err: any) {
      if (err?.response?.data?.requiresReEnroll) {
        clearMpinPairing();
      }
      throw err;
    }
  };

  const saveProfile = async (payload: Partial<StudentUser>): Promise<boolean> => {
    try {
      const res = await updateStudentProfile(payload);
      const updated = res.data?.user || { ...(user as StudentUser), ...payload };
      setUser(updated);
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage quota warnings; live backend state is already persisted
      }
      const isAvatarOnly =
        Object.keys(payload).length === 1 && Object.prototype.hasOwnProperty.call(payload, 'avatar');
      hapticSuccess();
      if (isAvatarOnly) {
        toast.success(payload.avatar ? 'Profile photo updated!' : 'Profile photo removed.');
      } else {
        toast.success('Profile updated.');
      }
      return true;
    } catch (err: any) {
      hapticError();
      toast.error(toFriendlyErrorMessage(err, 'Could not update your profile right now.'));
      return false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: Boolean(token && user),
        requestLogin,
        confirmOtp,
        resendCode,
        register,
        upgradeLegacyPassword,
        unlockWithMpin,
        completeSession: persistSession,
        refreshUser,
        saveProfile,
        logout,
        lockSessionNow,
        forgetDeviceProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
