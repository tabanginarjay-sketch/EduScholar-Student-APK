import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const jwt = require('jsonwebtoken');
const authMiddleware = require('../../middleware/auth');

const JWT_SECRET = process.env.JWT_SECRET || 'eduscholar_secure_jwt_production_secret_2026';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Backend Unit: authMiddleware', () => {
  it('returns 401 when Authorization header is missing', async () => {
    const req = { headers: {} };
    const res = createMockRes();
    const next = vi.fn();

    await authMiddleware(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/no token/i);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when Bearer token is missing/malformed', async () => {
    const req = { headers: { authorization: 'Bearer' } };
    const res = createMockRes();
    const next = vi.fn();

    await authMiddleware(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 for an expired JWT', async () => {
    const expired = jwt.sign(
      { id: 99999, email: 'expired@qcu.edu.ph', role: 'student', name: 'Expired Student' },
      JWT_SECRET,
      { expiresIn: -10 }
    );
    const req = { headers: { authorization: `Bearer ${expired}` } };
    const res = createMockRes();
    const next = vi.fn();

    await authMiddleware(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toMatch(/invalid or expired/i);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 for a JWT signed with a wrong secret', async () => {
    const forged = jwt.sign(
      { id: 1, email: 'forged@qcu.edu.ph', role: 'admin', name: 'Forged' },
      'wrong-secret-key',
      { expiresIn: '1h' }
    );
    const req = { headers: { authorization: `Bearer ${forged}` } };
    const res = createMockRes();
    const next = vi.fn();

    await authMiddleware(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('populates req.user and calls next() for a valid JWT', async () => {
    const valid = jwt.sign(
      { id: 42, email: 'student42@qcu.edu.ph', role: 'student', name: 'Student FortyTwo' },
      JWT_SECRET,
      { expiresIn: '1h' }
    );
    const req = { headers: { authorization: `Bearer ${valid}` } };
    const res = createMockRes();
    const next = vi.fn();

    await authMiddleware(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user.id).toBe(42);
    expect(req.user.role).toBe('student');
    expect(req.user.email).toBe('student42@qcu.edu.ph');
  });
});
