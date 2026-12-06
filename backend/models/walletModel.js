// backend/models/walletModel.js
const crypto = require('crypto');
const { pool } = require('../config/db');

const ACTIVE_PAYOUT_STATUSES = [
  'Pending Approval',
  'Awaiting Processing',
  'Processing',
  'Requires Reconciliation',
];

let tablesEnsured = false;

async function ensureWalletTables() {
  if (tablesEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS wallet_linking_sessions (
      id SERIAL PRIMARY KEY,
      session_id VARCHAR(64) UNIQUE NOT NULL,
      student_id INTEGER NOT NULL,
      application_id INTEGER,
      provider VARCHAR(20) NOT NULL CHECK (provider IN ('gcash', 'maya')),
      state_hash VARCHAR(64) UNIQUE NOT NULL,
      pkce_verifier_encrypted TEXT NOT NULL,
      redirect_uri TEXT NOT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'completed', 'expired', 'failed', 'cancelled', 'mismatch')),
      expires_at TIMESTAMPTZ NOT NULL,
      consumed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS student_payout_wallets (
      id SERIAL PRIMARY KEY,
      student_id INTEGER NOT NULL,
      application_id INTEGER,
      provider VARCHAR(20) NOT NULL CHECK (provider IN ('gcash', 'maya')),
      linking_method VARCHAR(30) NOT NULL CHECK (linking_method IN ('provider_oauth', 'manual_fallback')),
      verification_status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('verified', 'pending', 'identity_mismatch', 'unlinked', 'change_pending_review')),
      wallet_mobile_encrypted TEXT,
      wallet_mobile_masked VARCHAR(32),
      wallet_mobile_hash VARCHAR(64),
      account_holder_encrypted TEXT,
      account_holder_masked VARCHAR(120),
      provider_account_id VARCHAR(120),
      provider_access_token_encrypted TEXT,
      provider_refresh_token_encrypted TEXT,
      identity_match_details JSONB DEFAULT '{}'::jsonb,
      consent_granted_at TIMESTAMPTZ,
      verified_at TIMESTAMPTZ,
      unlinked_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS scholarship_payouts (
      id SERIAL PRIMARY KEY,
      transaction_reference VARCHAR(100) UNIQUE NOT NULL,
      student_id INTEGER NOT NULL,
      application_id INTEGER NOT NULL,
      wallet_id INTEGER NOT NULL REFERENCES student_payout_wallets(id),
      provider VARCHAR(20) NOT NULL CHECK (provider IN ('gcash', 'maya')),
      amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
      currency VARCHAR(10) NOT NULL DEFAULT 'PHP',
      status VARCHAR(40) NOT NULL DEFAULT 'Pending Approval' CHECK (status IN ('Pending Approval', 'Awaiting Processing', 'Processing', 'Successful', 'Failed', 'Reversed', 'Requires Reconciliation')),
      provider_transaction_reference VARCHAR(120),
      initiated_by VARCHAR(120) NOT NULL,
      approved_by VARCHAR(120),
      initiated_at TIMESTAMPTZ DEFAULT NOW(),
      completed_at TIMESTAMPTZ,
      last_provider_check_at TIMESTAMPTZ,
      failure_reason TEXT,
      provider_response_meta JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS wallet_payout_audit_logs (
      id SERIAL PRIMARY KEY,
      actor_id VARCHAR(120) NOT NULL,
      actor_role VARCHAR(40) NOT NULL,
      action VARCHAR(80) NOT NULL,
      student_id INTEGER,
      application_id INTEGER,
      wallet_id INTEGER,
      transaction_reference VARCHAR(100),
      provider VARCHAR(20),
      metadata JSONB DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  tablesEnsured = true;
}

async function recordWalletAudit({
  actorId,
  actorRole,
  action,
  studentId = null,
  applicationId = null,
  walletId = null,
  transactionReference = null,
  provider = null,
  metadata = {},
}) {
  await ensureWalletTables();
  await pool.query(
    `INSERT INTO wallet_payout_audit_logs
      (actor_id, actor_role, action, student_id, application_id, wallet_id, transaction_reference, provider, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
    [
      String(actorId),
      String(actorRole || 'student'),
      action,
      studentId,
      applicationId,
      walletId,
      transactionReference,
      provider,
      JSON.stringify(metadata || {}),
    ]
  );
}

async function findActiveLinkingSession(studentId, provider) {
  await ensureWalletTables();
  const res = await pool.query(
    `SELECT * FROM wallet_linking_sessions
     WHERE student_id = $1 AND provider = $2 AND status = 'created' AND consumed_at IS NULL AND expires_at > NOW()
     ORDER BY created_at DESC LIMIT 1`,
    [studentId, provider]
  );
  return res.rows[0] || null;
}

async function createLinkingSession({
  studentId,
  applicationId = null,
  provider,
  stateHash,
  pkceVerifierEncrypted,
  redirectUri,
  ttlSeconds = 600,
}) {
  await ensureWalletTables();
  const sessionId = crypto.randomUUID();
  const res = await pool.query(
    `INSERT INTO wallet_linking_sessions
      (session_id, student_id, application_id, provider, state_hash, pkce_verifier_encrypted, redirect_uri, status, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'created', NOW() + ($8 || ' seconds')::interval)
     RETURNING *`,
    [sessionId, studentId, applicationId, provider, stateHash, pkceVerifierEncrypted, redirectUri, String(ttlSeconds)]
  );
  return res.rows[0];
}

async function findLinkingSessionByStateHash(stateHash) {
  await ensureWalletTables();
  const res = await pool.query(
    `SELECT * FROM wallet_linking_sessions WHERE state_hash = $1 LIMIT 1`,
    [stateHash]
  );
  return res.rows[0] || null;
}

async function markLinkingSessionStatus(sessionId, status) {
  await ensureWalletTables();
  const res = await pool.query(
    `UPDATE wallet_linking_sessions
     SET status = $2, consumed_at = COALESCE(consumed_at, NOW())
     WHERE session_id = $1
     RETURNING *`,
    [sessionId, status]
  );
  return res.rows[0] || null;
}

async function cancelActiveLinkingSessions(studentId, provider = null) {
  await ensureWalletTables();
  if (provider) {
    await pool.query(
      `UPDATE wallet_linking_sessions
       SET status = 'cancelled', consumed_at = NOW()
       WHERE student_id = $1 AND provider = $2 AND status = 'created' AND consumed_at IS NULL`,
      [studentId, provider]
    );
  } else {
    await pool.query(
      `UPDATE wallet_linking_sessions
       SET status = 'cancelled', consumed_at = NOW()
       WHERE student_id = $1 AND status = 'created' AND consumed_at IS NULL`,
      [studentId]
    );
  }
}

async function getStudentWallets(studentId, applicationId = null) {
  await ensureWalletTables();
  const params = [studentId];
  let where = `student_id = $1 AND verification_status != 'unlinked'`;
  if (applicationId) {
    params.push(applicationId);
    where += ` AND (application_id = $2 OR application_id IS NULL)`;
  }
  const res = await pool.query(
    `SELECT id, student_id, application_id, provider, linking_method, verification_status,
            wallet_mobile_masked, account_holder_masked, identity_match_details,
            consent_granted_at, verified_at, created_at, updated_at
     FROM student_payout_wallets
     WHERE ${where}
     ORDER BY updated_at DESC`,
    params
  );
  return res.rows;
}

async function getWalletById(walletId) {
  await ensureWalletTables();
  const res = await pool.query(`SELECT * FROM student_payout_wallets WHERE id = $1 LIMIT 1`, [walletId]);
  return res.rows[0] || null;
}

async function saveWalletRecord({
  studentId,
  applicationId = null,
  provider,
  linkingMethod,
  verificationStatus,
  walletMobileEncrypted,
  walletMobileMasked,
  walletMobileHash,
  accountHolderEncrypted,
  accountHolderMasked,
  providerAccountId = null,
  providerAccessTokenEncrypted = null,
  providerRefreshTokenEncrypted = null,
  identityMatchDetails = {},
  consentGrantedAt = null,
  verifiedAt = null,
}) {
  await ensureWalletTables();
  // Enforce invariant: manual_fallback can NEVER be stored as 'verified'
  const safeStatus =
    linkingMethod === 'manual_fallback' && verificationStatus === 'verified'
      ? 'pending'
      : verificationStatus;

  // Unlink any previous active wallet for this student if saving a newly verified or pending beneficiary
  if (safeStatus === 'verified' || safeStatus === 'pending') {
    await pool.query(
      `UPDATE student_payout_wallets
       SET verification_status = 'unlinked', unlinked_at = NOW(), updated_at = NOW()
       WHERE student_id = $1 AND verification_status IN ('verified', 'pending')`,
      [studentId]
    );
  }

  const res = await pool.query(
    `INSERT INTO student_payout_wallets
      (student_id, application_id, provider, linking_method, verification_status,
       wallet_mobile_encrypted, wallet_mobile_masked, wallet_mobile_hash,
       account_holder_encrypted, account_holder_masked, provider_account_id,
       provider_access_token_encrypted, provider_refresh_token_encrypted,
       identity_match_details, consent_granted_at, verified_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15,$16)
     RETURNING id, student_id, application_id, provider, linking_method, verification_status,
               wallet_mobile_masked, account_holder_masked, identity_match_details,
               consent_granted_at, verified_at, created_at, updated_at`,
    [
      studentId,
      applicationId,
      provider,
      linkingMethod,
      safeStatus,
      walletMobileEncrypted,
      walletMobileMasked,
      walletMobileHash,
      accountHolderEncrypted,
      accountHolderMasked,
      providerAccountId,
      providerAccessTokenEncrypted,
      providerRefreshTokenEncrypted,
      JSON.stringify(identityMatchDetails || {}),
      consentGrantedAt,
      safeStatus === 'verified' ? verifiedAt || new Date() : null,
    ]
  );
  return res.rows[0];
}

async function hasActivePayoutForStudent(studentId, applicationId = null) {
  await ensureWalletTables();
  const params = [studentId, ACTIVE_PAYOUT_STATUSES];
  let sql = `SELECT id, transaction_reference, status, provider, amount FROM scholarship_payouts
             WHERE student_id = $1 AND status = ANY($2::text[])`;
  if (applicationId) {
    params.push(applicationId);
    sql += ` AND application_id = $3`;
  }
  sql += ` ORDER BY created_at DESC LIMIT 1`;
  const res = await pool.query(sql, params);
  return res.rows[0] || null;
}

async function unlinkWallet(walletId, studentId) {
  await ensureWalletTables();
  const res = await pool.query(
    `UPDATE student_payout_wallets
     SET verification_status = 'unlinked',
         provider_access_token_encrypted = NULL,
         provider_refresh_token_encrypted = NULL,
         unlinked_at = NOW(),
         updated_at = NOW()
     WHERE id = $1 AND student_id = $2
     RETURNING id, provider, verification_status, unlinked_at`,
    [walletId, studentId]
  );
  return res.rows[0] || null;
}

async function flagWalletChangePendingReview(walletId, studentId) {
  await ensureWalletTables();
  const res = await pool.query(
    `UPDATE student_payout_wallets
     SET verification_status = 'change_pending_review', updated_at = NOW()
     WHERE id = $1 AND student_id = $2
     RETURNING id, provider, verification_status, wallet_mobile_masked, account_holder_masked`,
    [walletId, studentId]
  );
  return res.rows[0] || null;
}

async function findPayoutByReference(transactionReference) {
  await ensureWalletTables();
  const res = await pool.query(
    `SELECT * FROM scholarship_payouts WHERE transaction_reference = $1 LIMIT 1`,
    [transactionReference]
  );
  return res.rows[0] || null;
}

async function findActiveOrSuccessfulPayoutForApplication(applicationId) {
  await ensureWalletTables();
  const res = await pool.query(
    `SELECT * FROM scholarship_payouts
     WHERE application_id = $1 AND status NOT IN ('Failed', 'Reversed')
     ORDER BY created_at DESC LIMIT 1`,
    [applicationId]
  );
  return res.rows[0] || null;
}

async function createPayoutRecord({
  transactionReference,
  studentId,
  applicationId,
  walletId,
  provider,
  amount,
  initiatedBy,
  status = 'Pending Approval',
}) {
  await ensureWalletTables();
  const res = await pool.query(
    `INSERT INTO scholarship_payouts
      (transaction_reference, student_id, application_id, wallet_id, provider, amount, status, initiated_by, initiated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
     RETURNING *`,
    [transactionReference, studentId, applicationId, walletId, provider, amount, status, initiatedBy]
  );
  return res.rows[0];
}

async function updatePayoutStatus({
  transactionReference,
  status,
  providerTransactionReference = null,
  approvedBy = null,
  failureReason = null,
  providerResponseMeta = null,
  markCompleted = false,
  markChecked = false,
}) {
  await ensureWalletTables();
  const res = await pool.query(
    `UPDATE scholarship_payouts
     SET status = $2,
         provider_transaction_reference = COALESCE($3, provider_transaction_reference),
         approved_by = COALESCE($4, approved_by),
         failure_reason = COALESCE($5, failure_reason),
         provider_response_meta = CASE WHEN $6::jsonb IS NOT NULL THEN $6::jsonb ELSE provider_response_meta END,
         completed_at = CASE WHEN $7 THEN NOW() ELSE completed_at END,
         last_provider_check_at = CASE WHEN $8 THEN NOW() ELSE last_provider_check_at END,
         updated_at = NOW()
     WHERE transaction_reference = $1
     RETURNING *`,
    [
      transactionReference,
      status,
      providerTransactionReference,
      approvedBy,
      failureReason,
      providerResponseMeta ? JSON.stringify(providerResponseMeta) : null,
      markCompleted,
      markChecked,
    ]
  );
  return res.rows[0] || null;
}

async function getStudentPayouts(studentId) {
  await ensureWalletTables();
  const res = await pool.query(
    `SELECT transaction_reference, application_id, provider, amount, currency, status,
            provider_transaction_reference, initiated_at, completed_at, failure_reason
     FROM scholarship_payouts
     WHERE student_id = $1
     ORDER BY initiated_at DESC`,
    [studentId]
  );
  return res.rows;
}

module.exports = {
  ACTIVE_PAYOUT_STATUSES,
  ensureWalletTables,
  recordWalletAudit,
  findActiveLinkingSession,
  createLinkingSession,
  findLinkingSessionByStateHash,
  markLinkingSessionStatus,
  cancelActiveLinkingSessions,
  getStudentWallets,
  getWalletById,
  saveWalletRecord,
  hasActivePayoutForStudent,
  unlinkWallet,
  flagWalletChangePendingReview,
  findPayoutByReference,
  findActiveOrSuccessfulPayoutForApplication,
  createPayoutRecord,
  updatePayoutStatus,
  getStudentPayouts,
};
