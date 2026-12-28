import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, lerp, smooth, wobble} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Big, NEON} from './common';
import {Blocky, Lava, Platform, World} from './Blocky';

/** Net mis, en dan drijven: lava is ongeveer drie keer zo zwaar, dus maar een derde zakt weg */
export const LavaScene: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'lava') - 4;
  if (f < cut) {
    const p = f / cut, y = 1 + 11 * p - 21.5 * p * p, x = lerp(-3.4, 1.1, p), w = Math.sin(f * 0.8), in0 = 0.93; // raakt de lava vlak voor de snede
    return <Stage key="a" shot={{pos: [lerp(-3, 1, p), lerp(4.5, 1.5, p), 17], target: [lerp(-1, 1, p), lerp(1.5, -3.2, smooth(0.2, 1, p)), 0], fov: 44, roll: 0.05}} fx={{aperture: 0.8, bloom: 0.65, flash: f === 0 ? 0.04 : 0}} lights={NEON}>
      <World t={f / 30 + 16} /><Platform p={[-6.6, 0, 0]} w={5} d={5} color="#7b3ff2" /><Platform p={[5.6, 0, 0]} w={5} d={5} color="#19c37d" />
      <group position={[x, y, 0]} rotation={[0, 0.9, -0.5 * p]}><Blocky face={p > 0.35 ? 'shock' : 'smile'} pose={{arms: [-2.6 + w * 0.5, -2.6 - w * 0.5], out: 0.3, legs: [0.6 * w, -0.6 * w]}} /></group>
      {p > in0 && <pointLight position={[x, -7, 1]} intensity={80} decay={1.6} color="#ff7a1c" />}
    </Stage>;
  }
  const n = f - cut, u = n / (t.frames - cut), melt = smooth(wordFrame(t, 'top') - 4, t.frames, f), three = wordFrame(t, 'three') - 3, splash = Math.exp(-n / 12), w = Math.sin(f * 0.35);
  const bob = 0.18 * Math.sin(f * 0.13) - 0.9 * Math.exp(-n / 7) * Math.cos(n * 0.3) - 0.5 * melt;
  return <>
    <Stage key="b" shot={{pos: [lerp(5.4, 1.5, smooth(0, 1, u)) + wobble(f / 30, 1) * 0.08, lerp(5.2, 7.2, u), lerp(10.5, 9.6, u)], target: [0.1, 0.2, lerp(0.4, 0.9, u)], fov: 42, roll: lerp(0.06, -0.03, u)}} fx={{aperture: 0.8, bloom: 0.5, flash: n === 0 ? 0.04 : 0}} lights={{...NEON, key: 1.5, env: 0.8}}>
      <Lava t={f / 30 + 16} y={0} scale={1.15} hole={[0, 0.4, 1]} /><directionalLight position={[1, -5, 4]} intensity={1.0 + melt * 1.2} color="#ff5a1c" />
      <group position={[0, 0.18 + bob, 2.6]} rotation={[-Math.PI / 2 + 0.05 * w, 0.06 * Math.sin(f * 0.17), 0.25]} scale={[1 + 0.16 * melt, 1 + 0.08 * melt, 1 - 0.45 * melt]}>
        <Blocky heat={0.08 * smooth(0, 30, n) + 0.36 * melt} face={melt > 0.45 ? 'flat' : 'shock'} pose={{arms: [-1.2 - 1.1 * w * (1 - melt), -1.2 + 1.1 * w * (1 - melt)], out: 0.5, legs: [-0.28 * Math.max(0, w), -0.28 * Math.max(0, -w)], head: [0.45, 0.15 * w, 0]}} /></group>
      <Sparks frame={f} origin={(s) => { const a = hash(s) * 6.28; return [Math.cos(a) * 1.9, 0.1, 0.3 + Math.sin(a) * 2.9]; }} dir={[0, 1, 0]} spread={0.5} rate={3 + 18 * splash} speed={6 + 6 * splash} life={26} size={0.035} gravity={8} />
      <Smoke t={f / 30} sources={[[-1.2, 0.4, 0], [1.2, 0.4, 0], [0, 0.4, 2.4]]} amount={0.35 + 0.35 * melt} count={36} size={1.7} rise={2} life={1.6} color="#8f7f8c" />
    </Stage>
    {f >= three && <Big text="3×" unit="HEAVIER" color="#ff8a1f" pop={Math.exp(-(f - three) / 5)} />}
  </>;
};
