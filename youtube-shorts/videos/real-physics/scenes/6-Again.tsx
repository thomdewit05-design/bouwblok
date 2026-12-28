import React from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {clamp, lerp, mix3, smooth} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {arc, landShot, NEON} from './common';
import {Blocky, Platform, World} from './Blocky';

/** De blokken vliegen weer in elkaar; de laatste sprong landt op het frame ná het laatste */
export const Again: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), up = wordFrame(t, 'jump') - 2, whole = wordFrame(t, 'respawn') + 6, g = f - t.frames, p = clamp((f - up) / (t.frames - up)), k = smooth(up - 4, t.frames - 5, f), end = landShot(g), glow = 1 - smooth(whole, whole + 14, f);
  const beam = once('beam', () => new THREE.MeshBasicMaterial({transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide})); beam.color.setRGB(0.02 * glow, 0.1 * glow, 0.2 * glow);
  const air = Math.sin(p * Math.PI), sq = 0.55 * smooth(up - 6, up - 1, f) * (1 - smooth(up - 1, up + 2, f));
  return (
    <Stage shot={{pos: mix3([lerp(-5, -3, f / t.frames), 3.4, 14.5], end.pos, k), target: mix3([0, 2.6 + 0.95 * arc(p), 0.4], [end.target[0], end.target[1] + 0.95 * arc(p), end.target[2]], k), fov: 40, roll: end.roll! * k}} fx={{aperture: 0.8, bloom: 0.6, flash: f === 0 ? 0.04 : 0}} lights={NEON}>
      <World t={g / 30} /><Platform p={[0, 0, 0]} />
      {glow > 0.01 && <mesh material={beam} position={[0, 9, 0]}><cylinderGeometry args={[2.6, 2.6, 18, 48, 1, true]} /></mesh>}
      <group position={[0, arc(p), 0]}><Blocky broken={f < whole ? 0.9 * (1 - smooth(0, whole, f)) : undefined} squash={sq} face={f < whole ? 'flat' : p > 0.55 ? 'shock' : 'smile'} pose={{arms: [-2.6 * smooth(0, 0.25, p) + 0.25 * air * Math.sin(f * 0.5), -2.6 * smooth(0, 0.25, p) - 0.25 * air * Math.sin(f * 0.5)], out: 0.35 * smooth(0, 0.3, p), legs: [0.4 * air, -0.4 * air], head: [0.15 * k, 0, 0]}} /></group>
    </Stage>
  );
};
