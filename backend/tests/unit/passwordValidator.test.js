import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateStandardPassword } = require('../../utils/passwordValidator');

describe('Backend Unit: passwordValidator', () => {
  it('accepts a strong 12+ char mixed password unrelated to user info', () => {
    const res = validateStandardPassword('Kestrel#94Orbit!', {
      name: 'Maria Clara',
      email: 'mclara.student@qcu.edu.ph',
    });
    expect(res.isValid).toBe(true);
  });

  it('rejects passwords shorter than 12 characters', () => {
    const res = validateStandardPassword('Ab1!short');
    expect(res.isValid).toBe(false);
    expect(res.message).toMatch(/12 characters/i);
  });

  it('requires uppercase, lowercase, numeric, and special characters', () => {
    expect(validateStandardPassword('alllowercase12!').isValid).toBe(false);
    expect(validateStandardPassword('ALLUPPERCASE12!').isValid).toBe(false);
    expect(validateStandardPassword('NoNumbersHere!!').isValid).toBe(false);
    expect(validateStandardPassword('NoSymbolsHere123').isValid).toBe(false);
  });

  it('blocks common dictionary words and EduScholar-specific weak patterns', () => {
    expect(validateStandardPassword('EduScholar#2026!').isValid).toBe(false);
    expect(validateStandardPassword('QuezonCity#9988!').isValid).toBe(false);
    expect(validateStandardPassword('MyPassword#9988!').isValid).toBe(false);
  });

  it('blocks passwords containing parts of the user name or email username', () => {
    const byName = validateStandardPassword('Delacruz#9821!X', {
      name: 'Juan Delacruz',
      email: 'jdc2026@qcu.edu.ph',
    });
    expect(byName.isValid).toBe(false);
    expect(byName.message).toMatch(/name/i);

    const byEmail = validateStandardPassword('ScholarX#9821!K', {
      name: 'Ana Reyes',
      email: 'scholarx@qcu.edu.ph',
    });
    expect(byEmail.isValid).toBe(false);
    expect(byEmail.message).toMatch(/email/i);
  });
});
