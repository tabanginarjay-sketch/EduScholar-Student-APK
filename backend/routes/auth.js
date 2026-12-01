// backend/routes/auth.js
const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const qrLoginController = require('../controllers/qrLoginController');
const passkeyController = require('../controllers/passkeyController');
const authMiddleware = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimiter');

// Dedicated isolated rate limiter for Scholar ID QR login challenges & verifications
// (uses its own Map so normal generalLimiter API calls don't prematurely lock QR login)
const qrIpBucket = new Map();
const QR_RATE_WINDOW_MS = 2 * 60 * 1000;
const QR_RATE_MAX = 30;
const qrLoginLimiter = (req, res, next) => {
  const clientIp =
    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    'unknown-ip';
  const now = Date.now();
  const record = qrIpBucket.get(clientIp) || { count: 0, resetTime: now + QR_RATE_WINDOW_MS };
  if (now > record.resetTime) {
    record.count = 1;
    record.resetTime = now + QR_RATE_WINDOW_MS;
  } else {
    record.count += 1;
  }
  qrIpBucket.set(clientIp, record);
  res.setHeader('X-RateLimit-Limit', QR_RATE_MAX);
  res.setHeader('X-RateLimit-Remaining', Math.max(0, QR_RATE_MAX - record.count));
  res.setHeader('X-RateLimit-Reset', Math.ceil(record.resetTime / 1000));
  if (record.count > QR_RATE_MAX) {
    return res.status(429).json({
      success: false,
      code: 'RATE_LIMITED',
      message: 'Too many QR sign-in attempts. Please wait 2 minutes before trying again.',
      retryAfterSeconds: Math.ceil((record.resetTime - now) / 1000),
    });
  }
  return next();
};
setInterval(() => {
  const now = Date.now();
  for (const [ip, rec] of qrIpBucket.entries()) {
    if (now > rec.resetTime) qrIpBucket.delete(ip);
  }
}, 300000).unref();

// Rate-limited authentication & identity verification endpoints
router.post('/register', authLimiter, authController.register);
router.post('/verify-email', authLimiter, authController.verifyEmail);
router.post('/resend-verification', authLimiter, authController.resendVerification);
router.post('/login', authLimiter, authController.login);
router.post('/verify-otp', authLimiter, authController.verifyOtp);
router.post('/resend-otp', authLimiter, authController.resendOtp);
router.post('/forgot-password', authLimiter, authController.forgotPassword);
router.post('/reset-password', authLimiter, authController.resetPassword);
router.post('/update-legacy-password', authLimiter, authController.updateLegacyPassword);
router.post('/mpin/login', authLimiter, authController.loginWithMpin);

// Authenticated session endpoints
router.get('/me', authMiddleware, authController.me);
router.put('/profile', authMiddleware, authController.updateProfile);
router.post('/fcm-token', authMiddleware, authController.registerFcmToken);
router.post('/mpin/setup', authMiddleware, authController.setupMpin);
router.delete('/mpin', authMiddleware, authController.disableMpin);

// Scholar ID QR Quick Login (challenge-response + biometric trusted devices + OTP fallback)
router.post('/qr-login/challenge', qrLoginLimiter, qrLoginController.createChallenge);
router.post('/qr-login/verify-device', qrLoginLimiter, qrLoginController.verifyDeviceChallenge);
router.post('/qr-login/verify-otp', qrLoginLimiter, qrLoginController.verifyOtpChallenge);
router.post('/qr-login/resend-otp', qrLoginLimiter, qrLoginController.resendOtpForChallenge);
router.get('/qr-login/devices', authMiddleware, qrLoginController.listMyTrustedDevices);
router.post('/qr-login/devices', authMiddleware, qrLoginController.registerTrustedDevice);
router.delete('/qr-login/devices/:deviceId', authMiddleware, qrLoginController.revokeTrustedDevice);

// FIDO2 / WebAuthn Passkeys (Android Fingerprint / Face Unlock, iOS Face ID / Touch ID, Windows Hello)
router.post('/passkey/register/options', authMiddleware, passkeyController.createRegistrationOptions);
router.post('/passkey/register/verify', authMiddleware, passkeyController.verifyRegistration);
router.post('/passkey/login/options', qrLoginLimiter, passkeyController.createAuthenticationOptions);
router.post('/passkey/login/verify', qrLoginLimiter, passkeyController.verifyAuthentication);
router.get('/passkey/list', authMiddleware, passkeyController.listMyPasskeys);
router.delete('/passkey/:id', authMiddleware, passkeyController.revokePasskey);

module.exports = router;
