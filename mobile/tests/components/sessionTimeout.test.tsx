import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { SessionTimeoutGuard } from '../../src/components/SessionTimeoutGuard';
import { LoginScreen } from '../../src/screens/LoginScreen';
import { SettingsScreen } from '../../src/screens/SettingsScreen';
import { TOKEN_KEY } from '../../src/api/client';
import { saveQuickProfile, getQuickProfile } from '../../src/utils/quickUnlock';
import {
  touchSessionActivity,
  getSavedSessionTimeoutMs,
  readSessionTimeoutNotice,
} from '../../src/utils/sessionTimeout';

const mockEndpoints = vi.hoisted(() => ({
  getCurrentUser: vi.fn(),
  loginRequest: vi.fn(),
  verifyLoginOtp: vi.fn(),
  resendOtp: vi.fn(),
  registerStudent: vi.fn(),
  updateStudentProfile: vi.fn(),
  updateLegacyPassword: vi.fn(),
  setupMpin: vi.fn(),
  disableMpin: vi.fn(),
  loginWithMpin: vi.fn(),
  forgotPassword: vi.fn(),
  checkServerHealth: vi.fn(),
  getTrustedDevices: vi.fn(),
  revokeTrustedDevice: vi.fn(),
  getMyPasskeys: vi.fn(),
  revokeMyPasskey: vi.fn(),
}));

const mockPasskeyUtils = vi.hoisted(() => ({
  checkPasskeyCapability: vi.fn(),
  getLocalPasskeyHint: vi.fn(),
  signInWithPasskey: vi.fn(),
  enrollDevicePasskey: vi.fn(),
  clearLocalPasskeyHint: vi.fn(),
}));

vi.mock('../../src/api/endpoints', () => mockEndpoints);
vi.mock('../../src/utils/passkeyAuth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/passkeyAuth')>();
  return {
    ...actual,
    checkPasskeyCapability: mockPasskeyUtils.checkPasskeyCapability,
    getLocalPasskeyHint: mockPasskeyUtils.getLocalPasskeyHint,
    signInWithPasskey: mockPasskeyUtils.signInWithPasskey,
    enrollDevicePasskey: mockPasskeyUtils.enrollDevicePasskey,
    clearLocalPasskeyHint: mockPasskeyUtils.clearLocalPasskeyHint,
  };
});

const SYNTHETIC_STUDENT = {
  id: 9010,
  name: 'Timeout Test Scholar',
  email: 'timeout.scholar@qcu.edu.ph',
  role: 'student',
  student_id: 'TST-2026-9010',
  mpinEnabled: true,
};

const ProtectedProbe: React.FC = () => {
  const { isAuthenticated } = useAuth();
  return <div data-testid="protected-state">{isAuthenticated ? 'signed-in' : 'signed-out'}</div>;
};

