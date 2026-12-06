import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { SessionTimeoutGuard } from '../../src/components/SessionTimeoutGuard';
import { SessionLockScreen } from '../../src/components/SessionLockScreen';
import { SettingsScreen } from '../../src/screens/SettingsScreen';
import { TOKEN_KEY } from '../../src/api/client';
import { saveQuickProfile, getQuickProfile } from '../../src/utils/quickUnlock';
import {
  touchSessionActivity,
  getSavedSessionTimeoutMs,
  isSessionLockedStored,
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
  getPushStatus: vi.fn().mockResolvedValue({ data: { fcmConfigured: false, activeDevices: 0, preferences: {} } }),
  updateNotificationPreferences: vi.fn().mockResolvedValue({ data: { success: true } }),
  registerPushToken: vi.fn().mockResolvedValue({ data: { success: true } }),
  unregisterPushToken: vi.fn().mockResolvedValue({ data: { success: true } }),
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

const ProtectedGateProbe: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isSessionLocked } = useAuth();
  if (!isAuthenticated) return <div data-testid="logged-out-view">Signed Out</div>;
  if (isSessionLocked) return <SessionLockScreen />;
  return (
    <div>
      <div data-testid="protected-state">unlocked-and-signed-in</div>
      {children}
    </div>
  );
};

