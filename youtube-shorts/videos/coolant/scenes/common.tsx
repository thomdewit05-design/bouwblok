import React from 'react';
import {FONT, SAFE} from '../../../src/shared/Subtitles';
import {clamp, jitter, smooth, wobble} from '../../../src/shared/math';
import type {Shot} from '../../../src/shared/Stage';

// Zeegroen licht zolang er koelvloeistof is, oranjerood zodra alles droogkookt
export const WET = {rimColor: '#12d6b0', key: 1}, DRY = {rimColor: '#ff4a14', key: 0.6, env: 0.55};
const OUTLINE = Array.from({length: 24}, (_, i) => `${(Math.cos(i * 0.2618) * 8).toFixed(1)}px ${(Math.sin(i * 0.2618) * 8).toFixed(1)}px 0 #0a0a0c`).join(',') + ',0 14px 40px rgba(0,0,0,.9)';
/** Temperatuur in beeld; hot 0..1 kleurt van wit naar rood */
export const Temp: React.FC<{deg: number; hot: number; pop?: number}> = ({deg, hot, pop = 0}) => (
  <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', fontFamily: FONT, fontSize: 190, lineHeight: 1, textShadow: OUTLINE, color: hot > 0.75 ? '#ff3b22' : hot > 0.35 ? '#ff8a1f' : '#fff', transform: `scale(${1 + clamp(pop) * 0.15})`}}>{Math.round(deg)}<span style={{fontSize: 110, marginLeft: 10}}>°C</span></div>
);
/** Krukhoek na f frames bij een snelheid per frame */
export const turn = (f: number, speed: (n: number) => number) => { let a = 0; for (let n = 0; n < f; n++) a += speed(n); return a; };
/** Slang vlak voor en na het knappen. f = 0 is het eerste frame van de video, negatief is het slot. */
export const hoseBulge = (f: number) => f < 0 ? smooth(-34, -2, f) * (1 + 0.05 * Math.sin(f * 1.9)) : 0.95 * Math.exp(-f / 3) + 0.05;
export const hoseShot = (f: number): Shot => {
  const t = f / 30, s = f >= 0 ? 0.22 * Math.exp(-f / 6) : 0.012 * smooth(-30, 0, f), push = smooth(0, 60, f);
  return {pos: [2.3 - push * 0.9 + wobble(t, 1) * 0.08 + jitter(f, 1) * s, 2.7 - push * 0.5 + wobble(t, 2) * 0.06 + jitter(f, 2) * s, 11.4 + push * 1.0], target: [0.15 + jitter(f, 3) * s * 0.5, 0.75 - push * 0.45 + jitter(f, 4) * s * 0.5, 0.2], fov: 42, roll: 0.02 * wobble(t, 4)};
};
