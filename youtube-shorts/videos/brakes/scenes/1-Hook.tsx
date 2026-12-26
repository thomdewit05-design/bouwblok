import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {grainTex} from '../../../src/shared/materials';
import {Smoke, Sparks} from '../../../src/shared/Particles';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Caliper, Disc, Wheel} from './Brake';
import {LIGHTS, pedalPress, pedalShot} from './common';
import {PedalBox} from './Pedal';

/** Wegdek dat onder het wiel door schiet; dist = afgelegde weg */
const Road: React.FC<{dist: number}> = ({dist}) => {
  const {mat, dash, streaks} = useMemo(() => {
    const t = grainTex().clone(); t.repeat.set(5, 9); t.needsUpdate = true;
    const inst = (n: number, color: THREE.ColorRepresentation, op: number) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({color, transparent: true, opacity: op}), n); m.frustumCulled = false; return m; };
    return {mat: new THREE.MeshStandardMaterial({color: '#1b1c20', roughness: 0.75, metalness: 0.1, bumpMap: t, bumpScale: 3, roughnessMap: t}), dash: inst(10, '#d8d8d8', 1), streaks: inst(70, new THREE.Color(1.6, 0.35, 0.16), 0.5)};
  }, []);
  mat.bumpMap!.offset.y = (dist / 90) * 9 % 1;
  const M = new THREE.Matrix4(), wrap = (z: number, L: number) => ((z % L) + L) % L - L * 0.75;
  for (let i = 0; i < 10; i++) { M.makeScale(0.5, 0.02, 4.4); M.setPosition(4.6, -4.44, wrap(i * 9 - dist, 90)); dash.setMatrixAt(i, M); }
  for (let i = 0; i < 70; i++) { M.makeScale(0.02, 0.02, 3 + hash(i) * 6); M.setPosition(-3 - hash(i + 1) * 22, -4 + hash(i + 2) * 13, wrap(hash(i + 3) * 90 - dist * (0.8 + hash(i + 4) * 0.5), 90)); streaks.setMatrixAt(i, M); }
  dash.instanceMatrix.needsUpdate = streaks.instanceMatrix.needsUpdate = true;
  return <><mesh material={mat} position={[0, -4.5, -20]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 90]} /></mesh><primitive object={dash} /><primitive object={streaks} /></>;
};
/** Het pedaal knalt naar de vloer, maar het wiel raast door */
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'and') - 3;
  if (f < cut) return <Stage key="p" shot={pedalShot(f)} fx={{aperture: 0.8, aberration: 0.12 + (f < 12 ? 0.5 : 0), exposure: 1.15}} lights={{...LIGHTS, key: 1.5, env: 1.3}}><PedalBox press={pedalPress(f)} gas={1} /></Stage>;
  const u = (f - cut) / (t.frames - cut), dist = f * 1.9, k = 0.05;
  return (
    <Stage key="w" shot={{pos: [lerp(11.5, 9.4, u) + jitter(f, 1) * k, lerp(-1.6, -0.6, u) + jitter(f, 2) * k, lerp(9.2, 11.4, u)], target: [0, -0.4 + jitter(f, 3) * k, 0], fov: 46, roll: lerp(-0.1, 0.03, smooth(0, 1, u))}} fx={{aperture: 1, bloom: 0.6, exposure: 1.1, flash: f === cut ? 0.4 : 0}} lights={LIGHTS}>
      <Road dist={dist} />
      <group position={[0, jitter(f, 5) * 0.03, 0]}>
        <Wheel angle={dist / 4.47} />
        <group position={[-1.25, 0, 0]} scale={0.82}><Disc angle={dist / 4.47} heat={0.72} /><Caliper mm={0} gap={0} heat={0.5} cut={false} tab={false} /></group>
        <pointLight position={[-0.9, 0.4, 0.6]} intensity={14} decay={1.8} color="#ff4a12" />
      </group>
      <Sparks frame={f} origin={(s) => [-0.8, 1.9 + (hash(s) - 0.5) * 0.4, 0.9]} dir={[0.5, -0.3, -1]} spread={0.45} rate={9} speed={11} size={0.03} />
      <Smoke t={f / 30} sources={[[-0.6, 2, -1], [-0.6, 0.5, -1.6]]} amount={0.8} count={36} size={2} rise={1.3} color="#777b82" />
    </Stage>
  );
};