describe('Mobile Components: GCash-Style Session Lock Screen, MPIN Unlock & Timeout Guard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockEndpoints.getCurrentUser.mockResolvedValue({ data: { user: SYNTHETIC_STUDENT } });
    mockEndpoints.checkServerHealth.mockResolvedValue({ status: 200, data: { status: 'online' } });
    mockEndpoints.getTrustedDevices.mockResolvedValue({ data: { devices: [] } });
    mockEndpoints.getMyPasskeys.mockResolvedValue({ data: { passkeys: [] } });
    mockEndpoints.loginWithMpin.mockResolvedValue({
      data: { success: true, token: 'refreshed-mpin-jwt', user: SYNTHETIC_STUDENT },
    });
    mockEndpoints.setupMpin.mockResolvedValue({
      data: {
        success: true,
        mpinEnabled: true,
        deviceToken: 'newly-paired-device-token',
        email: SYNTHETIC_STUDENT.email,
      },
    });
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

  it('locks into GCash-style 4-digit MPIN screen on inactivity without logging out the account, and unlocks right back in with MPIN', async () => {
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
              <Route path="/tracker" element={<ProtectedGateProbe />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.getByTestId('protected-state')).toHaveTextContent('unlocked-and-signed-in');

    // Advance into 30-second warning window (91s elapsed -> 29s remaining)
    act(() => {
      vi.advanceTimersByTime(91_000);
    });

    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(screen.getByTestId('session-timeout-countdown')).toHaveTextContent('29s');

    // Tap "Stay Signed In" -> dismisses modal and resets idle timer
    fireEvent.click(screen.getByRole('button', { name: 'Stay Signed In' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    // Now remain idle for the full 120 seconds -> locks to PIN screen WITHOUT logging out account!
    await act(async () => {
      await vi.advanceTimersByTimeAsync(121_000);
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBe('active-jwt');
    expect(isSessionLockedStored()).toBe(true);
    expect(screen.getByTestId('session-lock-screen')).toBeInTheDocument();
    expect(screen.getByText('Enter your 4-digit MPIN')).toBeInTheDocument();
    expect(screen.queryByTestId('protected-state')).not.toBeInTheDocument();

    // Enter 4-digit MPIN (2-4-6-8) -> verifies on backend and resumes straight to protected screen
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '4' }));
    fireEvent.click(screen.getByRole('button', { name: '6' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: '8' }));
      await Promise.resolve();
    });

    expect(mockEndpoints.loginWithMpin).toHaveBeenCalledWith({
      email: SYNTHETIC_STUDENT.email,
      mpin: '2468',
      deviceToken: 'device-tok-9010',
    });
    expect(screen.getByTestId('protected-state')).toHaveTextContent('unlocked-and-signed-in');
    expect(isSessionLockedStored()).toBe(false);
  });

  it('lets a student without an MPIN create a 4-digit PIN right on the lock screen and unlock without full logout', async () => {
    const noMpinStudent = { ...SYNTHETIC_STUDENT, mpinEnabled: false };
    mockEndpoints.getCurrentUser.mockResolvedValue({ data: { user: noMpinStudent } });

    localStorage.setItem(TOKEN_KEY, 'active-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(noMpinStudent));
    touchSessionActivity(Date.now() - 3 * 60 * 1000); // > 2 min idle on startup -> locked!

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/home']}>
            <ProtectedGateProbe />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    // Account stayed signed in, locked on startup into first-time PIN setup
    expect(localStorage.getItem(TOKEN_KEY)).toBe('active-jwt');
    expect(screen.getByTestId('session-lock-screen')).toBeInTheDocument();
    expect(screen.getByText('Create Your 4-Digit MPIN')).toBeInTheDocument();

    // Step 1: Enter 4-digit PIN (2-5-7-9)
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));

    expect(screen.getByText('Confirm Your 4-Digit MPIN')).toBeInTheDocument();

    // Step 2: Confirm 4-digit PIN (2-5-7-9) -> calls setupMpin and unlocks!
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    fireEvent.click(screen.getByRole('button', { name: '5' }));
    fireEvent.click(screen.getByRole('button', { name: '7' }));
    fireEvent.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => {
      expect(screen.getByTestId('protected-state')).toHaveTextContent('unlocked-and-signed-in');
    });
    expect(mockEndpoints.setupMpin).toHaveBeenCalledWith('2579');
    expect(getQuickProfile()?.mpinEnabled).toBe(true);
    expect(isSessionLockedStored()).toBe(false);
  });

  it('locks immediately when returning from mobile background / screen-off without wiping the account', () => {
    vi.useFakeTimers();
    const start = new Date('2026-12-02T11:00:00Z').getTime();
    vi.setSystemTime(start);

    localStorage.setItem(TOKEN_KEY, 'bg-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    saveQuickProfile(SYNTHETIC_STUDENT, { mpinEnabled: true, deviceToken: 'device-tok-9010' });
    touchSessionActivity(start);

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/home']}>
            <SessionTimeoutGuard timeoutMsOverride={120_000} warningWindowMsOverride={30_000} />
            <ProtectedGateProbe />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    // Simulate phone screen off for 3 minutes, then waking up
    vi.setSystemTime(start + 3 * 60 * 1000);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBe('bg-jwt');
    expect(screen.getByTestId('session-lock-screen')).toBeInTheDocument();
  });

  it('persists Session Auto-Lock preset in Settings, locks to PIN screen on Lock Now, and only logs out when Switch Account is explicitly clicked', async () => {
    localStorage.setItem(TOKEN_KEY, 'settings-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    saveQuickProfile(SYNTHETIC_STUDENT, { mpinEnabled: true, deviceToken: 'device-tok-9010' });
    touchSessionActivity(Date.now());

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <Routes>
              <Route
                path="/settings"
                element={
                  <ProtectedGateProbe>
                    <SettingsScreen />
                  </ProtectedGateProbe>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    fireEvent.click(screen.getByRole('radio', { name: '15m' }));
    expect(getSavedSessionTimeoutMs()).toBe(15 * 60 * 1000);

    fireEvent.click(screen.getByRole('button', { name: /Lock Now/i }));
    await waitFor(() => {
      expect(screen.getByTestId('session-lock-screen')).toBeInTheDocument();
    });
    // Account is STILL signed in!
    expect(localStorage.getItem(TOKEN_KEY)).toBe('settings-jwt');

    // Only explicit "Log Out / Switch Account" signs out
    fireEvent.click(screen.getByRole('button', { name: /Log Out \/ Switch Account/i }));
    await waitFor(() => {
      expect(screen.getByTestId('logged-out-view')).toBeInTheDocument();
    });
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
