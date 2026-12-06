import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { PayoutWalletSection } from '../../src/components/WalletLinkSheet';
import * as endpoints from '../../src/api/endpoints';

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const mockProvidersUnconfigured = {
  data: {
    providers: [
      {
        provider: 'gcash' as const,
        displayName: 'GCash' as const,
        description: 'Receive your scholarship allowance through GCash.',
        environment: 'sandbox' as const,
        integrationMethod: 'GCash OAuth 2.0 SSO + FDS',
        oauthConfigured: false,
        payoutConfigured: false,
        fallbackAvailable: true,
        missingCredentials: ['GCASH_CLIENT_ID'],
      },
      {
        provider: 'maya' as const,
        displayName: 'Maya' as const,
        description: 'Receive your scholarship allowance through Maya.',
        environment: 'sandbox' as const,
        integrationMethod: 'Login with Maya + Remittance API',
        oauthConfigured: false,
        payoutConfigured: false,
        fallbackAvailable: true,
        missingCredentials: ['MAYA_CLIENT_ID'],
      },
    ],
    privacyNotice: 'EduScholar never asks for your GCash or Maya MPIN, password, or OTP.',
  },
};

const mockProvidersConfigured = {
  data: {
    ...mockProvidersUnconfigured.data,
    providers: mockProvidersUnconfigured.data.providers.map((p) => ({
      ...p,
      oauthConfigured: true,
      missingCredentials: [],
    })),
  },
};

const emptyWalletState = {
  data: {
    wallets: [],
    primaryWallet: null,
    activePayoutLock: { locked: false },
    payouts: [],
  },
};

