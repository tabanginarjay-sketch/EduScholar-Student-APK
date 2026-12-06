// backend/tests/integration/wallets.test.js
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';
import { createWalletController } from '../../controllers/walletController';
import walletCrypto from '../../services/walletCryptoService';
import providerService from '../../services/walletProviderService';
import { MISMATCH_USER_MESSAGE } from '../../services/walletIdentityMatcher';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function createInMemoryWalletStore() {
  let nextWalletId = 1;
  let nextPayoutId = 1;
  const sessions = new Map();
  const wallets = [];
  const payouts = [];
  const audits = [];

  return {
    sessions,
    wallets,
    payouts,
    audits,
    async recordWalletAudit(entry) {
      audits.push(entry);
    },
    async findActiveLinkingSession(studentId, provider) {
      for (const s of sessions.values()) {
        if (
          s.student_id === studentId &&
          s.provider === provider &&
          s.status === 'created' &&
          !s.consumed_at &&
          new Date(s.expires_at) > new Date()
        ) {
          return s;
        }
      }
      return null;
    },
    async createLinkingSession({
      studentId,
      applicationId,
      provider,
      stateHash,
      pkceVerifierEncrypted,
      redirectUri,
      ttlSeconds = 600,
    }) {
      const session = {
        session_id: crypto.randomUUID(),
        student_id: studentId,
        application_id: applicationId,
        provider,
        state_hash: stateHash,
        pkce_verifier_encrypted: pkceVerifierEncrypted,
        redirect_uri: redirectUri,
        status: 'created',
        expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
        consumed_at: null,
      };
      sessions.set(session.session_id, session);
      return session;
    },
    async findLinkingSessionByStateHash(stateHash) {
      for (const s of sessions.values()) {
        if (s.state_hash === stateHash) return s;
      }
      return null;
    },
    async markLinkingSessionStatus(sessionId, status) {
      const s = sessions.get(sessionId);
      if (!s) return null;
      s.status = status;
      if (!s.consumed_at) s.consumed_at = new Date().toISOString();
      return s;
    },
    async cancelActiveLinkingSessions(studentId, provider = null) {
      for (const s of sessions.values()) {
        if (
          s.student_id === studentId &&
          (!provider || s.provider === provider) &&
          s.status === 'created' &&
          !s.consumed_at
        ) {
          s.status = 'cancelled';
          s.consumed_at = new Date().toISOString();
        }
      }
    },
    async getStudentWallets(studentId) {
      return wallets.filter((w) => w.student_id === studentId && w.verification_status !== 'unlinked');
    },
    async getWalletById(walletId) {
      return wallets.find((w) => w.id === walletId) || null;
    },
    async saveWalletRecord(record) {
      const safeStatus =
        record.linkingMethod === 'manual_fallback' && record.verificationStatus === 'verified'
          ? 'pending'
          : record.verificationStatus;
      if (safeStatus === 'verified' || safeStatus === 'pending') {
        wallets.forEach((w) => {
          if (w.student_id === record.studentId && ['verified', 'pending'].includes(w.verification_status)) {
            w.verification_status = 'unlinked';
          }
        });
      }
      const row = {
        id: nextWalletId++,
        student_id: record.studentId,
        application_id: record.applicationId,
        provider: record.provider,
        linking_method: record.linkingMethod,
        verification_status: safeStatus,
        wallet_mobile_encrypted: record.walletMobileEncrypted,
        wallet_mobile_masked: record.walletMobileMasked,
        wallet_mobile_hash: record.walletMobileHash,
        account_holder_encrypted: record.accountHolderEncrypted,
        account_holder_masked: record.accountHolderMasked,
        provider_account_id: record.providerAccountId,
        identity_match_details: record.identityMatchDetails,
        consent_granted_at: record.consentGrantedAt,
        verified_at: safeStatus === 'verified' ? new Date().toISOString() : null,
      };
      wallets.push(row);
      return row;
    },
    async hasActivePayoutForStudent(studentId) {
      return (
        payouts.find(
          (p) =>
            p.student_id === studentId &&
            ['Pending Approval', 'Awaiting Processing', 'Processing', 'Requires Reconciliation'].includes(p.status)
        ) || null
      );
    },
    async unlinkWallet(walletId, studentId) {
      const w = wallets.find((x) => x.id === walletId && x.student_id === studentId);
      if (!w) return null;
      w.verification_status = 'unlinked';
      return w;
    },
    async flagWalletChangePendingReview(walletId, studentId) {
      const w = wallets.find((x) => x.id === walletId && x.student_id === studentId);
      if (!w) return null;
      w.verification_status = 'change_pending_review';
      return w;
    },
    async findPayoutByReference(txRef) {
      return payouts.find((p) => p.transaction_reference === txRef) || null;
    },
    async findActiveOrSuccessfulPayoutForApplication(appId) {
      return payouts.find((p) => p.application_id === appId && !['Failed', 'Reversed'].includes(p.status)) || null;
    },
    async createPayoutRecord(data) {
      const row = {
        id: nextPayoutId++,
        transaction_reference: data.transactionReference,
        student_id: data.studentId,
        application_id: data.applicationId,
        wallet_id: data.walletId,
        provider: data.provider,
        amount: data.amount,
        currency: 'PHP',
        status: data.status,
        initiated_by: data.initiatedBy,
        approved_by: null,
        provider_transaction_reference: null,
        failure_reason: null,
      };
      payouts.push(row);
      return row;
    },
    async updatePayoutStatus(data) {
      const row = payouts.find((p) => p.transaction_reference === data.transactionReference);
      if (!row) return null;
      row.status = data.status;
      if (data.providerTransactionReference) row.provider_transaction_reference = data.providerTransactionReference;
      if (data.approvedBy) row.approved_by = data.approvedBy;
      if (data.failureReason) row.failure_reason = data.failureReason;
      if (data.markCompleted) row.completed_at = new Date().toISOString();
      return row;
    },
    async getStudentPayouts(studentId) {
      return payouts.filter((p) => p.student_id === studentId);
    },
  };
}

