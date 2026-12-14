import axios, { type AxiosRequestConfig, type AxiosResponse } from 'axios';
import { resolveApiBaseUrl } from '../utils/serverConfig';
import { logDevDiagnostic } from '../utils/friendlyError';

export const TOKEN_KEY = 'eduscholar_mobile_token';
export const SESSION_EXPIRED_EVENT = 'eduscholar:session-expired';

const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/verify-otp',
  '/auth/resend-otp',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/update-legacy-password',
  '/auth/mpin/login',
  '/auth/qr-login/',
  '/auth/passkey/login/',
];

// Only non-personal public catalog endpoints are eligible for short in-memory GET caching.
// Private student endpoints (/auth/me, /applications, /documents, /registry/me, /notifications, etc.)
// are NEVER cached here to preserve strict student data isolation.
const PUBLIC_CACHEABLE_GET_PREFIXES = [
  '/scholarships',
  '/bursaries',
  '/opportunities',
  '/work-study/jobs',
  '/calendar/events',
  '/communication/announcements',
  '/portal-settings',
];
const PUBLIC_CACHE_TTL_MS = 25_000;

const inFlightGets = new Map<string, Promise<AxiosResponse<any>>>();
const publicGetCache = new Map<string, { expiresAt: number; response: AxiosResponse<any> }>();

export function clearApiCache(): void {
  inFlightGets.clear();
  publicGetCache.clear();
}

function isPublicCacheablePath(url: string): boolean {
  return PUBLIC_CACHEABLE_GET_PREFIXES.some(
    (prefix) => url === prefix || url.startsWith(`${prefix}?`)
  );
}

function buildGetKey(url: string, config?: AxiosRequestConfig): string {
  const base = resolveApiBaseUrl();
  const paramsStr = config?.params ? JSON.stringify(config.params) : '';
  let tokenScope = 'anon';
  try {
    const t = localStorage.getItem(TOKEN_KEY);
    if (t) tokenScope = t.slice(-12);
  } catch {
    // ignore
  }
  return `${base}|${url}|${paramsStr}|${tokenScope}`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  // X-EduScholar-Client tells the backend this is the student app, so it refuses staff/admin accounts (web-only).
  headers: { 'Content-Type': 'application/json', 'X-EduScholar-Client': 'student-mobile' },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  config.baseURL = resolveApiBaseUrl();
  try {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // ignore storage errors
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    logDevDiagnostic(`HTTP ${error?.response?.status || error?.code || 'ERR'} ${error?.config?.url || ''}`, error);

    const status = error?.response?.status;
    const reqUrl = String(error?.config?.url || '');
    const isPublicAuth = PUBLIC_AUTH_PATHS.some((p) => reqUrl.includes(p));

    if (status === 401 && !isPublicAuth) {
      try {
        if (localStorage.getItem(TOKEN_KEY)) {
          window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
        }
      } catch {
        // ignore
      }
    }

    return Promise.reject(error);
  }
);

// Deduplicate concurrent identical GETs & apply short TTL cache to public catalog endpoints only
const rawGet = api.get.bind(api);
api.get = ((url: string, config?: AxiosRequestConfig): Promise<AxiosResponse<any>> => {
  // Requests with explicit AbortSignal bypass shared deduplication so cancellation stays scoped
  if (config?.signal) {
    return rawGet(url, config);
  }

  const key = buildGetKey(url, config);
  const cacheable = isPublicCacheablePath(url);

  if (cacheable) {
    const cached = publicGetCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.response);
    }
  }

  const existing = inFlightGets.get(key);
  if (existing) {
    return existing;
  }

  const reqPromise = rawGet(url, config)
    .then((res) => {
      if (cacheable) {
        publicGetCache.set(key, {
          expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
          response: res,
        });
      }
      return res;
    })
    .finally(() => {
      inFlightGets.delete(key);
    });

  inFlightGets.set(key, reqPromise);
  return reqPromise;
}) as typeof api.get;

export default api;
