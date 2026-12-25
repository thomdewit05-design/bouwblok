import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Bearing, SHAFT} from './Bearing';
import {CYL_X, CYCLE, Engine, kin} from './Engine';

/** Droge onderdelen: as in lager, zuiger in cilinder, en terug naar het lager dat het begeeft */
export const Grind: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), heats = wordFrame(t, 'it') - 2, then = wordFrame(t, 'and') - 3;
  const heat = 0.12 + 0.42 * smooth(0, heats + 20, f) + 0.24 * smooth(heats, t.frames, f);
  if (f >= heats && f < then) {
    const u = (f - heats) / (then - heats), theta = 3.4 + (f - heats) * 0.3, x = CYL_X[3], y = kin(theta + CYCLE[3]).pistonY, k = jitter(f, 1) * 0.025;
    return (
      <Stage key="p" shot={{pos: [x + lerp(3.4, 2.5, u) + k, 3.5 + wobble(f / 30, 1) * 0.05 + jitter(f, 2) * 0.025, lerp(5.2, 4.3, u)], target: [x - 0.25, 2.55, -0.1], fov: 42, roll: lerp(0.05, -0.04, u)}} fx={{aperture: 1.4, bloom: 0.7}}>
        <Engine theta={theta} heat={heat * 0.95} oil={{age: 1, flow: 0}} oilAmount={0} />
        {[-1, 1].map((s) => <Sparks key={s} frame={f} seed={s * 9 + 20} origin={(q) => [x + s * (0.8 - hash(q) * 0.05), y - 0.45 + hash(q + 1) * 0.9, 0.05]} dir={[s * -0.15, Math.sign(Math.sin(theta + CYCLE[3])) * 0.8, 0.9]} spread={0.5} rate={8} speed={5} size={0.013} />)}
      </Stage>
    );
  }
  const late = f >= then, u = late ? (f - then) / (t.frames - then) : f / heats, rough = late ? 0.05 : 0.018;
  let theta = 0; for (let n = 0; n < f; n++) theta -= 0.2 + 0.12 * hash(n * 2.3);
  const jx = jitter(f, 7) * rough, jy = jitter(f, 8) * rough;
  return (
    <Stage key={late ? 'c' : 'a'} shot={{pos: late ? [lerp(-1.7, -0.9, u) + jx, -0.15 + jy, lerp(4.7, 3.3, u)] : [lerp(-3.2, -2, u) + jx, lerp(0.9, 0.3, u) + jy, lerp(6.4, 5.4, u)], target: late ? [0.05, lerp(-0.35, -0.6, u), 0] : [0, -0.2, 0], fov: 42, roll: late ? 0.1 + jx * 0.8 : -0.06}} fx={{aperture: 1.2, bloom: late ? 0.6 : 0.55, aberration: late ? 0.5 : 0.15}} lights={{key: late ? 0.3 : 0.8, env: late ? 0.6 : 0.9}}>
      <Bearing theta={theta} heat={heat} film={null} sag={0.135} shake={[jx * 0.6, Math.abs(jy) * 0.4]} />
      <Sparks frame={f} origin={(q) => { const a = -Math.PI / 2 + (hash(q) - 0.5) * 0.5; return [Math.cos(a) * (SHAFT + 0.04), Math.sin(a) * (SHAFT + 0.04) - 0.1, 0.1]; }} dir={[-1, 0.12, 0.75]} spread={0.38} rate={late ? 24 : 15} speed={9} life={20} size={0.016} />
      <Sparks frame={f} seed={77} origin={(q) => [0.1 + hash(q) * 0.4, -SHAFT - 0.1, 0.12]} dir={[-0.5, 0.7, 0.6]} spread={0.6} rate={late ? 12 : 4} speed={5} life={18} size={0.012} />
      <Smoke t={f / 30 + 3} sources={[[0, -0.6, 0.25], [-0.8, 0.3, 0.2]]} amount={0.55 * smooth(10, 60, f)} count={26} size={1.1} rise={1.5} />
    </Stage>
  );
};
