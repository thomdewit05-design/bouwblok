import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {DRY, hoseBulge, hoseShot, turn, WET} from './common';
import {Cylinder, pistonTop} from './Cylinder';
import {RadiatorBay} from './Radiator';

/** De zuiger zet uit tot hij klemzit. Daarna terug naar de slang, precies één tel vóór hij knapt. */
export const Jam: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), g = f - t.frames, swell = wordFrame(t, 'swell'), jam = wordFrame(t, 'jam') + 1, cut = wordFrame(t, 'and', 1) - 3;
  if (f >= cut) return <Stage key="h" shot={hoseShot(g)} fx={{aperture: 0.8, flash: f === cut ? 0.08 : 0}} lights={WET}><RadiatorBay since={-1} bulge={hoseBulge(g)} /></Stage>;
  const speed = (n: number) => 0.4 * (1 - 0.72 * smooth(swell, jam, n)) * (n < jam ? 1 : 0), end = turn(jam, speed), theta = 4 * Math.PI + 1.25 - end + turn(f, speed);
  const a = f - jam, hit = a >= 0, s = clamp(smooth(swell - 8, jam - 6, f)), kick = hit ? 0.28 * Math.exp(-a / 4) : 0.015 * s, y = pistonTop(theta), u = f / cut;
  return (
    <Stage key="c" shot={{pos: [lerp(3.0, 1.7, u) + jitter(f, 1) * kick, lerp(0.6, -0.2, u) + jitter(f, 2) * kick, lerp(6.6, 5.2, u)], target: [lerp(0.1, 0.35, u) + jitter(f, 3) * kick * 0.4, lerp(-0.7, -0.95, u) + jitter(f, 4) * kick * 0.4, 0], fov: 42, roll: lerp(0.05, -0.04, u) + jitter(f, 5) * kick * 0.08}}
      fx={{aperture: 1, bloom: 0.62, flash: a === 0 ? 0.2 : 0, shock: hit ? 0.04 + a * 0.08 : 0, shockAmp: Math.max(0, 0.8 - a / 16), aberration: 0.12 + kick * 1.6}} lights={DRY}>
      <Cylinder theta={theta} frame={f} level={0} heat={0.76} swell={s} fire={hit ? 0 : 1} />
      {s > 0.3 && a < 3 && [1, -1].map((q) => <Sparks key={q} frame={f} seed={q * 23 + 50} origin={(n) => [q * 0.99, y - hash(n) * 0.9, 0.06]} dir={[-q * 0.2, 0.25, 1]} spread={0.4} rate={13 * s} speed={5.5} life={13} size={0.014} burstAt={jam} burst={90} />)}
      <Smoke t={f / 30 + 2} sources={[[0.95, y, 0.1], [-0.95, y, 0.1]]} amount={0.55 * s} count={30} size={0.9} rise={1.3} life={1.4} />
    </Stage>
  );
};
