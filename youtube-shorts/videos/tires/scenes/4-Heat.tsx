import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {jitter, lerp, smooth} from '../../../src/shared/math';
import {Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {LOW, NIGHT, Readout, SPEED} from './common';
import {q} from './3-Low';
import {Ground, Rim, Tire} from './Tire';

/** Op snelheid: 800 vouwen per minuut, en de band warmt van binnenuit op */
export const Heat: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), n8 = wordFrame(t, 'eight') - 3, cut = wordFrame(t, 'and') - 3, k = 0.025, heat = lerp(0.1, 0.52, smooth(n8, cut, f));
  if (f < cut) { const u = f / cut, d = f * SPEED; return <>
    <Stage key="a" shot={{pos: [lerp(8.8, 10.4, u) + jitter(f, 1) * k, lerp(1.0, 2.2, u) + jitter(f, 2) * k, lerp(-10.4, -7.0, u)], target: [0, 3.2, 0], fov: 46, roll: lerp(-0.08, 0.03, u)}} fx={{aperture: 0.9, bloom: 0.62}} lights={NIGHT}><Ground dist={d} /><group position={[0, q(LOW + jitter(f, 5) * 0.02), 0]}><Rim roll={d / 4.3} /><Tire H={LOW} roll={d / 4.3} heat={heat} /></group></Stage>
    {f >= n8 && <Readout value={800 * smooth(n8 - 1, n8 + 16, f)} unit="/ MIN" warn={0.5} pop={0.5 * Math.exp(-Math.max(0, f - n8 - 14) / 4)} />}
  </>; }
  const n = f - cut, u = n / (t.frames - cut), load = 0.5 - 0.5 * Math.cos((n / 9) * Math.PI * 2), H = q(lerp(4.32, 3.7, load)), hot = lerp(0.5, 0.86, smooth(0, 0.9, u));
  return (
    <Stage key="b" shot={{pos: [lerp(-3.0, 1.2, smooth(0, 1, u)) + jitter(f, 1) * k, lerp(1.7, 1.2, u), lerp(10.4, 9.2, u)], target: [lerp(0, 0.2, u), 0.05, 0], fov: 42, roll: lerp(-0.05, 0.04, u)}} fx={{aperture: 0.9, bloom: 0.62, flash: n === 0 ? 0.05 : 0}} lights={{...NIGHT, key: 0.95}}>
      <Ground dist={n * SPEED} streaks={0} /><group position={[0, H, 0]}><Rim roll={0} cut /><Tire H={H} roll={(n * SPEED) / 4.3} cut heat={hot} /></group>
      <Smoke t={f / 30 + 2} sources={[[-1.5, 0.7, 0.1], [1.5, 0.7, 0.1]]} amount={0.5 * u} count={24} size={0.8} rise={1.3} life={1.3} color="#9a93a8" />
    </Stage>
  );
};
