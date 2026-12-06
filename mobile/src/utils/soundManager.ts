/**
 * Centralized, non-intrusive Web Audio sound manager for EduScholar.
 *
 * Design principles:
 * - Procedural short harmonic & filtered-air synthesis (zero remote assets, zero copyrighted clips).
 * - Respects browser autoplay policies: only initializes/unlocks AudioContext after a genuine user gesture.
 * - Cooldown-gated per sound event to prevent overlapping or noisy playback during rapid actions.
 * - Gracefully no-ops in unsupported environments (SSR, jsdom tests, restricted WebViews).
 * - Controlled entirely by user preferences (soundEnabled + soundVolume) persisted in localStorage.
 */

export type SoundEffectName =
  | 'refreshPull'
  | 'refreshComplete'
  | 'buttonPress'
  | 'submitSuccess'
  | 'error'
  | 'notificationPing'
  | 'uploadComplete'
  | 'modalOpen';

const SOUND_ENABLED_KEY = 'eduscholar_mobile_sound_enabled';
const SOUND_VOLUME_KEY = 'eduscholar_mobile_sound_volume';
const DEFAULT_VOLUME = 0.45;

// Per-event minimum cooldown (ms) to prevent rapid overlapping playback
const EVENT_COOLDOWN_MS: Record<SoundEffectName, number> = {
  buttonPress: 45,
  refreshPull: 220,
  refreshComplete: 260,
  submitSuccess: 320,
  error: 260,
  notificationPing: 550,
  uploadComplete: 280,
  modalOpen: 160,
};

let audioCtx: AudioContext | null = null;
let noiseBufferCache: AudioBuffer | null = null;
let unlockedByGesture = false;
let listenersBound = false;
let cachedSoundEnabled: boolean | null = null;
let cachedSoundVolume: number | null = null;
const lastPlayedAt: Partial<Record<SoundEffectName, number>> = {};

function resolveAudioContextCtor(): (typeof AudioContext) | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

export function isSoundSupported(): boolean {
  return Boolean(resolveAudioContextCtor());
}

export function getSavedSoundEnabled(): boolean {
  if (cachedSoundEnabled !== null) return cachedSoundEnabled;
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    if (raw === '0' || raw === 'false') {
      cachedSoundEnabled = false;
      return false;
    }
    if (raw === '1' || raw === 'true') {
      cachedSoundEnabled = true;
      return true;
    }
  } catch {
    // ignore storage failures
  }
  cachedSoundEnabled = true;
  return true;
}

export function saveSoundEnabled(enabled: boolean): void {
  cachedSoundEnabled = enabled;
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage failures
  }
}

export function clampVolume(val: number): number {
  if (!Number.isFinite(val)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, Math.round(val * 100) / 100));
}

export function getSavedSoundVolume(): number {
  if (cachedSoundVolume !== null) return cachedSoundVolume;
  try {
    const raw = localStorage.getItem(SOUND_VOLUME_KEY);
    if (raw !== null) {
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed)) {
        cachedSoundVolume = clampVolume(parsed);
        return cachedSoundVolume;
      }
    }
  } catch {
    // ignore storage failures
  }
  cachedSoundVolume = DEFAULT_VOLUME;
  return DEFAULT_VOLUME;
}

export function saveSoundVolume(volume: number): number {
  const clamped = clampVolume(volume);
  cachedSoundVolume = clamped;
  try {
    localStorage.setItem(SOUND_VOLUME_KEY, String(clamped));
  } catch {
    // ignore storage failures
  }
  return clamped;
}

function getOrCreateContext(): AudioContext | null {
  if (!unlockedByGesture) return null;
  const Ctor = resolveAudioContextCtor();
  if (!Ctor) return null;
  try {
    if (!audioCtx || audioCtx.state === 'closed') {
      audioCtx = new Ctor();
      noiseBufferCache = null;
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getSoftNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (noiseBufferCache && noiseBufferCache.sampleRate === ctx.sampleRate) {
    return noiseBufferCache;
  }
  try {
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.16));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Gentle smoothed random noise to avoid digital harshness
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      prev = prev * 0.72 + white * 0.28;
      data[i] = prev;
    }
    noiseBufferCache = buf;
    return buf;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  opts: {
    freqStart: number;
    freqEnd?: number;
    delay?: number;
    duration: number;
    type?: OscillatorType;
    peakGain: number;
  }
): void {
  const startAt = ctx.currentTime + (opts.delay || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = opts.type || 'sine';
  osc.frequency.setValueAtTime(opts.freqStart, startAt);
  if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), startAt + opts.duration);
  }

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), startAt + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.onended = () => {
    try {
      osc.disconnect();
      gain.disconnect();
    } catch {
      // ignore disconnect errors
    }
  };
  osc.start(startAt);
  osc.stop(startAt + opts.duration + 0.015);
}

function playAiryWhoosh(
  ctx: AudioContext,
  opts: { freqStart: number; freqEnd: number; duration: number; peakGain: number }
): void {
  const buf = getSoftNoiseBuffer(ctx);
  if (!buf) {
    playTone(ctx, {
      freqStart: opts.freqStart,
      freqEnd: opts.freqEnd,
      duration: opts.duration,
      type: 'sine',
      peakGain: opts.peakGain * 0.65,
    });
    return;
  }

  const startAt = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = buf;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.8, startAt);
  filter.frequency.setValueAtTime(opts.freqStart, startAt);
  filter.frequency.exponentialRampToValueAtTime(opts.freqEnd, startAt + opts.duration);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, opts.peakGain), startAt + opts.duration * 0.35);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + opts.duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.onended = () => {
    try {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    } catch {
      // ignore
    }
  };
  src.start(startAt);
  src.stop(startAt + opts.duration);
}

