import React from 'react';
import {FONT, SAFE} from '../../../src/shared/Subtitles';
import {jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import type {Shot} from '../../../src/shared/Stage';

// Neonlicht boven lava: koel blauw van achteren, warm van onderen
export const NEON = {rimColor: '#1fa8ff', key: 1.75, keyPos: [7, 17, 13] as [number, number, number], env: 0.95};
const OUTLINE = Array.from({length: 24}, (_, i) => `${(Math.cos(i * 0.2618) * 8).toFixed(1)}px ${(Math.sin(i * 0.2618) * 8).toFixed(1)}px 0 #0a0a0c`).join(',') + ',0 14px 40px rgba(0,0,0,.9)';
export const Big: React.FC<{text: string; unit?: string; color?: string; pop?: number; size?: number; left?: number; width?: number}> = ({text, unit, color = '#fff', pop = 0, size = 180, left = SAFE.left, width = SAFE.width}) => (
  <div style={{position: 'absolute', top: 225, left, width, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONT, fontSize: size, lineHeight: 1, color, textShadow: OUTLINE, transform: `scale(${1 + pop * 0.16})`}}>{text}{unit && <span style={{fontSize: size * 0.5, marginLeft: 18}}>{unit}</span>}</div>
);
/** Filmtijd (seconden) na de landing: begint in slow motion en trekt bij */
export const after = (f: number) => { let s = 0; for (let n = 0; n < f; n++) s += lerp(0.42, 1, smooth(3, 22, n)); return s / 30; };
/** Camera rond de landing; f = 0 is het moment waarop de voeten de grond raken */
export const landShot = (f: number): Shot => {
  const t = f / 30, s = f >= 0 ? 0.22 * Math.exp(-f / 8) : 0, u = smooth(0, 55, f);
  return {pos: [5.2 - u * 1.6 + wobble(t, 1) * 0.1 + jitter(f, 1) * s, 3.5 - u * 0.7 + wobble(t, 2) * 0.08 + jitter(f, 2) * s, 15.5 - u * 2.6], target: [jitter(f, 3) * s * 0.4, 2.7 - u * 0.6, 0.4], fov: 40, roll: 0.03 + 0.02 * wobble(t, 4)};
};
/** Hoogte van de sprong (in studs) als functie van 0..1 */
export const arc = (p: number) => 7.2 * 4 * p * (1 - p);