describe('Mobile Components: Session Inactivity Timeout Guard, Quick Unlock Preservation & Settings', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockEndpoints.getCurrentUser.mockResolvedValue({ data: { user: SYNTHETIC_STUDENT } });
    mockEndpoints.checkServerHealth.mockResolvedValue({ status: 200, data: { status: 'online' } });
    mockEndpoints.getTrustedDevices.mockResolvedValue({ data: { devices: [] } });
    mockEndpoints.getMyPasskeys.mockResolvedValue({ data: { passkeys: [] } });
    mockPasskeyUtils.getLocalPasskeyHint.mockReturnValue(null);
    mockPasskeyUtils.checkPasskeyCapability.mockResolvedValue({
      supported: true,
      platformAuthenticator: true,
      platform: 'android',
      biometricLabel: 'Fingerprint / Face Unlock',
      shortLabel: 'Fingerprint',
      buttonLabel: 'Sign in with Fingerprint',
      deviceDefaultName: 'Android Phone (Fingerprint)',
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('shows warning countdown before timeout, lets user Stay Signed In, and locks cleanly on full idle while keeping Quick Unlock ready', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));

    localStorage.setItem(TOKEN_KEY, 'active-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    saveQuickProfile(SYNTHETIC_STUDENT, { mpinEnabled: true, deviceToken: 'device-tok-9010' });
    touchSessionActivity(Date.now());

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/tracker']}>
            <SessionTimeoutGuard timeoutMsOverride={120_000} warningWindowMsOverride={30_000} />
            <Routes>
              <Route path="/tracker" element={<ProtectedProbe />} />
              <Route path="/login" element={<LoginScreen />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.getByTestId('protected-state')).toHaveTextContent('signed-in');

    // Advance into the 30-second warning window (91s elapsed -> 29s remaining)
    act(() => {
      vi.advanceTimersByTime(91_000);
    });

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByText('Session Expiring Soon')).toBeInTheDocument();
    expect(screen.getByTestId('session-timeout-countdown')).toHaveTextContent('29s');

    // Tap "Stay Signed In" -> dismisses modal and resets idle timer
    fireEvent.click(screen.getByRole('button', { name: 'Stay Signed In' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('active-jwt');

    // Now remain idle for the full 120 seconds -> auto-locks & redirects to /login with notice
    await act(async () => {
      await vi.advanceTimersByTimeAsync(121_000);
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(getQuickProfile()?.mpinEnabled).toBe(true);
    expect(screen.getByTestId('session-timeout-notice')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MPIN Login' })).toBeInTheDocument();
  });

  it('immediately expires stale sessions on app startup before mounting protected screens', () => {
    const staleAt = Date.now() - 10 * 60 * 1000; // 10 min ago (> default 5 min timeout)
    localStorage.setItem(TOKEN_KEY, 'stale-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    saveQuickProfile(SYNTHETIC_STUDENT, { mpinEnabled: true, deviceToken: 'device-tok-9010' });
    touchSessionActivity(staleAt);

    render(
      <ThemeProvider>
        <AuthProvider>
          <ProtectedProbe />
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.getByTestId('protected-state')).toHaveTextContent('signed-out');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(readSessionTimeoutNotice()?.reason).toBe('timeout');
    expect(getQuickProfile()?.email).toBe(SYNTHETIC_STUDENT.email);
  });

  it('enforces timeout immediately when returning from mobile background / screen-off', () => {
    vi.useFakeTimers();
    const start = new Date('2026-12-02T11:00:00Z').getTime();
    vi.setSystemTime(start);

    localStorage.setItem(TOKEN_KEY, 'bg-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    touchSessionActivity(start);

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/home']}>
            <SessionTimeoutGuard timeoutMsOverride={300_000} warningWindowMsOverride={60_000} />
            <Routes>
              <Route path="/home" element={<ProtectedProbe />} />
              <Route path="/login" element={<div data-testid="login-landed">Login Page</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    // Simulate OS sleeping for 6 minutes without firing interval callbacks, then waking up
    vi.setSystemTime(start + 6 * 60 * 1000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(screen.getByTestId('login-landed')).toBeInTheDocument();
  });

  it('persists Session Auto-Lock preset in Settings and supports manual Lock Now', async () => {
    localStorage.setItem(TOKEN_KEY, 'settings-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    touchSessionActivity(Date.now());

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <Routes>
              <Route path="/settings" element={<SettingsScreen />} />
              <Route path="/login" element={<div data-testid="locked-login">Locked Login</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const radio15m = screen.getByRole('radio', { name: '15m' });
    fireEvent.click(radio15m);
    expect(getSavedSessionTimeoutMs()).toBe(15 * 60 * 1000);

    fireEvent.click(screen.getByRole('button', { name: /Lock Now/i }));
    await waitFor(() => {
      expect(screen.getByTestId('locked-login')).toBeInTheDocument();
    });
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(readSessionTimeoutNotice()?.reason).toBe('manual');
  });
});
