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
  button: 0.12,
  small: 0.18,
  pageTab: 0.16,
  pageStack: 0.22,
  modal: 0.24,
  success: 0.45,
} as const;

export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 34,
  mass: 0.8,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 32,
  mass: 0.9,
};

export const SPRING_SHEET = {
  type: 'spring' as const,
  stiffness: 370,
  damping: 34,
  mass: 0.86,
};

/**
 * Elastic rubber-band curve for Pull-to-Refresh gesture distance.
 * Reaches activation threshold (~68px) naturally around a 145px drag while plateauing softly.
 */
export function elasticPullDistance(rawDy: number, maxPull = 112): number {
  if (rawDy <= 0) return 0;
  const k = 0.72;
  return maxPull * (1 - Math.exp((-rawDy * k) / maxPull));
}
