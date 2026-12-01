// backend/controllers/passkeyController.js
// Real FIDO2 / WebAuthn Passkey authentication supporting:
// - Android Fingerprint / Face Unlock (Chrome, Edge, Samsung Internet, PWA)
// - iOS Face ID / Touch ID (Safari, Add-to-Home-Screen PWA)
// - Windows Hello & macOS Touch ID
// Uses hardware-backed platform authenticators with single-use replay-proof challenges.

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const { pool } = require('../config/db');

const JWT_SECRET = process.env.JWT_SECRET || 'eduscholar_secure_jwt_production_secret_2026';
const RP_NAME = 'EduScholar Student';
const CHALLENGE_TTL_SECONDS = 120; // 2-minute single-use WebAuthn challenge
// ES256 (-7) and RS256 (-257): universally supported across iOS Face ID, Android Biometrics, Windows Hello & macOS Touch ID
const SUPPORTED_ALG_IDS = [-7, -257];

let passkeyTablesReadyPromise = null;

async function ensurePasskeyTables() {
  if (!passkeyTablesReadyPromise) {
    passkeyTablesReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS user_passkeys (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          credential_id TEXT NOT NULL UNIQUE,
          public_key TEXT NOT NULL,
          counter BIGINT NOT NULL DEFAULT 0,
          device_name VARCHAR(160) NOT NULL DEFAULT 'Passkey Device',
          device_type VARCHAR(40) NOT NULL DEFAULT 'singleDevice',
          backed_up BOOLEAN NOT NULL DEFAULT FALSE,
          transports TEXT[],
          last_used_at TIMESTAMPTZ,
          revoked_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_user_passkeys_user
        ON user_passkeys (user_id) WHERE revoked_at IS NULL;
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS passkey_challenges (
          challenge_id VARCHAR(64) PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          challenge TEXT NOT NULL,
          purpose VARCHAR(32) NOT NULL,
          rp_id VARCHAR(160) NOT NULL,
          expected_origin VARCHAR(255) NOT NULL,
          consumed BOOLEAN NOT NULL DEFAULT FALSE,
          consumed_at TIMESTAMPTZ,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_passkey_challenges_expires
        ON passkey_challenges (expires_at);
      `);
    })().catch((err) => {
      passkeyTablesReadyPromise = null;
      throw err;
    });
  }
  return passkeyTablesReadyPromise;
}

function generateToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function formatUserResponse(user) {
  const appId =
    user.application_code ||
    user.reference_id ||
    (user.role === 'student' && user.id
      ? `APP-2026-${String(user.id).padStart(4, '0')}`
      : null);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    student_id: user.student_id,
    studentId: user.student_id,
    application_code: user.application_code,
    reference_id: user.reference_id,
    application_id: appId,
    applicationId: appId,
    department: user.department,
    major: user.major,
    gpa: user.gpa ? Number(user.gpa) : null,
    financialAidYear: user.financial_aid_year,
    avatar: user.avatar,
    phone: user.phone,
    address: user.address,
    barangay: user.barangay,
    district: user.district,
    city: user.city,
    province: user.province,
    zipCode: user.zip_code,
    status: user.status,
    hasCompletedBasicForm: true,
  };
}

function isAllowedWebAuthnOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  const protocol = parsed.protocol;

  // Local dev HTTP/HTTPS
  if ((host === 'localhost' || host === '127.0.0.1') && (protocol === 'http:' || protocol === 'https:')) {
    return true;
  }

  // Production HTTPS origins
  if (protocol !== 'https:') return false;

  const explicitAllowed = [
    'eduscholar-mobile.vercel.app',
    'eduscholar-app.vercel.app',
    'eduscholar-student-app.vercel.app',
    ...(process.env.WEBAUTHN_ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  ];

  if (explicitAllowed.includes(host) || explicitAllowed.includes(origin.toLowerCase())) {
    return true;
  }

  // Allow EduScholar Vercel preview deployments
  if (/^eduscholar-[a-z0-9-]+\.vercel\.app$/i.test(host)) {
    return true;
  }

  return false;
}

function resolveRpContext(req) {
  const headerOrigin = String(req.headers.origin || '').trim();
  let origin = headerOrigin;

  if (!origin) {
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (host) {
      origin = `${proto}://${host}`;
    }
  }

  if (!isAllowedWebAuthnOrigin(origin)) {
    return null;
  }

  const parsed = new URL(origin);
  return {
    expectedOrigin: parsed.origin,
    rpID: parsed.hostname.toLowerCase(),
  };
}

async function writeAuditLog(userId, action, details) {
  try {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, rationale)
       VALUES ($1, 'student', $2, 'passkey', $3, $4)`,
      [userId || null, action, String(userId || 'unknown'), String(details || '').slice(0, 500)]
    );
  } catch {
    // Non-blocking audit logging
  }
}

async function cleanupExpiredChallenges() {
  try {
    await pool.query(`DELETE FROM passkey_challenges WHERE expires_at < NOW() - INTERVAL '10 minutes'`);
  } catch {
    // Non-fatal cleanup
  }
}

/**
 * POST /api/auth/passkey/register/options (Authenticated student)
 * Generates FIDO2 platform authenticator options (iOS Face ID / Touch ID, Android Fingerprint / Face, Windows Hello).
 */
exports.createRegistrationOptions = async (req, res) => {
  try {
    await ensurePasskeyTables();
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({
        success: false,
        message: 'Passkey setup is available for Student accounts only.',
      });
    }

    const rp = resolveRpContext(req);
    if (!rp) {
      return res.status(400).json({
        success: false,
        message: 'Passkeys require a trusted HTTPS connection.',
      });
    }

    const userRes = await pool.query(
      `SELECT id, name, email, role FROM users WHERE id = $1 LIMIT 1`,
      [req.user.id]
    );
    const user = userRes.rows[0];
    if (!user) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const existingRes = await pool.query(
      `SELECT credential_id, transports FROM user_passkeys
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [user.id]
    );

    const excludeCredentials = existingRes.rows.map((row) => ({
      id: row.credential_id,
      transports: Array.isArray(row.transports) && row.transports.length > 0 ? row.transports : ['internal'],
    }));

    const options = await generateRegistrationOptions({
      rpName: RP_NAME,
      rpID: rp.rpID,
      userName: user.email,
      userID: new Uint8Array(Buffer.from(`eduscholar-student-${user.id}`, 'utf8')),
      userDisplayName: user.name || user.email,
      timeout: 60000,
      attestationType: 'none',
      excludeCredentials,
      supportedAlgorithmIDs: SUPPORTED_ALG_IDS,
      preferredAuthenticatorType: 'localDevice',
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        residentKey: 'required',
        requireResidentKey: true,
        userVerification: 'required',
      },
    });

    const challengeId = `pkreg_${crypto.randomBytes(18).toString('hex')}`;
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000);

    await pool.query(
      `INSERT INTO passkey_challenges (challenge_id, user_id, challenge, purpose, rp_id, expected_origin, expires_at)
       VALUES ($1, $2, $3, 'registration', $4, $5, $6)`,
      [challengeId, user.id, options.challenge, rp.rpID, rp.expectedOrigin, expiresAt]
    );

    void cleanupExpiredChallenges();

    return res.json({
      success: true,
      challengeId,
      options,
    });
  } catch (err) {
    console.error('[Passkey] createRegistrationOptions error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not start passkey setup right now. Please try again.',
    });
  }
};

