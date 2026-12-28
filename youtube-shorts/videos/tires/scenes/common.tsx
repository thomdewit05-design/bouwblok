import React from 'react';
import {FONT, SAFE} from '../../../src/shared/Subtitles';
import {clamp, jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import type {Shot} from '../../../src/shared/Stage';

// Nachtelijke snelweg: violet licht. De hitte in de band is het enige warme in beeld.
export const NIGHT = {rimColor: '#7a4dff', key: 1.25, env: 1.25};
const OUTLINE = Array.from({length: 24}, (_, i) => `${(Math.cos(i * 0.2618) * 8).toFixed(1)}px ${(Math.sin(i * 0.2618) * 8).toFixed(1)}px 0 #0a0a0c`).join(',') + ',0 14px 40px rgba(0,0,0,.9)';
/** Getal met eenheid bovenin; warn 0..1 kleurt naar rood */
export const Readout: React.FC<{value: number; unit: string; warn: number; pop?: number}> = ({value, unit, warn, pop = 0}) => (
  <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONT, fontSize: 190, lineHeight: 1, textShadow: OUTLINE, color: warn > 0.75 ? '#ff3b22' : warn > 0.35 ? '#ff8a1f' : '#fff', transform: `scale(${1 + clamp(pop) * 0.14})`}}>{Math.round(value)}<span style={{fontSize: 92, marginLeft: 18}}>{unit}</span></div>
);
/** Middelpunt van het wiel boven de weg: vol, halfleeg en plat */
export const FULL = 4.2, LOW = 3.82, FLAT = 3.2;
// Vlak vóór de klap zakt de film naar slow motion en daarna komt hij weer op gang.
const rate = (f: number) => f < 0 ? lerp(1, 0.3, smooth(-34, -8, f)) : lerp(0.3, 1, smooth(4, 26, f));
const sum = (a: number, b: number) => { let s = 0; for (let n = a; n < b; n++) s += rate(n); return s; };
/** Afgelegde filmtijd in frames ten opzichte van de klap (f = 0) */
export const slow = (f: number) => (f >= 0 ? sum(0, f) : -sum(f, 0));
export const SPEED = 1.55;
export const wheelShot = (f: number): Shot => {
  const t = f / 30, s = f >= 0 ? 0.3 * Math.exp(-f / 9) : 0.01, push = smooth(0, 58, f);
  return {pos: [9.4 - push * 1.4 + wobble(t, 1) * 0.08 + jitter(f, 1) * s, 3.3 - push * 1.2 + wobble(t, 2) * 0.06 + jitter(f, 2) * s, 13.0 + push * 0.8], target: [0.1 + jitter(f, 3) * s * 0.5, 3.75 + jitter(f, 4) * s * 0.5, 0.5], fov: 46, roll: -0.03 + 0.02 * wobble(t, 4)};
};
