import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Smoke} from '../../../src/shared/Particles';
import {Stage} from '../../../src/shared/Stage';
import {clamp, jitter, lerp, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {after, landShot, NEON} from './common';
import {Bits, Blocky, Platform, World} from './Blocky';

/** Frame 0 is de landing: de benen schieten los en het bovenlijf ploft neer */
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), s = after(f), cut = wordFrame(t, 'and') - 3, two = f >= cut, u = two ? (f - cut) / (t.frames - cut) : 0, j = wordFrame(t, 'jump');
  const flail = Math.sin(f * 0.55), look = smooth(cut + 6, cut + 14, f) - smooth(cut + 24, cut + 32, f), dent = 0.5 * Math.exp(-s * 5) * Math.sin(Math.min(1, s * 9) * Math.PI * 0.5);
  return (
    <Stage key={two ? 'b' : 'a'} shot={two ? {pos: [lerp(-4.2, -2.2, u), lerp(2.2, 3.2, u), lerp(14.5, 13.2, u)], target: [0.1, lerp(1.7, 1.9, u), 0.8], fov: 44, roll: lerp(-0.07, 0.02, u)} : landShot(f)}
      fx={{aperture: 0.8, bloom: 0.6, aberration: 0.12 + 0.6 * Math.exp(-f / 6), shock: f > 0 && f < 16 ? f * 0.075 : 0, shockAmp: 0.22 * Math.max(0, 1 - f / 16)}} lights={NEON}>
      <World t={f / 30} /><Platform p={[0, 0, 0]} dent={dent} />
      <group position={[0, -dent, 0]}>
        <Blocky broken={s} face="shock" twitch={clamp((f - j) / 12)} pose={two ? {arms: [-0.5 + flail * 0.25, -0.5 - flail * 0.25], out: 0.35, head: [0.32 * look, -0.55 + 0.5 * smooth(cut + 24, cut + 32, f), 0]} : {arms: [-2.6 + 1.6 * smooth(0, 20, f) + flail * 0.3, -2.6 + 1.6 * smooth(0, 20, f) - flail * 0.3], out: 0.35, head: [0.15, 0.2 * jitter(Math.floor(f / 3), 2) * Math.exp(-f / 20), 0]}} />
        <Bits t={s + 0.02} />
      </group>
      {f < 8 && <pointLight position={[0, 0.8, 1.5]} intensity={14 * (1 - f / 8)} decay={1.6} color="#ffd9a0" />}
      <Smoke t={s + 0.5} sources={[[-1.8, 0.1, 0.6], [1.8, 0.1, 0.6], [0, 0.1, 1.6], [-0.8, 0.1, -1.4]]} amount={0.9 * smooth(-1, 3, f) * (1 - smooth(14, 45, f))} count={44} size={1.7} rise={0.8} life={1.2} color="#b9b2cc" />
    </Stage>
  );
};
