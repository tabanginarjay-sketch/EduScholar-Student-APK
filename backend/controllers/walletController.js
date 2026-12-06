// backend/controllers/walletController.js
const userModel = require('../models/userModel');
const walletModel = require('../models/walletModel');
const walletCrypto = require('../services/walletCryptoService');
const { matchStudentIdentity, MISMATCH_USER_MESSAGE } = require('../services/walletIdentityMatcher');
const providerService = require('../services/walletProviderService');

const STAFF_PAYOUT_ROLES = new Set(['admin', 'superadmin', 'staff', 'treasury', 'finance', 'supervisor']);

function isStaffRole(role) {
  return STAFF_PAYOUT_ROLES.has(String(role || '').toLowerCase().trim());
}

function formatWalletResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    studentId: row.student_id,
    applicationId: row.application_id,
    provider: row.provider,
    providerName: row.provider === 'gcash' ? 'GCash' : 'Maya',
    linkingMethod: row.linking_method,
    verificationStatus: row.verification_status,
    walletMobileMasked: row.wallet_mobile_masked,
    accountHolderMasked: row.account_holder_masked,
    identityMatchDetails: row.identity_match_details || {},
    consentGrantedAt: row.consent_granted_at,
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function createWalletController(deps = {}) {
  const users = deps.userModel || userModel;
  const wallets = deps.walletModel || walletModel;
  const providers = deps.providerService || providerService;
  const httpClient = deps.httpClient || globalThis.fetch;

  // GET /api/wallets/providers
  const getProviders = async (req, res) => {
    try {
      const list = providers.getPublicProviderCapabilities();
      return res.json({
        providers: list,
        privacyNotice:
          'EduScholar never asks for your GCash or Maya MPIN, password, or authentication OTP. Beneficiary details are encrypted at rest and used strictly to verify and disburse your scholarship allowance.',
      });
    } catch (err) {
      return res.status(500).json({ message: 'Unable to load wallet provider configuration.' });
    }
  };

  // GET /api/wallets/me
  const getMyWallets = async (req, res) => {
    try {
      const studentId = req.user.id;
      const applicationId = req.query.applicationId ? Number(req.query.applicationId) : null;
      const [records, activePayout, payouts] = await Promise.all([
        wallets.getStudentWallets(studentId, applicationId),
        wallets.hasActivePayoutForStudent(studentId, applicationId),
        wallets.getStudentPayouts(studentId),
      ]);

      const formatted = records.map(formatWalletResponse);
      const primaryWallet =
        formatted.find((w) => w.verificationStatus === 'verified') ||
        formatted.find((w) => w.verificationStatus === 'pending') ||
        formatted.find((w) => w.verificationStatus === 'change_pending_review') ||
        null;

      return res.json({
        wallets: formatted,
        primaryWallet,
        activePayoutLock: activePayout
          ? {
              locked: true,
              transactionReference: activePayout.transaction_reference,
              status: activePayout.status,
              provider: activePayout.provider,
              amount: Number(activePayout.amount),
              message:
                'A scholarship payout is currently active. Changing or unlinking your wallet requires scholarship office approval.',
            }
          : { locked: false },
        payouts,
      });
    } catch (err) {
      console.error('[walletController] getMyWallets error:', err.message);
      return res.status(500).json({ message: 'Unable to load your payout wallet status right now.' });
    }
  };

  // POST /api/wallets/link/start
  const startWalletLinking = async (req, res) => {
    try {
      if (String(req.user.role || '').toLowerCase() !== 'student') {
        return res.status(403).json({ message: 'Only student accounts can link a beneficiary wallet.' });
      }

      const provider = String(req.body?.provider || '').toLowerCase().trim();
      if (!providers.VALID_PROVIDERS.has(provider)) {
        return res.status(400).json({ message: 'Select a supported wallet provider (GCash or Maya).' });
      }

      const studentId = req.user.id;
      const applicationId = req.body?.applicationId ? Number(req.body.applicationId) : null;

      // Prevent wallet change during active payout
      const activePayout = await wallets.hasActivePayoutForStudent(studentId, applicationId);
      if (activePayout) {
        return res.status(409).json({
          code: 'ACTIVE_PAYOUT_LOCK',
          message:
            'A payout is currently in progress. Changing your verified wallet requires scholarship office staff approval.',
        });
      }

      // Prevent duplicate concurrent linking session for the same student/provider
      const existingSession = await wallets.findActiveLinkingSession(studentId, provider);
      if (existingSession) {
        return res.status(409).json({
          code: 'DUPLICATE_LINKING_SESSION',
          sessionId: existingSession.session_id,
          message:
            'A wallet linking session is already active for this provider. Complete or cancel the existing session first.',
        });
      }

      const state = walletCrypto.generateOAuthState();
      const { codeVerifier, codeChallenge, codeChallengeMethod } = walletCrypto.generatePkcePair();

      let authInit;
      try {
        authInit = providers.buildAuthorizationUrl({
          provider,
          state,
          codeChallenge,
          codeChallengeMethod,
          redirectUri: req.body?.redirectUri,
        });
      } catch (cfgErr) {
        if (cfgErr.code === 'PROVIDER_NOT_CONFIGURED') {
          return res.status(424).json({
            code: 'PROVIDER_NOT_CONFIGURED',
            provider,
            fallbackAvailable: true,
            message: cfgErr.message,
          });
        }
        return res.status(400).json({ code: cfgErr.code || 'INVALID_CONFIG', message: cfgErr.message });
      }

      const session = await wallets.createLinkingSession({
        studentId,
        applicationId,
        provider,
        stateHash: walletCrypto.sha256Hex(state),
        pkceVerifierEncrypted: walletCrypto.encryptSecret(codeVerifier),
        redirectUri: authInit.redirectUri,
        ttlSeconds: 600,
      });

      await wallets.recordWalletAudit({
        actorId: req.user.email || studentId,
        actorRole: 'student',
        action: 'WALLET_LINK_SESSION_STARTED',
        studentId,
        applicationId,
        provider,
        metadata: { sessionId: session.session_id, environment: authInit.environment },
      });

      return res.status(201).json({
        sessionId: session.session_id,
        provider,
        environment: authInit.environment,
        authorizationUrl: authInit.authorizationUrl,
        state,
        expiresAt: session.expires_at,
      });
    } catch (err) {
      console.error('[walletController] startWalletLinking error:', err.message);
      return res.status(500).json({ message: 'Unable to start wallet linking session.' });
    }
  };

  // POST /api/wallets/link/callback
  const completeWalletLinking = async (req, res) => {
    try {
      const studentId = req.user.id;
      const provider = String(req.body?.provider || '').toLowerCase().trim();
      const state = String(req.body?.state || '').trim();
      const code = String(req.body?.code || '').trim();
      const errorParam = String(req.body?.error || '').trim();
      const redirectUri = req.body?.redirectUri ? String(req.body.redirectUri).trim() : undefined;

      if (!state) {
        return res.status(400).json({ code: 'INVALID_STATE', message: 'Missing authorization state parameter.' });
      }

      const session = await wallets.findLinkingSessionByStateHash(walletCrypto.sha256Hex(state));
      if (!session) {
        return res.status(400).json({
          code: 'INVALID_STATE',
          message: 'Invalid or unrecognized wallet linking state. Please start linking again.',
        });
      }

      // Enforce student ownership (prevent authorization-code substitution / CSRF)
      if (Number(session.student_id) !== Number(studentId)) {
        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: req.user.role || 'student',
          action: 'WALLET_LINK_OWNERSHIP_VIOLATION',
          studentId,
          provider: session.provider,
          metadata: { sessionId: session.session_id },
        });
        return res.status(403).json({
          code: 'SESSION_OWNERSHIP_MISMATCH',
          message: 'This wallet linking session does not belong to your account.',
        });
      }

      if (provider && session.provider !== provider) {
        return res.status(400).json({
          code: 'PROVIDER_MISMATCH',
          message: 'Authorization callback provider does not match the active linking session.',
        });
      }

      // Replay protection: reject already-consumed sessions
      if (session.consumed_at || session.status !== 'created') {
        return res.status(409).json({
          code: 'SESSION_ALREADY_USED',
          message: 'This wallet linking session has already been used or closed. Start a new session.',
        });
      }

      // Expiry check
      if (new Date(session.expires_at) <= new Date()) {
        await wallets.markLinkingSessionStatus(session.session_id, 'expired');
        return res.status(400).json({
          code: 'SESSION_EXPIRED',
          message: 'Your wallet linking session expired. Please try connecting again.',
        });
      }

      // Handle user cancellation at provider
      if (errorParam === 'access_denied' || errorParam === 'cancelled') {
        await wallets.markLinkingSessionStatus(session.session_id, 'cancelled');
        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: 'student',
          action: 'WALLET_LINK_CANCELLED',
          studentId,
          applicationId: session.application_id,
          provider: session.provider,
          metadata: { sessionId: session.session_id },
        });
        return res.status(400).json({
          code: 'USER_CANCELLED',
          message: 'Wallet linking was cancelled before authorization completed.',
        });
      }

      if (!code) {
        await wallets.markLinkingSessionStatus(session.session_id, 'failed');
        return res.status(400).json({
          code: 'INVALID_AUTHORIZATION_RESPONSE',
          message: 'Missing authorization code from wallet provider.',
        });
      }

      if (redirectUri && redirectUri !== session.redirect_uri) {
        await wallets.markLinkingSessionStatus(session.session_id, 'failed');
        return res.status(400).json({
          code: 'INVALID_REDIRECT_URI',
          message: 'Callback redirect URI does not match the linking session.',
        });
      }

      const codeVerifier = walletCrypto.decryptSecret(session.pkce_verifier_encrypted);

      let exchangeResult;
      try {
        exchangeResult = await providers.exchangeAuthorizationCode({
          provider: session.provider,
          code,
          codeVerifier,
          redirectUri: session.redirect_uri,
          httpClient,
        });
      } catch (exchangeErr) {
        await wallets.markLinkingSessionStatus(session.session_id, 'failed');
        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: 'student',
          action: 'WALLET_LINK_EXCHANGE_FAILED',
          studentId,
          applicationId: session.application_id,
          provider: session.provider,
          metadata: { sessionId: session.session_id, code: exchangeErr.code || 'EXCHANGE_ERROR' },
        });
        return res.status(exchangeErr.statusCode || 400).json({
          code: exchangeErr.code || 'INVALID_AUTHORIZATION_RESPONSE',
          message: exchangeErr.message || 'Unable to verify authorization with wallet provider.',
        });
      }

      // Compare provider-authorized identity against verified EduScholar student profile
      const studentProfile = await users.findById(studentId);
      if (!studentProfile) {
        await wallets.markLinkingSessionStatus(session.session_id, 'failed');
        return res.status(404).json({ message: 'Verified student profile not found.' });
      }

      const identityCheck = matchStudentIdentity(studentProfile, exchangeResult.identity);
      const normalizedMobile = walletCrypto.normalizePhMobile(exchangeResult.identity.mobileNumber);

      if (!identityCheck.matched) {
        await wallets.markLinkingSessionStatus(session.session_id, 'mismatch');
        // Record discrepancy for authorized staff review — DO NOT mark verified, DO NOT overwrite student profile
        await wallets.saveWalletRecord({
          studentId,
          applicationId: session.application_id,
          provider: session.provider,
          linkingMethod: 'provider_oauth',
          verificationStatus: 'identity_mismatch',
          walletMobileEncrypted: normalizedMobile ? walletCrypto.encryptSecret(normalizedMobile) : null,
          walletMobileMasked: normalizedMobile ? walletCrypto.maskWalletMobile(normalizedMobile) : null,
          walletMobileHash: normalizedMobile ? walletCrypto.sha256Hex(normalizedMobile) : null,
          accountHolderEncrypted: walletCrypto.encryptSecret(exchangeResult.identity.accountHolderName),
          accountHolderMasked: walletCrypto.maskAccountHolder(exchangeResult.identity.accountHolderName),
          providerAccountId: exchangeResult.providerAccountId || null,
          identityMatchDetails: {
            matched: false,
            discrepancies: identityCheck.discrepancies,
            mobileStatus: identityCheck.mobileStatus,
          },
          consentGrantedAt: new Date(),
          verifiedAt: null,
        });

        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: 'student',
          action: 'WALLET_LINK_IDENTITY_MISMATCH',
          studentId,
          applicationId: session.application_id,
          provider: session.provider,
          metadata: { discrepancies: identityCheck.discrepancies },
        });

        return res.status(422).json({
          code: 'IDENTITY_MISMATCH',
          message: MISMATCH_USER_MESSAGE,
          discrepancies: identityCheck.discrepancies,
        });
      }

      if (!normalizedMobile) {
        await wallets.markLinkingSessionStatus(session.session_id, 'failed');
        return res.status(422).json({
          code: 'INVALID_BENEFICIARY_DATA',
          message: 'Wallet provider did not return a valid Philippine mobile wallet number.',
        });
      }

      await wallets.markLinkingSessionStatus(session.session_id, 'completed');
      const saved = await wallets.saveWalletRecord({
        studentId,
        applicationId: session.application_id,
        provider: session.provider,
        linkingMethod: 'provider_oauth',
        verificationStatus: 'verified',
        walletMobileEncrypted: walletCrypto.encryptSecret(normalizedMobile),
        walletMobileMasked: walletCrypto.maskWalletMobile(normalizedMobile),
        walletMobileHash: walletCrypto.sha256Hex(normalizedMobile),
        accountHolderEncrypted: walletCrypto.encryptSecret(exchangeResult.identity.accountHolderName),
        accountHolderMasked: walletCrypto.maskAccountHolder(exchangeResult.identity.accountHolderName),
        providerAccountId: exchangeResult.providerAccountId || null,
        providerAccessTokenEncrypted: walletCrypto.encryptSecret(exchangeResult.accessToken),
        providerRefreshTokenEncrypted: walletCrypto.encryptSecret(exchangeResult.refreshToken),
        identityMatchDetails: {
          matched: true,
          confidence: identityCheck.confidence,
          mobileStatus: identityCheck.mobileStatus,
          kycVerified: exchangeResult.identity.kycVerified,
        },
        consentGrantedAt: new Date(),
        verifiedAt: new Date(),
      });

      await wallets.recordWalletAudit({
        actorId: req.user.email || studentId,
        actorRole: 'student',
        action: 'WALLET_LINKED_AND_VERIFIED',
        studentId,
        applicationId: session.application_id,
        walletId: saved.id,
        provider: session.provider,
        metadata: { mobileMasked: saved.wallet_mobile_masked },
      });

      return res.json({
        status: 'linked',
        wallet: formatWalletResponse(saved),
      });
    } catch (err) {
      console.error('[walletController] completeWalletLinking error:', err.message);
      return res.status(500).json({ message: 'Unable to complete wallet linking.' });
    }
  };

  // POST /api/wallets/link/cancel
  const cancelWalletLinking = async (req, res) => {
    try {
      const studentId = req.user.id;
      const provider = req.body?.provider ? String(req.body.provider).toLowerCase().trim() : null;
      await wallets.cancelActiveLinkingSessions(studentId, provider);
      await wallets.recordWalletAudit({
        actorId: req.user.email || studentId,
        actorRole: 'student',
        action: 'WALLET_LINK_SESSION_CANCELLED',
        studentId,
        provider,
      });
      return res.json({ cancelled: true });
    } catch (err) {
      return res.status(500).json({ message: 'Unable to cancel wallet linking session.' });
    }
  };

  // POST /api/wallets/fallback/submit
  // Strictly assigns verificationStatus: 'pending' — NEVER marks manually entered wallets as verified
  const submitFallbackBeneficiary = async (req, res) => {
    try {
      if (String(req.user.role || '').toLowerCase() !== 'student') {
        return res.status(403).json({ message: 'Only student accounts can submit beneficiary wallet details.' });
      }

      // Security rule: never accept PINs, passwords, or OTPs
      if (req.body?.pin || req.body?.mpin || req.body?.password || req.body?.otp) {
        return res.status(400).json({
          code: 'FORBIDDEN_CREDENTIAL_FIELDS',
          message: 'EduScholar never collects wallet PINs, passwords, or authentication OTPs.',
        });
      }

      const provider = String(req.body?.provider || '').toLowerCase().trim();
      const accountHolderName = String(req.body?.accountHolderName || '').trim();
      const normalizedMobile = walletCrypto.normalizePhMobile(req.body?.mobileNumber);
      const applicationId = req.body?.applicationId ? Number(req.body.applicationId) : null;
      const studentId = req.user.id;

      if (!providers.VALID_PROVIDERS.has(provider)) {
        return res.status(400).json({ code: 'INVALID_BENEFICIARY_DATA', message: 'Select GCash or Maya.' });
      }
      if (accountHolderName.length < 3 || !/[a-zA-Z]{2,}/.test(accountHolderName)) {
        return res.status(400).json({
          code: 'INVALID_BENEFICIARY_DATA',
          message: 'Enter the full registered account holder name on your wallet.',
        });
      }
      if (!normalizedMobile) {
        return res.status(400).json({
          code: 'INVALID_BENEFICIARY_DATA',
          message: 'Enter a valid 11-digit Philippine mobile number starting with 09.',
        });
      }

      // Prevent changing wallet during active payout
      const activePayout = await wallets.hasActivePayoutForStudent(studentId, applicationId);
      if (activePayout) {
        return res.status(409).json({
          code: 'ACTIVE_PAYOUT_LOCK',
          message:
            'A payout is currently active. Changing your payout wallet requires scholarship office approval.',
        });
      }

      // Run identity check against student profile (still stays 'pending' even if name matches — never 'verified')
      const studentProfile = await users.findById(studentId);
      const identityCheck = studentProfile
        ? matchStudentIdentity(studentProfile, { accountHolderName, mobileNumber: normalizedMobile })
        : { matched: false, discrepancies: ['Student profile unavailable'] };

      if (!identityCheck.matched) {
        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: 'student',
          action: 'WALLET_FALLBACK_IDENTITY_MISMATCH',
          studentId,
          applicationId,
          provider,
          metadata: { discrepancies: identityCheck.discrepancies },
        });
        return res.status(422).json({
          code: 'IDENTITY_MISMATCH',
          message: MISMATCH_USER_MESSAGE,
          discrepancies: identityCheck.discrepancies,
        });
      }

      const saved = await wallets.saveWalletRecord({
        studentId,
        applicationId,
        provider,
        linkingMethod: 'manual_fallback',
        verificationStatus: 'pending',
        walletMobileEncrypted: walletCrypto.encryptSecret(normalizedMobile),
        walletMobileMasked: walletCrypto.maskWalletMobile(normalizedMobile),
        walletMobileHash: walletCrypto.sha256Hex(normalizedMobile),
        accountHolderEncrypted: walletCrypto.encryptSecret(accountHolderName),
        accountHolderMasked: walletCrypto.maskAccountHolder(accountHolderName),
        identityMatchDetails: {
          namePreCheckMatched: true,
          requiresProviderOrStaffVerification: true,
          mobileStatus: identityCheck.mobileStatus,
        },
        consentGrantedAt: new Date(),
        verifiedAt: null,
      });

      await wallets.recordWalletAudit({
        actorId: req.user.email || studentId,
        actorRole: 'student',
        action: 'WALLET_FALLBACK_SUBMITTED_PENDING',
        studentId,
        applicationId,
        walletId: saved.id,
        provider,
        metadata: { mobileMasked: saved.wallet_mobile_masked },
      });

      return res.status(201).json({
        verificationStatus: 'pending',
        message:
          'Beneficiary details submitted for verification. Your wallet will remain Pending Verification until verified by the provider or scholarship office.',
        wallet: formatWalletResponse(saved),
      });
    } catch (err) {
      console.error('[walletController] submitFallbackBeneficiary error:', err.message);
      return res.status(500).json({ message: 'Unable to save beneficiary wallet details.' });
    }
  };

  // POST /api/wallets/:walletId/unlink
  const unlinkMyWallet = async (req, res) => {
    try {
      const studentId = req.user.id;
      const walletId = Number(req.params.walletId);
      const wallet = await wallets.getWalletById(walletId);
      if (!wallet) {
        return res.status(404).json({ message: 'Wallet record not found.' });
      }
      if (Number(wallet.student_id) !== Number(studentId)) {
        return res.status(403).json({ message: 'You can only manage your own linked payout wallet.' });
      }

      const activePayout = await wallets.hasActivePayoutForStudent(studentId, wallet.application_id);
      if (activePayout) {
        const flagged = await wallets.flagWalletChangePendingReview(walletId, studentId);
        await wallets.recordWalletAudit({
          actorId: req.user.email || studentId,
          actorRole: 'student',
          action: 'WALLET_CHANGE_REQUESTED_DURING_PAYOUT',
          studentId,
          applicationId: wallet.application_id,
          walletId,
          transactionReference: activePayout.transaction_reference,
          provider: wallet.provider,
        });
        return res.status(409).json({
          code: 'STAFF_APPROVAL_REQUIRED',
          message:
            'A payout is currently active for this wallet. Your change request has been flagged for scholarship office staff approval.',
          wallet: formatWalletResponse(flagged),
        });
      }

      const updated = await wallets.unlinkWallet(walletId, studentId);
      await wallets.recordWalletAudit({
        actorId: req.user.email || studentId,
        actorRole: 'student',
        action: 'WALLET_UNLINKED',
        studentId,
        applicationId: wallet.application_id,
        walletId,
        provider: wallet.provider,
      });

      return res.json({ unlinked: true, wallet: updated });
    } catch (err) {
      console.error('[walletController] unlinkMyWallet error:', err.message);
      return res.status(500).json({ message: 'Unable to unlink payout wallet.' });
    }
  };

  // POST /api/wallets/payouts/initiate (STAFF / TREASURY ONLY — students rejected with 403)
  const initiatePayout = async (req, res) => {
    try {
      if (!isStaffRole(req.user.role)) {
        await wallets.recordWalletAudit({
          actorId: req.user.email || req.user.id,
          actorRole: req.user.role || 'student',
          action: 'UNAUTHORIZED_PAYOUT_ATTEMPT_BLOCKED',
          studentId: req.user.id,
          applicationId: req.body?.applicationId ? Number(req.body.applicationId) : null,
        });
        return res.status(403).json({
          code: 'FORBIDDEN_STUDENT_PAYOUT',
          message: 'Only authorized scholarship office or Treasury staff can initiate payouts.',
        });
      }

      const studentId = Number(req.body?.studentId);
      const applicationId = Number(req.body?.applicationId);
      const walletId = Number(req.body?.walletId);
      const amount = Number(req.body?.amount);
      const idempotencyKey = req.headers['x-idempotency-key'] || req.body?.transactionReference;

      if (!studentId || !applicationId || !walletId || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          code: 'INVALID_PAYOUT_REQUEST',
          message: 'Valid studentId, applicationId, walletId, and positive amount are required.',
        });
      }

      // Idempotency check
      if (idempotencyKey) {
        const existingByRef = await wallets.findPayoutByReference(String(idempotencyKey).trim());
        if (existingByRef) {
          return res.status(409).json({
            code: 'DUPLICATE_PAYOUT_REQUEST',
            message: 'A payout with this transaction reference already exists.',
            payout: existingByRef,
          });
        }
      }

      // Duplicate payout prevention per application
      const existingAppPayout = await wallets.findActiveOrSuccessfulPayoutForApplication(applicationId);
      if (existingAppPayout) {
        return res.status(409).json({
          code: 'DUPLICATE_APPLICATION_PAYOUT',
          message: `Application #${applicationId} already has an active or completed payout (${existingAppPayout.status}).`,
          payout: existingAppPayout,
        });
      }

      const wallet = await wallets.getWalletById(walletId);
      if (!wallet || Number(wallet.student_id) !== studentId) {
        return res.status(404).json({ message: 'Beneficiary wallet not found for this student.' });
      }
      if (wallet.verification_status !== 'verified') {
        return res.status(422).json({
          code: 'WALLET_NOT_VERIFIED',
          message: 'Cannot initiate payout to an unverified or pending beneficiary wallet.',
        });
      }

      const txRef = idempotencyKey
        ? String(idempotencyKey).trim()
        : walletCrypto.generateTransactionReference(wallet.provider);

      const payout = await wallets.createPayoutRecord({
        transactionReference: txRef,
        studentId,
        applicationId,
        walletId,
        provider: wallet.provider,
        amount,
        initiatedBy: req.user.email || String(req.user.id),
        status: 'Pending Approval',
      });

      await wallets.recordWalletAudit({
        actorId: req.user.email || req.user.id,
        actorRole: req.user.role,
        action: 'PAYOUT_INITIATED',
        studentId,
        applicationId,
        walletId,
        transactionReference: txRef,
        provider: wallet.provider,
        metadata: { amount, status: payout.status },
      });

      return res.status(201).json({ payout });
    } catch (err) {
      console.error('[walletController] initiatePayout error:', err.message);
      return res.status(500).json({ message: 'Unable to initiate scholarship payout.' });
    }
  };

  // POST /api/wallets/payouts/:txRef/process (STAFF / TREASURY ONLY — 2nd-person approval + dispatch)
  const processPayout = async (req, res) => {
    try {
      if (!isStaffRole(req.user.role)) {
        return res.status(403).json({
          code: 'FORBIDDEN_STUDENT_PAYOUT',
          message: 'Only authorized Treasury/Admin staff can process payouts.',
        });
      }

      const txRef = String(req.params.txRef || '').trim();
      const payout = await wallets.findPayoutByReference(txRef);
      if (!payout) {
        return res.status(404).json({ message: 'Payout transaction not found.' });
      }

      if (payout.status === 'Requires Reconciliation') {
        return res.status(409).json({
          code: 'RECONCILIATION_REQUIRED',
          message:
            'This transaction has an ambiguous provider state. Run provider status reconciliation before retrying.',
          payout,
        });
      }

      if (payout.status !== 'Pending Approval' && payout.status !== 'Awaiting Processing') {
        return res.status(409).json({
          code: 'INVALID_PAYOUT_STATE',
          message: `Payout cannot be processed from status "${payout.status}".`,
          payout,
        });
      }

      const approver = req.user.email || String(req.user.id);
      if (payout.initiated_by === approver) {
        return res.status(403).json({
          code: 'SEGREGATION_OF_DUTIES',
          message: 'Two-person Treasury rule: the staff member who initiated the payout cannot approve and process it.',
        });
      }

      const wallet = await wallets.getWalletById(payout.wallet_id);
      if (!wallet || wallet.verification_status !== 'verified') {
        return res.status(422).json({
          code: 'WALLET_NOT_VERIFIED',
          message: 'Beneficiary wallet is no longer verified.',
        });
      }

      await wallets.updatePayoutStatus({
        transactionReference: txRef,
        status: 'Awaiting Processing',
        approvedBy: approver,
      });

      const walletMobile = walletCrypto.decryptSecret(wallet.wallet_mobile_encrypted);
      const accountHolderName = walletCrypto.decryptSecret(wallet.account_holder_encrypted);

      let dispatchResult;
      try {
        dispatchResult = await providers.dispatchProviderPayout({
          provider: payout.provider,
          transactionReference: txRef,
          walletMobile,
          accountHolderName,
          amount: Number(payout.amount),
          currency: payout.currency || 'PHP',
          httpClient,
        });
      } catch (cfgErr) {
        return res.status(424).json({
          code: cfgErr.code || 'PAYOUT_PROVIDER_NOT_CONFIGURED',
          message: cfgErr.message,
        });
      }

      const updated = await wallets.updatePayoutStatus({
        transactionReference: txRef,
        status: dispatchResult.status,
        providerTransactionReference: dispatchResult.providerTransactionReference,
        failureReason: dispatchResult.failureReason,
        providerResponseMeta: dispatchResult.rawMeta,
        markCompleted: dispatchResult.status === 'Successful',
        markChecked: true,
      });

      await wallets.recordWalletAudit({
        actorId: approver,
        actorRole: req.user.role,
        action:
          dispatchResult.status === 'Requires Reconciliation'
            ? 'PAYOUT_AMBIGUOUS_REQUIRES_RECONCILIATION'
            : `PAYOUT_${dispatchResult.status.toUpperCase().replace(/\s+/g, '_')}`,
        studentId: payout.student_id,
        applicationId: payout.application_id,
        walletId: payout.wallet_id,
        transactionReference: txRef,
        provider: payout.provider,
        metadata: {
          status: dispatchResult.status,
          providerTransactionReference: dispatchResult.providerTransactionReference,
          ambiguous: dispatchResult.ambiguous,
        },
      });

      return res.json({ payout: updated, ambiguous: Boolean(dispatchResult.ambiguous) });
    } catch (err) {
      console.error('[walletController] processPayout error:', err.message);
      return res.status(500).json({ message: 'Unable to process scholarship payout.' });
    }
  };

  // POST /api/wallets/payouts/:txRef/reconcile (STAFF / TREASURY ONLY)
  const reconcilePayout = async (req, res) => {
    try {
      if (!isStaffRole(req.user.role)) {
        return res.status(403).json({ message: 'Only authorized staff can reconcile payouts.' });
      }
      const txRef = String(req.params.txRef || '').trim();
      const payout = await wallets.findPayoutByReference(txRef);
      if (!payout) return res.status(404).json({ message: 'Payout transaction not found.' });

      const inquiry = await providers.inquireProviderPayoutStatus({
        provider: payout.provider,
        transactionReference: txRef,
        providerTransactionReference: payout.provider_transaction_reference,
        httpClient,
      });

      const updated = await wallets.updatePayoutStatus({
        transactionReference: txRef,
        status: inquiry.status,
        providerTransactionReference: inquiry.providerTransactionReference,
        failureReason: inquiry.failureReason,
        markCompleted: inquiry.status === 'Successful',
        markChecked: true,
      });

      await wallets.recordWalletAudit({
        actorId: req.user.email || req.user.id,
        actorRole: req.user.role,
        action: 'PAYOUT_RECONCILED',
        studentId: payout.student_id,
        applicationId: payout.application_id,
        walletId: payout.wallet_id,
        transactionReference: txRef,
        provider: payout.provider,
        metadata: { resolvedStatus: inquiry.status },
      });

      return res.json({ payout: updated });
    } catch (err) {
      return res.status(424).json({ message: err.message || 'Unable to reconcile payout.' });
    }
  };

  // POST /api/wallets/webhooks/:provider (Signed provider callback — HMAC-SHA256 verified)
  const handleProviderWebhook = async (req, res) => {
    try {
      const provider = String(req.params.provider || '').toLowerCase().trim();
      if (!providers.VALID_PROVIDERS.has(provider)) {
        return res.status(400).json({ message: 'Unsupported webhook provider.' });
      }

      const cfg = providers.getProviderConfig(provider);
      const signatureHeader =
        req.headers['x-wallet-signature'] ||
        req.headers['x-gcash-signature'] ||
        req.headers['x-maya-signature'] ||
        req.headers['x-signature'];

      const rawBody = req.rawBody || JSON.stringify(req.body || {});
      const validSig = walletCrypto.verifyHmacSignature({
        rawBody,
        signatureHeader,
        secret: cfg.webhookSecret,
      });

      if (!validSig) {
        await wallets.recordWalletAudit({
          actorId: `webhook:${provider}`,
          actorRole: 'provider_webhook',
          action: 'WEBHOOK_INVALID_SIGNATURE',
          provider,
          metadata: { hasSignatureHeader: Boolean(signatureHeader) },
        });
        return res.status(401).json({
          code: 'INVALID_WEBHOOK_SIGNATURE',
          message: 'Webhook signature verification failed.',
        });
      }

      const txRef = String(req.body?.transactionReference || req.body?.referenceId || '').trim();
      const providerTxRef = String(req.body?.providerTransactionReference || req.body?.transactionId || '').trim();
      const eventStatus = String(req.body?.status || '').toUpperCase().trim();

      if (!txRef) {
        return res.status(400).json({ message: 'Missing transaction reference in webhook payload.' });
      }

      const payout = await wallets.findPayoutByReference(txRef);
      if (!payout) {
        return res.status(404).json({ message: 'Referenced payout transaction not found.' });
      }

      let nextStatus = payout.status;
      if (['SUCCESS', 'SUCCESSFUL', 'COMPLETED', 'SETTLED'].includes(eventStatus)) {
        nextStatus = 'Successful';
      } else if (['FAILED', 'DECLINED', 'REJECTED'].includes(eventStatus)) {
        nextStatus = 'Failed';
      } else if (['REVERSED', 'REFUNDED'].includes(eventStatus)) {
        nextStatus = 'Reversed';
      } else if (['PROCESSING', 'PENDING'].includes(eventStatus)) {
        nextStatus = 'Processing';
      }

      const updated = await wallets.updatePayoutStatus({
        transactionReference: txRef,
        status: nextStatus,
        providerTransactionReference: providerTxRef || null,
        failureReason: req.body?.failureReason || null,
        providerResponseMeta: { webhookEvent: eventStatus, receivedAt: new Date().toISOString() },
        markCompleted: nextStatus === 'Successful',
        markChecked: true,
      });

      await wallets.recordWalletAudit({
        actorId: `webhook:${provider}`,
        actorRole: 'provider_webhook',
        action: 'WEBHOOK_PAYOUT_STATUS_UPDATED',
        studentId: payout.student_id,
        applicationId: payout.application_id,
        walletId: payout.wallet_id,
        transactionReference: txRef,
        provider,
        metadata: { nextStatus, providerTransactionReference: providerTxRef || null },
      });

      return res.json({ received: true, payout: updated });
    } catch (err) {
      console.error('[walletController] handleProviderWebhook error:', err.message);
      return res.status(500).json({ message: 'Webhook processing error.' });
    }
  };

  return {
    getProviders,
    getMyWallets,
    startWalletLinking,
    completeWalletLinking,
    cancelWalletLinking,
    submitFallbackBeneficiary,
    unlinkMyWallet,
    initiatePayout,
    processPayout,
    reconcilePayout,
    handleProviderWebhook,
  };
}

module.exports = {
  createWalletController,
  ...createWalletController(),
};
