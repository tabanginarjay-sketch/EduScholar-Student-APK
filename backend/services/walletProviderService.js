// backend/services/walletProviderService.js
const crypto = require('crypto');

const VALID_PROVIDERS = new Set(['gcash', 'maya']);

function getProviderConfig(provider) {
  const p = String(provider || '').toLowerCase().trim();
  if (!VALID_PROVIDERS.has(p)) {
    throw new Error(`Unsupported wallet provider: ${provider}`);
  }

  if (p === 'gcash') {
    const env = (process.env.GCASH_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
    const clientId = (process.env.GCASH_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GCASH_CLIENT_SECRET || '').trim();
    const merchantId = (process.env.GCASH_MERCHANT_ID || '').trim();
    const authUrl = (process.env.GCASH_AUTH_URL || '').trim();
    const tokenUrl = (process.env.GCASH_TOKEN_URL || '').trim();
    const userInfoUrl = (process.env.GCASH_USERINFO_URL || '').trim();
    const disbursementUrl = (process.env.GCASH_DISBURSEMENT_URL || '').trim();
    const redirectUri = (process.env.GCASH_REDIRECT_URI || '').trim();
    const webhookSecret = (process.env.GCASH_WEBHOOK_SECRET || '').trim();

    const missingOAuth = [];
    if (!clientId) missingOAuth.push('GCASH_CLIENT_ID');
    if (!clientSecret) missingOAuth.push('GCASH_CLIENT_SECRET');
    if (!authUrl) missingOAuth.push('GCASH_AUTH_URL');
    if (!tokenUrl) missingOAuth.push('GCASH_TOKEN_URL');
    if (!redirectUri) missingOAuth.push('GCASH_REDIRECT_URI');

    const missingPayout = [];
    if (!merchantId) missingPayout.push('GCASH_MERCHANT_ID');
    if (!disbursementUrl) missingPayout.push('GCASH_DISBURSEMENT_URL');
    if (!webhookSecret) missingPayout.push('GCASH_WEBHOOK_SECRET');

    return {
      provider: 'gcash',
      displayName: 'GCash',
      description: 'Receive your scholarship allowance through GCash.',
      environment: env,
      integrationMethod: 'GCash OAuth 2.0 SSO (API Portal) + GCash Funds Disbursement Service (FDS)',
      oauthConfigured: missingOAuth.length === 0,
      payoutConfigured: missingOAuth.length === 0 && missingPayout.length === 0,
      missingCredentials: [...missingOAuth, ...missingPayout],
      clientId,
      clientSecret,
      merchantId,
      authUrl,
      tokenUrl,
      userInfoUrl,
      disbursementUrl,
      redirectUri,
      webhookSecret,
      scopes: (process.env.GCASH_SCOPES || 'openid profile phone').trim(),
    };
  }

  // Maya
  const env = (process.env.MAYA_ENV || 'sandbox').toLowerCase() === 'production' ? 'production' : 'sandbox';
  const clientId = (process.env.MAYA_CLIENT_ID || '').trim();
  const clientSecret = (process.env.MAYA_CLIENT_SECRET || '').trim();
  const authUrl = (process.env.MAYA_AUTH_URL || '').trim();
  const tokenUrl =
    (process.env.MAYA_TOKEN_URL || '').trim() ||
    (env === 'production' ? 'https://api.maya.ph/token' : 'https://sandbox.api.maya.ph/token');
  const userInfoUrl = (process.env.MAYA_USERINFO_URL || '').trim();
  const disbursementUrl = (process.env.MAYA_REMITTANCE_URL || process.env.MAYA_TRANSFER_URL || '').trim();
  const redirectUri = (process.env.MAYA_REDIRECT_URI || '').trim();
  const webhookSecret = (process.env.MAYA_WEBHOOK_SECRET || '').trim();
  const jwsPrivateKey = (process.env.MAYA_JWS_PRIVATE_KEY || '').trim();

  const missingOAuth = [];
  if (!clientId) missingOAuth.push('MAYA_CLIENT_ID');
  if (!clientSecret) missingOAuth.push('MAYA_CLIENT_SECRET');
  if (!authUrl) missingOAuth.push('MAYA_AUTH_URL');
  if (!redirectUri) missingOAuth.push('MAYA_REDIRECT_URI');

  const missingPayout = [];
  if (!disbursementUrl) missingPayout.push('MAYA_REMITTANCE_URL');
  if (!jwsPrivateKey) missingPayout.push('MAYA_JWS_PRIVATE_KEY');
  if (!webhookSecret) missingPayout.push('MAYA_WEBHOOK_SECRET');

  return {
    provider: 'maya',
    displayName: 'Maya',
    description: 'Receive your scholarship allowance through Maya.',
    environment: env,
    integrationMethod: 'Login with Maya (OAuth 2.0) + Maya Unified Transfer / Remittance API',
    oauthConfigured: missingOAuth.length === 0,
    payoutConfigured: missingOAuth.length === 0 && missingPayout.length === 0,
    missingCredentials: [...missingOAuth, ...missingPayout],
    clientId,
    clientSecret,
    authUrl,
    tokenUrl,
    userInfoUrl,
    disbursementUrl,
    redirectUri,
    webhookSecret,
    jwsPrivateKey,
    scopes: (process.env.MAYA_SCOPES || 'openid profile phone').trim(),
  };
}

function getPublicProviderCapabilities() {
  return ['gcash', 'maya'].map((p) => {
    const cfg = getProviderConfig(p);
    return {
      provider: cfg.provider,
      displayName: cfg.displayName,
      description: cfg.description,
      environment: cfg.environment,
      integrationMethod: cfg.integrationMethod,
      oauthConfigured: cfg.oauthConfigured,
      payoutConfigured: cfg.payoutConfigured,
      fallbackAvailable: true,
      missingCredentials: cfg.missingCredentials,
    };
  });
}

function isAllowedRedirectUri(provider, candidateUri) {
  const cfg = getProviderConfig(provider);
  if (!candidateUri || !cfg.redirectUri) return false;
  try {
    const expected = new URL(cfg.redirectUri);
    const actual = new URL(candidateUri);
    return (
      expected.protocol === actual.protocol &&
      expected.host === actual.host &&
      expected.pathname === actual.pathname
    );
  } catch {
    return false;
  }
}

function buildAuthorizationUrl({ provider, state, codeChallenge, codeChallengeMethod = 'S256', redirectUri }) {
  const cfg = getProviderConfig(provider);
  if (!cfg.oauthConfigured) {
    const err = new Error(
      `${cfg.displayName} direct authorization is not yet provisioned in this environment. Missing: ${cfg.missingCredentials.join(', ')}`
    );
    err.code = 'PROVIDER_NOT_CONFIGURED';
    err.fallbackAvailable = true;
    throw err;
  }

  const targetRedirect = redirectUri || cfg.redirectUri;
  if (!isAllowedRedirectUri(provider, targetRedirect)) {
    const err = new Error('Redirect URI is not in the approved provider allowlist.');
    err.code = 'INVALID_REDIRECT_URI';
    throw err;
  }

  const url = new URL(cfg.authUrl);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', cfg.clientId);
  url.searchParams.set('redirect_uri', targetRedirect);
  url.searchParams.set('scope', cfg.scopes);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', codeChallengeMethod);

  return {
    authorizationUrl: url.toString(),
    redirectUri: targetRedirect,
    environment: cfg.environment,
  };
}

/**
 * Exchanges OAuth2 authorization code (with PKCE code_verifier) and retrieves authorized identity.
 * Supports an injectable `httpClient` for deterministic integration testing.
 */
async function exchangeAuthorizationCode({
  provider,
  code,
  codeVerifier,
  redirectUri,
  httpClient = globalThis.fetch,
}) {
  const cfg = getProviderConfig(provider);
  if (!cfg.oauthConfigured) {
    const err = new Error(`${cfg.displayName} OAuth credentials are not configured.`);
    err.code = 'PROVIDER_NOT_CONFIGURED';
    throw err;
  }

  const targetRedirect = redirectUri || cfg.redirectUri;
  if (!isAllowedRedirectUri(provider, targetRedirect)) {
    const err = new Error('Redirect URI mismatch during authorization code exchange.');
    err.code = 'INVALID_REDIRECT_URI';
    throw err;
  }

  const formBody = new URLSearchParams({
    grant_type: 'authorization_code',
    code: String(code || '').trim(),
    redirect_uri: targetRedirect,
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    code_verifier: String(codeVerifier || ''),
  });

  const tokenRes = await httpClient(cfg.tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: formBody.toString(),
  });

  const tokenPayload = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenPayload.access_token) {
    const providerErr = tokenPayload.error || tokenPayload.error_description || `HTTP ${tokenRes.status}`;
    const err = new Error(`Provider authorization exchange failed: ${providerErr}`);
    err.code = /expired|invalid_grant/i.test(String(providerErr))
      ? 'EXPIRED_AUTHORIZATION_CODE'
      : 'INVALID_AUTHORIZATION_RESPONSE';
    err.statusCode = 400;
    throw err;
  }

  let identityPayload = tokenPayload.user || tokenPayload.identity || null;
  if (!identityPayload && cfg.userInfoUrl) {
    const userRes = await httpClient(cfg.userInfoUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${tokenPayload.access_token}`,
        Accept: 'application/json',
      },
    });
    if (!userRes.ok) {
      const err = new Error(`Failed to fetch verified wallet identity from ${cfg.displayName}.`);
      err.code = 'PROVIDER_USERINFO_FAILED';
      err.statusCode = 502;
      throw err;
    }
    identityPayload = await userRes.json().catch(() => null);
  }

  if (!identityPayload) {
    const err = new Error(`Incomplete identity response from ${cfg.displayName}.`);
    err.code = 'INVALID_AUTHORIZATION_RESPONSE';
    err.statusCode = 502;
    throw err;
  }

  return {
    accessToken: tokenPayload.access_token,
    refreshToken: tokenPayload.refresh_token || null,
    expiresIn: Number(tokenPayload.expires_in || 3600),
    providerAccountId: String(
      identityPayload.sub || identityPayload.uid || identityPayload.accountId || identityPayload.id || ''
    ),
    identity: {
      firstName: identityPayload.given_name || identityPayload.firstName || '',
      middleName: identityPayload.middle_name || identityPayload.middleName || '',
      lastName: identityPayload.family_name || identityPayload.lastName || '',
      suffix: identityPayload.suffix || '',
      accountHolderName:
        identityPayload.name ||
        identityPayload.accountHolderName ||
        [
          identityPayload.given_name || identityPayload.firstName,
          identityPayload.middle_name || identityPayload.middleName,
          identityPayload.family_name || identityPayload.lastName,
        ]
          .filter(Boolean)
          .join(' '),
      mobileNumber:
        identityPayload.phone_number ||
        identityPayload.mobileNumber ||
        identityPayload.msisdn ||
        '',
      kycVerified: Boolean(
        identityPayload.kyc_verified ?? identityPayload.isFullyVerified ?? true
      ),
    },
  };
}

function signJwsPayload(payloadObj, privateKeyPem) {
  if (!privateKeyPem) return null;
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JOSE' })).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${headerB64}.${payloadB64}`);
  const sigB64 = signer.sign(privateKeyPem).toString('base64url');
  return `${headerB64}.${payloadB64}.${sigB64}`;
}

