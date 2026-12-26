import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, smooth, wobble} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Temp, WET} from './common';
import {Cylinder} from './Cylinder';
import {RadiatorBay} from './Radiator';

/** Zo hoort het: de brand zit in de cilinder, de koelvloeistof stroomt eromheen en naar de radiateur */
export const Normal: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), two = wordFrame(t, 'two') - 2, cut = wordFrame(t, 'that') - 2, w = wobble(f / 30, 1) * 0.05;
  if (f < cut) { const u = f / cut; return <>
    <Stage key="c" shot={{pos: [lerp(-1.6, 1.5, smooth(0, 1, u)) + w, lerp(1.1, 0.6, u), lerp(6.4, 7.3, u)], target: [0, lerp(-0.1, -0.35, u), -0.2], fov: 42, roll: 0.02 * wobble(f / 30, 3)}} fx={{aperture: 1, flash: 0.08 * (1 - smooth(0, 4, f)), bloom: 0.6}} lights={WET}>
      <Cylinder theta={(f - two + 5) * 0.068} frame={f} level={1} flow={f * 0.07} heat={0.05} />
    </Stage>
    {f >= two && f < wordFrame(t, 'coolant') + 4 && <Temp deg={2000 * smooth(two - 1, two + 10, f)} hot={1} pop={Math.exp(-(f - two) / 4)} />}
  </>; }
  const u = (f - cut) / (t.frames - cut);
  return (
    <Stage key="r" shot={{pos: [lerp(-4.2, 2.6, smooth(0, 1, u)) + w, lerp(2.6, 1.9, u), lerp(10.4, 11.6, u)], target: [lerp(-0.7, 0.1, u), lerp(0.7, 0.2, u), -0.3], fov: 42, roll: lerp(-0.04, 0.03, u)}} fx={{aperture: 0.7, bloom: 0.6, flash: f === cut ? 0.08 : 0}} lights={WET}>
      <RadiatorBay since={-99} clear={1} flow={f * 0.11} hot={0.9} air={f * 0.16} />
    </Stage>
  );
};
