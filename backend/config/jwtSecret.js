// backend/config/jwtSecret.js
const DEV_TEST_FALLBACK = 'eduscholar_local_dev_test_jwt_secret_only';

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (secret) {
    return secret;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[Security] CRITICAL: JWT_SECRET environment variable must be configured in production.');
  }
  return DEV_TEST_FALLBACK;
}

module.exports = { getJwtSecret };
