import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {lerp, mix3, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {LOW, NIGHT, slow, SPEED, wheelShot} from './common';
import {Ground, Rim, Tire} from './Tire';

/** De hobbel komt in slow motion dichterbij; op het frame ná het laatste raakt de band hem */
export const Bump: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), g = f - t.frames, dist = slow(g) * SPEED, one = wordFrame(t, 'one'), end = wheelShot(g), k = smooth(one - 12, t.frames - 4, f), u = f / t.frames;
  return (
    <Stage shot={{pos: mix3([lerp(3.6, 4.6, u), 1.5, 17.5], end.pos, k), target: mix3([0.3, 2.9, 2], end.target, k), fov: 46, roll: end.roll! * k + 0.06 * (1 - k)}} fx={{aperture: 0.8, bloom: 0.62}} lights={NIGHT}>
      <Ground dist={dist} streaks={1 - smooth(-34, -8, g)} bumpZ={1.4 - dist} /><group position={[0, LOW, 0]}><Rim roll={dist / 4.3} /><Tire H={LOW} roll={dist / 4.3} heat={0.5} /></group>
    </Stage>
  );
};
