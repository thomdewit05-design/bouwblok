import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {DRY, turn} from './common';
import {Cylinder} from './Cylinder';

/** De kop buigt tussen zijn bouten omhoog; het brandende gas slaat door de spleet naar buiten */
export const Warp: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), w = wordFrame(t, 'warps'), b = wordFrame(t, 'blows') - 2, hit = f >= b, a = f - b, warp = smooth(w - 6, w + 24, f) * 0.7 + (hit ? 0.3 : 0), kick = hit ? 0.03 + 0.3 * Math.exp(-a / 4) : 0.006 + 0.012 * smooth(w - 6, w, f);
  const u = f / t.frames, v = smooth(b - 12, b, f);
  return (
    <Stage shot={{pos: [lerp(lerp(-2.6, -0.8, u), 2.6, v) + jitter(f, 1) * kick, lerp(1.5, 0.95, v) + jitter(f, 2) * kick, lerp(6.4, 5.7, v) + 0.5 * smooth(b, t.frames, f)], target: [lerp(0, 0.45, v) + jitter(f, 3) * kick * 0.4, lerp(0.75, 0.35, v) + jitter(f, 4) * kick * 0.4, 0], fov: 42, roll: lerp(-0.05, 0.05, v) + jitter(f, 5) * kick * 0.08}}
      fx={{aperture: 1, bloom: 0.65, flash: a === 0 ? 0.3 : a === 1 ? 0.1 : 0, shock: hit ? 0.04 + a * 0.08 : 0, shockAmp: Math.max(0, 1 - a / 15), aberration: 0.12 + kick * 1.6}} lights={DRY}>
      <Cylinder theta={turn(f, () => 0.4) + 3} frame={f} level={0} heat={lerp(0.7, 0.76, u)} warp={warp} />
      {hit && [1, -1].map((s) => <React.Fragment key={s}>
        <Sparks frame={f} seed={s * 17 + 30} origin={(q) => [s * (1.05 + hash(q) * 0.35), 0.1 + hash(q + 1) * 0.14, 0.05]} dir={[s * 0.75, 0.1, 0.85]} spread={0.26} rate={s > 0 ? 22 : 12} speed={9} life={15} size={0.02} gravity={3} burstAt={b} burst={110} />
        <pointLight position={[s * 1.4, 0.15, 0.5]} intensity={12 * (0.6 + 0.4 * hash(f + s))} decay={1.9} color="#ff8a2a" />
      </React.Fragment>)}
      {hit && <Smoke t={a / 30 + 0.25} sources={[[1.5, 0.2, 0.7], [-1.5, 0.2, 0.7], [1.9, 0.3, 0.9]]} amount={0.85 * smooth(0, 8, a)} count={40} size={1.3} rise={1.5} life={1.4} color="#8f8f92" />}
    </Stage>
  );
};
