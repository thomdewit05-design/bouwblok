import React from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Stage} from '../../../src/shared/Stage';
import {Mesh} from '../../../src/shared/geometry';
import {clamp, jitter, lerp, smooth} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky, plastic, Platform} from '../../real-physics/scenes/Blocky';
import {arms, Big, COLD, Isles, kick, LOOK, Sky} from './common';

/** Eigen blokkentrein, neus naar beneden (-y) */
const Train: React.FC = () => {
  const b = (w: number, h: number, d: number, r: number) => once(`tr${w}:${h}:${d}`, () => new RoundedBoxGeometry(w, h, d, 6, r)), white = plastic('#eef1fb', 0.25), blue = plastic('#1857d6', 0.25), glass = plastic('#0c1220', 0.08), lamp = once('lamp', () => new THREE.MeshBasicMaterial({color: new THREE.Color(3, 2.8, 2.2)}));
  return <group>{[0, 1, 2].map((i) => <group key={i} position={[0, 7.2 + i * 11.2, 0]}><Mesh g={b(3.6, 10.8, 3.8, 0.7)} m={white} /><Mesh g={b(3.7, 10.6, 0.7, 0.2)} m={blue} p={[0, 0, -0.7]} />{[-3.6, -1.2, 1.2, 3.6].map((y) => <Mesh key={y} g={b(3.72, 1.5, 1.0, 0.25)} m={glass} p={[0, y, 0.75]} />)}</group>)}
    <Mesh g={b(3.4, 4.4, 3.3, 1.3)} m={white} p={[0, 0.6, -0.25]} /><Mesh g={b(2.8, 3.6, 2.2, 1.0)} m={white} p={[0, -1.3, -0.7]} /><Mesh g={b(2.5, 1.7, 0.7, 0.3)} m={glass} p={[0, 0.3, 1.25]} r={[0.35, 0, 0]} /><Mesh g={b(2.9, 3.4, 0.7, 0.3)} m={blue} p={[0, -1.2, -0.7]} />
    {[-0.8, 0.8].map((x) => <Mesh key={x} g={b(0.5, 0.5, 0.4, 0.15)} m={lamp} p={[x, -2.6, 0.2]} noShadow />)}</group>;
};
export const Speed: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), go = wordFrame(t, 'gravity') - 2, hit = wordFrame(t, 'hour'), train = wordFrame(t, 'faster') - 8, q = clamp((f - go) / (hit - go)), tt = Math.max(0, f - go), dist = q < 1 ? 0.5 * 5.2 * tt * tt / (hit - go) : 0.5 * 5.2 * (hit - go) + 5.2 * (f - hit), k = 0.05 * q, pass = clamp((f - train) / (t.frames - train));
  return <>
    <Stage shot={{pos: [lerp(5.2, -1.6, smooth(train - 10, train + 16, f)) + jitter(f, 1) * k, lerp(4.4, 3.6, smooth(0, hit, f)) + jitter(f, 2) * k, lerp(14.5, 22, smooth(train - 10, train + 16, f))], target: [lerp(0, 2.2, smooth(train - 8, train + 14, f)), 3.4, 0], fov: 44, roll: lerp(-0.08, 0.07, f / t.frames)}} fx={{aperture: 0.75, bloom: 0.6, flash: f === 0 ? 0.04 : 0, aberration: 0.12 + 0.35 * q}} lights={COLD}>
      <Sky dist={dist * 1.7} stretch={0.95 * q} /><Isles dist={dist} n={7} />
      {dist < 40 && <Platform p={[0, dist, -1]} w={6.4} d={6.4} color="#ffb01f" s={f < go ? 1 : 1 - smooth(go, go + 4, f) * 0.999} />}
      <group rotation={[0.35 * smooth(go, go + 20, f), 0.25, 0.12 * Math.sin(f * 0.23)]}><Blocky look={LOOK} face={f < go ? 'smile' : 'shock'} pose={f < go ? {} : {arms: arms(f), legs: kick(f), out: 0.35}} /></group>
      {f >= train && <group position={[5.4, lerp(-19, 15, pass ** 0.85), -1.5]}><Train /></group>}
    </Stage>
    <Big text={`${Math.round(277 * q)}`} unit="MPH" color={q > 0.75 ? '#ff3b4f' : q > 0.35 ? '#ff8a1f' : '#fff'} pop={f > hit ? Math.exp(-(f - hit) / 5) : 0} />
  </>;
};
