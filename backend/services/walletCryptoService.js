// backend/services/walletCryptoService.js
const crypto = require('crypto');

const ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

let warnedDevKey = false;

function getEncryptionKey() {
  const raw = process.env.WALLET_ENCRYPTION_KEY;
  if (raw && raw.trim().length >= 32) {
    return crypto.createHash('sha256').update(raw.trim()).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    if (!warnedDevKey) {
      warnedDevKey = true;
      console.warn(
        '[walletCryptoService] WALLET_ENCRYPTION_KEY is not set; falling back to JWT_SECRET-derived key. Configure a dedicated 32+ char WALLET_ENCRYPTION_KEY in production.'
      );
    }
  }
  const fallbackSeed =
    process.env.JWT_SECRET || 'eduscholar_wallet_dev_encryption_seed_do_not_use_in_prod';
  return crypto.createHash('sha256').update(`wallet_enc:${fallbackSeed}`).digest();
}

function encryptSecret(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === '') return null;
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString('base64');
}

function decryptSecret(encoded) {
  if (!encoded) return null;
  const buf = Buffer.from(String(encoded), 'base64');
  if (buf.length < IV_BYTES + AUTH_TAG_BYTES + 1) {
    throw new Error('Invalid encrypted payload');
  }
  const key = getEncryptionKey();
  const iv = buf.subarray(0, IV_BYTES);
  const tag = buf.subarray(IV_BYTES, IV_BYTES + AUTH_TAG_BYTES);
  const ciphertext = buf.subarray(IV_BYTES + AUTH_TAG_BYTES);
  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

function sha256Hex(value) {
  return crypto.createHash('sha256').update(String(value || '')).digest('hex');
}

function generateOAuthState() {
  return crypto.randomBytes(32).toString('base64url');
}

function generatePkcePair() {
  const codeVerifier = crypto.randomBytes(32).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
  return { codeVerifier, codeChallenge, codeChallengeMethod: 'S256' };
}

function generateTransactionReference(provider) {
  const prefix = String(provider || 'WAL').toUpperCase().slice(0, 4);
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `EDU-${prefix}-${ts}-${rand}`;
}

function verifyHmacSignature({ rawBody, signatureHeader, secret }) {
  if (!secret || !signatureHeader) return false;
  const normalizedSig = String(signatureHeader)
    .trim()
    .replace(/^sha256=/i, '');
  if (!/^[a-f0-9]+$/i.test(normalizedSig)) return false;

  const expectedHex = crypto
    .createHmac('sha256', String(secret))
    .update(typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody || {}))
    .digest('hex');

  const a = Buffer.from(normalizedSig.toLowerCase(), 'hex');
  const b = Buffer.from(expectedHex.toLowerCase(), 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizePhMobile(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('63') && digits.length === 12 && digits[2] === '9') {
    return `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith('9')) {
    return `0${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('09')) {
    return digits;
  }
  return '';
}

function maskWalletMobile(raw) {
  const normalized = normalizePhMobile(raw);
  if (!normalized) return '09•••••••••';
  return `${normalized.slice(0, 2)}••••••${normalized.slice(-4)}`;
}

function maskAccountHolder(rawName) {
  const clean = String(rawName || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '••••';
  return clean
    .split(' ')
    .map((part) => {
      if (part.length <= 1) return `${part}•••`;
      return `${part[0].toUpperCase()}•••`;
    })
    .join(' ');
}

module.exports = {
  encryptSecret,
  decryptSecret,
  sha256Hex,
  generateOAuthState,
  generatePkcePair,
  generateTransactionReference,
  verifyHmacSignature,
  normalizePhMobile,
  maskWalletMobile,
  maskAccountHolder,
};
