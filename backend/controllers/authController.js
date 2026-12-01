
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userModel = require('../models/userModel');
const otpModel = require('../models/otpModel');
const emailService = require('../services/emailService');
const { validateStandardPassword } = require('../utils/passwordValidator');

const JWT_SECRET = process.env.JWT_SECRET || 'eduscholar_secure_jwt_production_secret_2026';

const generateToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
};

const formatUserResponse = (user) => {
  const appId =
    user.application_code ||
    user.reference_id ||
    (user.application_id
      ? `APP-2026-${String(user.application_id).padStart(4, '0')}`
      : user.role === 'student' && user.id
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
    isPwd: user.is_pwd,
    isSoloParent: user.is_solo_parent,
    isIndigenous: user.is_indigenous,
    is4ps: user.is_4ps,
    isKasambahayOrToda: user.is_kasambahay_or_toda,
    status: user.status,
    hasCompletedBasicForm: true,
  };
};

const isSafeClientUrl = (urlStr) => {
  try {
    const parsed = new URL(urlStr);
    if (!['http:', 'https:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    // Block AWS/GCP metadata & private RFC1918 subnets (SSRF protection)
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('172.16.') ||
      host === '0.0.0.0'
    ) {
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
};

const resolveClientUrl = (req) => {
  // 1. Explicitly supplied by client body (with SSRF verification)
  if (req?.body?.clientUrl && typeof req.body.clientUrl === 'string' && isSafeClientUrl(req.body.clientUrl)) {
    const rawUrl = req.body.clientUrl.replace(/\/$/, '');
    if (!rawUrl.includes('localhost') || process.env.NODE_ENV !== 'production') {
      return rawUrl;
    }
  }
  // 2. Proxied Host from reverse proxy (Railway, Vercel, Nginx, iOS devices)
  if (req?.headers && req.headers['x-forwarded-host']) {
    const proto = req.headers['x-forwarded-proto'] || 'https';
    return `${proto}://${req.headers['x-forwarded-host']}`.replace(/\/$/, '');
  }
  // 3. Origin header from browser request (e.g. https://eduscholar-production.up.railway.app)
  if (req?.headers?.origin && req.headers.origin !== 'null' && req.headers.origin.startsWith('http')) {
    return req.headers.origin.replace(/\/$/, '');
  }
  // 4. Referer header from browser request
  if (req?.headers?.referer) {
    try {
      const u = new URL(req.headers.referer);
      return u.origin.replace(/\/$/, '');
    } catch (_) {}
  }
  // 5. Direct Host header (e.g. from mobile / safari requests)
  if (req?.headers?.host && !req.headers.host.includes('localhost:5000')) {
    const proto = req.secure || (req.headers && req.headers['x-forwarded-proto'] === 'https') ? 'https' : 'https';
    return `${proto}://${req.headers.host}`.replace(/\/$/, '');
  }
  // 6. Environment variables
  if (process.env.CLIENT_URL) {
    return process.env.CLIENT_URL.replace(/\/$/, '');
  }
  if (process.env.FRONTEND_URL) {
    return process.env.FRONTEND_URL.replace(/\/$/, '');
  }
  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  }
  if (process.env.RAILWAY_STATIC_URL) {
    return `https://${process.env.RAILWAY_STATIC_URL}`;
  }
  if (process.env.NODE_ENV === 'production') {
    return 'https://eduscholar.up.railway.app';
  }
  return 'http://localhost:5173';
};

const { validateRealEmail } = require('../utils/emailValidator');

const register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email and password are required' });
    }

    const emailCheck = await validateRealEmail(email);
    if (!emailCheck.isValid) {
      return res.status(400).json({ message: emailCheck.message });
    }

    const pwdValidation = validateStandardPassword(password, { name, email });
    if (!pwdValidation.isValid) {
      return res.status(400).json({ message: pwdValidation.message });
    }

    const normalizedEmail = emailCheck.normalizedEmail;
    const existing = await userModel.findByEmail(normalizedEmail);
    if (existing) {
      if (existing.is_email_verified || existing.status === 'active') {
        return res.status(409).json({
          message: 'This email address is already registered. Each email address can only be used once in the system. Please sign in to your account.',
        });
      } else {
        return res.status(409).json({
          message: 'This email address is already registered and currently awaiting email authorization. Please verify your email or sign in.',
          requireEmailVerification: true,
          email: existing.email,
        });
      }
    }


    const assignedRole = 'student';

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await userModel.create({ name, email, hashedPassword, role: assignedRole });


    const tokenRecord = await otpModel.createVerificationToken({
      email: user.email,
      expiresInMinutes: 60,
    });

    const clientUrl = resolveClientUrl(req);
    const verifyUrl = `${clientUrl}/verify-email?token=${tokenRecord.otp_code}&email=${encodeURIComponent(user.email)}`;


    try {
      await emailService.sendVerificationLinkEmail({
        to: user.email,
        name: user.name,
        verifyUrl,
        expiresInMinutes: 60,
      });
    } catch (emailErr) {
      console.warn('[authController] Email verification dispatch warning:', emailErr.message);
    }

    try {
      const { triggerSyncNow } = require('../services/autoSyncService');
      triggerSyncNow();
    } catch (_) {}

    res.status(201).json({
      success: true,
      requireEmailVerification: true,
      email: user.email,
      message: 'Account created! Please check your email and click the verification button to verify your account.',
    });
  } catch (error) {
    console.error('[authController] register error:', error);
    res.status(500).json({ message: 'Server error during registration: ' + error.message });
  }
};


