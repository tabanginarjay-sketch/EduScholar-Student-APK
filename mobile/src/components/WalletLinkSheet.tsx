import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ExternalLink,
  Eye,
  RefreshCw,
  Unlink,
  Lock,
  Loader2,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { BottomSheet, MobileButton, StatusPill } from './MobilePrimitives';
import {
  getWalletProviders,
  getMyWalletStatus,
  startWalletLink,
  completeWalletLinkCallback,
  cancelWalletLink,
  submitFallbackWallet,
  unlinkStudentWallet,
  type WalletProviderId,
  type WalletProviderCapability,
  type StudentPayoutWalletRecord,
  type MyWalletStatusResponse,
} from '../api/endpoints';
import { toFriendlyErrorMessage } from '../utils/friendlyError';

const PROVIDER_META: Record<
  WalletProviderId,
  {
    name: 'GCash' | 'Maya';
    logoSrc: string;
    logoAlt: string;
    description: string;
    connectLabel: string;
    logoContainerClass: string;
  }
> = {
  gcash: {
    name: 'GCash',
    logoSrc: '/media/wallets/gcash-logo.svg',
    logoAlt: 'GCash official logo',
    description: 'Receive your scholarship allowance through GCash.',
    connectLabel: 'Connect GCash',
    logoContainerClass: 'bg-white border border-blue-200/80 px-2.5 py-1.5 rounded-xl',
  },
  maya: {
    name: 'Maya',
    logoSrc: '/media/wallets/maya-logo.svg',
    logoAlt: 'Maya official logo',
    description: 'Receive your scholarship allowance through Maya.',
    connectLabel: 'Connect Maya',
    logoContainerClass: 'bg-[#09131B] border border-emerald-400/30 px-2.5 py-1.5 rounded-xl',
  },
};

export interface PayoutWalletSectionProps {
  appId: number | string;
  studentFullName: string;
  isReLink?: boolean;
  onStatusChange?: (wallet: StudentPayoutWalletRecord | null) => void;
  /** Optional redirect override for tests */
  onExternalRedirect?: (url: string) => void;
}

/**
 * Stage 4 — Payout Wallet
 * Genuine GCash & Maya wallet linking via official server-side OAuth2 sessions,
 * with a clearly labeled Pending Verification fallback when provider onboarding
 * credentials are not yet provisioned. Never fakes verification or collects PINs/OTPs.
 */
