import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {jitter, lerp, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {DRY, hoseBulge, hoseShot, turn, WET} from './common';
import {Cylinder} from './Cylinder';
import {RadiatorBay} from './Radiator';

/** De slang knapt op frame 0; daarna zie je de koelmantel van een lopende motor leeglopen */
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'now') - 3;
  if (f < cut) return <Stage key="h" shot={hoseShot(f)} fx={{aperture: 0.8, aberration: 0.12 + 0.6 * Math.exp(-f / 5)}} lights={WET}><RadiatorBay since={f} bulge={hoseBulge(f)} /></Stage>;
  const u = (f - cut) / (t.frames - cut);
  return (
    <Stage key="c" shot={{pos: [lerp(4.6, 2.6, u) + jitter(f, 1) * 0.012, lerp(2.0, 0.9, u) + jitter(f, 2) * 0.012, lerp(9.2, 8.4, u)], target: [0, -0.5, -0.2], fov: 42, roll: lerp(0.06, -0.02, u)}} fx={{aperture: 0.9, flash: f === cut ? 0.08 : 0}} lights={u < 0.5 ? WET : DRY}>
      <Cylinder theta={turn(f, () => 0.42) + 1} frame={f} level={lerp(0.96, 0.3, smooth(0, 1.05, u))} flow={-f * 0.05} heat={0.32 * smooth(0.3, 1, u)} />
    </Stage>
  );
};
