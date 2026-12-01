import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createRequire } from 'node:module';
import crypto from 'node:crypto';

const require = createRequire(import.meta.url);
const request = require('supertest');
const testDb = require('../helpers/testDb');
const app = require('../../index');

describe('Backend Integration: QR Security, Single-Use Challenges & Passkeys', () => {
  const createdUserIds = [];

  beforeAll(async () => {
    await testDb.ensureIsolatedTestDb();
  });

  afterAll(async () => {
    await testDb.cleanupTestUsers(createdUserIds);
  });

  it('validates Scholar ID QR payloads, masks sensitive info, verifies Ed25519 biometric signature, and blocks replay & tampering', async () => {
    const { user: student, token: studentToken } = await testDb.createTestUser({
      emailPrefix: 'qrstudent',
      name: 'Juan DelaCruz',
    });
    createdUserIds.push(student.id);

    // 1. Rejects malformed QR payload
    const badQr = await request(app)
      .post('/api/auth/qr-login/challenge')
      .send({ qrPayload: 'https://evil.example.com/phish' });
    expect(badQr.status).toBe(400);
    expect(badQr.body.code).toBe('INVALID_QR');

    // 2. Generate real Ed25519 keypair and enroll trusted device
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
    const rawPubKeyHex = spkiDer.subarray(spkiDer.length - 32).toString('hex');
    const deviceId = `dev_test_${testDb.uniqueSuffix()}`;

    const enrollRes = await request(app)
      .post('/api/auth/qr-login/devices')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({
        deviceId,
        deviceName: 'Test Pixel 8',
        platform: 'android',
        publicKeyHex: rawPubKeyHex,
        biometricType: 'fingerprint',
      });
    expect(enrollRes.status).toBe(201);

    // 3. Request QR challenge for official Scholar ID payload
    const qrPayload = JSON.stringify({
      system: 'EduScholar QC',
      studentId: student.student_id,
    });
    const challengeRes = await request(app)
      .post('/api/auth/qr-login/challenge')
      .send({ qrPayload, deviceId });
    expect(challengeRes.status).toBe(200);
    expect(challengeRes.body.verificationMethod).toBe('biometric_device');
    expect(challengeRes.body.challengeId).toBeTruthy();
    expect(challengeRes.body.nonce).toBeTruthy();
    // Privacy check: raw email must NOT be exposed before verification
    expect(challengeRes.body.maskedEmail).not.toBe(student.email);

    const { challengeId, nonce } = challengeRes.body;

    // 4. Invalid signature rejected (401)
    const badSig = await request(app)
      .post('/api/auth/qr-login/verify-device')
      .send({
        challengeId,
        deviceId,
        signature: '00'.repeat(64),
      });
    expect(badSig.status).toBe(401);

    // 5. Real Ed25519 signature verifies cleanly and issues Student JWT
    const msg = `eduscholar-qr-login:${challengeId}:${nonce}:${deviceId}`;
    const validSigHex = crypto.sign(null, Buffer.from(msg, 'utf8'), privateKey).toString('hex');

    const okVerify = await request(app)
      .post('/api/auth/qr-login/verify-device')
      .send({ challengeId, deviceId, signature: validSigHex });
    expect(okVerify.status).toBe(200);
    expect(typeof okVerify.body.token).toBe('string');
    expect(okVerify.body.user.id).toBe(student.id);

    // 6. Single-use enforcement: replaying exact same challenge + signature MUST fail!
    const replayRes = await request(app)
      .post('/api/auth/qr-login/verify-device')
      .send({ challengeId, deviceId, signature: validSigHex });
    expect([400, 401, 409, 410]).toContain(replayRes.status);
    expect(replayRes.body.token).toBeUndefined();

    // 7. Expired QR challenge is rejected
    const ch2Res = await request(app)
      .post('/api/auth/qr-login/challenge')
      .send({ qrPayload, deviceId });
    expect(ch2Res.status).toBe(200);
    await testDb.pool.query(
      `UPDATE qr_login_challenges SET expires_at = NOW() - INTERVAL '5 minutes' WHERE challenge_id = $1`,
      [ch2Res.body.challengeId]
    );
    const expiredMsg = `eduscholar-qr-login:${ch2Res.body.challengeId}:${ch2Res.body.nonce}:${deviceId}`;
    const expiredSig = crypto.sign(null, Buffer.from(expiredMsg, 'utf8'), privateKey).toString('hex');
    const expVerify = await request(app)
      .post('/api/auth/qr-login/verify-device')
      .send({ challengeId: ch2Res.body.challengeId, deviceId, signature: expiredSig });
    expect([400, 401, 410]).toContain(expVerify.status);
  });

  it('enforces WebAuthn Passkey auth guards, origin checks, platform options, and rejects expired/unknown passkey assertions', async () => {
    const { user: student, token: studentToken } = await testDb.createTestUser({ emailPrefix: 'pkstudent' });
    const { user: staff, token: staffToken } = await testDb.createTestUser({
      role: 'admin',
      emailPrefix: 'pkstaff',
    });
    createdUserIds.push(student.id, staff.id);

    // Unauthenticated passkey registration & listing blocked (401)
    expect((await request(app).post('/api/auth/passkey/register/options')).status).toBe(401);
    expect((await request(app).get('/api/auth/passkey/list')).status).toBe(401);

    // Staff blocked from student-only passkey registration (403)
    const staffReg = await request(app)
      .post('/api/auth/passkey/register/options')
      .set('Authorization', `Bearer ${staffToken}`)
      .set('Origin', 'https://eduscholar-mobile.vercel.app');
    expect(staffReg.status).toBe(403);

    // Untrusted phishing origin blocked (400)
    const badOrigin = await request(app)
      .post('/api/auth/passkey/register/options')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Origin', 'https://evil-phishing.example.com');
    expect(badOrigin.status).toBe(400);

    // Valid student passkey registration options enforce platform biometric + UV required + residentKey
    const regOpt = await request(app)
      .post('/api/auth/passkey/register/options')
      .set('Authorization', `Bearer ${studentToken}`)
      .set('Origin', 'https://eduscholar-mobile.vercel.app');
    expect(regOpt.status).toBe(200);
    expect(regOpt.body.success).toBe(true);
    expect(regOpt.body.options.rp.id).toBe('eduscholar-mobile.vercel.app');
    expect(regOpt.body.options.authenticatorSelection.authenticatorAttachment).toBe('platform');
    expect(regOpt.body.options.authenticatorSelection.userVerification).toBe('required');
    expect(regOpt.body.options.authenticatorSelection.residentKey).toBe('required');

    // Valid passkey login options return single-use challenge
    const loginOpt = await request(app)
      .post('/api/auth/passkey/login/options')
      .set('Origin', 'https://eduscholar-mobile.vercel.app')
      .send({});
    expect(loginOpt.status).toBe(200);
    expect(loginOpt.body.options.rpId).toBe('eduscholar-mobile.vercel.app');
    expect(loginOpt.body.options.userVerification).toBe('required');

    // Unknown credential ID rejected (401) AND consumes the challenge
    const unknownCred = await request(app)
      .post('/api/auth/passkey/login/verify')
      .set('Origin', 'https://eduscholar-mobile.vercel.app')
      .send({
        challengeId: loginOpt.body.challengeId,
        credential: { id: 'nonexistent_cred_id_12345', response: {} },
      });
    expect(unknownCred.status).toBe(401);

    // Replaying the same challengeId fails immediately with 400 (single-use enforced!)
    const replayPasskey = await request(app)
      .post('/api/auth/passkey/login/verify')
      .set('Origin', 'https://eduscholar-mobile.vercel.app')
      .send({
        challengeId: loginOpt.body.challengeId,
        credential: { id: 'nonexistent_cred_id_12345', response: {} },
      });
    expect(replayPasskey.status).toBe(400);
  });
});
