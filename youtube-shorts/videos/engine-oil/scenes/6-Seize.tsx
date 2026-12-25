import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {jitter, lerp, mix3, smooth} from '../../../src/shared/math';
import {Sparks} from '../../../src/shared/Particles';
import type {SceneProps} from '..';
import {DeadEngine} from './1-Hook';
import {CYL_X} from './Engine';
import {hookHeat, hookShot} from './hookState';

export const BANG = 2; // frame van de klap; het geluid gebruikt hetzelfde moment
/** Alles stopt in één klap. Daarna glijdt de camera naar exact het standpunt van frame 0. */
export const Seize: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), g = f - t.frames; // g = -1 op het laatste frame, dus het volgende frame is frame 0
  const hit = f >= BANG, a = f - BANG, end = hookShot(g), k = smooth(8, t.frames - 3, f), kick = hit ? 0.55 * Math.exp(-a / 3.2) : 0.05;
  const pos = mix3([9.6, 2.4, 12.4], end.pos, k), target = mix3([0.9, 1.7, -0.3], end.target, k);
  return (
    <Stage shot={{pos: [pos[0] + jitter(f, 1) * kick, pos[1] + jitter(f, 2) * kick, pos[2]], target: [target[0] + jitter(f, 3) * kick * 0.4, target[1] + jitter(f, 4) * kick * 0.4, target[2]], fov: lerp(43, end.fov!, k), roll: (end.roll ?? 0) * k + jitter(f, 5) * kick * 0.09}}
      fx={{aperture: 0.9, shock: hit ? 0.04 + a * 0.085 : 0, shockAmp: Math.max(0, 1 - a / 15), flash: a === 0 ? 0.75 : a === 1 ? 0.35 : 0, aberration: 0.12 + kick * 1.6, bloom: lerp(0.8, 0.55, smooth(BANG, 30, f))}}>
      <DeadEngine f={g} spin={hit ? 0 : -(BANG - f) * 0.55} heat={lerp(0.78, hookHeat(g), smooth(BANG, t.frames - 6, f))} smoke={smooth(BANG, 26, f)} />
      {hit && <Sparks frame={f} origin={(s) => [CYL_X[Math.floor(Math.abs(Math.sin(s * 3.3)) * 4) % 4], 0.6 + jitter(s, 2) * 0.7, 0.5]} dir={[0, 0.45, 0.9]} spread={1.1} speed={11} rate={0} life={22} burstAt={BANG} burst={150} size={0.024} />}
    </Stage>
  );
};
