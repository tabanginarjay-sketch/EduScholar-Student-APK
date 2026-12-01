import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateRealEmail } = require('../../utils/emailValidator');

describe('Backend Unit: emailValidator', () => {
  it('accepts and normalizes valid academic and major provider emails', async () => {
    const qcu = await validateRealEmail('  Student.Test2026@QCU.EDU.PH ');
    expect(qcu.isValid).toBe(true);
    expect(qcu.normalizedEmail).toBe('student.test2026@qcu.edu.ph');

    const gmail = await validateRealEmail('valid.scholar.2026@gmail.com');
    expect(gmail.isValid).toBe(true);
    expect(gmail.normalizedEmail).toBe('valid.scholar.2026@gmail.com');
  });

  it('rejects missing or malformed email syntax', async () => {
    expect((await validateRealEmail('')).isValid).toBe(false);
    expect((await validateRealEmail('not-an-email')).isValid).toBe(false);
    expect((await validateRealEmail('missing@tld')).isValid).toBe(false);
  });

  it('blocks disposable temporary email domains', async () => {
    const res = await validateRealEmail('fakeuser@mailinator.com');
    expect(res.isValid).toBe(false);
    expect(res.message).toMatch(/disposable|temporary/i);

    expect((await validateRealEmail('burner@yopmail.com')).isValid).toBe(false);
  });

  it('enforces Gmail username length and period rules', async () => {
    expect((await validateRealEmail('abc@gmail.com')).isValid).toBe(false);
    expect((await validateRealEmail('.leadingdot@gmail.com')).isValid).toBe(false);
    expect((await validateRealEmail('double..dot@gmail.com')).isValid).toBe(false);
  });
});