/**
 * POST /api/auth/passkey/register/verify (Authenticated student)
 * Verifies WebAuthn attestation response and stores the public key in PostgreSQL.
 */
exports.verifyRegistration = async (req, res) => {
  try {
    await ensurePasskeyTables();
    if (!req.user || req.user.role !== 'student') {
      return res.status(403).json({
        success: false,
        message: 'Passkey setup is available for Student accounts only.',
      });
    }

    const { challengeId, credential, deviceName } = req.body || {};
    if (!challengeId || !credential) {
      return res.status(400).json({
        success: false,
        message: 'Missing passkey verification data.',
      });
    }

    // Atomically consume challenge to strictly prevent replay
    const chRes = await pool.query(
      `UPDATE passkey_challenges
       SET consumed = TRUE, consumed_at = NOW()
       WHERE challenge_id = $1
         AND user_id = $2
         AND purpose = 'registration'
         AND consumed = FALSE
         AND expires_at > NOW()
       RETURNING *`,
      [String(challengeId), req.user.id]
    );

    const challengeRow = chRes.rows[0];
    if (!challengeRow) {
      return res.status(400).json({
        success: false,
        message: 'This passkey setup session expired. Please try again.',
      });
    }

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: credential,
        expectedChallenge: challengeRow.challenge,
        expectedOrigin: challengeRow.expected_origin,
        expectedRPID: challengeRow.rp_id,
        requireUserVerification: true,
        supportedAlgorithmIDs: SUPPORTED_ALG_IDS,
      });
    } catch (verifyErr) {
      console.error('[Passkey] verifyRegistrationResponse failed:', verifyErr?.message || verifyErr);
      return res.status(400).json({
        success: false,
        message: 'Passkey cryptographic verification failed. Please try enrolling again.',
      });
    }

    if (!verification.verified || !verification.registrationInfo) {
      return res.status(400).json({
        success: false,
        message: 'Could not verify your biometric passkey.',
      });
    }

    const {
      credential: verifiedCred,
      credentialDeviceType,
      credentialBackedUp,
    } = verification.registrationInfo;

    const cleanDeviceName =
      typeof deviceName === 'string' && deviceName.trim()
        ? deviceName.trim().slice(0, 140)
        : 'Biometric Passkey';

    const publicKeyB64Url = Buffer.from(verifiedCred.publicKey).toString('base64url');
    const transports = Array.isArray(verifiedCred.transports) && verifiedCred.transports.length > 0
      ? verifiedCred.transports
      : ['internal'];

    const insertRes = await pool.query(
      `INSERT INTO user_passkeys (
         user_id, credential_id, public_key, counter, device_name, device_type, backed_up, transports
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (credential_id) DO UPDATE
       SET public_key = EXCLUDED.public_key,
           counter = EXCLUDED.counter,
           device_name = EXCLUDED.device_name,
           device_type = EXCLUDED.device_type,
           backed_up = EXCLUDED.backed_up,
           transports = EXCLUDED.transports,
           revoked_at = NULL
       RETURNING id, credential_id, device_name, device_type, backed_up, last_used_at, created_at`,
      [
        req.user.id,
        verifiedCred.id,
        publicKeyB64Url,
        Number(verifiedCred.counter || 0),
        cleanDeviceName,
        credentialDeviceType || 'singleDevice',
        Boolean(credentialBackedUp),
        transports,
      ]
    );

    await writeAuditLog(req.user.id, 'PASSKEY_REGISTERED', `Enrolled passkey (${cleanDeviceName})`);

    return res.status(201).json({
      success: true,
      message: 'Biometric passkey enabled successfully!',
      passkey: insertRes.rows[0],
    });
  } catch (err) {
    console.error('[Passkey] verifyRegistration error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not save passkey right now. Please try again.',
    });
  }
};

