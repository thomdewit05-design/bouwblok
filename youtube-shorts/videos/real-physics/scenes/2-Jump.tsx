import React from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {clamp, lerp, smooth, wobble} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {arc, Big, NEON} from './common';
import {Blocky, Platform, World} from './Blocky';

const bar = () => once('jumpBar', () => new THREE.BoxGeometry(7.4, 0.09, 0.09));
/** Sprong in de echte speltijd (16 frames), één keer vertraagd, recht voor een even groot poppetje */
export const Jump: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), a = wordFrame(t, 'jump') - 2, b = wordFrame(t, 'than') - 2, c = wordFrame(t, 'single') - 2, L = 44, u = f / t.frames;
  const jumps: [number, number][] = [[a, 16], [b, L], [c, 16]]; let y = 0, sq = 0, air = 0;
  for (const [s, d] of jumps) { const p = (f - s) / d; if (p > 0 && p < 1) { y = arc(p); air = Math.sin(p * Math.PI); } sq += 0.5 * smooth(s - 5, s - 1, f) * (1 - smooth(s - 1, s + 1, f)) + 0.6 * smooth(s + d - 1, s + d, f) * (1 - smooth(s + d, s + d + 7, f)); }
  const on = smooth(b + 4, b + 12, f), m = once('barW', () => new THREE.MeshBasicMaterial()), n = once('barO', () => new THREE.MeshBasicMaterial()); m.color.setRGB(1.6, 1.6, 1.7); n.color.setRGB(3, 1.1, 0.12);
  const top = f >= b ? arc(clamp((f - b) / L, 0, 0.5)) : 0;
  return <>
    <Stage shot={{pos: [lerp(-6.5, 5.5, smooth(0, 1, u)) + wobble(f / 30, 1) * 0.1, lerp(3.2, 6.2, smooth(a, b + 14, f)), 30], target: [0, lerp(5.2, 6.4, smooth(a, b + 14, f)), 0], fov: 40, roll: 0.015 * wobble(f / 30, 3)}} fx={{aperture: 0.7, bloom: 0.6, flash: f === 0 ? 0.04 : 0}} lights={NEON}>
      <World t={f / 30 + 4} /><Platform p={[0, 0, 0]} color="#18a5ff" />
      <group position={[0, 0, -1.6]}><Blocky face="flat" pose={{head: [-0.45 * air, 0, 0]}} /></group>
      <group position={[0, y, 1.2]}><Blocky squash={sq} face="smile" pose={{arms: [-0.3 * air, -0.3 * air], out: 1.25 * air, legs: [0.35 * air, -0.35 * air]}} /></group>
      {on > 0 && <><mesh geometry={bar()} material={m} position={[0, 5.35, -0.4]} scale={[on, 1, 1]} /><mesh geometry={bar()} material={n} position={[0, Math.max(0.1, top), 0.5]} scale={[on, 1, 1]} /></>}
    </Stage>
    {f >= b && <Big text={(top * 0.28).toFixed(1)} unit="M JUMP" color="#ff8a1f" size={150} />}
  </>;
};
