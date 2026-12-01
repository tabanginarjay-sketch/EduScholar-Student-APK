import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  playSound,
  unlockSoundOnGesture,
  disposeSoundManager,
  isSoundSupported,
  getSavedSoundEnabled,
  saveSoundEnabled,
  getSavedSoundVolume,
  saveSoundVolume,
  clampVolume,
} from '../../src/utils/soundManager';
import {
  getSavedHapticsEnabled,
  saveHapticsEnabled,
  tapHaptic,
} from '../../src/utils/serverConfig';

describe('Mobile Unit: SoundManager & Haptics Preferences', () => {
  const originalAudioContext = window.AudioContext;

  function createMockAudioContext() {
    const oscillators: Array<{ start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }> = [];
    const ctx = {
      state: 'running',
      currentTime: 0,
      sampleRate: 44100,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockImplementation(async () => {
        ctx.state = 'closed';
      }),
      createOscillator: vi.fn(() => {
        const osc = {
          type: 'sine',
          frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
          disconnect: vi.fn(),
          onended: null as null | (() => void),
          start: vi.fn(),
          stop: vi.fn(),
        };
        oscillators.push(osc);
        return osc;
      }),
      createGain: vi.fn(() => ({
        gain: {
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
      createBuffer: vi.fn(() => ({
        getChannelData: () => new Float32Array(256),
      })),
      createBufferSource: vi.fn(() => ({
        buffer: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null,
        start: vi.fn(),
        stop: vi.fn(),
      })),
      createBiquadFilter: vi.fn(() => ({
        type: 'bandpass',
        Q: { setValueAtTime: vi.fn() },
        frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
      })),
      __oscillators: oscillators,
    };
    return ctx;
  }

  beforeEach(async () => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-motion');
    await disposeSoundManager();
  });

  afterEach(async () => {
    window.AudioContext = originalAudioContext;
    await disposeSoundManager();
  });

  it('gracefully handles environments with no Web Audio support without throwing', () => {
    // @ts-expect-error test missing AudioContext fallback
    delete window.AudioContext;
    expect(isSoundSupported()).toBe(false);
    expect(() => playSound('submitSuccess', { fromUserGesture: true })).not.toThrow();
    expect(playSound('submitSuccess', { fromUserGesture: true })).toBe(false);
  });

  it('respects browser autoplay policy by blocking playback before user gesture unlock', () => {
    const mockCtx = createMockAudioContext();
    let ctorCalls = 0;
    const MockAudioCtx = function (this: unknown) {
      ctorCalls += 1;
      return mockCtx;
    } as unknown as typeof AudioContext;
    window.AudioContext = MockAudioCtx;

    expect(isSoundSupported()).toBe(true);
    // Not unlocked yet -> does not synthesize or allocate AudioContext
    expect(playSound('notificationPing')).toBe(false);
    expect(ctorCalls).toBe(0);

    // Unlocked by legitimate user gesture -> synthesizes sound cleanly
    unlockSoundOnGesture();
    expect(playSound('submitSuccess')).toBe(true);
    expect(ctorCalls).toBe(1);
    expect(mockCtx.createOscillator).toHaveBeenCalled();
  });

  it('respects disabled sound and persists sound & haptics settings in localStorage', () => {
    const mockCtx = createMockAudioContext();
    window.AudioContext = function () {
      return mockCtx;
    } as unknown as typeof AudioContext;
    unlockSoundOnGesture();

    saveSoundEnabled(false);
    expect(getSavedSoundEnabled()).toBe(false);
    expect(playSound('buttonPress', { fromUserGesture: true })).toBe(false);
    expect(mockCtx.createOscillator).not.toHaveBeenCalled();

    saveSoundEnabled(true);
    expect(getSavedSoundEnabled()).toBe(true);
    saveSoundVolume(1.4);
    expect(getSavedSoundVolume()).toBe(1);
    expect(clampVolume(-0.3)).toBe(0);

    saveSoundVolume(0.65);
    expect(getSavedSoundVolume()).toBe(0.65);

    saveHapticsEnabled(false);
    expect(getSavedHapticsEnabled()).toBe(false);
    expect(() => tapHaptic()).not.toThrow();
  });

  it('debounces rapid bursts of the same sound event to prevent overlapping audio clutter', () => {
    const mockCtx = createMockAudioContext();
    window.AudioContext = function () {
      return mockCtx;
    } as unknown as typeof AudioContext;
    unlockSoundOnGesture();

    const first = playSound('buttonPress', { fromUserGesture: true });
    const second = playSound('buttonPress', { fromUserGesture: true });
    expect(first).toBe(true);
    expect(second).toBe(false);
  });

  it('disposes the AudioContext cleanly on cleanup', async () => {
    const mockCtx = createMockAudioContext();
    window.AudioContext = function () {
      return mockCtx;
    } as unknown as typeof AudioContext;
    unlockSoundOnGesture();

    expect(playSound('refreshComplete', { fromUserGesture: true })).toBe(true);
    await disposeSoundManager();
    expect(mockCtx.close).toHaveBeenCalledTimes(1);
  });
});
