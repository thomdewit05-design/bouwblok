import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {jitter, lerp, mix3, smooth, wobble, type V3} from '../../../src/shared/math';
import {Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {DRY, WET} from './common';
import {GaugeRig} from './GaugeRig';

/** De meter staat keurig in het midden, terwijl de sensor eronder boven water hangt */
export const Gauge: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), its = wordFrame(t, 'its'), hang = wordFrame(t, 'hanging'), k = smooth(its - 14, its + 10, f), z = smooth(hang - 10, t.frames, f), u = f / t.frames;
  const pos = mix3(mix3([lerp(2.4, 1.2, smooth(0, 0.5, u)), 3.1, 7.4], [-1.0, 0.5, 14.2], k), [1.5, -0.6, 12.4] as V3, z), target = mix3(mix3([0, 2.0, 0], [0, 0.0, 0], k), [0, -0.15, -0.1], z);
  return (
    <Stage shot={{pos: [pos[0] + wobble(f / 30, 1) * 0.06, pos[1] + wobble(f / 30, 2) * 0.05, pos[2]], target, fov: 42, roll: 0.02 * wobble(f / 30, 3)}} fx={{aperture: 0.8, bloom: 0.6}} lights={f < its ? WET : DRY}>
      <GaugeRig needle={0.5 + 0.004 * jitter(Math.floor(f / 2), 2)} level={lerp(0.95, 0.14, smooth(its - 22, hang + 4, f))} flow={f * 0.05} heat={lerp(0.1, 0.55, smooth(its, t.frames, f))} frame={f} />
      <Smoke t={f / 30 + 2} sources={[[-1.4, -2.7, 0], [1.3, -2.7, 0], [0.4, -2.8, 0]]} amount={0.45 * smooth(its, hang, f)} count={26} size={0.7} rise={0.9} life={1.3} color="#aebcbb" />
    </Stage>
  );
};
