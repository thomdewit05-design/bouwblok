import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {lerp, mix3, smooth, wobble, type V3} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {FULL, NIGHT} from './common';
import {Ground, R, Rim, Tire} from './Tire';

const HALF = Math.sqrt(R * R - FULL * FULL);
const rounded = (w: number, h: number, r: number) => { const s = new THREE.Shape(); s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h); s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h); return s; };
/** Contactvlak als oplichtende rand, en een hand op ware schaal ernaast */
const Mark: React.FC<{glow: number}> = ({glow}) => {
  const g = useMemo(() => { const s = rounded(1.36, HALF + 0.06, 0.3); s.holes.push(new THREE.Path(rounded(1.28, HALF - 0.02, 0.26).getPoints(12))); return {ring: new THREE.ShapeGeometry(s, 20), fill: new THREE.ShapeGeometry(rounded(1.28, HALF - 0.02, 0.26), 20), line: new THREE.MeshBasicMaterial({side: THREE.DoubleSide}), wash: new THREE.MeshBasicMaterial({side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})}; }, []);
  if (glow < 0.01) return null;
  g.line.color.setRGB(2.6 * glow, 1.0 * glow, 0.12 * glow); g.wash.color.setRGB(0.2 * glow, 0.075 * glow, 0.012 * glow);
  return <group position={[0, -0.03, 0]} rotation={[Math.PI / 2, 0, 0]}><mesh geometry={g.fill} material={g.wash} /><mesh geometry={g.ring} material={g.line} position={[0, 0, 0.01]} /></group>;
};
const Hand: React.FC<{show: number}> = ({show}) => {
  const {geo, m} = useMemo(() => {
    const cap = (x0: number, y0: number, x1: number, y1: number, r: number) => { const a = new THREE.Vector3(x0, y0, 0), b = new THREE.Vector3(x1, y1, 0), d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 10, 22); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); };
    const palm = new THREE.ExtrudeGeometry(rounded(0.44, 0.48, 0.24), {depth: 0.12, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 8, curveSegments: 20}).translate(0, -0.42, -0.06);
    return {geo: [palm, cap(-0.42, 0.05, -0.56, 0.68, 0.115), cap(-0.15, 0.1, -0.19, 0.98, 0.125), cap(0.13, 0.1, 0.14, 1.06, 0.125), cap(0.4, 0.05, 0.46, 0.9, 0.12), cap(0.42, -0.6, 0.94, 0.0, 0.135)], m: new THREE.MeshPhysicalMaterial({color: '#a86f50', roughness: 0.55, clearcoat: 0.15, emissive: '#5a2412', emissiveIntensity: 0.12})};
  }, []);
  if (show < 0.01) return null;
  return <group>{geo.map((g, i) => <mesh key={i} geometry={g} material={m} castShadow />)}</group>;
};
/** Eerst het wiel op de weg, dan duikt de camera onder het (glazen) wegdek */
export const Patch: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), dive = wordFrame(t, 'holds'), patch = wordFrame(t, 'patch') - 3, hand = wordFrame(t, 'size') - 3, below = f >= wordFrame(t, 'with') - 4, w = wobble(f / 30, 1) * 0.06;
  const c = wordFrame(t, 'with') - 4;
  if (!below) { const u = f / c; return <Stage key="a" shot={{pos: [lerp(9.6, 7.2, u) + w, lerp(4.6, 1.2, smooth(0, 1, u)), lerp(11.4, 9.2, u)], target: [0, lerp(3.9, 1.7, smooth(0.2, 1, u)), 0], fov: 46, roll: 0.02 * wobble(f / 30, 3)}} fx={{aperture: 0.8, flash: f === 0 ? 0.06 : 0}} lights={NIGHT}><Ground dist={f * 0.5} streaks={0.35} /><group position={[0, FULL, 0]}><Rim roll={(f * 0.5) / 4.3} /><Tire H={FULL} roll={(f * 0.5) / 4.3} /></group></Stage>; }
  const u = (f - c) / (t.frames - c), h = smooth(hand, hand + 12, f), roll = (dive * 0.5 + (f - c) * 0.5 * (1 - 0.92 * smooth(patch, hand, f))) / 4.3;
  const pos = mix3([2.4, -5.4, 5.4], [0.16, -9.0, 2.2] as V3, smooth(0, 0.75, u));
  return (
    <Stage key="b" shot={{pos: [pos[0] + w, pos[1], pos[2]], target: [lerp(0, 0.1, h), 0.4, lerp(0, -1.35, h)], fov: 42, roll: lerp(0.1, 0, u)}} fx={{aperture: 0.7, bloom: 0.6}} lights={{...NIGHT, key: 1.6, keyPos: [4, -9, 6]}}>
      <group position={[0, FULL, 0]}><Rim roll={roll} /><Tire H={FULL} roll={roll} /></group>
      <Mark glow={smooth(patch, patch + 6, f) * (0.85 + 0.15 * Math.sin(f * 0.35))} />
      <group position={[lerp(4.5, -0.05, h), -0.42, lerp(-3.4, 0.0, h)]} rotation={[Math.PI / 2, 0, 0]} scale={1.02}><Hand show={h} /></group>
    </Stage>
  );
};
