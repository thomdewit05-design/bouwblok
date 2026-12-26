import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, mix3, smooth, wobble} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Caliper, Disc} from './Brake';
import {Counter, COOL} from './common';

/** Nieuwe rem: eerst heel, dan opengewerkt; op "squeeze" klemmen de blokken en remt de schijf af */
export const Pads: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), open = wordFrame(t, 'are'), sq = wordFrame(t, 'squeeze'), slow = wordFrame(t, 'slow');
  let angle = 0; for (let n = 0; n < f; n++) angle += lerp(0.34, 0.02, smooth(sq, slow + 24, n));
  const press = smooth(sq - 2, sq + 5, f), gap = 0.13 * (1 - press), heat = 0.22 * smooth(sq + 6, slow + 20, f);
  if (f < open) { const u = f / open; return <Stage key="a" shot={{pos: mix3([9.5, 3.4, 7.4], [7.2, 2.7, 7.6], u), target: [0, 0.35, 0], fov: 44, roll: lerp(0.08, 0, u)}} fx={{aperture: 1, flash: 0.5 * (1 - smooth(0, 5, f))}} lights={COOL}><Disc angle={angle} /><Caliper mm={12} gap={gap} cut={false} /></Stage>; }
  const u = smooth(open, open + 70, f), v = smooth(sq - 6, t.frames, f);
  return <>
    <Stage key="b" shot={{pos: [lerp(2.4, 0.7, u) + v * 1.3 + wobble(f / 30, 1) * 0.05, lerp(4.3, 3.5, u) + v * 0.4, lerp(8.8, 7.6, u) - v * 0.3], target: [0.05, lerp(1.7, 1.85, u), 0], fov: 44, roll: 0.02 * wobble(f / 30, 3)}} fx={{aperture: 1.1}} lights={COOL}>
      <Disc angle={angle} heat={heat} /><Caliper mm={12} gap={gap} heat={heat * 0.5} push={0} />
    </Stage>
    {f >= wordFrame(t, 'twelve') - 2 && f < sq + 4 && <Counter mm={12} hot={Math.exp(-(f - wordFrame(t, 'twelve') + 2) / 3)} />}
  </>;
};
