/**
 * Centralized student-friendly error & service-status translator.
 * Ensures ordinary students NEVER see internal backend URLs, API codes,
 * database errors, framework names, or raw stack details in the UI.
 */

export type ServiceStatus = 'connected' | 'reconnecting' | 'unavailable';

export const SERVICE_STATUS_META: Record<
  ServiceStatus,
  {
    label: string;
    description: string;
    dotClass: string;
    badgeTone: 'success' | 'warning' | 'danger';
  }
> = {
  connected: {
    label: 'Connected',
    description: 'EduScholar services are operating normally.',
    dotClass: 'bg-emerald-400',
    badgeTone: 'success',
  },
  reconnecting: {
    label: 'Reconnecting',
    description: 'Checking connection to EduScholar services...',
    dotClass: 'bg-amber-300 animate-pulse',
    badgeTone: 'warning',
  },
  unavailable: {
    label: 'Temporarily unavailable',
    description: 'Unable to connect right now. Please check your internet connection and try again.',
    dotClass: 'bg-rose-400',
    badgeTone: 'danger',
  },
};

const TECHNICAL_LEAK_PATTERN =
  /postgres|postgresql|prisma|sequelize|express|node_modules|econnrefused|enotfound|etimedout|econnaborted|err_network|axios|stack trace|syntax error|column .+ does not exist|relation .+ does not exist|backend|api\s*5\d\d|internal server error|http:\/\/|https:\/\/|localhost|127\.0\.0\.1|192\.168\.|10\.0\.2\.|endpoint|ip\/port|server url|socket hang up/i;

function isSafeStudentMessage(msg: unknown): msg is string {
  if (typeof msg !== 'string') return false;
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 260) return false;
  return !TECHNICAL_LEAK_PATTERN.test(trimmed);
}

export function logDevDiagnostic(context: string, err: unknown): void {
  if (import.meta.env.DEV) {
    console.debug(`[EduScholar DEV Diagnostic] ${context}:`, err);
  }
}

export function toFriendlyErrorMessage(
  err: any,
  fallback = 'Something went wrong. Please try again later.'
): string {
  logDevDiagnostic('API/Action Error', err);

  // 1. Offline browser / device
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Unable to connect. Please check your internet connection and try again.';
  }

  const code = String(err?.code || '');
  const rawMsg = String(err?.message || '');
  const status: number | undefined = err?.response?.status;
  const serverMessage = err?.response?.data?.message;

  // 2. Timeout / slow network
  if (
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT' ||
    /timeout|timed out/i.test(rawMsg) ||
    status === 408 ||
    status === 504
  ) {
    return "We're temporarily unable to retrieve your information. Please try again in a moment.";
  }

  // 3. No HTTP response -> connection refused / unreachable
  if (!err?.response || code === 'ERR_NETWORK') {
    if (isSafeStudentMessage(rawMsg) && !/network error|failed to fetch/i.test(rawMsg)) {
      return rawMsg;
    }
    return 'Unable to connect. Please check your internet connection and try again.';
  }

  // 4. Server 5xx errors -> ALWAYS hide raw backend / database details
  if (status && status >= 500) {
    if (status === 503 || status === 502) {
      return "We're temporarily unable to retrieve your information. Please try again shortly.";
    }
    return 'Something went wrong. Please try again later.';
  }

  // 5. Rate limit
  if (status === 429) {
    return isSafeStudentMessage(serverMessage)
      ? serverMessage
      : 'Too many attempts right now. Please wait a moment and try again.';
  }

  // 6. Unauthorized / Expired session
  if (status === 401) {
    if (isSafeStudentMessage(serverMessage)) return serverMessage;
    return 'Your session has expired. Please sign in again.';
  }

  // 7. Forbidden / Validation / Not Found (preserve clean domain feedback, filter technical leaks)
  if (isSafeStudentMessage(serverMessage)) {
    return serverMessage;
  }

  if (status === 403) {
    return "You don't have permission to perform this action.";
  }
  if (status === 404) {
    return "We couldn't find the requested information.";
  }

  return fallback;
}
