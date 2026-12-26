import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import {Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {DRY, Temp, turn} from './common';
import {Cylinder} from './Cylinder';

/** De laatste vloeistof verdampt en het metaal blijft maar opwarmen */
export const Hot: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), nw = wordFrame(t, 'nowhere'), metal = wordFrame(t, 'metal') - 4, k = smooth(nw - 12, t.frames, f), close = f >= metal;
  const u = close ? (f - metal) / (t.frames - metal) : f / metal, deg = lerp(90, 300, k), heat = lerp(0.3, 0.8, k);
  return <>
    <Stage key={close ? 'b' : 'a'} shot={close ? {pos: [lerp(3.9, 2.3, u) + jitter(f, 1) * 0.01, lerp(2.3, 1.4, u), lerp(5.6, 4.7, u)], target: [0.35, lerp(0.05, 0.25, u), -0.1], fov: 42, roll: lerp(0.08, -0.03, u)} : {pos: [lerp(-3.4, -1.2, u) + wobble(f / 30, 1) * 0.05, lerp(0.2, 0.9, u), lerp(8.6, 7.8, u)], target: [0, -0.7, -0.2], fov: 42}} fx={{aperture: 1, bloom: 0.62, flash: f === metal ? 0.08 : 0}} lights={DRY}>
      <Cylinder theta={turn(f, () => 0.4) + 2} frame={f} level={0.3 * (1 - smooth(0, nw + 14, f))} flow={-f * 0.05} heat={heat} />
      <Smoke t={f / 30 + 2} sources={[[-1.4, -1.6, 0.05], [1.4, -1.6, 0.05], [-1.5, 0.6, 0.05], [1.5, 0.6, 0.05]]} amount={0.6 * (1 - smooth(metal, metal + 30, f)) + 0.15} count={36} size={0.8} rise={1.6} life={1.5} color="#aebcbb" />
    </Stage>
    <Temp deg={deg} hot={k} pop={0.35 * Math.abs(Math.sin(f * 0.3)) * smooth(0.6, 1, k)} />
  </>;
};