/**
 * Dispatches an approved scholarship payout via the provider's official disbursement/remittance API.
 * NEVER marks a payout 'Successful' purely from HTTP 202 acceptance; returns 'Processing' until
 * provider confirmation / signed webhook arrives, or 'Requires Reconciliation' on ambiguous response.
 */
async function dispatchProviderPayout({
  provider,
  transactionReference,
  walletMobile,
  accountHolderName,
  amount,
  currency = 'PHP',
  httpClient = globalThis.fetch,
}) {
  const cfg = getProviderConfig(provider);
  if (!cfg.payoutConfigured) {
    const err = new Error(
      `${cfg.displayName} payout integration is not yet provisioned (${cfg.missingCredentials.join(', ')}).`
    );
    err.code = 'PAYOUT_PROVIDER_NOT_CONFIGURED';
    throw err;
  }

  const payload = {
    referenceId: transactionReference,
    merchantId: cfg.merchantId || undefined,
    amount: { value: Number(amount).toFixed(2), currency },
    recipient: {
      mobileNumber: walletMobile,
      accountHolderName,
    },
    purpose: 'Quezon City EduScholar Scholarship Allowance',
  };

  const headers = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'x-idempotency-key': transactionReference,
  };

  if (provider === 'maya' && cfg.jwsPrivateKey) {
    headers['x-jws-signature'] = signJwsPayload(payload, cfg.jwsPrivateKey);
  }

  try {
    const res = await httpClient(cfg.disbursementUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = await res.json().catch(() => ({}));

    if (res.status >= 500 || res.status === 408 || res.status === 504) {
      return {
        status: 'Requires Reconciliation',
        providerTransactionReference: data.transactionId || data.id || null,
        ambiguous: true,
        failureReason: `Ambiguous provider response (HTTP ${res.status}). Status inquiry required before any retry.`,
        rawMeta: { httpStatus: res.status, code: data.code || null },
      };
    }

    if (!res.ok) {
      return {
        status: 'Failed',
        providerTransactionReference: data.transactionId || data.id || null,
        ambiguous: false,
        failureReason: data.message || data.error_description || `Provider rejected payout (HTTP ${res.status})`,
        rawMeta: { httpStatus: res.status, code: data.code || null },
      };
    }

    // Even on HTTP 200/202 acceptance, keep status as 'Processing' unless provider returns explicit terminal settlement
    const providerStatus = String(data.status || '').toUpperCase();
    const mappedStatus =
      providerStatus === 'COMPLETED' || providerStatus === 'SETTLED' || providerStatus === 'SUCCESS'
        ? 'Successful'
        : providerStatus === 'FAILED' || providerStatus === 'DECLINED'
        ? 'Failed'
        : 'Processing';

    return {
      status: mappedStatus,
      providerTransactionReference: data.transactionId || data.providerRef || data.id || null,
      ambiguous: false,
      failureReason: mappedStatus === 'Failed' ? data.message || 'Transfer failed at provider' : null,
      rawMeta: { httpStatus: res.status, providerStatus: providerStatus || 'ACCEPTED' },
    };
  } catch (networkErr) {
    // Network timeout / dropped connection is AMBIGUOUS — MUST NOT auto-retry without status inquiry
    return {
      status: 'Requires Reconciliation',
      providerTransactionReference: null,
      ambiguous: true,
      failureReason: `Network error during payout dispatch (${networkErr.message}). Reconcile with provider before retrying.`,
      rawMeta: { networkError: true },
    };
  }
}