describe('Backend Integration: GCash & Maya Wallet Linking + Scholarship Payout Security', () => {
  const savedEnv = { ...process.env };
  const studentProfile = {
    id: 42,
    name: 'Juan Antonio Dela Cruz',
    email: 'juan@qc.edu.ph',
    phone: '09171234567',
    role: 'student',
  };

  let store;
  let mockUserModel;

  beforeEach(() => {
    store = createInMemoryWalletStore();
    mockUserModel = {
      async findById(id) {
        return id === 42 ? { ...studentProfile } : null;
      },
    };
    process.env.WALLET_ENCRYPTION_KEY = 'test_wallet_master_key_32_characters_minimum_2026';
    process.env.GCASH_ENV = 'sandbox';
    process.env.GCASH_CLIENT_ID = 'gcash_sandbox_client';
    process.env.GCASH_CLIENT_SECRET = 'gcash_sandbox_secret';
    process.env.GCASH_MERCHANT_ID = 'gcash_merchant_qc';
    process.env.GCASH_AUTH_URL = 'https://sandbox.gcash.com/oauth/authorize';
    process.env.GCASH_TOKEN_URL = 'https://sandbox.gcash.com/oauth/token';
    process.env.GCASH_USERINFO_URL = 'https://sandbox.gcash.com/oauth/userinfo';
    process.env.GCASH_DISBURSEMENT_URL = 'https://sandbox.gcash.com/fds/v1/disbursements';
    process.env.GCASH_REDIRECT_URI = 'https://eduscholar-mobile.vercel.app/applications?wallet_callback=gcash';
    process.env.GCASH_WEBHOOK_SECRET = 'gcash_whsec_test_123456';

    process.env.MAYA_ENV = 'sandbox';
    process.env.MAYA_CLIENT_ID = 'maya_sandbox_client';
    process.env.MAYA_CLIENT_SECRET = 'maya_sandbox_secret';
    process.env.MAYA_AUTH_URL = 'https://sandbox.maya.ph/oauth/authorize';
    process.env.MAYA_TOKEN_URL = 'https://sandbox.api.maya.ph/token';
    process.env.MAYA_USERINFO_URL = 'https://sandbox.api.maya.ph/userinfo';
    process.env.MAYA_REMITTANCE_URL = 'https://sandbox.api.maya.ph/v1/transfers/p2p';
    process.env.MAYA_REDIRECT_URI = 'https://eduscholar-mobile.vercel.app/applications?wallet_callback=maya';
    process.env.MAYA_WEBHOOK_SECRET = 'maya_whsec_test_123456';
    process.env.MAYA_JWS_PRIVATE_KEY = '';
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('rejects duplicate active linking sessions and validates incorrect state', async () => {
    const controller = createWalletController({ userModel: mockUserModel, walletModel: store, providerService });

    const res1 = createMockRes();
    await controller.startWalletLinking(
      { user: studentProfile, body: { provider: 'gcash', applicationId: 101 } },
      res1
    );
    expect(res1.statusCode).toBe(201);
    expect(res1.body.authorizationUrl).toContain('code_challenge_method=S256');

    // Duplicate linking session must fail with 409
    const resDup = createMockRes();
    await controller.startWalletLinking(
      { user: studentProfile, body: { provider: 'gcash', applicationId: 101 } },
      resDup
    );
    expect(resDup.statusCode).toBe(409);
    expect(resDup.body.code).toBe('DUPLICATE_LINKING_SESSION');

    // Incorrect state must fail with 400
    const resBadState = createMockRes();
    await controller.completeWalletLinking(
      { user: studentProfile, body: { provider: 'gcash', state: 'forged_state_xyz', code: 'auth_123' } },
      resBadState
    );
    expect(resBadState.statusCode).toBe(400);
    expect(resBadState.body.code).toBe('INVALID_STATE');
  });

  it('handles invalid authorization response and expired authorization code cleanly', async () => {
    const expiredHttpClient = async () => ({
      ok: false,
      status: 400,
      async json() {
        return { error: 'invalid_grant', error_description: 'Authorization code expired' };
      },
    });
    const controller = createWalletController({
      userModel: mockUserModel,
      walletModel: store,
      providerService,
      httpClient: expiredHttpClient,
    });

    const startRes = createMockRes();
    await controller.startWalletLinking({ user: studentProfile, body: { provider: 'maya', applicationId: 101 } }, startRes);
    const { state } = startRes.body;

    // Missing code -> invalid authorization response
    const missingCodeRes = createMockRes();
    await controller.completeWalletLinking({ user: studentProfile, body: { provider: 'maya', state } }, missingCodeRes);
    expect(missingCodeRes.statusCode).toBe(400);
    expect(missingCodeRes.body.code).toBe('INVALID_AUTHORIZATION_RESPONSE');

    // Start fresh session and test expired auth code from provider
    const startRes2 = createMockRes();
    await controller.startWalletLinking({ user: studentProfile, body: { provider: 'maya', applicationId: 101 } }, startRes2);
    const expiredRes = createMockRes();
    await controller.completeWalletLinking(
      { user: studentProfile, body: { provider: 'maya', state: startRes2.body.state, code: 'expired_code' } },
      expiredRes
    );
    expect(expiredRes.statusCode).toBe(400);
    expect(expiredRes.body.code).toBe('EXPIRED_AUTHORIZATION_CODE');
  });

  it('rejects mismatched student identity without marking verified or overwriting profile', async () => {
    const mismatchHttpClient = async (url) => {
      if (url.includes('/token')) {
        return { ok: true, status: 200, async json() { return { access_token: 'tok_123' }; } };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            sub: 'gcash_usr_99',
            given_name: 'Maria',
            family_name: 'Santos',
            phone_number: '09189998888',
          };
        },
      };
    };

    const controller = createWalletController({
      userModel: mockUserModel,
      walletModel: store,
      providerService,
      httpClient: mismatchHttpClient,
    });

    const startRes = createMockRes();
    await controller.startWalletLinking({ user: studentProfile, body: { provider: 'gcash', applicationId: 101 } }, startRes);

    const cbRes = createMockRes();
    await controller.completeWalletLinking(
      { user: studentProfile, body: { provider: 'gcash', state: startRes.body.state, code: 'valid_code' } },
      cbRes
    );

    expect(cbRes.statusCode).toBe(422);
    expect(cbRes.body.code).toBe('IDENTITY_MISMATCH');
    expect(cbRes.body.message).toBe(MISMATCH_USER_MESSAGE);
    expect(store.wallets.some((w) => w.verification_status === 'verified')).toBe(false);
    expect(studentProfile.name).toBe('Juan Antonio Dela Cruz');
  });

  it('validates beneficiary data and enforces verificationStatus=pending on manual fallback', async () => {
    const controller = createWalletController({ userModel: mockUserModel, walletModel: store, providerService });

    // Rejects forbidden PIN/OTP fields
    const pinRes = createMockRes();
    await controller.submitFallbackBeneficiary(
      {
        user: studentProfile,
        body: { provider: 'gcash', accountHolderName: 'Juan A. Dela Cruz', mobileNumber: '09171234567', mpin: '1234' },
      },
      pinRes
    );
    expect(pinRes.statusCode).toBe(400);
    expect(pinRes.body.code).toBe('FORBIDDEN_CREDENTIAL_FIELDS');

    // Rejects invalid mobile number
    const badMobileRes = createMockRes();
    await controller.submitFallbackBeneficiary(
      {
        user: studentProfile,
        body: { provider: 'maya', accountHolderName: 'Juan A. Dela Cruz', mobileNumber: '12345' },
      },
      badMobileRes
    );
    expect(badMobileRes.statusCode).toBe(400);
    expect(badMobileRes.body.code).toBe('INVALID_BENEFICIARY_DATA');

    // Valid fallback submission MUST be pending (never verified)
    const okRes = createMockRes();
    await controller.submitFallbackBeneficiary(
      {
        user: studentProfile,
        body: { provider: 'maya', accountHolderName: 'Juan A. Dela Cruz', mobileNumber: '09171234567', applicationId: 101 },
      },
      okRes
    );
    expect(okRes.statusCode).toBe(201);
    expect(okRes.body.verificationStatus).toBe('pending');
    expect(okRes.body.wallet.verificationStatus).toBe('pending');
    expect(okRes.body.wallet.walletMobileMasked).toBe('09••••••4567');
  });

  it('blocks students from initiating payouts, prevents duplicates, handles failed & ambiguous responses, and verifies webhooks', async () => {
    const verifiedHttpClient = async (url, opts) => {
      if (url.includes('/token')) {
        return { ok: true, status: 200, async json() { return { access_token: 'tok_gcash_live' }; } };
      }
      if (url.includes('/userinfo')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              sub: 'gcash_42',
              given_name: 'Juan',
              middle_name: 'A.',
              family_name: 'Dela Cruz',
              phone_number: '09171234567',
            };
          },
        };
      }
      // Payout endpoint: inspect reference to simulate failed vs ambiguous vs processing
      const parsed = JSON.parse(opts.body || '{}');
      if (parsed.referenceId === 'TX-FAIL-001') {
        return { ok: false, status: 400, async json() { return { message: 'Wallet limit exceeded' }; } };
      }
      if (parsed.referenceId === 'TX-AMBIG-001') {
        return { ok: false, status: 504, async json() { return { message: 'Gateway Timeout' }; } };
      }
      return { ok: true, status: 202, async json() { return { status: 'PROCESSING', transactionId: 'GC-REF-999' }; } };
    };

    const controller = createWalletController({
      userModel: mockUserModel,
      walletModel: store,
      providerService,
      httpClient: verifiedHttpClient,
    });

    // 1. Complete verified GCash linking
    const startRes = createMockRes();
    await controller.startWalletLinking({ user: studentProfile, body: { provider: 'gcash', applicationId: 201 } }, startRes);
    const cbRes = createMockRes();
    await controller.completeWalletLinking(
      { user: studentProfile, body: { provider: 'gcash', state: startRes.body.state, code: 'ok_code' } },
      cbRes
    );
    expect(cbRes.statusCode).toBe(200);
    expect(cbRes.body.wallet.verificationStatus).toBe('verified');
    const walletId = cbRes.body.wallet.id;

    // 2. Student attempting unauthorized payout -> 403
    const studentPayoutRes = createMockRes();
    await controller.initiatePayout(
      { user: studentProfile, headers: {}, body: { studentId: 42, applicationId: 201, walletId, amount: 5000 } },
      studentPayoutRes
    );
    expect(studentPayoutRes.statusCode).toBe(403);
    expect(studentPayoutRes.body.code).toBe('FORBIDDEN_STUDENT_PAYOUT');

    // 3. Staff initiates payout + duplicate payout rejected
    const staff1 = { id: 1, email: 'admin1@qc.gov.ph', role: 'admin' };
    const staff2 = { id: 2, email: 'treasury2@qc.gov.ph', role: 'treasury' };

    const initRes = createMockRes();
    await controller.initiatePayout(
      { user: staff1, headers: { 'x-idempotency-key': 'TX-OK-001' }, body: { studentId: 42, applicationId: 201, walletId, amount: 5000 } },
      initRes
    );
    expect(initRes.statusCode).toBe(201);

    const dupRes = createMockRes();
    await controller.initiatePayout(
      { user: staff1, headers: { 'x-idempotency-key': 'TX-OK-001' }, body: { studentId: 42, applicationId: 201, walletId, amount: 5000 } },
      dupRes
    );
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.body.code).toBe('DUPLICATE_PAYOUT_REQUEST');

    // 4. Process payout (2nd person approves -> Processing, NOT prematurely Successful)
    const procRes = createMockRes();
    await controller.processPayout({ user: staff2, params: { txRef: 'TX-OK-001' } }, procRes);
    expect(procRes.statusCode).toBe(200);
    expect(procRes.body.payout.status).toBe('Processing');

    // 5. Invalid webhook signature -> 401
    const webhookPayload = { transactionReference: 'TX-OK-001', providerTransactionReference: 'GC-REF-999', status: 'SUCCESSFUL' };
    const badWhRes = createMockRes();
    await controller.handleProviderWebhook(
      {
        params: { provider: 'gcash' },
        headers: { 'x-gcash-signature': 'deadbeef' },
        body: webhookPayload,
        rawBody: JSON.stringify(webhookPayload),
      },
      badWhRes
    );
    expect(badWhRes.statusCode).toBe(401);
    expect(badWhRes.body.code).toBe('INVALID_WEBHOOK_SIGNATURE');

    // 6. Valid signed webhook -> Successful
    const rawBody = JSON.stringify(webhookPayload);
    const validSig = crypto.createHmac('sha256', process.env.GCASH_WEBHOOK_SECRET).update(rawBody).digest('hex');
    const okWhRes = createMockRes();
    await controller.handleProviderWebhook(
      {
        params: { provider: 'gcash' },
        headers: { 'x-gcash-signature': `sha256=${validSig}` },
        body: webhookPayload,
        rawBody,
      },
      okWhRes
    );
    expect(okWhRes.statusCode).toBe(200);
    expect(okWhRes.body.payout.status).toBe('Successful');

    // 7. Failed transaction test
    const failInit = createMockRes();
    await controller.initiatePayout(
      { user: staff1, headers: { 'x-idempotency-key': 'TX-FAIL-001' }, body: { studentId: 42, applicationId: 202, walletId, amount: 5000 } },
      failInit
    );
    const failProc = createMockRes();
    await controller.processPayout({ user: staff2, params: { txRef: 'TX-FAIL-001' } }, failProc);
    expect(failProc.body.payout.status).toBe('Failed');

    // 8. Ambiguous 504 response -> Requires Reconciliation + blocks blind retry
    const ambigInit = createMockRes();
    await controller.initiatePayout(
      { user: staff1, headers: { 'x-idempotency-key': 'TX-AMBIG-001' }, body: { studentId: 42, applicationId: 203, walletId, amount: 5000 } },
      ambigInit
    );
    const ambigProc = createMockRes();
    await controller.processPayout({ user: staff2, params: { txRef: 'TX-AMBIG-001' } }, ambigProc);
    expect(ambigProc.body.payout.status).toBe('Requires Reconciliation');
    expect(ambigProc.body.ambiguous).toBe(true);

    const retryBlocked = createMockRes();
    await controller.processPayout({ user: staff2, params: { txRef: 'TX-AMBIG-001' } }, retryBlocked);
    expect(retryBlocked.statusCode).toBe(409);
    expect(retryBlocked.body.code).toBe('RECONCILIATION_REQUIRED');
  });
});
