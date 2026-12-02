/**
 * Lightweight user-scoped Stale-While-Revalidate (SWR) screen cache.
 * Keeps primary tabs (Home, Applications, Document Vault, Scholar ID, Opportunities)
 * rendering in 0ms on tab switches & app reopens while fresh data revalidates silently.
 */

interface CacheEntry<T> {
  data: T;
  ts: number;
}

const PREFIX = 'eduscholar_swr_v1:';
const memoryCache = new Map<string, CacheEntry<any>>();
const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes

export function getActiveCacheUserId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('eduscholar_mobile_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.id != null) return String(parsed.id);
        if (parsed?.email) return String(parsed.email).toLowerCase();
      }
    }
  } catch {
    // ignore storage errors
  }
  return 'guest';
}

export function buildCacheKey(screen: string, userId?: string | number | null): string {
  return `${PREFIX}${userId ?? getActiveCacheUserId()}:${screen}`;
}

export function readScreenCache<T>(key: string, maxAgeMs = DEFAULT_MAX_AGE_MS): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && now - mem.ts <= maxAgeMs) {
    return mem.data as T;
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        if (parsed && typeof parsed.ts === 'number' && now - parsed.ts <= maxAgeMs) {
          memoryCache.set(key, parsed);
          return parsed.data;
        }
      }
    }
  } catch {
    // ignore storage parse/access errors
  }

  return null;
}

export function writeScreenCache<T>(key: string, data: T, persistToSession = true): void {
  const entry: CacheEntry<T> = { data, ts: Date.now() };
  memoryCache.set(key, entry);

  if (!persistToSession) return;
  try {
    if (typeof sessionStorage !== 'undefined') {
      const serialized = JSON.stringify(entry);
      // Avoid blowing sessionStorage quota on huge base64 document payloads
      if (serialized.length <= 350_000) {
        sessionStorage.setItem(key, serialized);
      }
    }
  } catch {
    // ignore quota errors — in-memory cache still provides instant 0ms tab switching
  }
}

export function clearScreenCache(): void {
  memoryCache.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(PREFIX)) toRemove.push(k);
      }
      toRemove.forEach((k) => sessionStorage.removeItem(k));
    }
  } catch {
    // ignore
  }
}
