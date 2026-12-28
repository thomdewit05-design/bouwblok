import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky} from '../../real-physics/scenes/Blocky';
import {arms, Big, COLD, Isles, kick, LOOK, Sky} from './common';

/** Luchtstroom die om het lichaam heen buigt */
const Air: React.FC<{f: number; amount: number}> = ({f, amount}) => {
  const N = 44, P = 12, mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({transparent: true, opacity: 0.75, depthWrite: false}), N * P); m.frustumCulled = false; m.setColorAt(0, new THREE.Color()); return m; }, []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color(); let k = 0;
  const at = (i: number, y: number) => { const a = hash(i) * 6.283, r0 = 0.3 + hash(i + 1) * 3.0, bend = smooth(-4, 0.4, y) * (1 - 0.35 * smooth(1, 7, y)), r = r0 + (3.0 + 0.5 * r0 - r0 * 0.6) * bend * Math.exp(-r0 * 0.12); return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r * 0.75); };
  for (let i = 0; i < N; i++) { const y0 = ((f * 0.62 + hash(i + 2) * 17) % 17) - 7.5; for (let j = 0; j < P; j++) { const a = at(i, y0 - j * 0.24), b = at(i, y0 - (j + 1) * 0.24), d = a.clone().sub(b), w = 0.035 * (1 - j / P) * amount; Q.setFromUnitVectors(Y, d.clone().normalize()); M.compose(a.add(b).multiplyScalar(0.5), Q, new THREE.Vector3(w, d.length() * 1.05, w)); mesh.setMatrixAt(k, M); mesh.setColorAt(k++, C.setRGB(0.5, 1.5, 1.9).multiplyScalar(1 - j / P)); } }
  mesh.count = k; mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  return <primitive object={mesh} />;
};
/** Links remt de lucht (parachutistenhouding, 120), rechts valt alles ongehinderd door (277) */
export const AirScene: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), but = wordFrame(t, 'but') - 3, u = f / t.frames, g = smooth(but - 2, but + 10, f), away = smooth(but + 6, t.frames, f), k = 0.02 + 0.05 * g, stop = wordFrame(t, 'twenty');
  const v = lerp(277, 120, smooth(6, stop, f));
  return <>
    <Stage shot={{pos: [lerp(-4.5, 3.2, smooth(0, 1, u)) + jitter(f, 1) * k, lerp(1.2, 3.4, u) + jitter(f, 2) * k, lerp(15.5, 23.5, g)], target: [lerp(-0.2, 0, g), lerp(0.3, 1.0, g), 0], fov: 44, roll: lerp(0.06, -0.05, u)}} fx={{aperture: 0.75, bloom: 0.6, flash: f === 0 ? 0.04 : 0}} lights={COLD}>
      <Sky dist={f * lerp(1.3, 3.2, g)} stretch={lerp(0.35, 1.0, g)} /><Isles dist={f * lerp(0.9, 1.5, g)} n={7} />
      <group position={[lerp(0, -2.9, g), 0.4 + 17 * away ** 1.6, 0]}>
        <group rotation={[1.15 + 0.05 * Math.sin(f * 0.5), 0.3, 0.06 * Math.sin(f * 0.31)]} position={[0, -0.4, -2.1]}><Blocky look={LOOK} face="shock" pose={{arms: [-2.5 + 0.12 * Math.sin(f * 1.7), -2.5 - 0.12 * Math.sin(f * 1.9)], out: 0.75, legs: [0.35 + 0.1 * Math.sin(f * 1.5), 0.35 - 0.1 * Math.sin(f * 1.5)], head: [-0.95, 0, 0]}} /></group>
        <Air f={f} amount={smooth(0, 10, f)} /></group>
      {g > 0 && <group position={[2.9, lerp(12, -2.2, smooth(but, but + 9, f)), 0]} rotation={[0.2, -0.25, 0.1 * Math.sin(f * 0.23)]}><Blocky look={LOOK} face="shock" pose={{arms: arms(f), legs: kick(f), out: 0.35}} /></group>}
    </Stage>
    {f < but ? <Big text={`${Math.round(v)}`} unit="MPH" color="#5fe8ff" pop={f > stop ? Math.exp(-(f - stop) / 5) : 0} /> : <><Big text="120" unit="AIR" size={130} color="#5fe8ff" left={50} width={430} /><Big text="277" unit="NO AIR" size={130} color="#ff3b4f" left={480} width={450} pop={Math.exp(-(f - but) / 5)} /></>}
  </>;
};
