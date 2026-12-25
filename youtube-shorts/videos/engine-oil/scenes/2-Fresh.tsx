import React from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {hash, lerp, mix3, smooth, wobble, type V3} from '../../../src/shared/math';
import {Droplets} from '../../../src/shared/Particles';
import {Stream, useOil} from '../../../src/shared/Oil';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Bearing, SHAFT} from './Bearing';
import {CYCLE, CYL_X, Engine, kin, R} from './Engine';
import {DeadEngine} from './1-Hook';
import {hookShot} from './hookState';

const REWIND = 16;
/** Olie rond de krukas: straaltjes naar de zuigers, lekolie uit de lagers en druppels */
const EngineOiled: React.FC<{f: number; theta: number}> = ({f, theta}) => {
  const flow = f * 0.16, look = {age: 0, flow, amp: 0.05, bump: 0.05, scale: 1.2, glow: 1.3};
  const drop = useOil({age: 0, flow: 0, along: 'pos', amp: 0, bump: 0, glow: 1.6});
  return (
    <Engine theta={theta} oil={{age: 0, flow: flow * 0.5, glow: 1.4}} oilAmount={0.9}>
      {CYL_X.map((x, i) => {
        const k = kin(theta + CYCLE[i]), y = k.pistonY - 0.42;
        return <React.Fragment key={x}>
          <Stream points={[[x + 0.45, 1.05, -1.1], [x + 0.4, lerp(1.05, y, 0.55), -0.45], [x + 0.32, y, 0.15]]} radius={0.055} look={look} seg={30} />
          <Stream points={[[x + 0.2, k.cy - 0.3, k.cz + 0.25], [x + 0.2, lerp(k.cy, -1.7, 0.5), k.cz * 0.8 + 0.3], [x + 0.2, -1.75, k.cz * 0.6 + 0.2]]} radius={0.06} look={{...look, flow: f * 0.3}} taper={(u) => 1.3 - u * 0.6} seg={30} />
        </React.Fragment>;
      })}
      {[-2.3, 0, 2.3, 4.6].map((x, i) => <Stream key={x} points={[[x + 0.22, -0.3, 0.26], [x + 0.22, -1, 0.34 + 0.05 * Math.sin(f * 0.3 + i)], [x + 0.22, -1.8, 0.3]]} radius={0.07} look={{...look, flow: f * 0.26 + i}} taper={(u) => 1.5 - u * 0.8} seg={40} />)}
      <Droplets frame={f} material={drop} rate={8} speed={4.2} size={0.06}
        origin={(s) => { const i = Math.floor(hash(s) * 4), k = kin(theta + CYCLE[i]); return [CYL_X[i] + (hash(s + 1) - 0.5) * 0.7, k.cy, k.cz + 0.2]; }}
        dir={(s) => { const a = hash(s) * 6.28; return [(hash(s + 2) - 0.5) * 0.6, Math.sin(a) * 0.9 + 0.3, Math.abs(Math.cos(a)) * 0.7]; }} />
    </Engine>
  );
};
export const Fresh: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'thin') - 2, touch = wordFrame(t, 'barely');
  const drop = useOil({age: 0, flow: 0, along: 'pos', amp: 0, bump: 0, glow: 1.6});
  if (f < REWIND) {
    const back = lerp(118, 0, smooth(0, REWIND, f)); // scène 1 achteruit
    return <>
      <Stage shot={hookShot(back)} fx={{rewind: 1, exposure: 1.1, saturation: 0.75}}><DeadEngine f={back} /></Stage>
      <AbsoluteFill><svg width={1080} height={1920}><g transform="translate(430 900)" fill="#fff" opacity={f % 6 < 4 ? 0.92 : 0.35}><path d="M0 60 L90 0 L90 120 Z M100 60 L190 0 L190 120 Z" /></g></svg></AbsoluteFill>
    </>;
  }
  const theta = 0.9 + f * 0.21;
  if (f < cut) {
    const u = (f - REWIND) / (cut - REWIND);
    const pos = mix3([8.6, 1.5, 7.6], [6.9, 0.7, 7.2], u) as V3;
    return <Stage key="a" shot={{pos: [pos[0], pos[1] + wobble(f / 30, 1) * 0.05, pos[2]], target: mix3([1.7, 0.75, 0], [1.9, 0.5, 0], u), fov: 37}} fx={{aperture: 1.5, flash: 0.6 * (1 - smooth(REWIND, REWIND + 5, f)), exposure: 1.1}} lights={{key: 1.2}}><EngineOiled f={f} theta={theta} /></Stage>;
  }
  const u = smooth(cut, t.frames, f), z = smooth(touch - 14, touch + 12, f), flow = f * 0.02;
  return (
    <Stage key="b" shot={{pos: [lerp(2.6, 1.55, z) - u * 0.4 + wobble(f / 30, 3) * 0.04, lerp(1.7, 1.35, z) + wobble(f / 30, 4) * 0.04, lerp(6.6, 2.7, z)], target: [lerp(0.1, 0.62, z), lerp(-0.1, 0.62, z), 0], fov: 42, roll: lerp(-0.05, 0.12, u)}} fx={{aperture: 1.3, exposure: 1.05}}>
      <Bearing theta={-f * 0.16} film={{age: 0, flow}} />
      {[-0.55, 0.12, 0.7].map((x, i) => { const y = -Math.sqrt((SHAFT + 0.07) ** 2 - x * x); return <Stream key={x} points={[[x, y + 0.03, 0.06], [x, y - 0.12, 0.2], [x * 1.02, y - 0.9, 0.24], [x * 1.02, -4.6, 0.26]]} radius={0.075 - i * 0.012} look={{age: 0, flow: f * 0.12 + i * 3, amp: 0.05, bump: 0.05, scale: 1.4, glow: 1.4}} taper={(q) => 1.35 - q * 0.6} />; })}
      <Droplets frame={f} material={drop} rate={1} speed={2.4} size={0.045} origin={(s) => { const a = hash(s) * 6.28; return [Math.cos(a) * 1.17, Math.sin(a) * 1.17, 0.12]; }} dir={(s) => [hash(s) - 0.5, hash(s + 1) - 0.2, 0.9]} />
    </Stage>
  );
};
export {R};
