import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Smoke} from '../../../src/shared/Particles';
import {Stage} from '../../../src/shared/Stage';
import {clamp, jitter, lerp, smooth, wobble} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Big, NEON} from './common';
import {Bits, Blocky, Platform, World} from './Blocky';

const H = 9, RATE = 0.5; // valhoogte in studs, halve snelheid
/** Zelfde hoogte, zelfde moment: links aardse zwaartekracht (35 studs/s²), rechts die van het spel (196,2) */
export const Gravity: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), go = wordFrame(t, 'five') - 2, s = Math.max(0, (f - go) / 30) * RATE, u = f / t.frames;
  const fall = (g: number) => Math.max(0, H - 0.5 * g * s * s), tg = Math.sqrt((2 * H) / 196.2), te = Math.sqrt((2 * H) / 35), hit = (s - tg) / RATE, soft = (s - te) / RATE, k = hit > 0 ? 0.2 * Math.exp(-hit * 6) : 0;
  const body = (x: number, y: number, since: number, hard: boolean) => <group position={[x, y, 0]}><Blocky near={0.55} squash={since > 0 ? (hard ? 1.4 : 0.5) * Math.exp(-since * 7) : 0} face={s > 0 ? (hard || y > 0 ? 'shock' : 'smile') : 'flat'} broken={hard && since > 0.05 ? (since - 0.05) * 0.8 : undefined}
    pose={{arms: y > 0 && s > 0 ? [-2.7 + 0.3 * Math.sin(f * 0.9), -2.7 - 0.3 * Math.sin(f * 0.9)] : [-0.2 * smooth(0, 0.3, since), 0], out: s > 0 && y > 0 ? 0.3 : 0.05, legs: y > 0 && s > 0 ? [0.25 * Math.sin(f * 0.6), -0.25 * Math.sin(f * 0.6)] : [0, 0]}} /></group>;
  return <>
    <Stage shot={{pos: [lerp(-2.5, 2.5, u) + jitter(f, 1) * k, lerp(13.5, 6.2, smooth(0, go + 14, f)) + jitter(f, 2) * k, lerp(28, 33, smooth(0, go, f))], target: [wobble(f / 30, 2) * 0.1, lerp(9.6, 6.9, smooth(4, go + 6, f)), 0], fov: 40}} fx={{aperture: 0.7, bloom: 0.6, flash: f === 0 ? 0.04 : 0}} lights={{...NEON, key: 2.3, keyPos: [6, 20, 17]}}>
      <World t={f / 30 + 8} /><Platform p={[-2.75, 0, 0]} w={5} d={5} color="#19c37d" /><Platform p={[2.75, 0, 0]} w={5} d={5} color="#ff3d81" dent={hit > 0 ? 0.6 * Math.exp(-hit * 6) : 0} />
      {[-2.75, 2.75].map((x) => <Platform key={x} p={[x, H, 0]} w={4.4} d={4.4} color="#ffc21a" s={1 - smooth(go - 2, go + 1, f)} />)}
      {body(-2.75, fall(35), soft, false)}{body(2.75, fall(196.2), hit, true)}
      {hit > 0 && <group position={[2.75, 0, 0]}><Bits t={hit} seed={9} n={24} power={0.8} /></group>}
      <Smoke t={hit + 1} sources={[[1.6, 0.1, 1], [3.9, 0.1, 1], [2.75, 0.1, 1.8]]} amount={hit > 0 ? 0.9 * clamp(hit * 10) * (1 - smooth(0.4, 1.3, hit)) : 0} count={30} size={1.5} rise={0.8} life={1.1} color="#b9b2cc" />
    </Stage>
    <Big text="EARTH" size={118} color="#5ff0ae" left={60} width={420} /><Big text="GAME" size={118} color="#ff6fa3" left={480} width={420} pop={hit > 0 ? Math.exp(-hit * 6) : 0} />
  </>;
};
