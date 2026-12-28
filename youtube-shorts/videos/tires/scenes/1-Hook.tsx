import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {FLAT, LOW, NIGHT, slow, SPEED, wheelShot} from './common';
import {Chunks, Ground, Rim, Tire} from './Tire';

/** De band klapt op frame 0; daarna schuurt de velg op de platte resten over de weg */
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), s = slow(f), cut = wordFrame(t, 'and') - 3, dist = s * SPEED, two = f >= cut, u = two ? (f - cut) / (t.frames - cut) : 0;
  const H = Math.round((lerp(LOW, FLAT, smooth(0, 9, s)) + 0.05 * Math.sin(s * 1.7) * smooth(5, 12, s)) * 50) / 50, k = 0.05;
  return (
    <Stage key={two ? 'b' : 'a'} shot={two ? {pos: [lerp(6.6, 5.0, u) + jitter(f, 1) * k, lerp(1.1, 1.5, u) + jitter(f, 2) * k, lerp(-9.6, -11.6, u)], target: [0.2, lerp(1.9, 2.5, u) + jitter(f, 3) * k, 0], fov: 46, roll: lerp(0.09, -0.03, u)} : wheelShot(f)}
      fx={{aperture: 0.8, bloom: 0.62, aberration: 0.12 + 0.8 * Math.exp(-f / 6), shock: f > 0 && f < 16 ? f * 0.08 : 0, shockAmp: 0.22 * Math.max(0, 1 - f / 16)}} lights={NIGHT}>
      <Ground dist={dist} streaks={smooth(4, 30, f)} bumpZ={1.4 - dist > -45 ? 1.4 - dist : undefined} />
      <group position={[jitter(f, 6) * 0.03, H + 0.35 * Math.max(0, Math.sin(Math.min(s, 14) / 14 * Math.PI)), 0]}>
        <Rim roll={dist / 4.3} /><Tire H={H} roll={dist / 4.3} bare ripple={0.22 * smooth(1, 6, s)} heat={0.5 * Math.exp(-s / 14)} />
        {s < 48 && <Chunks t={0.03 + s / 30} H={H} />}
      </group>
      {f < 6 && <pointLight position={[1, 6, 4]} intensity={45 * (1 - f / 6)} decay={1.8} color="#ffb070" />}
      <Smoke t={s / 30 + 0.35} sources={[[0.8, 6.8, 1], [0, 7.4, -1.6], [1, 1.2, -2.4], [0.4, 0.8, -3.4], [1, 5, 2.4]]} amount={0.95 * smooth(-1, 4, s) * (1 - 0.45 * smooth(20, 50, s))} count={70} size={2.6} rise={1.3} life={1.8} color="#a9a4b8" />
      {two && <Sparks frame={f} origin={(q) => [(hash(q) - 0.5) * 2.2, 0.12, -0.3]} dir={[0.25, 0.42, -1]} spread={0.4} rate={22} speed={14} life={20} size={0.03} />}
    </Stage>
  );
};