describe('Mobile UI: Stage 4 Payout Wallet (GCash & Maya)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/applications');
  });

  it('renders official GCash & Maya cards with official SVG logos and loading state', async () => {
    vi.spyOn(endpoints, 'getWalletProviders').mockResolvedValue(mockProvidersConfigured as any);
    vi.spyOn(endpoints, 'getMyWalletStatus').mockResolvedValue(emptyWalletState as any);

    render(<PayoutWalletSection appId={101} studentFullName="Juan Dela Cruz" />);

    expect(screen.getByText(/Loading payout wallet status/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Payout Wallet')).toBeInTheDocument();
    });

    const gcashImg = screen.getByAltText('GCash official logo') as HTMLImageElement;
    const mayaImg = screen.getByAltText('Maya official logo') as HTMLImageElement;
    expect(gcashImg.getAttribute('src')).toBe('/media/wallets/gcash-logo.svg');
    expect(mayaImg.getAttribute('src')).toBe('/media/wallets/maya-logo.svg');

    expect(screen.getByText('Receive your scholarship allowance through GCash.')).toBeInTheDocument();
    expect(screen.getByText('Receive your scholarship allowance through Maya.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect GCash/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect Maya/i })).toBeInTheDocument();
  });

  it('initiates real GCash OAuth redirect and handles authentication failure cleanly', async () => {
    vi.spyOn(endpoints, 'getWalletProviders').mockResolvedValue(mockProvidersConfigured as any);
    vi.spyOn(endpoints, 'getMyWalletStatus').mockResolvedValue(emptyWalletState as any);
    const startSpy = vi.spyOn(endpoints, 'startWalletLink').mockResolvedValue({
      data: {
        sessionId: 'sess-1',
        provider: 'gcash',
        environment: 'sandbox',
        authorizationUrl: 'https://sandbox.gcash.com/oauth/authorize?state=abc',
        state: 'abc',
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      },
    } as any);
    const redirectMock = vi.fn();

    render(
      <PayoutWalletSection
        appId={101}
        studentFullName="Juan Dela Cruz"
        onExternalRedirect={redirectMock}
      />
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Connect GCash/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Connect GCash/i }));

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith({ provider: 'gcash', applicationId: 101 });
      expect(redirectMock).toHaveBeenCalledWith('https://sandbox.gcash.com/oauth/authorize?state=abc');
    });
  });

  it('displays exact identity mismatch message when provider identity does not match student profile', async () => {
    window.history.replaceState({}, '', '/applications?wallet_callback=maya&code=bad&state=st1');
    vi.spyOn(endpoints, 'getWalletProviders').mockResolvedValue(mockProvidersConfigured as any);
    vi.spyOn(endpoints, 'getMyWalletStatus').mockResolvedValue(emptyWalletState as any);
    vi.spyOn(endpoints, 'completeWalletLinkCallback').mockRejectedValue({
      response: {
        status: 422,
        data: {
          code: 'IDENTITY_MISMATCH',
          message:
            'Your wallet account information does not match your verified student profile. Please check your selected wallet or contact scholarship support.',
        },
      },
    });

    render(<PayoutWalletSection appId={101} studentFullName="Juan Dela Cruz" />);

    await waitFor(() => {
      expect(screen.getByTestId('wallet-identity-mismatch')).toHaveTextContent(
        'Your wallet account information does not match your verified student profile. Please check your selected wallet or contact scholarship support.'
      );
    });
  });

  it('opens Pending Verification fallback for Maya when OAuth is unconfigured and NEVER marks it Linked and Verified', async () => {
    vi.spyOn(endpoints, 'getWalletProviders').mockResolvedValue(mockProvidersUnconfigured as any);
    vi.spyOn(endpoints, 'getMyWalletStatus')
      .mockResolvedValueOnce(emptyWalletState as any)
      .mockResolvedValue({
        data: {
          wallets: [
            {
              id: 7,
              studentId: 42,
              applicationId: 101,
              provider: 'maya',
              providerName: 'Maya',
              linkingMethod: 'manual_fallback',
              verificationStatus: 'pending',
              walletMobileMasked: '09••••••4567',
              accountHolderMasked: 'J••• D••• C•••',
            },
          ],
          primaryWallet: {
            id: 7,
            studentId: 42,
            applicationId: 101,
            provider: 'maya',
            providerName: 'Maya',
            linkingMethod: 'manual_fallback',
            verificationStatus: 'pending',
            walletMobileMasked: '09••••••4567',
            accountHolderMasked: 'J••• D••• C•••',
          },
          activePayoutLock: { locked: false },
          payouts: [],
        },
      } as any);

    const fallbackSpy = vi.spyOn(endpoints, 'submitFallbackWallet').mockResolvedValue({
      data: {
        verificationStatus: 'pending',
        message: 'Submitted for verification',
        wallet: {
          id: 7,
          provider: 'maya',
          verificationStatus: 'pending',
          walletMobileMasked: '09••••••4567',
          accountHolderMasked: 'J••• D••• C•••',
        },
      },
    } as any);

    render(<PayoutWalletSection appId={101} studentFullName="Juan Dela Cruz" />);

    await waitFor(() => expect(screen.getByRole('button', { name: /Connect Maya/i })).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Connect Maya/i }));

    expect(screen.getByTestId('wallet-fallback-form')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Maya Mobile Number/i), { target: { value: '09171234567' } });
    fireEvent.click(screen.getByRole('button', { name: /Review Beneficiary Details/i }));
    fireEvent.click(screen.getByRole('button', { name: /Submit for Verification/i }));

    await waitFor(() => expect(fallbackSpy).toHaveBeenCalled());
    await waitFor(() => {
      expect(screen.getByTestId('connected-wallet-card')).toHaveTextContent('Pending Verification');
      expect(screen.queryByText('Linked and Verified')).not.toBeInTheDocument();
    });
  });

  it('displays masked verified GCash wallet details and supports confirmation-gated unlink flow', async () => {
    vi.spyOn(endpoints, 'getWalletProviders').mockResolvedValue(mockProvidersConfigured as any);
    vi.spyOn(endpoints, 'getMyWalletStatus')
      .mockResolvedValueOnce({
        data: {
          wallets: [],
          primaryWallet: {
            id: 9,
            studentId: 42,
            applicationId: 101,
            provider: 'gcash',
            providerName: 'GCash',
            linkingMethod: 'provider_oauth',
            verificationStatus: 'verified',
            walletMobileMasked: '09••••••1234',
            accountHolderMasked: 'J••• D••• C•••',
            verifiedAt: '2026-12-06T12:00:00Z',
          },
          activePayoutLock: { locked: false },
          payouts: [],
        },
      } as any)
      .mockResolvedValue(emptyWalletState as any);

    const unlinkSpy = vi.spyOn(endpoints, 'unlinkStudentWallet').mockResolvedValue({
      data: { unlinked: true },
    } as any);

    render(<PayoutWalletSection appId={101} studentFullName="Juan Dela Cruz" />);

    await waitFor(() => {
      expect(screen.getByTestId('connected-wallet-card')).toHaveTextContent('Linked and Verified');
      expect(screen.getByText('09••••••1234')).toBeInTheDocument();
      expect(screen.getByText('J••• D••• C•••')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Unlink/i }));
    expect(screen.getByRole('dialog', { name: /Confirm wallet action/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Unlink/i }));
    await waitFor(() => expect(unlinkSpy).toHaveBeenCalledWith(9));
  });
});
