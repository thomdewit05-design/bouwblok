import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Caliper, Disc, FACE} from './Brake';
import {Counter, LIGHTS} from './common';

/** Het laatste beetje blok verdwijnt en kaal staal vreet groeven in de schijf */
export const Steel: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), bare = wordFrame(t, 'bare') - 3, mm = 3 * (1 - smooth(4, bare, f)), steel = smooth(bare - 2, bare + 4, f);
  const groove = 1.4 * smooth(bare, t.frames - 8, f), heat = 0.15 + 0.5 * smooth(bare - 10, t.frames, f), angle = f * 0.36, k = 0.03 * steel;
  const far = f >= bare, u = far ? (f - bare) / (t.frames - bare) : f / bare;
  return <>
    <Stage key={far ? 'b' : 'a'} shot={far ? {pos: [lerp(6.4, 5.2, u) + jitter(f, 1) * k, lerp(2.2, 1.6, u) + jitter(f, 2) * k, lerp(6.4, 5.4, u)], target: [0.2, 0.9, 0.1], fov: 42, roll: lerp(-0.08, 0.02, u)} : {pos: [lerp(1.5, 1.1, u), lerp(3.2, 2.9, u), lerp(4.6, 3.9, u)], target: [0.42, 1.95, 0], fov: 38}} fx={{aperture: 1.2, bloom: 0.6, aberration: 0.12 + steel * 0.25, flash: f === bare ? 0.4 : 0}} lights={{...LIGHTS, key: 0.8}}>
      <Disc angle={angle} heat={heat} groove={groove} /><Caliper mm={mm} gap={0.004} heat={heat} tab={false} />
      {[1, -1].map((s) => <Sparks key={s} frame={f} seed={s * 31 + 40} origin={(q) => [s * (FACE + 0.05), 1.62 + hash(q) * 0.85, 0.06]} dir={[s * 0.35, -0.42, 1]} spread={0.32} rate={s > 0 ? 24 * steel : 14 * steel} speed={9} life={22} size={0.018} />)}
      <Smoke t={f / 30} sources={[[0.5, 2.4, 0.1], [-0.4, 2.6, 0]]} amount={0.7 * steel} count={26} size={1.3} rise={1.4} />
    </Stage>
    <Counter mm={mm} hot={steel * Math.exp(-(f - bare) / 5)} />
  </>;
};
