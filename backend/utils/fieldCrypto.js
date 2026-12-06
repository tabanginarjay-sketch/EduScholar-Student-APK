// backend/utils/fieldCrypto.js
// Optional AES-256-GCM encryption-at-rest helper for sensitive document payloads.
// Enabled automatically when DOCUMENT_ENCRYPTION_KEY (32-byte hex or passphrase)
// is configured in backend environment variables. Transparently handles legacy
// unencrypted values so existing records remain readable without downtime.

const crypto = require('crypto');

const PREFIX = 'enc:v1:';

function deriveKey() {
  const raw = String(process.env.DOCUMENT_ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  if (/^[0-9a-f]{64}$/i.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function isEncryptionEnabled() {
  return Boolean(deriveKey());
}

function encryptSensitiveText(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') return plaintext;
  if (plaintext.startsWith(PREFIX)) return plaintext;
  const key = deriveKey();
  if (!key) return plaintext;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function decryptSensitiveText(ciphertext) {
  if (!ciphertext || typeof ciphertext !== 'string') return ciphertext;
  if (!ciphertext.startsWith(PREFIX)) return ciphertext;
  const key = deriveKey();
  if (!key) return ciphertext;

  try {
    const parts = ciphertext.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return ciphertext;
    const iv = Buffer.from(parts[0], 'base64');
    const authTag = Buffer.from(parts[1], 'base64');
    const encrypted = Buffer.from(parts[2], 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return ciphertext;
  }
}

module.exports = {
  isEncryptionEnabled,
  encryptSensitiveText,
  decryptSensitiveText,
};