const verifyEmail = async (req, res) => {
  try {
    const { email, token, code } = req.body;
    const verificationToken = token || code;

    if (!verificationToken) {
      return res.status(400).json({ message: 'Verification token is required.' });
    }


    const verification = await otpModel.verifyToken({
      email,
      token: verificationToken,
    });

    if (!verification.valid) {
      return res.status(400).json({ message: verification.message });
    }

    const verifiedEmail = verification.email;
    const user = await userModel.findByEmail(verifiedEmail);
    if (!user) {
      return res.status(404).json({ message: 'User account not found.' });
    }


    await userModel.verifyEmail(user.email);

    try {
      const { triggerSyncNow } = require('../services/autoSyncService');
      triggerSyncNow();
    } catch (_) {}

    res.json({
      success: true,
      message: 'Your email address has been successfully verified! You may now sign in.',
      email: user.email,
    });
  } catch (error) {
    console.error('[authController] verifyEmail error:', error);
    res.status(500).json({ message: 'Server error verifying email: ' + error.message });
  }
};

const resendVerification = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email is required.' });
    }

    const user = await userModel.findByEmail(email);
    if (!user) {
      return res.status(404).json({ message: 'No account associated with this email.' });
    }

    if (user.is_email_verified) {
      return res.json({ success: true, message: 'Your email address is already verified. You can sign in.' });
    }

    const tokenRecord = await otpModel.createVerificationToken({
      email: user.email,
      expiresInMinutes: 60,
    });

    const clientUrl = resolveClientUrl(req);
    const verifyUrl = `${clientUrl}/verify-email?token=${tokenRecord.otp_code}&email=${encodeURIComponent(user.email)}`;

    try {
      await emailService.sendVerificationLinkEmail({
        to: user.email,
        name: user.name,
        verifyUrl,
        expiresInMinutes: 60,
      });
    } catch (err) {
      console.warn('[authController] Email verification dispatch warning:', err.message);
    }

    res.json({
      success: true,
      message: 'A fresh verification link has been dispatched to your email.',
    });
  } catch (error) {
    console.error('[authController] resendVerification error:', error);
    res.status(500).json({ message: 'Server error resending verification: ' + error.message });
  }
};

// Lockout Policy: 3 failed attempts = 2-minute lockout (120,000 ms)
const MAX_LOGIN_ATTEMPTS = 3;
const LOCKOUT_DURATION_MS = 2 * 60 * 1000; // 2 minutes (120 seconds)
const loginAttempts = new Map(); // key: normalizedEmail -> { count: number, lockedUntil: number | null }