/**
 * Queries provider transaction status before any retry or reconciliation decision.
 */
async function inquireProviderPayoutStatus({
  provider,
  transactionReference,
  providerTransactionReference,
  httpClient = globalThis.fetch,
}) {
  const cfg = getProviderConfig(provider);
  if (!cfg.payoutConfigured) {
    const err = new Error(`${cfg.displayName} payout integration is not provisioned.`);
    err.code = 'PAYOUT_PROVIDER_NOT_CONFIGURED';
    throw err;
  }

  const lookupId = providerTransactionReference || transactionReference;
  const statusUrl = `${cfg.disbursementUrl.replace(/\/+$/, '')}/${encodeURIComponent(lookupId)}`;
  const res = await httpClient(statusUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      status: 'Requires Reconciliation',
      providerTransactionReference: providerTransactionReference || null,
      failureReason: `Provider status inquiry returned HTTP ${res.status}.`,
    };
  }

  const st = String(data.status || '').toUpperCase();
  let mapped = 'Processing';
  if (st === 'COMPLETED' || st === 'SETTLED' || st === 'SUCCESS' || st === 'SUCCESSFUL') {
    mapped = 'Successful';
  } else if (st === 'FAILED' || st === 'DECLINED') {
    mapped = 'Failed';
  } else if (st === 'REVERSED' || st === 'REFUNDED') {
    mapped = 'Reversed';
  }

  return {
    status: mapped,
    providerTransactionReference: data.transactionId || providerTransactionReference || null,
    failureReason: data.failureReason || data.message || null,
  };
}

module.exports = {
  VALID_PROVIDERS,
  getProviderConfig,
  getPublicProviderCapabilities,
  isAllowedRedirectUri,
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  dispatchProviderPayout,
  inquireProviderPayoutStatus,
};
