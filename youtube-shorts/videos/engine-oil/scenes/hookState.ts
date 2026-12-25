import {jitter, smooth, wobble} from '../../../src/shared/math';
import type {Shot} from '../../../src/shared/Stage';
// Gedeelde toestand van scène 1 en het slot van scène 6. f = 0 is het eerste frame van de video;
// scène 6 gebruikt negatieve waarden en loopt daardoor vanzelf over in frame 0.
export const LOCK_ANGLE = 0.62;
/** Krukhoek: drie harde rukken en dan muurvast */
export const hookTheta = (f: number) => {
  if (f <= 0) return LOCK_ANGLE;
  const a = 5.2 * smooth(0, 9, f) + 3.1 * smooth(10, 18, f) + 1.5 * smooth(20, 26, f) - 0.16 * smooth(26, 29, f);
  return LOCK_ANGLE + a + (f < 27 ? jitter(f, 3) * 0.05 : 0.02 * Math.sin(f * 2.6) * Math.exp(-(f - 27) / 9));
};
export const hookShake = (f: number) => f <= 0 ? 0 : f < 27 ? 0.1 : 0.2 * Math.exp(-(f - 27) / 5);
export const hookShot = (f: number): Shot => {
  const s = hookShake(f), t = f / 30, push = smooth(0, 130, f);
  return {
    pos: [14.9 - push * 1.6 + wobble(t, 1) * 0.12 + jitter(f, 1) * s, 7 - push * 0.8 + wobble(t, 2) * 0.1 + jitter(f, 2) * s, 14.2 - push * 1.6],
    target: [0.75 + jitter(f, 4) * s * 0.5, 1.15 + push * 0.4 + jitter(f, 5) * s * 0.5, -0.4], fov: 40, roll: 0.012 * wobble(t, 5) + jitter(f, 6) * s * 0.12,
  };
};
export const hookHeat = (f: number) => 0.4 + 0.18 * smooth(0, 27, f) - 0.14 * smooth(40, 130, f);
