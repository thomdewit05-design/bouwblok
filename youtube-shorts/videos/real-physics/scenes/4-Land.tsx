import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Smoke} from '../../../src/shared/Particles';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, jitter, lerp, smooth} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Big, NEON} from './common';
import {Bits, Blocky, Platform, plastic, World} from './Blocky';
import {Mesh} from '../../../src/shared/geometry';

const ROOF = 40; // 11,3 m: vanaf hier haal je op aarde dezelfde landingssnelheid (33 mijl per uur)
const Building: React.FC = () => {
  const g = useMemo(() => ({b: new THREE.BoxGeometry(1, 1, 1)}), []), lit = (i: number) => once(`win${i}`, () => new THREE.MeshBasicMaterial({color: new THREE.Color('#ffc46b').multiplyScalar([0.12, 0.75, 1.15][i])}));
  return <group position={[-3, 0, -6]}><Mesh g={g.b} m={plastic('#4b3a8c', 0.6)} p={[0, ROOF / 2, 0]} s={[19, ROOF, 9]} />
    {[0, 1, 2, 3].map((k) => <Mesh key={k} g={g.b} m={plastic('#8f7be0', 0.5)} p={[0, k * 13.33 + (k === 3 ? -0.5 : 0.3), 0]} s={[20, 1, 10]} />)}
    {[0, 1, 2].map((k) => [-6.6, -2.2, 2.2, 6.6].map((x, i) => <group key={`${k}${i}`}><Mesh g={g.b} m={plastic('#cfc6ff', 0.5)} p={[x, k * 13.33 + 7.2, 4.5]} s={[3.2, 6.2, 0.3]} /><Mesh g={g.b} m={lit(Math.floor(hash(k * 5 + i + 1) * 3))} p={[x, k * 13.33 + 7.2, 4.62]} s={[2.6, 5.6, 0.2]} /></group>))}</group>;
};
export const Land: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), a = wordFrame(t, 'land') - 6, hit = wordFrame(t, 'hour'), cut = wordFrame(t, 'like') - 4;
  if (f < cut) {
    const q = clamp((f - a) / (hit - a)), y = 7.2 * (1 - q * q), h = (f - hit) / 30, k = h > 0 ? 0.25 * Math.exp(-h * 6) : 0, w = Math.sin(f * 0.8) * 0.25 * q;
    return <><Stage key="a" shot={{pos: [lerp(4.8, 3.2, f / cut) + jitter(f, 1) * k, lerp(1.4, 2.4, q) + jitter(f, 2) * k, lerp(15.5, 13.5, f / cut)], target: [0, lerp(10.2, 2.3, q * q), 0], fov: 42, roll: lerp(-0.06, 0.03, q)}} fx={{aperture: 0.8, bloom: 0.6, flash: f === 0 ? 0.04 : 0, aberration: 0.12 + 0.5 * k * 4}} lights={NEON}>
      <World t={f / 30 + 12} /><Platform p={[0, 0, 0]} color="#ffc21a" dent={h > 0 ? 0.6 * Math.exp(-h * 6) : 0} />
      <group position={[0, y, 0]}><Blocky face={q > 0.15 ? 'shock' : 'smile'} squash={h > 0 ? 1.3 * Math.exp(-h * 5) : 0} pose={{arms: h > 0 ? [-0.6, -0.6] : [-2.7 + w, -2.7 - w], out: 0.35, legs: [w, -w]}} /></group>
      <Smoke t={h + 1} sources={[[-1.8, 0.1, 0.8], [1.8, 0.1, 0.8], [0, 0.1, 1.6]]} amount={h > 0 ? clamp(h * 12) * (1 - smooth(0.4, 1.2, h)) : 0} count={36} size={1.7} rise={0.8} life={1.1} color="#b9b2cc" /></Stage>
      <Big text={`${Math.round(33 * q)}`} unit="MPH" color={q > 0.75 ? '#ff3b22' : q > 0.35 ? '#ff8a1f' : '#fff'} pop={h > 0 ? Math.exp(-h * 8) : 0} /></>;
  }
  // Vrije val op aarde, in echte tijd: 1,5 seconde
  const n = f - cut, s = Math.max(0, (n - 7) / 30), T = Math.sqrt((2 * ROOF) / 35), y = Math.max(0, ROOF - 17.5 * s * s), h = s - T, u = n / (t.frames - cut), k = h > 0 ? 0.5 * Math.exp(-h * 6) : 0, fl = Math.sin(f * 0.8) * 0.4;
  return <><Stage key="b" shot={{pos: [lerp(15, 9, u) + jitter(f, 1) * k, lerp(5, 9, u) + jitter(f, 2) * k, lerp(64, 58, u)], target: [0.5, lerp(24, 20.5, u), 0], fov: 46, roll: 0.03}} fx={{aperture: 0.35, bloom: 0.6, flash: n === 0 ? 0.04 : 0}} lights={{...NEON, key: 15, keyPos: [22, 44, 34], env: 1.5}}>
    <Mesh g={once('street', () => new THREE.BoxGeometry(120, 1, 70))} m={plastic('#23243a', 0.6)} p={[0, -0.5, -10]} /><Building />
    <group position={[2, y, lerp(0.6, 3, clamp(n / 8))]} scale={1.25}><Blocky face="shock" broken={h > 0 ? h : undefined} pose={{arms: [-2.7 + fl, -2.7 - fl], out: 0.4, legs: [fl, -fl], lean: 0}} />{h > 0 && <Bits t={h} seed={4} n={26} />}</group>
    <Smoke t={h + 1} sources={[[0, 0.3, 4], [4, 0.3, 4], [2, 0.3, 5]]} amount={h > 0 ? clamp(h * 12) * (1 - smooth(0.4, 1.2, h)) : 0} count={36} size={3} rise={1.4} life={1.1} color="#b9b2cc" />
  </Stage>{f >= wordFrame(t, 'three') - 2 && <Big text="3 FLOORS" size={150} pop={Math.exp(-(f - wordFrame(t, 'three') + 2) / 4)} />}</>;
};
