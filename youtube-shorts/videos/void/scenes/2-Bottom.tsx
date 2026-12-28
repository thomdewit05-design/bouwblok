import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, smooth, wobble} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky, Platform} from '../../real-physics/scenes/Blocky';
import {Big, COLD, DeletePlane, LOOK, Sky} from './common';

/** Over de rand kijken: ver beneden licht de grens op */
export const Bottom: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), b = wordFrame(t, 'bottom') - 4, five = wordFrame(t, 'five') - 2, u = f / t.frames, on = smooth(b, b + 10, f), look = smooth(4, 16, f);
  return <>
    <Stage shot={{pos: [lerp(6.0, 1.2, smooth(0, 0.6, u)) + wobble(f / 30, 1) * 0.12, lerp(5.0, 15.5, smooth(0, five + 10, f)), lerp(11, 5.5, smooth(0, five + 10, f))], target: [0, lerp(1.6, 0, smooth(0, five, f)), lerp(0.5, 1.9, smooth(0, five + 10, f))], fov: 46, roll: lerp(-0.05, 0.05, u)}} fx={{aperture: 0.55, bloom: 0.62, flash: f === 0 ? 0.04 : 0}} lights={{...COLD, keyPos: [6, 19, 11]}}>
      <Sky dist={0} near={false} /><DeletePlane y={-42} t={f / 30} power={0.12 + 1.5 * on} cell={3.2} />
      {[0, 1, 2, 3, 4].map((i) => <Platform key={i} p={[(i % 2 ? -1 : 1) * (5 + i), -9 - i * 7, 6 - i * 1.4]} w={3} d={3} color={['#7d5cff', '#18e0c8', '#ffb01f'][i % 3]} />)}
      <Platform p={[0, 0, -2.6]} w={7} d={7} color="#ffb01f" />
      <group position={[0, 0, 0]} rotation={[0.05 * look, 0, 0]}><Blocky look={LOOK} face={f > b + 6 ? 'shock' : 'flat'} pose={{head: [0.55 * look, 0.12 * Math.sin(f * 0.12), 0], lean: 0.32 * look, arms: [0.5 * look + 0.25 * Math.sin(f * 0.5) * on, 0.5 * look - 0.25 * Math.sin(f * 0.5) * on], out: 0.35 * look}} /></group>
    </Stage>
    {f >= five && <Big text={`${Math.round(500 * smooth(five - 1, five + 18, f))}`} unit="STUDS DOWN" color="#ff8a1f" size={160} pop={0.6 * Math.exp(-Math.max(0, f - five - 16) / 4)} />}
  </>;
};