/**
 * POST /api/auth/passkey/login/options (Public, rate-limited)
 * Supports 1-tap discoverable (usernameless) passkey login OR email-scoped passkey lookup.
 */
exports.createAuthenticationOptions = async (req, res) => {
  try {
    await ensurePasskeyTables();
    const rp = resolveRpContext(req);
    if (!rp) {
      return res.status(400).json({
        success: false,
        message: 'Passkeys require a trusted HTTPS connection.',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    let allowCredentials = [];

    if (email) {
      const credRes = await pool.query(
        `SELECT p.credential_id, p.transports
         FROM user_passkeys p
         INNER JOIN users u ON u.id = p.user_id
         WHERE LOWER(u.email) = $1
           AND u.role = 'student'
           AND p.revoked_at IS NULL`,
        [email]
      );
      if (credRes.rows.length > 0) {
        allowCredentials = credRes.rows.map((row) => ({
          id: row.credential_id,
          transports: Array.isArray(row.transports) && row.transports.length > 0 ? row.transports : ['internal'],
        }));
      }
    }

    const options = await generateAuthenticationOptions({
      rpID: rp.rpID,
      timeout: 60000,
      userVerification: 'required',
      ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
    });

    const challengeId = `pkauth_${crypto.randomBytes(18).toString('hex')}`;
    const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SECONDS * 1000);

    await pool.query(
      `INSERT INTO passkey_challenges (challenge_id, user_id, challenge, purpose, rp_id, expected_origin, expires_at)
       VALUES ($1, NULL, $2, 'authentication', $3, $4, $5)`,
      [challengeId, options.challenge, rp.rpID, rp.expectedOrigin, expiresAt]
    );

    void cleanupExpiredChallenges();

    return res.json({
      success: true,
      challengeId,
      options,
    });
  } catch (err) {
    console.error('[Passkey] createAuthenticationOptions error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not start biometric sign-in right now. Please try again.',
    });
  }
};

/**
 * POST /api/auth/passkey/login/verify (Public, rate-limited)
 * Verifies hardware biometric assertion and issues a full Student JWT session.
 */
exports.verifyAuthentication = async (req, res) => {
  try {
    await ensurePasskeyTables();
    const { challengeId, credential } = req.body || {};

    if (!challengeId || !credential || !credential.id) {
      return res.status(400).json({
        success: false,
        message: 'Invalid passkey sign-in request.',
      });
    }

    // Atomically consume single-use challenge
    const chRes = await pool.query(
      `UPDATE passkey_challenges
       SET consumed = TRUE, consumed_at = NOW()
       WHERE challenge_id = $1
         AND purpose = 'authentication'
         AND consumed = FALSE
         AND expires_at > NOW()
       RETURNING *`,
      [String(challengeId)]
    );

    const challengeRow = chRes.rows[0];
    if (!challengeRow) {
      return res.status(400).json({
        success: false,
        message: 'This biometric sign-in prompt expired. Please tap again.',
      });
    }

    // Look up active passkey + student account
    const credRes = await pool.query(
      `SELECT p.id AS passkey_id,
              p.credential_id,
              p.public_key,
              p.counter,
              p.transports,
              p.device_name,
              u.*
       FROM user_passkeys p
       INNER JOIN users u ON u.id = p.user_id
       WHERE p.credential_id = $1
         AND p.revoked_at IS NULL
       LIMIT 1`,
      [String(credential.id)]
    );

    const record = credRes.rows[0];
    if (!record) {
      return res.status(401).json({
        success: false,
        message: 'This passkey is no longer active. Please sign in with email and set up a new passkey in Settings.',
      });
    }

    if (record.role !== 'student') {
      return res.status(403).json({
        success: false,
        message: 'This app is for EduScholar Student accounts only.',
      });
    }

    if (record.status && String(record.status).toLowerCase() === 'suspended') {
      return res.status(403).json({
        success: false,
        message: 'Your student account is currently suspended. Please contact QCYDO Support.',
      });
    }

    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: credential,
        expectedChallenge: challengeRow.challenge,
        expectedOrigin: challengeRow.expected_origin,
        expectedRPID: challengeRow.rp_id,
        requireUserVerification: true,
        credential: {
          id: record.credential_id,
          publicKey: new Uint8Array(Buffer.from(record.public_key, 'base64url')),
          counter: Number(record.counter || 0),
          transports: Array.isArray(record.transports) ? record.transports : undefined,
        },
      });
    } catch (verifyErr) {
      console.error('[Passkey] verifyAuthenticationResponse failed:', verifyErr?.message || verifyErr);
      return res.status(401).json({
        success: false,
        message: 'Biometric verification failed. Please try again or sign in with your email.',
      });
    }

    if (!verification.verified || !verification.authenticationInfo) {
      return res.status(401).json({
        success: false,
        message: 'Biometric verification could not be confirmed.',
      });
    }

    const { newCounter, credentialDeviceType, credentialBackedUp } = verification.authenticationInfo;

    await pool.query(
      `UPDATE user_passkeys
       SET counter = $1,
           device_type = COALESCE($2, device_type),
           backed_up = COALESCE($3, backed_up),
           last_used_at = NOW()
       WHERE id = $4`,
      [Number(newCounter || 0), credentialDeviceType || null, Boolean(credentialBackedUp), record.passkey_id]
    );

    await writeAuditLog(record.id, 'PASSKEY_LOGIN_SUCCESS', `Signed in with passkey (${record.device_name})`);

    const token = generateToken(record);
    return res.json({
      success: true,
      token,
      user: formatUserResponse(record),
      message: `Signed in with ${record.device_name}`,
    });
  } catch (err) {
    console.error('[Passkey] verifyAuthentication error:', err);
    return res.status(500).json({
      success: false,
      message: 'Unable to complete biometric sign-in right now. Please try again.',
    });
  }
};