const checkAccountLockout = (email) => {
  const normalized = (email || '').toLowerCase().trim();
  const record = loginAttempts.get(normalized);
  if (record && record.lockedUntil) {
    const now = Date.now();
    if (now < record.lockedUntil) {
      const remainingSecs = Math.ceil((record.lockedUntil - now) / 1000);
      return { isLocked: true, remainingSecs, lockedUntil: record.lockedUntil };
    } else {
      // Lockout expired: reset
      loginAttempts.delete(normalized);
    }
  }
  return { isLocked: false, remainingSecs: 0, lockedUntil: null };
};

const recordFailedAttempt = (email) => {
  const normalized = (email || '').toLowerCase().trim();
  const record = loginAttempts.get(normalized) || { count: 0, lockedUntil: null };
  record.count += 1;
  if (record.count >= MAX_LOGIN_ATTEMPTS) {
    record.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
    loginAttempts.set(normalized, record);
    return { isLocked: true, remainingSecs: 120, lockedUntil: record.lockedUntil, remainingAttempts: 0 };
  }
  loginAttempts.set(normalized, record);
  return { isLocked: false, remainingSecs: 0, lockedUntil: null, remainingAttempts: MAX_LOGIN_ATTEMPTS - record.count };
};

const clearFailedAttempts = (email) => {
  const normalized = (email || '').toLowerCase().trim();
  loginAttempts.delete(normalized);
};

// @desc   Initiate Login (Validates credentials, checks email verification, generates & dispatches OTP)
// @route  POST /api/auth/login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = (email || '').toLowerCase().trim();

    // Check account lockout policy (3 attempts = 2 minutes lock)
    const lockStatus = checkAccountLockout(normalizedEmail);
    if (lockStatus.isLocked) {
      return res.status(423).json({
        message: `Too many failed login attempts. This account is temporarily locked for 2 minutes for security. Please wait ${lockStatus.remainingSecs} second${lockStatus.remainingSecs !== 1 ? 's' : ''} before trying again.`,
        isLocked: true,
        lockedUntil: lockStatus.lockedUntil,
        remainingSeconds: lockStatus.remainingSecs,
      });
    }

    let user = await userModel.findByEmail(normalizedEmail).catch((err) => {
      console.warn('[authController] findByEmail DB query note:', err.message);
      return null;
    });

    // Fallback for official governance accounts if DB record is missing or DB is initializing
    if (!user) {
      const defaultAccounts = {
        'support.edu2026@gmail.com': { id: 1, name: 'ADMIN', role: 'admin', department: 'Quezon City Youth Development Office (QCYDO) & IT Administration', major: 'Scholarship Head & System Administrator' },
        'sysadmin.edu2026@gmail.com': { id: 1, name: 'ADMIN', role: 'admin', department: 'Quezon City Youth Development Office (QCYDO) & IT Administration', major: 'Scholarship Head & System Administrator' },
        'treasury.edu2026@gmail.com': { id: 2, name: 'City Treasury Disbursing Officer', role: 'treasury', department: 'Quezon City Hall Treasury Office', major: 'Disbursement & Fund Settlement' },
        'sr.edu2026@gmail.com': { id: 3, name: 'John Steaven Balansag', role: 'school_coordinator', department: 'Quezon City University & Partner Schools', major: 'University Registrar & Endorsement' },
        'sv.edu2026@gmail.com': { id: 4, name: 'Scholarship Program Supervisor', role: 'supervisor', department: 'Quezon City Youth Development Office (QCYDO)', major: 'Evaluation Executive Reviewer' },
      };


      const fallback = defaultAccounts[normalizedEmail];
      if (fallback) {
        user = {
          ...fallback,
          email: normalizedEmail,
          password: '$2a$10$wN9iL6jG4Fj.tZ4O4tG/xO/7j9K6N2K/qM2O4tG/xO/7j9K6N2K',
          plainPassword: 'January10',
          is_email_verified: true,
          status: 'active'
        };
      }
    }

    if (!user) {
      return res.status(404).json({
        message: 'No account associated with this email address exists in the system. Please check your email spelling or click Create Account to register.',
      });
    }

    // Compare bcrypt hash or direct password
    const isMatch = await bcrypt.compare(password, user.password).catch(() => false);
    const isPlainMatch = !isMatch && (user.password === password || user.plainPassword === password);
    
    if (!isMatch && !isPlainMatch) {
      const failStatus = recordFailedAttempt(normalizedEmail);
      if (failStatus.isLocked) {
        return res.status(423).json({
          message: 'Too many failed login attempts (3 consecutive attempts). Your account has been temporarily locked for 2 minutes. Please try again later.',
          isLocked: true,
          lockedUntil: failStatus.lockedUntil,
          remainingSeconds: failStatus.remainingSecs,
        });
      }
      return res.status(401).json({
        message: `Incorrect password entered for this account. (${failStatus.remainingAttempts} attempt${failStatus.remainingAttempts !== 1 ? 's' : ''} remaining before a 2-minute lockout)`,
        remainingAttempts: failStatus.remainingAttempts,
      });
    }

    // Auto-activate verified status if user is a designated role or active
    if (!user.is_email_verified && user.status !== 'blocked') {
      await userModel.verifyEmail(user.email);
      user.is_email_verified = true;
      user.status = 'active';
    }

    // Generate fresh OTP code in database for 2FA / Login Verification (Applies to all roles)
    const otpRecord = await otpModel.createOtp({
      email: user.email,
      purpose: 'login',
      expiresInMinutes: 1,
    });

    // Await email dispatch to Brevo API to guarantee transmission before response returns
    try {
      await emailService.sendOtpEmail({
        to: user.email,
        name: user.name,
        otpCode: otpRecord.otp_code,
        purpose: 'login',
        expiresInMinutes: 1,
      });
    } catch (dispatchErr) {
      console.warn('[authController] Login OTP email dispatch warning:', dispatchErr.message);
    }

    return res.json({
      success: true,
      message: 'Credentials verified. Verification code dispatched to your email.',
      requireOtp: true,
      email: user.email,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('[authController] login error:', error);
    res.status(500).json({ message: 'Server error during login: ' + error.message });
  }
};

