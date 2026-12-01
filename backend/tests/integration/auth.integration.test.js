import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const request = require('supertest');
const testDb = require('../helpers/testDb');
const app = require('../../index');

describe('Backend Integration: Authentication, OTP, Session & RBAC', () => {
  const createdUserIds = [];

  beforeAll(async () => {
    await testDb.ensureIsolatedTestDb();
    testDb.clearSentEmails();
  });

  afterAll(async () => {
    await testDb.cleanupTestUsers(createdUserIds);
  });

  it('registers a synthetic student, rejects weak password & disposable email, and blocks duplicate registration', async () => {
    const suffix = testDb.uniqueSuffix();
    const email = `reg.student.${suffix}@qcu.edu.ph`;

    // Reject weak password
    const weakRes = await request(app).post('/api/auth/register').send({
      name: 'Synthetic Registrant',
      email,
      password: 'short',
    });
    expect(weakRes.status).toBe(400);

    // Reject disposable email
    const dispRes = await request(app).post('/api/auth/register').send({
      name: 'Synthetic Registrant',
      email: `temp.${suffix}@mailinator.com`,
      password: 'Valid#OrbitPass2026!',
    });
    expect(dispRes.status).toBe(400);

    // Valid registration
    const okRes = await request(app).post('/api/auth/register').send({
      name: 'Synthetic Registrant',
      email,
      password: 'Valid#OrbitPass2026!',
    });
    expect([200, 201]).toContain(okRes.status);

    const dbUser = await testDb.pool.query('SELECT id FROM users WHERE LOWER(email) = $1', [email]);
    expect(dbUser.rows.length).toBe(1);
    createdUserIds.push(dbUser.rows[0].id);

    // Duplicate email rejected with 409
    const dupRes = await request(app).post('/api/auth/register').send({
      name: 'Synthetic Registrant',
      email,
      password: 'Valid#OrbitPass2026!',
    });
    expect(dupRes.status).toBe(409);
  });

  it('rejects invalid credentials and locks account after 3 consecutive failed attempts', async () => {
    const { user } = await testDb.createTestUser({
      emailPrefix: 'lockout',
      password: 'Lockout#Guard2026!',
    });
    createdUserIds.push(user.id);

    const r1 = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword1!' });
    expect(r1.status).toBe(401);
    expect(r1.body.remainingAttempts).toBe(2);

    const r2 = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword2!' });
    expect(r2.status).toBe(401);
    expect(r2.body.remainingAttempts).toBe(1);

    const r3 = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword3!' });
    expect(r3.status).toBe(423);
    expect(r3.body.isLocked).toBe(true);
  });

  it('completes Login -> 6-digit OTP verification -> JWT session persistence and rejects reused OTP', async () => {
    testDb.clearSentEmails();
    const { user, password } = await testDb.createTestUser({
      emailPrefix: 'otpflow',
      password: 'OtpFlow#Secure2026!',
    });
    createdUserIds.push(user.id);

    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.requireOtp).toBe(true);

    // Retrieve real OTP generated in isolated test DB
    const otpRow = await testDb.pool.query(
      `SELECT otp_code FROM user_otps WHERE LOWER(email) = $1 AND otp_purpose = 'login' AND consumed_at IS NULL ORDER BY id DESC LIMIT 1`,
      [user.email]
    );
    expect(otpRow.rows.length).toBe(1);
    const otpCode = otpRow.rows[0].otp_code;
    expect(otpCode).toMatch(/^\d{6}$/);

    // Wrong OTP fails
    const badOtp = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: user.email, otp: otpCode === '000000' ? '111111' : '000000' });
    expect(badOtp.status).toBe(400);

    // Valid OTP returns signed JWT & student profile
    const goodOtp = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: user.email, otp: otpCode });
    expect(goodOtp.status).toBe(200);
    expect(typeof goodOtp.body.token).toBe('string');
    expect(goodOtp.body.user.email).toBe(user.email);
    expect(goodOtp.body.user.role).toBe('student');

    // Reusing consumed OTP fails
    const replayOtp = await request(app)
      .post('/api/auth/verify-otp')
      .send({ email: user.email, otp: otpCode });
    expect(replayOtp.status).toBe(400);

    // Session persistence via /api/auth/me works with issued JWT
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${goodOtp.body.token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.id).toBe(user.id);
  });

  it('rejects unauthenticated, expired, and tampered JWTs and enforces role-based access', async () => {
    const { user, token: studentToken } = await testDb.createTestUser({
      emailPrefix: 'rbacstudent',
    });
    createdUserIds.push(user.id);

    // Unauthenticated access blocked
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).get('/api/applications')).status).toBe(401);
    expect((await request(app).get('/api/documents')).status).toBe(401);

    // Expired JWT blocked
    const expiredToken = testDb.signTestToken(user, -30);
    const expRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(expRes.status).toBe(401);

    // Tampered JWT blocked
    const tampered = `${studentToken.slice(0, -4)}AAAA`;
    const tampRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${tampered}`);
    expect(tampRes.status).toBe(401);

    // Student blocked from staff-only announcement broadcast (RBAC)
    const forbidAnn = await request(app)
      .post('/api/communication/announcements')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ title: 'Unauthorized Test', message: 'Students must not broadcast' });
    expect(forbidAnn.status).toBe(403);
  });

  it('enforces device-bound 4-digit MPIN setup, quick unlock, weak-PIN rejection, and 5-attempt lockout', async () => {
    const { user, token } = await testDb.createTestUser({
      emailPrefix: 'mpinstudent',
      password: 'Mpin#SecurePass2026!',
    });
    createdUserIds.push(user.id);

    // Reject weak repeating/sequential MPIN
    const weakPin = await request(app)
      .post('/api/auth/mpin/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ mpin: '1234' });
    expect(weakPin.status).toBe(400);

    // Valid 4-digit MPIN setup returns paired deviceToken
    const setupRes = await request(app)
      .post('/api/auth/mpin/setup')
      .set('Authorization', `Bearer ${token}`)
      .send({ mpin: '4829' });
    expect(setupRes.status).toBe(200);
    expect(setupRes.body.mpinEnabled).toBe(true);
    expect(typeof setupRes.body.deviceToken).toBe('string');
    const deviceToken = setupRes.body.deviceToken;

    // Reject MPIN login from unpaired/stranger device token (stops remote brute-force)
    const wrongDeviceRes = await request(app)
      .post('/api/auth/mpin/login')
      .send({ email: user.email, mpin: '4829', deviceToken: 'forged-device-token' });
    expect(wrongDeviceRes.status).toBe(401);
    expect(wrongDeviceRes.body.requiresReEnroll).toBe(true);

    // Valid MPIN + paired deviceToken issues signed JWT
    const unlockRes = await request(app)
      .post('/api/auth/mpin/login')
      .send({ email: user.email, mpin: '4829', deviceToken });
    expect(unlockRes.status).toBe(200);
    expect(typeof unlockRes.body.token).toBe('string');
    expect(unlockRes.body.user.mpinEnabled).toBe(true);

    // Wrong MPINs lock out + reset device binding on 5th failed attempt
    for (let i = 1; i <= 4; i++) {
      const bad = await request(app)
        .post('/api/auth/mpin/login')
        .send({ email: user.email, mpin: '9911', deviceToken });
      expect(bad.status).toBe(401);
      expect(bad.body.remainingAttempts).toBe(5 - i);
    }
    const fifthLock = await request(app)
      .post('/api/auth/mpin/login')
      .send({ email: user.email, mpin: '9911', deviceToken });
    expect(fifthLock.status).toBe(423);
    expect(fifthLock.body.isLocked).toBe(true);
    expect(fifthLock.body.requiresReEnroll).toBe(true);

    // Cleanly disable MPIN
    const delRes = await request(app)
      .delete('/api/auth/mpin')
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.mpinEnabled).toBe(false);
  });
});
