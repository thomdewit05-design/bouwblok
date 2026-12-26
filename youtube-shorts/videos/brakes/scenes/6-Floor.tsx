import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, mix3, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {LIGHTS, pedalShot} from './common';
import {PedalBox} from './Pedal';

/** Het pedaal zakt sponzig weg, komt terug en staat aan het eind precies zoals op frame 0 */
export const Floor: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), g = f - t.frames, sinks = wordFrame(t, 'sinks'), and = wordFrame(t, 'and');
  const down = smooth(sinks - 8, wordFrame(t, 'floor') + 8, f), up = smooth(and - 4, and + 16, f), press = down * (1 - up), k = smooth(and - 8, t.frames - 3, f), end = pedalShot(g);
  return (
    <Stage shot={{pos: mix3([lerp(-1.6, -2.6, f / t.frames), 3.0, 10.4], end.pos, k), target: mix3([0.75, 2.35, 0], end.target, k), fov: lerp(41, end.fov!, k), roll: (end.roll ?? 0) * k - 0.05 * (1 - k)}} fx={{aperture: 0.8, exposure: 1.15, aberration: 0.12}} lights={{...LIGHTS, key: 1.5, env: 1.3}}>
      <PedalBox press={press} gas={1} />
    </Stage>
  );
};
