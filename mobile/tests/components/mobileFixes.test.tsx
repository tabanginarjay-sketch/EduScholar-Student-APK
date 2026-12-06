import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { StudentUser } from '../../src/types';

const mockEndpoints = vi.hoisted(() => ({
  checkServerHealth: vi.fn(),
  getCurrentUser: vi.fn(),
  loginRequest: vi.fn(),
  verifyLoginOtp: vi.fn(),
  resendOtp: vi.fn(),
  updateLegacyPassword: vi.fn(),
  loginWithMpin: vi.fn(),
  setupMpin: vi.fn(),
  disableMpin: vi.fn(),
  getMyPasskeys: vi.fn(),
  revokeMyPasskey: vi.fn(),
  getTrustedDevices: vi.fn(),
  revokeTrustedDevice: vi.fn(),
  getNotifications: vi.fn(),
  getStudentProfile: vi.fn(),
  getStudentApplications: vi.fn(),
}));

const mockPasskeyUtils = vi.hoisted(() => ({
  checkPasskeyCapability: vi.fn(),
  signInWithPasskey: vi.fn(),
  enrollDevicePasskey: vi.fn(),
}));

const mockNativeBars = vi.hoisted(() => ({
  syncSystemBarsAppearance: vi.fn(),
}));

vi.mock('../../src/api/endpoints', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/endpoints')>();
  return {
    ...actual,
    ...mockEndpoints,
  };
});

vi.mock('../../src/utils/passkeyAuth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/passkeyAuth')>();
  return {
    ...actual,
    checkPasskeyCapability: mockPasskeyUtils.checkPasskeyCapability,
    signInWithPasskey: mockPasskeyUtils.signInWithPasskey,
    enrollDevicePasskey: mockPasskeyUtils.enrollDevicePasskey,
  };
});

vi.mock('../../src/utils/nativeSystemBars', () => ({
  syncSystemBarsAppearance: mockNativeBars.syncSystemBarsAppearance,
  LIGHT_SYSTEM_BG: '#EEF4FD',
  DARK_SYSTEM_BG: '#060D1C',
}));

import { ThemeProvider } from '../../src/context/ThemeContext';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { RealtimeProvider } from '../../src/context/RealtimeContext';
import { LoginScreen } from '../../src/screens/LoginScreen';
import { SettingsScreen } from '../../src/screens/SettingsScreen';
import { MobileShell } from '../../src/components/MobileShell';
import { PullToRefresh } from '../../src/components/MotionPrimitives';
import { TOKEN_KEY } from '../../src/api/client';
import { saveLocalPasskeyHint, getLocalPasskeyHint } from '../../src/utils/passkeyAuth';
import { saveQuickProfile, getQuickProfile } from '../../src/utils/quickUnlock';

const SYNTHETIC_STUDENT: StudentUser = {
  id: 901,
  name: 'Elena Synthetic Scholar',
  email: 'synthetic.scholar@qcu.edu.ph',
  role: 'student',
  student_id: 'EDU-2026-0901',
};

const SECOND_STUDENT: StudentUser = {
  id: 902,
  name: 'Marco Second Scholar',
  email: 'marco.second@qcu.edu.ph',
  role: 'student',
  student_id: 'EDU-2026-0902',
};

const AuthSwitchHarness: React.FC<{ nextUser: StudentUser }> = ({ nextUser }) => {
  const { completeSession, logout } = useAuth();
  return (
    <div>
      <button type="button" onClick={() => completeSession('student-b-jwt', nextUser)}>
        Sign In Second Student
      </button>
      <button type="button" onClick={() => logout()}>
        Trigger Logout
      </button>
    </div>
  );
};