/**
 * GET /api/auth/passkey/list (Authenticated student)
 */
exports.listMyPasskeys = async (req, res) => {
  try {
    await ensurePasskeyTables();
    const result = await pool.query(
      `SELECT id, credential_id, device_name, device_type, backed_up, last_used_at, created_at
       FROM user_passkeys
       WHERE user_id = $1 AND revoked_at IS NULL
       ORDER BY COALESCE(last_used_at, created_at) DESC`,
      [req.user.id]
    );
    return res.json({
      success: true,
      passkeys: result.rows,
    });
  } catch (err) {
    console.error('[Passkey] listMyPasskeys error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not load your saved passkeys right now.',
    });
  }
};

/**
 * DELETE /api/auth/passkey/:id (Authenticated student)
 */
exports.revokePasskey = async (req, res) => {
  try {
    await ensurePasskeyTables();
    const passkeyId = Number(req.params.id);
    if (!Number.isInteger(passkeyId) || passkeyId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid passkey ID.' });
    }

    const result = await pool.query(
      `UPDATE user_passkeys
       SET revoked_at = NOW()
       WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
       RETURNING id, device_name`,
      [passkeyId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Passkey not found.' });
    }

    await writeAuditLog(req.user.id, 'PASSKEY_REVOKED', `Removed passkey (${result.rows[0].device_name})`);

    return res.json({
      success: true,
      message: 'Passkey removed successfully.',
    });
  } catch (err) {
    console.error('[Passkey] revokePasskey error:', err);
    return res.status(500).json({
      success: false,
      message: 'Could not remove passkey right now.',
    });
  }
};