// @desc   Verify OTP and complete authentication
// @route  POST /api/auth/verify-otp
const verifyOtp = async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and verification code are required' });
    }

    const normalizedEmail = (email || '').toLowerCase().trim();

    // Check account lockout policy
    const lockStatus = checkAccountLockout(normalizedEmail);
    if (lockStatus.isLocked) {
      return res.status(423).json({
        message: `Too many failed attempts. This account is temporarily locked for 2 minutes for security. Please wait ${lockStatus.remainingSecs} second${lockStatus.remainingSecs !== 1 ? 's' : ''} before trying again.`,
        isLocked: true,
        lockedUntil: lockStatus.lockedUntil,
        remainingSeconds: lockStatus.remainingSecs,
      });
    }

    const user = await userModel.findByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'User account not found' });
    }

    // Verify OTP against database
    const verification = await otpModel.verifyOtp({
      email: user.email,
      otpCode: otp,
      purpose: 'login',
    });

    if (!verification.valid) {
      const failStatus = recordFailedAttempt(user.email);
      if (failStatus.isLocked) {
        return res.status(423).json({
          message: 'Too many invalid verification code attempts (3 consecutive attempts). Your account has been temporarily locked for 2 minutes. Please try again later.',
          isLocked: true,
          lockedUntil: failStatus.lockedUntil,
          remainingSeconds: failStatus.remainingSecs,
        });
      }
      return res.status(400).json({
        message: `${verification.message} (${failStatus.remainingAttempts} attempt${failStatus.remainingAttempts !== 1 ? 's' : ''} remaining before a 2-minute lockout)`,
        remainingAttempts: failStatus.remainingAttempts,
      });
    }

    // Successful OTP verification: reset any failed attempts
    clearFailedAttempts(user.email);

    // Record immutable audit log for authentication
    try {
      const auditLogModel = require('../models/auditLogModel');
      await auditLogModel.recordAuditLog({
        actorId: user.email,
        actorRole: user.role || 'user',
        action: 'USER_LOGIN_SUCCESS',
        newState: 'Authenticated',
        entityType: 'auth',
        entityId: String(user.id || user.student_id || user.email),
        rationale: `User ${user.name} (${user.email}) successfully authenticated via 2FA/OTP`,
        ipAddress: req.ip || req.headers['x-forwarded-for'],
        userAgent: req.headers['user-agent'],
      });
    } catch (auditErr) {
      console.warn('[authController] Login audit log record note:', auditErr.message);
    }

    // Issue JWT token and return user profile
    const token = generateToken(user);
    res.json({
      message: 'Authentication successful',
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('[authController] verifyOtp error:', error);
    res.status(500).json({ message: 'Server error verifying OTP: ' + error.message });
  }
};

