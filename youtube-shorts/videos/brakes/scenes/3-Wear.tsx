import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Caliper, Disc, FACE} from './Brake';
import {Counter, COOL} from './common';

/** Remstop na remstop slijt het blok van 12 naar 3 mm; dan raakt het lipje de schijf */
export const Wear: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), stop = wordFrame(t, 'stop'), three = wordFrame(t, 'three'), tab = wordFrame(t, 'metal') - 3, sq = wordFrame(t, 'squeal');
  const N = 9, p = clamp((f - stop) / (three - 2 - stop)) * N, k = Math.floor(p), fr = p - k, mm = 12 - Math.min(N, k + smooth(0.2, 0.75, fr)), braking = p > 0 && p < N ? Math.sin(Math.PI * fr) : 0;
  const gap = f >= three ? 0.004 : 0.09 * (1 - smooth(0, 0.35, braking)), angle = f * 0.3;
  if (f < tab) return <>
    <Stage key="a" shot={{pos: [lerp(2.9, 1.9, f / tab) + wobble(f / 30, 1) * 0.04, lerp(3.7, 3.1, f / tab), lerp(5.6, 4.5, f / tab)], target: [0.5, 1.95, 0], fov: 40}} fx={{aperture: 1.2}} lights={COOL}>
      <Disc angle={angle} heat={0.03 + 0.13 * braking} /><Caliper mm={mm} gap={gap} heat={0.15 * braking} />
      <Smoke t={f / 30} sources={[[FACE + 0.05, 1.5, 0.15], [-FACE - 0.05, 1.5, 0.15]]} amount={0.75 * smooth(stop, stop + 12, f)} count={30} size={0.7} rise={-0.9} life={1.1} color="#4a4038" />
    </Stage>
    <Counter mm={mm} hot={braking * 0.4} />
  </>;
  const u = (f - tab) / (t.frames - tab), loud = smooth(sq - 6, sq + 2, f), vib = jitter(f, 3) * (0.008 + 0.014 * loud);
  return <>
    <Stage key="b" shot={{pos: [lerp(2.1, 1.45, u) + jitter(f, 1) * 0.012 * loud, lerp(0.75, 0.95, u) + jitter(f, 2) * 0.012 * loud, lerp(3.5, 2.5, u)], target: [0.45, 1.12, 0], fov: 38, roll: lerp(0.09, -0.03, u)}} fx={{aperture: 1.5, aberration: 0.12 + loud * 0.5}} lights={COOL}>
      <Disc angle={angle} heat={0.06} groove={0.15 * loud} /><Caliper mm={3} gap={0.004} heat={0.1} tabShake={vib} />
      <Sparks frame={f} origin={(s) => [FACE + 0.03, 1.46 + hash(s) * 0.12, 0.12]} dir={[0.45, -0.75, 0.6]} spread={0.4} rate={lerp(3, 9, loud)} speed={3.6} life={12} size={0.009} />
    </Stage>
    <Counter mm={3} hot={0.5 * loud * Math.abs(Math.sin(f * 0.6))} />
  </>;
};
