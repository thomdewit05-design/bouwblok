import React from 'react';
import {FONT, SAFE} from '../../../src/shared/Subtitles';
import {clamp, jitter, smooth, wobble} from '../../../src/shared/math';
import type {Shot} from '../../../src/shared/Stage';

// Koel licht zolang alles nog goed gaat, rood zodra het misgaat
export const LIGHTS = {rimColor: '#ff2a14', key: 0.95};
export const COOL = {rimColor: '#3c7dff', key: 1};
const OUTLINE = Array.from({length: 24}, (_, i) => `${(Math.cos(i * 0.2618) * 8).toFixed(1)}px ${(Math.sin(i * 0.2618) * 8).toFixed(1)}px 0 #0a0a0c`).join(',') + ',0 14px 40px rgba(0,0,0,.9)';
/** Teller met de resterende dikte van het remblok */
export const Counter: React.FC<{mm: number; hot?: number}> = ({mm, hot = 0}) => (
  <div style={{position: 'absolute', top: 225, left: SAFE.left, width: SAFE.width, textAlign: 'center', fontFamily: FONT, color: '#fff', textShadow: OUTLINE}}>
    <div style={{fontSize: 190, lineHeight: 1, color: mm < 0.5 ? '#ff3b22' : mm < 3.5 ? '#ff8a1f' : '#fff', transform: `scale(${1 + hot * 0.12})`}}>{Math.round(mm)}<span style={{fontSize: 92, marginLeft: 16}}>MM</span></div>
    <div style={{margin: '20px auto 0', width: 480, height: 20, background: 'rgba(20,20,24,.85)', borderRadius: 10}}><div style={{width: `${clamp(mm / 12) * 100}%`, height: 20, borderRadius: 10, background: mm < 3.5 ? '#ff8a1f' : '#fff'}} /></div>
  </div>
);
/** Gedeeld door begin en slot: f = 0 is het eerste frame van de video, negatief is het slot */
export const pedalPress = (f: number) => f < 0 ? 0 : smooth(-2, 7, f) + (f > 7 ? 0.05 * Math.sin((f - 7) * 0.9) * Math.exp(-(f - 7) / 6) : 0);
export const pedalShot = (f: number): Shot => {
  const t = f / 30, s = f >= 0 ? 0.16 * Math.exp(-((f - 6) ** 2) / 14) : 0, push = smooth(0, 40, f);
  return {pos: [-3.4 + push * 0.7 + wobble(t, 1) * 0.08 + jitter(f, 1) * s, 4.6 - push * 0.5 + wobble(t, 2) * 0.06 + jitter(f, 2) * s, 14 - push * 1.4], target: [0.15 + jitter(f, 3) * s * 0.5, 2.3 + jitter(f, 4) * s * 0.5, -0.2], fov: 42, roll: 0.015 * wobble(t, 4)};
};