export const PayoutWalletSection: React.FC<PayoutWalletSectionProps> = ({
  appId,
  studentFullName,
  isReLink = false,
  onStatusChange,
  onExternalRedirect,
}) => {
  const [providers, setProviders] = useState<WalletProviderCapability[]>([]);
  const [privacyNotice, setPrivacyNotice] = useState(
    'EduScholar never asks for your GCash or Maya MPIN, password, or authentication OTP. Beneficiary details are encrypted at rest and used strictly to verify and disburse your scholarship allowance.'
  );
  const [walletState, setWalletState] = useState<MyWalletStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [connectingProvider, setConnectingProvider] = useState<WalletProviderId | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mismatchBanner, setMismatchBanner] = useState<string | null>(null);

  // Fallback submission state (strictly results in verificationStatus: 'pending')
  const [fallbackProvider, setFallbackProvider] = useState<WalletProviderId | null>(null);
  const [fallbackName, setFallbackName] = useState(studentFullName || '');
  const [fallbackMobile, setFallbackMobile] = useState('');
  const [fallbackReviewStep, setFallbackReviewStep] = useState(false);
  const [fallbackBusy, setFallbackBusy] = useState(false);

  // Connected wallet detail / confirmation modals
  const [showDetails, setShowDetails] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'change' | 'unlink' | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [changingWallet, setChangingWallet] = useState(false);

  // Keep latest callback in a ref so parent inline arrows NEVER trigger infinite reload loops
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;

  const loadWalletData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [provRes, meRes] = await Promise.all([
        getWalletProviders(),
        getMyWalletStatus(appId),
      ]);
      setProviders(provRes.data?.providers || []);
      if (provRes.data?.privacyNotice) setPrivacyNotice(provRes.data.privacyNotice);
      setWalletState(meRes.data);
    } catch (err: any) {
      setErrorBanner(
        toFriendlyErrorMessage(err, 'Unable to load payout wallet status right now.')
      );
    } finally {
      if (!silent) setLoading(false);
    }
  }, [appId]);

  useEffect(() => {
    void loadWalletData(false);
  }, [loadWalletData]);

  // Handle OAuth2 callback query params if returning from GCash or Maya authorization (Web & Native Deep Link)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    const runCallbackFromSearch = async (rawSearch: string) => {
      const params = new URLSearchParams(rawSearch);
      const cbProvider = params.get('wallet_callback') as WalletProviderId | null;
      const state = params.get('state');
      const code = params.get('code');
      const oauthError = params.get('error');

      if (!cbProvider || !state || (cbProvider !== 'gcash' && cbProvider !== 'maya')) return;

      setConnectingProvider(cbProvider);
      setErrorBanner(null);
      setMismatchBanner(null);
      try {
        const res = await completeWalletLinkCallback({
          provider: cbProvider,
          state,
          code: code || undefined,
          error: oauthError || undefined,
        });
        if (!active) return;
        toast.success(`${PROVIDER_META[cbProvider].name} wallet linked and verified!`);
        onStatusChangeRef.current?.(res.data.wallet);
        await loadWalletData(true);
      } catch (err: any) {
        if (!active) return;
        const codeTag = err?.response?.data?.code;
        const msg =
          err?.response?.data?.message ||
          toFriendlyErrorMessage(err, 'Wallet authorization could not be completed.');
        if (codeTag === 'IDENTITY_MISMATCH') {
          setMismatchBanner(msg);
        } else {
          setErrorBanner(msg);
        }
      } finally {
        if (active) {
          setConnectingProvider(null);
          const cleanUrl = window.location.pathname;
          window.history.replaceState({}, '', cleanUrl);
        }
      }
    };

    if (window.location.search) {
      void runCallbackFromSearch(window.location.search);
    }

    const onNativeDeepLink = (ev: Event) => {
      const detail = (ev as CustomEvent<{ search?: string }>).detail;
      if (detail?.search) {
        void runCallbackFromSearch(detail.search);
      }
    };

    window.addEventListener('eduscholar:wallet-callback', onNativeDeepLink);
    return () => {
      active = false;
      window.removeEventListener('eduscholar:wallet-callback', onNativeDeepLink);
    };
  }, [loadWalletData]);

  const primaryWallet = walletState?.primaryWallet || null;
  const activePayoutLock = walletState?.activePayoutLock || { locked: false };
  const isVerifiedWallet = primaryWallet?.verificationStatus === 'verified';
  const isPendingWallet = primaryWallet?.verificationStatus === 'pending';
  const isChangePending = primaryWallet?.verificationStatus === 'change_pending_review';

  const handleConnectProvider = async (provider: WalletProviderId) => {
    setErrorBanner(null);
    setMismatchBanner(null);

    if (activePayoutLock.locked) {
      setErrorBanner(
        activePayoutLock.message ||
          'A payout is currently active. Changing your wallet requires scholarship office approval.'
      );
      return;
    }

    const cap = providers.find((p) => p.provider === provider);
    if (cap && !cap.oauthConfigured) {
      // Provider OAuth not yet provisioned -> open clearly labeled Pending Verification fallback
      setFallbackProvider(provider);
      setFallbackName(studentFullName || '');
      setFallbackMobile('');
      setFallbackReviewStep(false);
      return;
    }

    setConnectingProvider(provider);
    try {
      const res = await startWalletLink({ provider, applicationId: appId });
      if (res.data?.authorizationUrl) {
        if (onExternalRedirect) {
          onExternalRedirect(res.data.authorizationUrl);
        } else {
          window.location.assign(res.data.authorizationUrl);
        }
      }
    } catch (err: any) {
      const errData = err?.response?.data;
      if (errData?.code === 'PROVIDER_NOT_CONFIGURED' && errData?.fallbackAvailable) {
        setFallbackProvider(provider);
        setFallbackName(studentFullName || '');
        setFallbackMobile('');
        setFallbackReviewStep(false);
      } else {
        setErrorBanner(
          errData?.message ||
            toFriendlyErrorMessage(err, `Could not start ${PROVIDER_META[provider].name} authorization.`)
        );
      }
    } finally {
      setConnectingProvider(null);
    }
  };

  const handleCancelConnecting = async () => {
    const prov = connectingProvider;
    setConnectingProvider(null);
    try {
      await cancelWalletLink(prov || undefined);
      setErrorBanner('Wallet linking was cancelled.');
    } catch {
      // ignore cancel errors
    }
  };

  const handleFallbackReview = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorBanner(null);
    setMismatchBanner(null);
    const digits = fallbackMobile.replace(/\D/g, '');
    if (fallbackName.trim().length < 3) {
      setErrorBanner('Enter the full registered account holder name on your wallet.');
      return;
    }
    if (!/^09\d{9}$/.test(digits)) {
      setErrorBanner('Enter a valid 11-digit Philippine mobile number starting with 09.');
      return;
    }
    setFallbackReviewStep(true);
  };

  const handleFallbackSubmit = async () => {
    if (!fallbackProvider) return;
    setFallbackBusy(true);
    setErrorBanner(null);
    setMismatchBanner(null);
    try {
      const res = await submitFallbackWallet({
        provider: fallbackProvider,
        accountHolderName: fallbackName.trim(),
        mobileNumber: fallbackMobile.replace(/\D/g, ''),
        applicationId: appId,
      });
      toast.success('Beneficiary details submitted — Pending Verification.');
      setFallbackProvider(null);
      setFallbackReviewStep(false);
      setChangingWallet(false);
      onStatusChangeRef.current?.(res.data.wallet);
      await loadWalletData(true);
    } catch (err: any) {
      const errData = err?.response?.data;
      if (errData?.code === 'IDENTITY_MISMATCH') {
        setMismatchBanner(errData.message);
      } else {
        setErrorBanner(
          errData?.message ||
            toFriendlyErrorMessage(err, 'Could not submit beneficiary wallet details.')
        );
      }
    } finally {
      setFallbackBusy(false);
    }
  };

  const handleConfirmedWalletAction = async () => {
    if (!primaryWallet || !confirmAction) return;
    setActionBusy(true);
    setErrorBanner(null);
    try {
      await unlinkStudentWallet(primaryWallet.id);
      if (confirmAction === 'change') {
        setChangingWallet(true);
        toast.info('Previous wallet unlinked. Select your new payout wallet below.');
      } else {
        toast.success('Payout wallet unlinked.');
      }
      setConfirmAction(null);
      onStatusChangeRef.current?.(null);
      await loadWalletData(true);
    } catch (err: any) {
      const errData = err?.response?.data;
      setConfirmAction(null);
      setErrorBanner(
        errData?.message ||
          toFriendlyErrorMessage(err, 'Unable to update your payout wallet right now.')
      );
      await loadWalletData();
    } finally {
      setActionBusy(false);
    }
  };

  const getProviderCardStatus = (provider: WalletProviderId) => {
    if (primaryWallet && primaryWallet.provider === provider) {
      if (primaryWallet.verificationStatus === 'verified') {
        return { label: 'Linked and Verified', tone: 'success' as const, masked: primaryWallet.walletMobileMasked };
      }
      if (primaryWallet.verificationStatus === 'pending') {
        return { label: 'Pending Verification', tone: 'warning' as const, masked: primaryWallet.walletMobileMasked };
      }
      if (primaryWallet.verificationStatus === 'change_pending_review') {
        return { label: 'Change Pending Review', tone: 'warning' as const, masked: primaryWallet.walletMobileMasked };
      }
    }
    return { label: 'Not Linked', tone: 'neutral' as const, masked: null };
  };

  return (
    <div className="space-y-3.5" data-testid="stage4-payout-wallet">
      {/* Header */}
      <div className="space-y-1">
        <h3 className="font-heading font-extrabold text-[15px] text-foreground">Payout Wallet</h3>
        <p className="text-xs text-muted leading-relaxed">
          Link your preferred wallet to receive your scholarship allowance.
        </p>
      </div>

      {isReLink && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/70 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Previous transfer failed and funds returned to Treasury Vault. Please connect a verified
            wallet matching your student profile.
          </span>
        </div>
      )}

      {/* Identity Mismatch Banner */}
      {mismatchBanner && (
        <div
          role="alert"
          data-testid="wallet-identity-mismatch"
          className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5 leading-relaxed"
        >
          <XCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
          <div className="space-y-1">
            <p className="font-bold text-rose-900 dark:text-rose-100">Identity Verification Mismatch</p>
            <p>{mismatchBanner}</p>
          </div>
        </div>
      )}

      {/* General Error Banner */}
      {errorBanner && (
        <div
          role="alert"
          className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Active Payout Lock Notice */}
      {activePayoutLock.locked && (
        <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
          <Lock className="h-4 w-4 shrink-0 mt-0.5 text-primary" />
          <span>
            {activePayoutLock.message ||
              'A scholarship payout is currently active. Changing your wallet requires scholarship office staff approval.'}
          </span>
        </div>
      )}

      {loading ? (
        <div className="p-5 rounded-2xl border border-border/80 bg-surface-2/40 flex items-center justify-center gap-2 text-xs text-muted">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading payout wallet status...
        </div>
      ) : (
        <>
          {/* Connected / Pending Beneficiary Summary Card */}
          {primaryWallet && !changingWallet && (
            <div
              data-testid="connected-wallet-card"
              className={`rounded-2xl border p-4 space-y-3 ${
                isVerifiedWallet
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300/80 dark:border-emerald-700/60'
                  : 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300/80 dark:border-amber-700/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={PROVIDER_META[primaryWallet.provider].logoContainerClass}>
                    <img
                      src={PROVIDER_META[primaryWallet.provider].logoSrc}
                      alt={PROVIDER_META[primaryWallet.provider].logoAlt}
                      className="h-5 w-auto object-contain"
                    />
                  </div>
                  <span className="font-heading font-extrabold text-sm text-foreground">
                    {PROVIDER_META[primaryWallet.provider].name}
                  </span>
                </div>
                {isVerifiedWallet ? (
                  <StatusPill label="Linked and Verified" tone="success" />
                ) : isChangePending ? (
                  <StatusPill label="Change Pending Review" tone="warning" />
                ) : (
                  <StatusPill label="Pending Verification" tone="warning" />
                )}
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Wallet:</span>
                  <span className="font-mono font-bold text-foreground">
                    {primaryWallet.walletMobileMasked || '09•••••••••'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted">Account Holder:</span>
                  <span className="font-semibold text-foreground">
                    {primaryWallet.accountHolderMasked || '••••'}
                  </span>
                </div>
              </div>

              {isPendingWallet && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed flex items-start gap-1.5">
                  <Clock className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  Submitted via fallback beneficiary form. Status stays Pending Verification until
                  confirmed by the provider or scholarship office.
                </p>
              )}

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowDetails((v) => !v)}
                  className="px-2.5 py-2 rounded-xl border border-border/80 bg-white dark:bg-slate-900 text-[11px] font-bold text-foreground flex items-center justify-center gap-1 cursor-pointer hover:bg-surface-2"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Details
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('change')}
                  className="px-2.5 py-2 rounded-xl border border-border/80 bg-white dark:bg-slate-900 text-[11px] font-bold text-primary flex items-center justify-center gap-1 cursor-pointer hover:bg-surface-2"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Change Wallet
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('unlink')}
                  className="px-2.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-white dark:bg-slate-900 text-[11px] font-bold text-rose-600 flex items-center justify-center gap-1 cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  <Unlink className="h-3.5 w-3.5" />
                  Unlink
                </button>
              </div>

              {showDetails && (
                <div className="p-3 rounded-xl bg-white/90 dark:bg-slate-950/60 border border-border/70 text-[11px] space-y-1 text-muted">
                  <p>
                    <strong className="text-foreground">Linking Method:</strong>{' '}
                    {primaryWallet.linkingMethod === 'provider_oauth'
                      ? 'Official Provider Authorization (OAuth 2.0)'
                      : 'Fallback Beneficiary Submission (Pending Verification)'}
                  </p>
                  <p>
                    <strong className="text-foreground">Verification Status:</strong>{' '}
                    {primaryWallet.verificationStatus}
                  </p>
                  {primaryWallet.verifiedAt && (
                    <p>
                      <strong className="text-foreground">Verified At:</strong>{' '}
                      {new Date(primaryWallet.verifiedAt).toLocaleString()}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Confirmation Dialog for Change / Unlink */}
          {confirmAction && primaryWallet && (
            <div
              role="dialog"
              aria-label="Confirm wallet action"
              className="p-3.5 rounded-2xl border-2 border-amber-400/70 bg-amber-50/90 dark:bg-amber-950/40 space-y-2.5"
            >
              <p className="text-xs font-bold text-foreground">
                {confirmAction === 'change'
                  ? `Change your ${PROVIDER_META[primaryWallet.provider].name} payout wallet?`
                  : `Unlink your ${PROVIDER_META[primaryWallet.provider].name} payout wallet?`}
              </p>
              <p className="text-[11px] text-muted leading-relaxed">
                {activePayoutLock.locked
                  ? 'An active payout is in progress. Proceeding will submit a change request for scholarship office staff approval.'
                  : 'You will need to verify a new wallet before future scholarship allowances can be released.'}
              </p>
              <div className="flex gap-2">
                <MobileButton
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmAction(null)}
                  disabled={actionBusy}
                  className="flex-1"
                >
                  Cancel
                </MobileButton>
                <MobileButton
                  size="sm"
                  variant="danger"
                  onClick={() => void handleConfirmedWalletAction()}
                  disabled={actionBusy}
                  className="flex-1"
                >
                  {actionBusy
                    ? 'Processing...'
                    : confirmAction === 'change'
                    ? 'Confirm Change'
                    : 'Confirm Unlink'}
                </MobileButton>
              </div>
            </div>
          )}

          {/* Connecting / Authorizing state */}
          {connectingProvider && (
            <div className="p-4 rounded-2xl border border-primary/30 bg-blue-50/70 dark:bg-blue-950/30 space-y-2.5 text-center">
              <Loader2 className="h-5 w-5 animate-spin text-primary mx-auto" />
              <p className="text-xs font-bold text-foreground">
                Connecting to {PROVIDER_META[connectingProvider].name}...
              </p>
              <p className="text-[11px] text-muted">
                Redirecting to the official {PROVIDER_META[connectingProvider].name} authorization screen.
              </p>
              <button
                type="button"
                onClick={() => void handleCancelConnecting()}
                className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Cancel authentication
              </button>
            </div>
          )}

          {/* Two Separate Official Provider Cards (GCash & Maya) */}
          {(!primaryWallet || changingWallet) && !fallbackProvider && (
            <div className="grid grid-cols-1 gap-3">
              {(['gcash', 'maya'] as WalletProviderId[]).map((providerId) => {
                const meta = PROVIDER_META[providerId];
                const cap = providers.find((p) => p.provider === providerId);
                const cardStatus = getProviderCardStatus(providerId);
                const isBusy = connectingProvider === providerId;

                return (
                  <div
                    key={providerId}
                    data-testid={`wallet-provider-card-${providerId}`}
                    className="rounded-2xl border border-border/90 bg-white dark:bg-slate-900/80 p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className={meta.logoContainerClass}>
                          <img
                            src={meta.logoSrc}
                            alt={meta.logoAlt}
                            className="h-6 w-auto object-contain"
                          />
                        </div>
                        <div>
                          <p className="font-heading font-extrabold text-sm text-foreground">
                            {meta.name}
                          </p>
                          <p className="text-[11px] text-muted leading-snug mt-0.5">
                            {meta.description}
                          </p>
                        </div>
                      </div>
                      <StatusPill label={cardStatus.label} tone={cardStatus.tone} />
                    </div>

                    {cardStatus.masked && (
                      <p className="text-xs font-mono text-muted">
                        Wallet: <span className="font-bold text-foreground">{cardStatus.masked}</span>
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-muted">
                      <span>
                        {cap?.oauthConfigured
                          ? `Official ${meta.name} OAuth (${cap.environment})`
                          : `Pending ${meta.name} partner onboarding · Fallback verification available`}
                      </span>
                    </div>

                    <MobileButton
                      size="sm"
                      variant={providerId === 'gcash' ? 'primary' : 'navy'}
                      className="w-full"
                      disabled={Boolean(connectingProvider) || activePayoutLock.locked}
                      onClick={() => void handleConnectProvider(providerId)}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Connecting {meta.name}...
                        </>
                      ) : (
                        <>
                          <ExternalLink className="h-3.5 w-3.5" />
                          {meta.connectLabel}
                        </>
                      )}
                    </MobileButton>
                  </div>
                );
              })}
            </div>
          )}

          {/* Clearly Labeled Secure Fallback Verification Form (ONLY when provider OAuth is unavailable) */}
          {fallbackProvider && (
            <div
              data-testid="wallet-fallback-form"
              className="rounded-2xl border border-amber-300/80 bg-amber-50/40 dark:bg-amber-950/20 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={PROVIDER_META[fallbackProvider].logoContainerClass}>
                    <img
                      src={PROVIDER_META[fallbackProvider].logoSrc}
                      alt={PROVIDER_META[fallbackProvider].logoAlt}
                      className="h-5 w-auto object-contain"
                    />
                  </div>
                  <div>
                    <p className="font-heading font-extrabold text-xs text-foreground">
                      {PROVIDER_META[fallbackProvider].name} — Fallback Verification
                    </p>
                    <p className="text-[10.5px] text-amber-800 dark:text-amber-300">
                      Direct provider authorization is awaiting partner credentials
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFallbackProvider(null);
                    setFallbackReviewStep(false);
                    setErrorBanner(null);
                  }}
                  className="text-[11px] font-bold text-muted hover:text-foreground cursor-pointer"
                >
                  Back
                </button>
              </div>

              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-amber-200 dark:border-amber-800/60 text-[11px] text-muted leading-relaxed">
                Submitting your beneficiary details here assigns{' '}
                <strong className="text-amber-700 dark:text-amber-300">Pending Verification</strong>.
                It will <strong>not</strong> be marked verified until confirmed through the
                provider or scholarship office. Never share your wallet PIN, password, or OTP.
              </div>

              {!fallbackReviewStep ? (
                <form onSubmit={handleFallbackReview} className="space-y-3">
                  <div>
                    <label
                      htmlFor="fallback-holder-name"
                      className="block text-[11px] font-bold text-foreground mb-1"
                    >
                      Registered {PROVIDER_META[fallbackProvider].name} Account Holder Name
                    </label>
                    <input
                      id="fallback-holder-name"
                      type="text"
                      value={fallbackName}
                      onChange={(e) => setFallbackName(e.target.value)}
                      placeholder="Full name as registered on wallet"
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/35"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="fallback-mobile"
                      className="block text-[11px] font-bold text-foreground mb-1"
                    >
                      {PROVIDER_META[fallbackProvider].name} Mobile Number
                    </label>
                    <input
                      id="fallback-mobile"
                      type="tel"
                      inputMode="numeric"
                      maxLength={13}
                      value={fallbackMobile}
                      onChange={(e) => setFallbackMobile(e.target.value)}
                      placeholder="0917 123 4567"
                      className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-border text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/35"
                    />
                  </div>
                  <MobileButton type="submit" size="sm" className="w-full">
                    Review Beneficiary Details
                  </MobileButton>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-border text-xs space-y-1.5">
                    <p className="font-bold text-foreground">Review Before Submitting</p>
                    <p className="text-muted">
                      Provider:{' '}
                      <strong className="text-foreground">
                        {PROVIDER_META[fallbackProvider].name}
                      </strong>
                    </p>
                    <p className="text-muted">
                      Account Holder: <strong className="text-foreground">{fallbackName}</strong>
                    </p>
                    <p className="text-muted">
                      Mobile Number:{' '}
                      <strong className="font-mono text-foreground">{fallbackMobile}</strong>
                    </p>
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 font-semibold">
                      Resulting Status: Pending Verification
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <MobileButton
                      size="sm"
                      variant="outline"
                      onClick={() => setFallbackReviewStep(false)}
                      disabled={fallbackBusy}
                      className="flex-1"
                    >
                      Edit
                    </MobileButton>
                    <MobileButton
                      size="sm"
                      variant="primary"
                      onClick={() => void handleFallbackSubmit()}
                      disabled={fallbackBusy}
                      className="flex-1"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {fallbackBusy ? 'Submitting...' : 'Submit for Verification'}
                    </MobileButton>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Privacy & Security Notice */}
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-border/70 flex items-start gap-2 text-[11px] text-muted leading-relaxed">
        <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
        <span>{privacyNotice}</span>
      </div>
    </div>
  );
};

interface WalletLinkSheetProps {
  open: boolean;
  appId: number | string;
  studentFullName: string;
  isReLink?: boolean;
  existingWallet?: any;
  onClose: () => void;
  onVerified: (record: any) => void;
}

/**
 * BottomSheet wrapper used by ApplicationsScreen and TrackerScreen
 * for the Stage 4 Payout Wallet linking & management workflow.
 */
export const WalletLinkSheet: React.FC<WalletLinkSheetProps> = ({
  open,
  appId,
  studentFullName,
  isReLink = false,
  onClose,
  onVerified,
}) => {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={isReLink ? 'Stage 4 · Update Payout Wallet' : 'Stage 4 · Payout Wallet'}
    >
      <PayoutWalletSection
        appId={appId}
        studentFullName={studentFullName}
        isReLink={isReLink}
        onStatusChange={(wallet) => {
          if (wallet) onVerified(wallet);
        }}
      />
    </BottomSheet>
  );
};