describe('Mobile Fixes: Header Cleanup, 3-Mode Theme, Pull-to-Refresh & Conditional Login Visibility (9 Scenarios)', () => {
  let darkMediaMatches = false;
  let mediaListeners: Array<(ev: { matches: boolean }) => void> = [];

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.classList.remove('dark');

    darkMediaMatches = false;
    mediaListeners = [];
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes('prefers-color-scheme: dark') ? darkMediaMatches : false,
        media: query,
        onchange: null,
        addEventListener: (_event: string, cb: (ev: { matches: boolean }) => void) => {
          if (query.includes('prefers-color-scheme: dark')) mediaListeners.push(cb);
        },
        removeEventListener: (_event: string, cb: (ev: { matches: boolean }) => void) => {
          mediaListeners = mediaListeners.filter((l) => l !== cb);
        },
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      })),
    });

    mockEndpoints.checkServerHealth.mockResolvedValue({ status: 200, data: { status: 'online' } });
    mockEndpoints.getCurrentUser.mockResolvedValue({ data: { user: SYNTHETIC_STUDENT } });
    mockEndpoints.getMyPasskeys.mockResolvedValue({ data: { passkeys: [] } });
    mockEndpoints.getTrustedDevices.mockResolvedValue({ data: { devices: [] } });
    mockEndpoints.getNotifications.mockResolvedValue({ data: { notifications: [] } });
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
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('removes refresh and light/dark theme buttons from app headers (LoginScreen & MobileShell)', async () => {
    const { unmount } = render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(
      screen.queryByRole('button', { name: /Switch to dark mode|Switch to light mode|Toggle dark mode/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refresh/i })).not.toBeInTheDocument();
    unmount();

    localStorage.setItem(TOKEN_KEY, 'valid-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));

    render(
      <ThemeProvider>
        <AuthProvider>
          <RealtimeProvider>
            <MemoryRouter initialEntries={['/tracker']}>
              <MobileShell title="Application Tracker" subtitle="6-stage review progress">
                <div>Tracker body</div>
              </MobileShell>
            </MemoryRouter>
          </RealtimeProvider>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.queryByRole('button', { name: /Toggle dark mode|Switch to/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Refresh/i })).not.toBeInTheDocument();
  });

  it('supports Pull-to-Refresh gesture and prevents duplicate concurrent refresh requests', async () => {
    let resolveRefresh!: () => void;
    const onRefresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve;
        })
    );

    const { container } = render(
      <ThemeProvider>
        <PullToRefresh onRefresh={onRefresh}>
          <div>Pullable Content</div>
        </PullToRefresh>
      </ThemeProvider>
    );

    const wrapper = container.firstElementChild as HTMLElement;
    fireEvent.touchStart(wrapper, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 260 }] });
    fireEvent.touchEnd(wrapper);

    expect(onRefresh).toHaveBeenCalledTimes(1);

    fireEvent.touchStart(wrapper, { touches: [{ clientY: 100 }] });
    fireEvent.touchMove(wrapper, { touches: [{ clientY: 260 }] });
    fireEvent.touchEnd(wrapper);

    expect(onRefresh).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveRefresh();
    });

    await waitFor(() => {
      expect(screen.getByText(/Updated/i)).toBeInTheDocument();
    });
  });

  it('defaults to Light Mode on fresh install, persists Dark Mode, and supports System Default OS syncing', async () => {
    localStorage.setItem(TOKEN_KEY, 'valid-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));

    const user = userEvent.setup();
    const { unmount } = render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <SettingsScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const lightRadio = screen.getByRole('radio', { name: /Light Mode/i });
    const darkRadio = screen.getByRole('radio', { name: /Dark Mode/i });
    const systemRadio = screen.getByRole('radio', { name: /System Default/i });

    // First-time install defaults to Light Mode even if OS toggles dark
    expect(lightRadio).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Switch to System Default -> follows OS color-scheme changes
    await user.click(systemRadio);
    expect(systemRadio).toHaveAttribute('aria-checked', 'true');
    act(() => {
      darkMediaMatches = true;
      mediaListeners.forEach((cb) => cb({ matches: true }));
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(mockNativeBars.syncSystemBarsAppearance).toHaveBeenCalledWith('dark');

    // Switch back to Light Mode
    await user.click(lightRadio);
    expect(lightRadio).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(localStorage.getItem('eduscholar_mobile_theme')).toBe('light');

    // Switch to Dark Mode and verify persistence across restart
    await user.click(darkRadio);
    expect(darkRadio).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('eduscholar_mobile_theme')).toBe('dark');
    unmount();

    darkMediaMatches = false;
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/settings']}>
            <SettingsScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );
    expect(screen.getByRole('radio', { name: /Dark Mode/i })).toHaveAttribute('aria-checked', 'true');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('Scenario 1 (Fresh install): hides Quick Login, Biometrics, and MPIN while keeping standard login, Forgot Password, QR & Register', async () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(mockPasskeyUtils.checkPasskeyCapability).toHaveBeenCalled());

    expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Fingerprint/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('biometric-fallback-notice')).not.toBeInTheDocument();

    expect(screen.getByLabelText(/Email Address/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password$/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Forgot password\?/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In to Portal/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan Scholar ID QR/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Create Student Account/i })).toBeInTheDocument();
  });

  it('Scenario 2 (First login without enrolled Quick Login methods): keeps Quick Login hidden after logout', async () => {
    saveQuickProfile({ ...SYNTHETIC_STUDENT, mpinEnabled: false });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(mockPasskeyUtils.checkPasskeyCapability).toHaveBeenCalled());

    expect(screen.queryByText(/Quick Unlock Ready/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Fingerprint/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In to Portal/i })).toBeInTheDocument();
  });

  it('Scenario 3 (MPIN enrolled only): shows MPIN only (no Biometrics), handles delete, wrong PIN, duplicate guard & verified unlock', async () => {
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: true,
      deviceToken: 'paired-token-xyz',
    });

    mockEndpoints.loginWithMpin.mockRejectedValueOnce({
      response: {
        status: 401,
        data: { message: 'Incorrect MPIN. 4 attempt(s) remaining.' },
      },
    });

    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(mockPasskeyUtils.checkPasskeyCapability).toHaveBeenCalled());

    expect(screen.getByRole('button', { name: 'MPIN Login' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Fingerprint/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'MPIN Login' }));
    expect(await screen.findByText(/Enter Your 4-Digit MPIN/i)).toBeInTheDocument();

    // Test digit entry + delete
    await user.click(screen.getByRole('button', { name: '1' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: 'Delete digit' }));
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '9' }));
    await user.click(screen.getByRole('button', { name: '9' }));

    await waitFor(() => {
      expect(screen.getByText(/Incorrect MPIN\. 4 attempt\(s\) remaining\./i)).toBeInTheDocument();
    });
    expect(mockEndpoints.loginWithMpin).toHaveBeenCalledWith({
      email: SYNTHETIC_STUDENT.email,
      mpin: '1999',
      deviceToken: 'paired-token-xyz',
    });

    // Pending submit locks keypad & prevents duplicate submissions
    let resolveLogin!: (v: any) => void;
    mockEndpoints.loginWithMpin.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        })
    );

    await user.click(screen.getByRole('button', { name: '4' }));
    await user.click(screen.getByRole('button', { name: '8' }));
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: '9' }));

    expect(await screen.findByText(/Verifying MPIN/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '4' })).toBeDisabled();
    expect(mockEndpoints.loginWithMpin).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveLogin({
        data: {
          success: true,
          token: 'verified-mpin-jwt',
          user: { ...SYNTHETIC_STUDENT, mpinEnabled: true },
        },
      });
    });

    await waitFor(() => {
      expect(localStorage.getItem(TOKEN_KEY)).toBe('verified-mpin-jwt');
    });
  });

  it('Scenario 4 (Biometrics enrolled only): shows Biometrics only (no MPIN) and completes verified sign-in', async () => {
    saveQuickProfile({ ...SYNTHETIC_STUDENT, mpinEnabled: false });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Android Phone (Fingerprint)',
      email: SYNTHETIC_STUDENT.email,
    });
    mockPasskeyUtils.signInWithPasskey.mockResolvedValue({
      token: 'verified-passkey-jwt',
      user: SYNTHETIC_STUDENT,
    });

    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    const bioBtn = await screen.findByRole('button', { name: /Sign in with Fingerprint/i });
    expect(bioBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();

    await user.click(bioBtn);
    await waitFor(() => {
      expect(mockPasskeyUtils.signInWithPasskey).toHaveBeenCalledWith(SYNTHETIC_STUDENT.email);
      expect(localStorage.getItem(TOKEN_KEY)).toBe('verified-passkey-jwt');
    });
  });

  it('Scenario 5 & 6 (Both enrolled + logout retention): shows both Biometrics and MPIN after logout', async () => {
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: true,
      deviceToken: 'paired-token-both-999',
    });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Android Phone (Fingerprint)',
      email: SYNTHETIC_STUDENT.email,
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(await screen.findByRole('button', { name: /Sign in with Fingerprint/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MPIN Login' })).toBeInTheDocument();
  });

  it('Scenario 7 (Account switching): hides Account A methods on Switch Account, typing a different email, and signing in as Account B', async () => {
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: true,
      deviceToken: 'student-a-paired-token',
    });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Student A Phone',
      email: SYNTHETIC_STUDENT.email,
    });

    const user = userEvent.setup();
    const { unmount } = render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(await screen.findByRole('button', { name: /Sign in with Fingerprint/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MPIN Login' })).toBeInTheDocument();

    // 7a: Typing a different student's email hides Student A's Quick Login options immediately
    await user.click(screen.getByRole('button', { name: /Password & OTP/i }));
    const emailInput = screen.getByLabelText(/Email Address/i);
    await user.clear(emailInput);
    await user.type(emailInput, SECOND_STUDENT.email);

    expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign in with Fingerprint/i })).not.toBeInTheDocument();

    // 7b: Explicit Switch Account wipes all Student A local credentials
    await user.clear(emailInput);
    await user.type(emailInput, SYNTHETIC_STUDENT.email);
    await user.click(screen.getByRole('button', { name: /Quick Unlock/i }));
    await user.click(screen.getByRole('button', { name: /Switch or forget account/i }));

    expect(getQuickProfile()).toBeNull();
    expect(getLocalPasskeyHint()).toBeNull();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sign in with Fingerprint/i })).not.toBeInTheDocument();
    unmount();

    // 7c: Signing in as Student B while Student A's local hints existed clears Student A's hints
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: true,
      deviceToken: 'student-a-paired-token',
    });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Student A Phone',
      email: SYNTHETIC_STUDENT.email,
    });

    const { unmount: unmountSwitch } = render(
      <AuthProvider>
        <AuthSwitchHarness nextUser={SECOND_STUDENT} />
      </AuthProvider>
    );
    await user.click(screen.getByRole('button', { name: 'Sign In Second Student' }));
    await user.click(screen.getByRole('button', { name: 'Trigger Logout' }));
    unmountSwitch();

    expect(getQuickProfile()?.email).toBe(SECOND_STUDENT.email);
    expect(getQuickProfile()?.mpinEnabled).toBe(false);
    expect(getLocalPasskeyHint()).toBeNull();
  });

  it('Scenario 8 (Removed or invalid credential): hides MPIN on requiresReEnroll and hides Biometrics when passkey is revoked', async () => {
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: true,
      deviceToken: 'revoked-mpin-token',
    });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Revoked Passkey',
      email: SYNTHETIC_STUDENT.email,
    });

    mockEndpoints.loginWithMpin.mockRejectedValueOnce({
      response: {
        status: 401,
        data: { requiresReEnroll: true, message: 'MPIN pairing expired on server.' },
      },
    });
    mockPasskeyUtils.signInWithPasskey.mockRejectedValueOnce({
      response: {
        status: 404,
        data: { message: 'No saved passkey registered for this account.' },
      },
    });

    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(await screen.findByRole('button', { name: /Sign in with Fingerprint/i })).toBeInTheDocument();

    // Revoked MPIN -> clears pairing & hides MPIN button immediately
    await user.click(screen.getByRole('button', { name: 'MPIN Login' }));
    expect(await screen.findByText(/Enter Your 4-Digit MPIN/i)).toBeInTheDocument();
    for (const d of ['4', '8', '2', '9']) {
      await user.click(screen.getByRole('button', { name: d }));
    }

    await waitFor(() => {
      expect(screen.getByText(/MPIN pairing expired on server\./i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    });

    // Revoked Passkey -> clears local hint & hides Biometrics button + Quick Login divider immediately
    await user.click(screen.getByRole('button', { name: /Sign in with Fingerprint/i }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /Sign in with Fingerprint/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    });
  });

  it('Scenario 9 (Unsupported biometric hardware): hides unusable Biometrics button and displays clear fallback guidance', async () => {
    saveQuickProfile(SYNTHETIC_STUDENT, {
      mpinEnabled: false,
    });
    saveLocalPasskeyHint({
      enrolledAt: '2026-12-02T08:00:00Z',
      deviceName: 'Previously Enrolled Device',
      email: SYNTHETIC_STUDENT.email,
    });
    mockPasskeyUtils.checkPasskeyCapability.mockResolvedValue({
      supported: false,
      platformAuthenticator: false,
      platform: 'other',
      biometricLabel: 'Biometric Passkey',
      shortLabel: 'Passkey',
      buttonLabel: 'Sign in with Passkey',
      deviceDefaultName: 'Unsupported Device',
      reasonIfUnsupported: 'This browser does not support biometric passkeys yet.',
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login']}>
            <LoginScreen />
          </MemoryRouter>
        </AuthProvider>
      </ThemeProvider>
    );

    expect(await screen.findByTestId('biometric-fallback-notice')).toHaveTextContent(
      /This browser does not support biometric passkeys yet\./i
    );
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Passkey/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In to Portal/i })).toBeInTheDocument();
  });
});
