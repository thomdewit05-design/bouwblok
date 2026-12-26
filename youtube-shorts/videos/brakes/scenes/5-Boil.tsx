import React from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, mix3, smooth, wobble, type V3} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {Smoke} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Caliper, Disc, PAD_Y} from './Brake';
import {LIGHTS} from './common';

const bubbleMat = () => once('bubble', () => new THREE.MeshPhysicalMaterial({color: '#fff3dc', roughness: 0.03, metalness: 0.1, transparent: true, opacity: 0.34, clearcoat: 1, envMapIntensity: 1.2}));
/** Hitte kruipt naar de remvloeistof; de belletjes veren in terwijl het blok niets meer doet */
export const Boil: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), boils = wordFrame(t, 'boils'), gas = wordFrame(t, 'gas'), just = wordFrame(t, 'just');
  const zoom = smooth(4, boils + 14, f), grow = 0.25 * smooth(boils - 4, boils + 20, f) + 0.75 * smooth(boils + 16, gas + 20, f);
  const sq = f < just - 4 ? 0 : 0.5 - 0.5 * Math.cos(((f - just + 4) / 15) * Math.PI * 2), squash = 1 - 0.55 * sq; // drie keer trappen
  const press = 0.16 * sq, x0 = 1.24 + press, x1 = 1.76, w = x1 - x0, late = smooth(gas, just, f);
  const shot = {pos: mix3([5.6, 3.6, 6.8], [lerp(2.6, 1.9, late), lerp(2.75, 2.35, late), lerp(3.4, 2.75, late)] as V3, zoom), target: mix3([0.2, 1.3, 0], [1.38, 2.02, 0.1], zoom)};
  return (
    <Stage shot={{pos: [shot.pos[0] + wobble(f / 30, 1) * 0.03 + jitter(f, 1) * 0.006, shot.pos[1] + wobble(f / 30, 2) * 0.03, shot.pos[2]], target: shot.target, fov: 40, roll: lerp(0, -0.06, zoom)}} fx={{aperture: 1.1, bloom: 0.6, exposure: 1.05}} lights={{...LIGHTS, key: 0.55}}>
      <Disc angle={f * 0.25} heat={0.74} groove={1.4} />
      <Caliper mm={0} gap={0.004} heat={0.7 + 0.1 * Math.sin(f * 0.2)} tab={false} push={press} fluidHeat={smooth(0, boils + 20, f)} bubbles={
        <group position={[0, PAD_Y, 0]}>{Array.from({length: 46}, (_, i) => {
          const born = hash(i) * 0.75, g = smooth(born, born + 0.25, grow); if (g <= 0) return null;
          const r = (0.028 + 0.105 * hash(i + 2) ** 1.6) * g, a = -0.5 + hash(i + 3) * 3.4, rad = 0.46 - r * 0.6, y = Math.sin(a) * rad + 0.02 * Math.sin(f * 0.25 + i), z = Math.abs(Math.cos(a)) * rad;
          return <mesh key={i} material={bubbleMat()} renderOrder={3} position={[x0 + (0.08 + 0.84 * hash(i + 4)) * w + Math.sin(f * 0.18 + i * 2) * 0.012, y, z]} scale={[r * squash, r, r]}><sphereGeometry args={[1, 24, 16]} /></mesh>;
        })}</group>} />
      <Smoke t={f / 30 + 2} sources={[[0.4, 2.9, 0.1], [-0.6, 2.9, 0]]} amount={0.55} count={24} size={1.2} rise={1.3} />
    </Stage>
  );
};
