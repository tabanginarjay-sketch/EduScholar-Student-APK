import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider, useAuth } from '../../src/context/AuthContext';
import { ThemeProvider } from '../../src/context/ThemeContext';
import { LoginScreen } from '../../src/screens/LoginScreen';
import { TOKEN_KEY, SESSION_EXPIRED_EVENT } from '../../src/api/client';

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
  getPasskeyRegisterOptions: vi.fn(),
  verifyPasskeyRegistration: vi.fn(),
  getPasskeyLoginOptions: vi.fn(),
  verifyPasskeyLogin: vi.fn(),
}));

const mockPasskeyUtils = vi.hoisted(() => ({
  checkPasskeyCapability: vi.fn(),
  getLocalPasskeyHint: vi.fn(),
  signInWithPasskey: vi.fn(),
}));

vi.mock('../../src/api/endpoints', () => mockEndpoints);
vi.mock('../../src/utils/passkeyAuth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/utils/passkeyAuth')>();
  return {
    ...actual,
    checkPasskeyCapability: mockPasskeyUtils.checkPasskeyCapability,
    getLocalPasskeyHint: mockPasskeyUtils.getLocalPasskeyHint,
    signInWithPasskey: mockPasskeyUtils.signInWithPasskey,
  };
});

const SYNTHETIC_STUDENT = {
  id: 9001,
  name: 'Synthetic Test Scholar',
  email: 'synthetic.scholar@qcu.edu.ph',
  role: 'student',
  student_id: 'TST-2026-9001',
};

const AuthProbe: React.FC = () => {
  const { isAuthenticated, isLoading, user, logout, completeSession } = useAuth();
  return (
    <div>
      <span data-testid="loading">{String(isLoading)}</span>
      <span data-testid="authed">{String(isAuthenticated)}</span>
      <span data-testid="user-email">{user?.email || 'none'}</span>
      <button type="button" onClick={logout}>
        Sign Out
      </button>
      <button
        type="button"
        onClick={() => {
          try {
            completeSession('staff-jwt', {
              id: 2,
              name: 'Admin User',
              email: 'admin@test.local',
              role: 'admin',
            });
          } catch (err: any) {
            (window as any).__lastRoleError = err.message;
          }
        }}
      >
        Attempt Staff Login
      </button>
    </div>
  );
};

describe('Mobile Components: Auth Session Persistence, Expired JWT, Logout & LoginScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    delete (window as any).__lastRoleError;
    mockEndpoints.checkServerHealth.mockResolvedValue({ status: 200, data: { status: 'online' } });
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
    localStorage.clear();
  });

  it('persists student session from localStorage, refreshes user, and clears everything on logout', async () => {
    localStorage.setItem(TOKEN_KEY, 'valid-synthetic-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    mockEndpoints.getCurrentUser.mockResolvedValue({
      data: { user: { ...SYNTHETIC_STUDENT, name: 'Refreshed Synthetic Scholar' } },
    });

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('loading')).toHaveTextContent('false');
    });
    expect(screen.getByTestId('authed')).toHaveTextContent('true');
    expect(screen.getByTestId('user-email')).toHaveTextContent('synthetic.scholar@qcu.edu.ph');
    expect(mockEndpoints.getCurrentUser).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    expect(screen.getByTestId('authed')).toHaveTextContent('false');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(localStorage.getItem('eduscholar_mobile_user')).toBeNull();
  });

  it('immediately clears session when SESSION_EXPIRED_EVENT fires (expired JWT)', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired-jwt');
    localStorage.setItem('eduscholar_mobile_user', JSON.stringify(SYNTHETIC_STUDENT));
    mockEndpoints.getCurrentUser.mockResolvedValue({ data: { user: SYNTHETIC_STUDENT } });

    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('true'));

    act(() => {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    });

    await waitFor(() => expect(screen.getByTestId('authed')).toHaveTextContent('false'));
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('blocks non-student roles (RBAC guard) from entering the mobile student app', async () => {
    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Attempt Staff Login' }));
    expect((window as any).__lastRoleError).toMatch(/Student accounts only/i);
    expect(screen.getByTestId('authed')).toHaveTextContent('false');
  });

  it('keeps fresh LoginScreen clean without Quick Login buttons and shows friendly error on invalid credentials', async () => {
    mockEndpoints.loginRequest.mockRejectedValue({
      response: {
        status: 401,
        data: { message: 'Invalid email or password. 2 attempt(s) remaining before 5-minute lockout.' },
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

    // Fresh install must NOT display Quick Login, Biometrics, or MPIN
    expect(screen.queryByText(/Quick Login/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Fingerprint/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'MPIN Login' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan Scholar ID QR/i })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText(/you@example\.com|email/i), 'synthetic@qcu.edu.ph');
    await user.type(screen.getByPlaceholderText(/password/i), 'WrongPassword!123');
    await user.click(screen.getByRole('button', { name: /Sign In to Portal/i }));

    await waitFor(() => {
      expect(screen.getByText(/Invalid email or password/i)).toBeInTheDocument();
    });
  });

  it('shows MPIN-only Quick Unlock for remembered student with MPIN enrolled and unlocks via 4-digit keypad', async () => {
    localStorage.setItem(
      'eduscholar_quick_profile_v1',
      JSON.stringify({
        email: SYNTHETIC_STUDENT.email,
        name: SYNTHETIC_STUDENT.name,
        mpinEnabled: true,
        deviceToken: 'paired-device-secret-token',
        updatedAt: Date.now(),
      })
    );
    mockEndpoints.loginWithMpin.mockResolvedValue({
      data: {
        success: true,
        token: 'mpin-jwt-token',
        user: { ...SYNTHETIC_STUDENT, mpinEnabled: true },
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

    expect(screen.getByText(/Welcome back, Synthetic/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'MPIN Login' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Biometrics Login|Sign in with Fingerprint/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'MPIN Login' }));
    await waitFor(() => {
      expect(screen.getByText(/Enter Your 4-Digit MPIN/i)).toBeInTheDocument();
    });

    for (const digit of ['4', '8', '2', '9']) {
      await user.click(screen.getByRole('button', { name: digit }));
    }

    await waitFor(() => {
      expect(mockEndpoints.loginWithMpin).toHaveBeenCalledWith({
        email: SYNTHETIC_STUDENT.email,
        mpin: '4829',
        deviceToken: 'paired-device-secret-token',
      });
    });
  });
});