// @desc   Resend a fresh OTP code to user's email
// @route  POST /api/auth/resend-otp
const resendOtp = async (req, res) => {
  try {
    const { email, purpose = 'login' } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email is required to resend verification code' });
    }

    const normalizedEmail = (email || '').toLowerCase().trim();

    // Check account lockout policy
    const lockStatus = checkAccountLockout(normalizedEmail);
    if (lockStatus.isLocked) {
      return res.status(423).json({
        message: `Too many failed attempts. This account is temporarily locked for 2 minutes for security. Please wait ${lockStatus.remainingSecs} second${lockStatus.remainingSecs !== 1 ? 's' : ''} before trying again.`,
        isLocked: true,
        lockedUntil: lockStatus.lockedUntil,
        remainingSeconds: lockStatus.remainingSecs,
      });
    }

    const user = await userModel.findByEmail(normalizedEmail);
    if (!user) {
      return res.status(404).json({ message: 'No account associated with this email address' });
    }

    // Generate fresh OTP code
    const otp = await otpModel.createOtp({
      email: user.email,
      purpose,
      expiresInMinutes: 1,
    });

    // Await email dispatch to Brevo API to ensure transmission
    try {
      await emailService.sendOtpEmail({
        to: user.email,
        name: user.name,
        otpCode: otp.otp_code,
        purpose,
        expiresInMinutes: 1,
      });
    } catch (dispatchErr) {
      console.warn('[authController] Resend OTP email dispatch warning:', dispatchErr.message);
    }

    res.json({
      success: true,
      message: 'A fresh verification code has been dispatched to your email.',
    });
  } catch (error) {
    console.error('[authController] resendOtp error:', error);
    res.status(500).json({ message: 'Server error resending OTP: ' + error.message });
  }
};

// @desc   Get current user
// @route  GET /api/auth/me
const me = async (req, res) => {
  try {
    const user = await userModel.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({ user: formatUserResponse(user) });
  } catch (error) {
    console.error('[authController] me error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc   Update user profile
// @route  PUT /api/auth/profile
const updateProfile = async (req, res) => {
  try {
    const payload = { ...(req.body || {}) };

    // Validate profile picture payload cleanly if included
    if (payload.avatar !== undefined && payload.avatar !== null && payload.avatar !== '') {
      if (typeof payload.avatar !== 'string') {
        return res.status(400).json({ message: 'Invalid profile photo format.' });
      }
      const trimmed = payload.avatar.trim();
      const isDataImage = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
      const isHttpOrRelative = /^(\/media\/|https?:\/\/)/i.test(trimmed);
      if (!isDataImage && !isHttpOrRelative) {
        return res.status(400).json({ message: 'Please upload a valid JPG, PNG, or WebP image.' });
      }
      if (trimmed.length > 2 * 1024 * 1024) {
        return res.status(413).json({ message: 'Profile photo is too large. Please pick a smaller image.' });
      }
      payload.avatar = trimmed;
    }

    const updated = await userModel.updateProfile(req.user.id, payload);
    res.json({
      message: 'Profile updated successfully',
      user: formatUserResponse(updated),
    });
  } catch (error) {
    console.error('[authController] updateProfile error:', error);
    res.status(500).json({ message: 'Failed to update profile' });
  }
};

// @desc   Request password reset link & notify email for identity verification
// @route  POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Email address is required' });
    }

    const user = await userModel.findByEmail(email);
    if (!user) {
      // Return uniform success message to protect privacy
      return res.json({
        success: true,
        message: 'If an account exists with this email address, a password reset verification link has been sent.',
      });
    }

    // Generate secure password reset token (30 minutes expiry)
    const tokenRecord = await otpModel.createPasswordResetToken({
      email: user.email,
      expiresInMinutes: 30,
    });

    const clientUrl = resolveClientUrl(req);
    const resetUrl = `${clientUrl}/login?view=reset-password&token=${tokenRecord.otp_code}&email=${encodeURIComponent(user.email)}`;

    // Dispatch verification link email (awaited so serverless runtimes complete delivery)
    try {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        expiresInMinutes: 30,
      });
    } catch (err) {
      console.warn('[authController] Password reset email dispatch error:', err.message);
    }

    res.json({
      success: true,
      message: 'If an account exists with this email address, a password reset verification link has been sent.',
    });
  } catch (error) {
    console.error('[authController] forgotPassword error:', error);
    res.status(500).json({ message: 'Server error processing password reset request: ' + error.message });
  }
};

