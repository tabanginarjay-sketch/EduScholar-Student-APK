/**
 * Shared Motion System for EduScholar GovServe Liquid Glass UI.
 * Timing guidelines:
 * - Button feedback: 100-180ms
 * - Small UI transitions: 180-250ms
 * - Page transitions: 220-350ms
 * - Modal transitions: 250-400ms
 * - Success animations: 400-650ms
 */

export const DURATION = {
  button: 0.14,
  small: 0.22,
  pageTab: 0.2,
  pageStack: 0.26,
  pageBack: 0.22,
  modal: 0.26,
  modalClose: 0.2,
  expand: 0.24,
  success: 0.45,
} as const;

export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 430,
  damping: 34,
  mass: 0.78,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 32,
  mass: 0.88,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 380,
  damping: 33,
  mass: 0.84,
};

export const SPRING_ASSISTANT = {
  type: 'spring' as const,
  stiffness: 360,
  damping: 30,
  mass: 0.82,
};

/**
 * Reusable directional page transition presets (200-300ms, pure GPU transform/opacity,
 * never blocks taps, honors reduced motion cleanly).
 */
export function getScreenTransitionMotion(opts: {
  prefersReduced: boolean;
  stackDir: number;
  isTabSwitch?: boolean;
  isInitial?: boolean;
  splashCovering?: boolean;
}) {
  if (opts.prefersReduced) {
    return {
      initial: false as const,
      animate: { opacity: 1, x: 0, y: 0, scale: 1 },
      transition: { duration: 0 },
    };
  }
  if (opts.isInitial) {
    return {
      initial: { opacity: opts.splashCovering ? 0.94 : 0.78, y: opts.splashCovering ? 0 : 8 },
      animate: { opacity: opts.splashCovering ? 0.94 : 1, x: 0, y: 0 },
      transition: { duration: 0.24, ease: EASE_SMOOTH },
    };
  }
  if (opts.isTabSwitch) {
    return {
      initial: { opacity: 0.65, y: 4 },
      animate: { opacity: 1, x: 0, y: 0 },
      transition: { duration: DURATION.pageTab, ease: EASE_SMOOTH },
    };
  }
  if (opts.stackDir > 0) {
    // Forward push: subtle right-to-left slide & fade
    return {
      initial: { opacity: 0.25, x: 24 },
      animate: { opacity: 1, x: 0, y: 0 },
      transition: { duration: DURATION.pageStack, ease: EASE_SMOOTH },
    };
  }
  if (opts.stackDir < 0) {
    // Back pop: reverse subtle left-to-right slide & fade
    return {
      initial: { opacity: 0.45, x: -20 },
      animate: { opacity: 1, x: 0, y: 0 },
      transition: { duration: DURATION.pageBack, ease: EASE_SMOOTH },
    };
  }
  return {
    initial: { opacity: 0.72, y: 6 },
    animate: { opacity: 1, x: 0, y: 0 },
    transition: { duration: DURATION.small, ease: EASE_SMOOTH },
  };
}

/**
 * Elastic rubber-band curve for Pull-to-Refresh gesture distance.
 * Reaches activation threshold (~68px) naturally around a 145px drag while plateauing softly.
 */
export function elasticPullDistance(rawDy: number, maxPull = 112): number {
  if (rawDy <= 0) return 0;
  const k = 0.72;
  return maxPull * (1 - Math.exp((-rawDy * k) / maxPull));
}
