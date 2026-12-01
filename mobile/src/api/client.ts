import axios from 'axios';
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

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: { 'Content-Type': 'application/json' },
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

export default api;