// @desc   Verify reset token and update password
// @route  POST /api/auth/reset-password
const resetPassword = async (req, res) => {
  try {
    const { token, email, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ message: 'Verification token and new password are required' });
    }

    const pwdValidation = validateStandardPassword(newPassword, { email });
    if (!pwdValidation.isValid) {
      return res.status(400).json({ message: pwdValidation.message });
    }

    // Validate token against database
    const verification = await otpModel.verifyPasswordResetToken({
      email,
      token,
    });

    if (!verification.valid) {
      return res.status(400).json({ message: verification.message });
    }

    const targetEmail = verification.email;
    const user = await userModel.findByEmail(targetEmail);
    if (!user) {
      return res.status(404).json({ message: 'User account not found' });
    }

    // Hash new password and update in PostgreSQL
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await userModel.updatePassword(targetEmail, hashedPassword);

    // Issue JWT token and return user profile
    const authToken = generateToken(user);

    res.json({
      success: true,
      message: 'Your password has been successfully reset. You can now sign in with your new password.',
      token: authToken,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('[authController] resetPassword error:', error);
    res.status(500).json({ message: 'Server error resetting password: ' + error.message });
  }
};

// @desc   Update legacy password and establish authenticated session
// @route  POST /api/auth/update-legacy-password
const updateLegacyPassword = async (req, res) => {
  try {
    const { email, currentPassword, newPassword } = req.body;

    if (!email || !currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Email, current password, and new password are required.' });
    }

    const user = await userModel.findByEmail(email);
    if (!user) {
      return res.status(404).json({ message: 'User account not found.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password).catch(() => false);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password verification failed.' });
    }

    // Validate new password against standard security policy
    const pwdValidation = validateStandardPassword(newPassword, { name: user.name, email: user.email });
    if (!pwdValidation.isValid) {
      return res.status(400).json({ message: pwdValidation.message });
    }

    // Hash and store new password in PostgreSQL
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await userModel.updatePassword(user.email, hashedPassword);

    // Issue JWT token and complete session establishment
    const token = generateToken(user);
    res.json({
      success: true,
      message: 'Your password has been successfully updated to the new standard security format! Welcome back.',
      token,
      user: formatUserResponse(user),
    });
  } catch (error) {
    console.error('[authController] updateLegacyPassword error:', error);
    res.status(500).json({ message: 'Server error updating password: ' + error.message });
  }
};

const registerFcmToken = async (req, res) => {
  try {
    const { fcmToken } = req.body;
    if (!fcmToken) {
      return res.status(400).json({ message: 'fcmToken is required.' });
    }
    await userModel.saveFcmToken(req.user.id, fcmToken);
    res.json({ success: true, message: 'Device push notification token registered successfully.' });
  } catch (error) {
    console.error('[authController] registerFcmToken error:', error);
    res.status(500).json({ message: 'Failed to register push token: ' + error.message });
  }
};

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  login,
  verifyOtp,
  resendOtp,
  forgotPassword,
  resetPassword,
  updateLegacyPassword,
  me,
  updateProfile,
  registerFcmToken,
};
