import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Stage} from '../../../src/shared/Stage';
import {clamp, lerp, mix3, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky, Platform} from '../../real-physics/scenes/Blocky';
import {arms, COLD, DeletePlane, endShot, kick, LOOK, Sky} from './common';

const TOP = 58; // ingekorte val, zodat de grens op het laatste moment bereikt wordt
/** Wiebelen op de rand, uitglijden, en op het frame ná het laatste raken de voeten de grens */
export const Slip: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), slip = wordFrame(t, 'slip') - 2, g = f - t.frames, p = clamp((f - slip) / (t.frames - slip)), y = f < slip ? TOP : TOP * (1 - p ** 1.55), fall = smooth(slip, slip + 8, f), k = smooth(slip - 3, t.frames - 5, f), end = endShot(g);
  const tilt = f < slip ? 0.13 * Math.sin(f * 0.42) * smooth(0, 12, f) : lerp(0.13 * Math.sin(slip * 0.42), 0, smooth(0.45, 0.95, p)) + 0.75 * Math.sin(Math.min(1, p / 0.9) * Math.PI) ** 1.5, v = p * smooth(slip, slip + 10, f);
  const side = 3.2 * Math.sin(Math.max(0, tilt)) * fall;
  const wave = (s: number) => -1.3 + 1.1 * Math.sin(f * 0.42 + s);
  return (
    <Stage shot={{pos: mix3([lerp(6.5, 4.6, f / t.frames), y + 5.6, 13.5], [end.pos[0] + side * 0.6, end.pos[1] + y, end.pos[2]], k), target: mix3([0.4 + side, y + 2.2, 0], [end.target[0] + side, end.target[1] + y, end.target[2]], k), fov: lerp(43, 41, k), roll: lerp(0.05, end.roll!, k)}} fx={{aperture: 0.8, bloom: 0.62, flash: f === 0 ? 0.04 : 0}} lights={{...COLD, keyPos: [7, 17 + y, 13]}}>
      <group position={[0, y, 0]}><Sky dist={(TOP - y) + g * 0} stretch={0.75 * v * (1 - 0.5 * smooth(0.9, 1, p))} /></group><DeletePlane t={g / 30} />
      <Platform p={[-3.4, TOP, -1]} w={7} d={7} color="#ffb01f" /><Platform p={[9.5, TOP - 3, -9]} w={4.4} d={4.4} color="#7d5cff" /><Platform p={[-10, TOP - 16, -12]} w={4.4} d={4.4} color="#18e0c8" /><Platform p={[9, TOP - 32, -10]} w={4.4} d={4.4} color="#ffb01f" />
      <group position={[lerp(-0.4, 0, fall), y, 0]} rotation={[0, 0, -tilt]}><Blocky look={LOOK} face="shock" pose={f < slip ? {arms: [wave(0), wave(2.4)], out: 0.7, legs: [0.3 * Math.sin(f * 0.42), 0]} : {arms: [lerp(wave(0), arms(g)[0], fall), lerp(wave(2.4), arms(g)[1], fall)], legs: [kick(f, 0.4)[0] * (1 - smooth(0.7, 1, p)), kick(f, 0.4)[1] * (1 - smooth(0.7, 1, p))], out: lerp(0.7, 0.32, fall), head: [0.12 * k, 0, 0]}} /></group>
    </Stage>
  );
};
