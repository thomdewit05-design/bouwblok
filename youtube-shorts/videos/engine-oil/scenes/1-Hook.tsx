import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {jitter, smooth} from '../../../src/shared/math';
import type {SceneProps} from '..';
import {CYL_X, Engine} from './Engine';
import {hookHeat, hookShake, hookShot, hookTheta} from './hookState';

/** De motor vanaf vlak vóór het vastlopen; ook gebruikt door de laatste scène, zodat de lus klopt */
export const DeadEngine: React.FC<{f: number; heat?: number; smoke?: number; spin?: number}> = ({f, heat, smoke = 1, spin = 0}) => {
  const s = hookShake(f);
  return (
    <group position={[jitter(f, 11) * s * 0.7, jitter(f, 12) * s * 0.5, 0]} rotation={[0, 0, jitter(f, 13) * s * 0.08]}>
      <Engine theta={hookTheta(f) + spin} heat={heat ?? hookHeat(f)} oil={{age: 1, flow: 0, dull: true}} oilAmount={0.35} />
      <Smoke t={f / 30} sources={[...CYL_X.map((x) => [x, 3.9, 0.3] as [number, number, number]), [2.3, 0.6, 0.4], [-1.2, 6.6, -0.6]]} amount={smoke * (1.25 + 0.7 * smooth(18, 50, f))} count={80} size={2.3} />
    </group>
  );
};
export const Hook: React.FC<SceneProps> = () => {
  const f = useCurrentFrame();
  return (
    <Stage shot={hookShot(f)} fx={{aperture: 0.9, flash: f >= 26 && f < 28 ? 0.25 : 0, aberration: 0.12 + hookShake(f) * 4}}>
      <DeadEngine f={f} />
      {f < 34 && <Sparks frame={f} origin={(s) => [CYL_X[Math.floor(s * 7) % 4], 2.2 + jitter(s, 1) * 0.6, 0.4]} dir={[0.2, 0.5, 1]} spread={0.9} rate={f < 28 ? 7 : 0} size={0.022} />}
    </Stage>
  );
};
