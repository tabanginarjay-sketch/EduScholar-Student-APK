import { isNativeAndroid } from './serverConfig';

export type PerfTier = 'lite' | 'full';

let initialized = false;
let currentTier: PerfTier = 'full';
let sharedOffscreenObserver: IntersectionObserver | null = null;
let observedCount = 0;

/**
 * Classifies the runtime device into 'lite' (mid-range / budget Android or low-core/RAM devices)
 * or 'full' (flagship / desktop) so Liquid Glass surfaces gracefully disable expensive
 * backdrop-filter readbacks on lower-end GPUs while preserving the premium frosted aesthetic.
 */
export function detectPerfTier(): PerfTier {
  if (typeof navigator === 'undefined') return 'full';
  try {
    const cores = navigator.hardwareConcurrency || 0;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 0;
    const saveData = Boolean(
      (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData
    );
    if (saveData) return 'lite';
    if (isNativeAndroid()) {
      // Mid-range / budget Android WebViews benefit massively from crisp frosted fallbacks
      // without GPU framebuffer backdrop-filter readback stalls.
      if ((mem > 0 && mem <= 6) || (cores > 0 && cores <= 6) || mem === 0) {
        return 'lite';
      }
      return 'full';
    }
    if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 4)) {
      return 'lite';
    }
  } catch {
    // ignore hardware probe failures
  }
  return 'full';
}

export function getPerfTier(): PerfTier {
  return currentTier;
}

/**
 * Initializes document-level performance attributes (`data-perf-tier`, `data-app-hidden`)
 * so CSS can pause infinite animations when backgrounded and enable lightweight Liquid Glass
 * fallbacks on mid/low-tier Android devices.
 */
export function initDevicePerf(): void {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  currentTier = detectPerfTier();
  const root = document.documentElement;
  root.dataset.perfTier = currentTier;

  const syncVisibility = () => {
    root.dataset.appHidden = document.visibilityState === 'hidden' ? 'true' : 'false';
  };
  syncVisibility();
  document.addEventListener('visibilitychange', syncVisibility, { passive: true });
}

function getOffscreenObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (!sharedOffscreenObserver) {
    sharedOffscreenObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            if (el.dataset.offscreen !== 'false') {
              el.dataset.offscreen = 'false';
            }
          } else if (el.dataset.offscreen !== 'true') {
            el.dataset.offscreen = 'true';
          }
        }
      },
      { rootMargin: '80px 0px', threshold: 0.01 }
    );
  }
  return sharedOffscreenObserver;
}

/**
 * Attaches an element to a single shared IntersectionObserver that toggles
 * `data-offscreen="true"` whenever the element scrolls out of view, pausing
 * all descendant CSS keyframe animations automatically with zero per-component observers.
 */
export function observeOffscreenPause(el: HTMLElement | null): () => void {
  if (!el) return () => {};
  const obs = getOffscreenObserver();
  if (!obs) return () => {};

  observedCount += 1;
  obs.observe(el);
  return () => {
    try {
      obs.unobserve(el);
    } catch {
      // ignore unobserve errors
    }
    observedCount = Math.max(0, observedCount - 1);
    if (observedCount === 0 && sharedOffscreenObserver) {
      sharedOffscreenObserver.disconnect();
      sharedOffscreenObserver = null;
    }
  };
}
