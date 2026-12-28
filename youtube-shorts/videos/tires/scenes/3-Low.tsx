import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, smooth, wobble} from '../../../src/shared/math';
import {Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {FULL, LOW, NIGHT, Readout} from './common';
import {Ground, Rim, Tire} from './Tire';

export const q = (v: number) => Math.round(v * 100) / 100;
/** Van buiten lijkt er niets mis; de doorsnede laat zien hoe de wangen dubbelvouwen */
export const Low: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), half = wordFrame(t, 'half'), cut = wordFrame(t, 'but') - 3, air = smooth(half - 4, half + 26, f), base = lerp(FULL, LOW, air), w = wobble(f / 30, 1) * 0.05;
  if (f < cut) { const u = f / cut, d = f * 0.45; return <>
    <Stage key="a" shot={{pos: [lerp(10.6, 12.2, u) + w, lerp(2.0, 3.0, u), lerp(7.6, 4.2, u)], target: [0, 3.4, 0], fov: 46, roll: 0.02 * wobble(f / 30, 3)}} fx={{aperture: 0.8}} lights={NIGHT}><Ground dist={d} streaks={0.35} /><group position={[0, q(base), 0]}><Rim roll={d / 4.3} /><Tire H={q(base)} roll={d / 4.3} /></group>
      <Smoke t={f / 30 + 1} sources={[[1.6, 1.4, 0.8]]} amount={0.5 * smooth(half - 4, half + 4, f) * (1 - smooth(half + 24, half + 40, f))} count={20} size={0.8} rise={0.7} life={0.9} color="#c9c4dd" /></Stage>
    <Readout value={lerp(32, 16, air)} unit="PSI" warn={air * 0.7} pop={air > 0 && air < 1 ? 0.3 : 0} />
  </>; }
  // Bij elke omwenteling komt de doorsnede weer onder de last te zitten
  const n = f - cut, u = n / (t.frames - cut), load = 0.5 - 0.5 * Math.cos((n / 21) * Math.PI * 2), H = q(lerp(4.4, 3.72, load));
  return <>
    <Stage key="b" shot={{pos: [lerp(3.2, -1.6, smooth(0, 1, u)) + w, lerp(1.9, 1.3, u), lerp(10.8, 9.8, u)], target: [0, 0.1, 0], fov: 42, roll: lerp(0.05, -0.03, u)}} fx={{aperture: 0.9, flash: n === 0 ? 0.05 : 0}} lights={{...NIGHT, key: 2.2, keyPos: [3, 5, 10]}}>
      <Ground dist={n * 0.5} streaks={0} /><group position={[0, H, 0]}><Rim roll={0} cut /><Tire H={H} roll={(n * 0.5) / 4.3} cut heat={0.18 * u} /></group>
    </Stage>
    <Readout value={16} unit="PSI" warn={0.7} />
  </>;
};