/**
 * Call inside a valid user interaction (click, keydown, touch) to unlock browser Web Audio.
 */
export function unlockSoundOnGesture(): void {
  unlockedByGesture = true;
  const ctx = getOrCreateContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
}

/**
 * Registers global passive one-time gesture unlock listeners.
 * Safe to call repeatedly; returns an explicit cleanup teardown callback.
 */
export function bindSoundGestureUnlock(): () => void {
  if (typeof window === 'undefined' || listenersBound) {
    return () => {};
  }
  listenersBound = true;
  const cleanup = () => {
    if (!listenersBound) return;
    listenersBound = false;
    window.removeEventListener('pointerdown', onGesture);
    window.removeEventListener('keydown', onGesture);
    window.removeEventListener('touchstart', onGesture);
  };
  const onGesture = () => {
    unlockSoundOnGesture();
    cleanup();
  };
  window.addEventListener('pointerdown', onGesture, { passive: true });
  window.addEventListener('keydown', onGesture, { passive: true });
  window.addEventListener('touchstart', onGesture, { passive: true });

  return cleanup;
}

export function playSound(
  effect: SoundEffectName,
  options?: { fromUserGesture?: boolean }
): boolean {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }
  if (!getSavedSoundEnabled()) return false;
  const vol = getSavedSoundVolume();
  if (vol <= 0.005) return false;

  if (options?.fromUserGesture) {
    unlockedByGesture = true;
  }
  if (!unlockedByGesture) return false;

  const now = Date.now();
  const minGap = EVENT_COOLDOWN_MS[effect] ?? 60;
  const prev = lastPlayedAt[effect] ?? 0;
  if (now - prev < minGap) return false;
  lastPlayedAt[effect] = now;

  const ctx = getOrCreateContext();
  if (!ctx) return false;

  try {
    // Master subtle headroom scaled cleanly so sounds remain soft and refined
    const master = Math.min(0.22, vol * 0.22);

    switch (effect) {
      case 'buttonPress':
        playTone(ctx, {
          freqStart: 900,
          freqEnd: 410,
          duration: 0.026,
          type: 'triangle',
          peakGain: master * 0.34,
        });
        break;

      case 'refreshPull':
        playAiryWhoosh(ctx, {
          freqStart: 420,
          freqEnd: 960,
          duration: 0.12,
          peakGain: master * 0.45,
        });
        break;

      case 'refreshComplete':
        // Crisp glassy water-drop shimmer
        playTone(ctx, {
          freqStart: 587.33,
          freqEnd: 880,
          duration: 0.085,
          type: 'sine',
          peakGain: master * 0.55,
        });
        break;

      case 'submitSuccess':
        // Gentle rising two-note fifth interval (C5 -> G5)
        playTone(ctx, {
          freqStart: 523.25,
          duration: 0.11,
          type: 'sine',
          peakGain: master * 0.65,
        });
        playTone(ctx, {
          freqStart: 783.99,
          delay: 0.085,
          duration: 0.18,
          type: 'sine',
          peakGain: master * 0.58,
        });
        break;

      case 'error':
        // Quiet, warm low double-tone warning
        playTone(ctx, {
          freqStart: 225,
          freqEnd: 196,
          duration: 0.09,
          type: 'triangle',
          peakGain: master * 0.62,
        });
        playTone(ctx, {
          freqStart: 185,
          freqEnd: 158,
          delay: 0.095,
          duration: 0.12,
          type: 'triangle',
          peakGain: master * 0.55,
        });
        break;

      case 'notificationPing':
        // Delicate soft notification ping with quiet overtone
        playTone(ctx, {
          freqStart: 880,
          duration: 0.14,
          type: 'sine',
          peakGain: master * 0.48,
        });
        playTone(ctx, {
          freqStart: 1318.5,
          delay: 0.025,
          duration: 0.12,
          type: 'sine',
          peakGain: master * 0.22,
        });
        break;

      case 'uploadComplete':
        playTone(ctx, {
          freqStart: 493.88,
          duration: 0.07,
          type: 'sine',
          peakGain: master * 0.52,
        });
        playTone(ctx, {
          freqStart: 739.99,
          delay: 0.055,
          duration: 0.11,
          type: 'sine',
          peakGain: master * 0.5,
        });
        break;

      case 'modalOpen':
        playAiryWhoosh(ctx, {
          freqStart: 300,
          freqEnd: 680,
          duration: 0.105,
          peakGain: master * 0.36,
        });
        break;
    }
    return true;
  } catch {
    return false;
  }
}

export async function disposeSoundManager(): Promise<void> {
  unlockedByGesture = false;
  noiseBufferCache = null;
  cachedSoundEnabled = null;
  cachedSoundVolume = null;
  Object.keys(lastPlayedAt).forEach((k) => {
    delete lastPlayedAt[k as SoundEffectName];
  });
  if (audioCtx) {
    try {
      if (audioCtx.state !== 'closed') {
        await audioCtx.close();
      }
    } catch {
      // ignore close errors
    } finally {
      audioCtx = null;
    }
  }
}
