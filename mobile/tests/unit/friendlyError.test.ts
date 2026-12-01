import { describe, it, expect, afterEach } from 'vitest';
import { toFriendlyErrorMessage, SERVICE_STATUS_META } from '../../src/utils/friendlyError';

describe('Mobile Unit: friendlyError translator & technical leak redaction', () => {
  const originalOnLine = Object.getOwnPropertyDescriptor(navigator, 'onLine');

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(navigator, 'onLine', originalOnLine);
    } else {
      Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
    }
  });

  it('returns offline guidance when device navigator.onLine is false', () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const msg = toFriendlyErrorMessage(new Error('Network Error'));
    expect(msg).toMatch(/check your internet connection/i);
  });

  it('redacts raw 5xx, PostgreSQL, localhost, and stack-trace leaks from student UI', () => {
    const leaked500 = {
      response: {
        status: 500,
        data: { message: 'PostgreSQL error: column "foo" does not exist at http://localhost:5000' },
      },
    };
    const msg500 = toFriendlyErrorMessage(leaked500);
    expect(msg500).toBe('Something went wrong. Please try again later.');
    expect(msg500).not.toMatch(/postgres|localhost|column/i);

    const leaked400 = {
      response: {
        status: 400,
        data: { message: 'Axios stack trace ECONNREFUSED 127.0.0.1:5432' },
      },
    };
    const msg400 = toFriendlyErrorMessage(leaked400, 'Please verify your input.');
    expect(msg400).toBe('Please verify your input.');
    expect(msg400).not.toMatch(/axios|econnrefused|127\.0\.0\.1/i);
  });

  it('handles timeouts, 429 rate-limits, 401 session expiry, 403, and 404 cleanly', () => {
    expect(toFriendlyErrorMessage({ code: 'ECONNABORTED', message: 'timeout exceeded' })).toMatch(
      /temporarily unable to retrieve/i
    );
    expect(toFriendlyErrorMessage({ response: { status: 429, data: {} } })).toMatch(/too many attempts/i);
    expect(toFriendlyErrorMessage({ response: { status: 401, data: {} } })).toMatch(/session has expired/i);
    expect(toFriendlyErrorMessage({ response: { status: 403, data: {} } })).toMatch(/permission/i);
    expect(toFriendlyErrorMessage({ response: { status: 404, data: {} } })).toMatch(/couldn't find/i);
  });

  it('preserves safe, human-readable student domain messages from 4xx responses', () => {
    const safeValidation = {
      response: {
        status: 400,
        data: { message: 'Invalid email or password. 2 attempt(s) remaining before 5-minute lockout.' },
      },
    };
    expect(toFriendlyErrorMessage(safeValidation)).toContain('2 attempt(s) remaining');
    expect(SERVICE_STATUS_META.connected.label).toBe('Connected');
    expect(SERVICE_STATUS_META.unavailable.badgeTone).toBe('danger');
  });
});
