import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, lerp, smooth, type V3} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky, Platform} from '../../real-physics/scenes/Blocky';
import {arms, Big, COLD, DeletePlane, DEPTH, endShot, G, Isles, kick, LOOK, Sky, T_FALL} from './common';

const SINK = 1.15; // filmseconden waarin het poppetje door de grens zakt
const sunk = (s: number) => 6.6 * clamp(s / SINK) ** 0.9;
const film = (f: number) => { let s = 0; for (let n = 0; n < f; n++) s += lerp(0.55, 1, smooth(2, 20, n)); return s / 30; };
/** Elk plakje dat de grens raakt valt uiteen in blokjes die omhoog zweven en krimpen */
const Voxels: React.FC<{s: number}> = ({s}) => {
  const N = 520, mesh = useMemo(() => { const m = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), new THREE.MeshPhysicalMaterial({roughness: 0.3, clearcoat: 0.6, emissive: '#ff2f6d', emissiveIntensity: 0.16}), N); m.frustumCulled = false; m.setColorAt(0, new THREE.Color()); return m; }, []);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(); let k = 0;
  for (let i = 0; i < N; i++) { const h = (j: number) => hash(i * 3.7 + j), born = (i / N) * SINK - 0.03, age = s - born, life = 0.7 + h(1) * 0.9; if (age < 0 || age > life) continue;
    const y = sunk(born), leg = y < 2, body = y < 4, w = leg ? 1 : body && h(2) < 0.4 ? 1.9 : body ? 1 : 0.6, x = (h(3) - 0.5) * 2 * w, z = (h(4) - 0.5) * (body ? 0.95 : 1.15), v = 3 + h(5) * 8, e = 0.8 * (1 - Math.exp(-age / 0.8));
    const p: V3 = [x + (h(6) - 0.5) * 7 * e, 0.08 + v * e, z + (h(7) - 0.4) * 6 * e], r = (0.13 + h(8) * 0.17) * smooth(0, 0.05, age + 0.03) * (1 - (age / life) ** 2);
    Q.setFromEuler(E.set(age * 6 * h(9), age * 7 * h(10), 0)); M.compose(new THREE.Vector3(...p), Q, new THREE.Vector3(r, r, r)); mesh.setMatrixAt(k, M);
    mesh.setColorAt(k, C.set(leg ? LOOK.pants : body ? (Math.abs(x) > 1.05 ? LOOK.skin : LOOK.shirt) : h(11) < 0.4 ? LOOK.hair : LOOK.skin)); k++; }
  mesh.count = k; mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
  return <primitive object={mesh} />;
};
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'and') - 3;
  if (f < cut) { const s = film(f), d = sunk(s); return (
    <Stage key="a" shot={endShot(f)} fx={{aperture: 0.8, bloom: 0.62, aberration: 0.12 + 0.6 * Math.exp(-f / 6), shock: f > 0 && f < 16 ? f * 0.075 : 0, shockAmp: 0.18 * Math.max(0, 1 - f / 16)}} lights={COLD}>
      <Sky dist={s * 6} stretch={0.35 * (1 - smooth(0, 14, f))} /><DeletePlane t={f / 30} hit={s} />
      {d < 6.55 && <group position={[0, -d, 0]}><Blocky look={LOOK} face="shock" pose={{arms: arms(f), legs: kick(f * smooth(0, 8, 8 - f), 0.12), out: 0.32, head: [0.12, 0, 0]}} /></group>}
      <Voxels s={s} /><pointLight position={[0, 0.7, 1.8]} intensity={14 * Math.exp(-s / 0.7)} decay={1.7} color="#ff3d7a" />
    </Stage>); }
  // Dezelfde val nog eens, in echte tijd met de echte zwaartekracht
  const n = f - cut, go = wordFrame(t, 'part') + 1, s = clamp((f - go) / 30, 0, T_FALL), d = 0.5 * G * s * s, left = DEPTH - d, u = n / (t.frames - cut);
  return <>
    <Stage key="b" shot={{pos: [lerp(5.5, 3.4, u), lerp(5.2, 4.2, u), 16], target: [0, lerp(3.2, 2.6, u), 0], fov: 44, roll: lerp(0.08, -0.03, u)}} fx={{aperture: 0.7, bloom: 0.6, flash: n === 0 ? 0.04 : 0}} lights={COLD}>
      <Sky dist={d * 0.5} stretch={0.55 * (s / T_FALL)} /><Isles dist={d * 0.42} /><DeletePlane t={f / 30} y={Math.max(-62, -left * 0.5)} power={0.45 + 0.55 * (s / T_FALL)} cell={3} />
      {d < 60 && <Platform p={[0, d, -2.9]} w={6.4} d={6.4} color="#ffb01f" />}
      {left > 1 && <group position={[0, 0, 1.4 * smooth(go - 5, go + 1, f)]} rotation={[0.2 * smooth(go, go + 8, f), -0.2, 0.18 * Math.sin(f * 0.2) * smooth(go, go + 8, f)]}><Blocky look={LOOK} face={f < go - 3 ? 'smile' : 'shock'} pose={f < go - 3 ? {arms: [-2.6 + 0.4 * Math.sin(f * 0.6), 0], out: 0.15} : {arms: arms(f), legs: kick(f), out: 0.4}} /></group>}
    </Stage>
    <Big text={s.toFixed(1)} unit="SEC" color={s > 1.9 ? RED_ : s > 1 ? '#ff8a1f' : '#fff'} />
  </>;
};
const RED_ = '#ff3b4f';
