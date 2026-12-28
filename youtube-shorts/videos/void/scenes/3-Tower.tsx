import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, lerp, smooth} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Blocky, plastic, Platform} from '../../real-physics/scenes/Blocky';
import {Big, COLD, DeletePlane, LOOK, Sky} from './common';

const FL = 40, H = 1.05; // veertig verdiepingen van 3,5 m = 140 m = 500 studs
/** Verdieping voor verdieping groeit een toren op tot de rand van het platform */
export const Tower: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), end = wordFrame(t, 'story') + 2, u = f / t.frames, done = FL * clamp((f - 3) / (end - 3)) ** 0.85;
  const {slab, win} = useMemo(() => { const a = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.06), plastic('#3c4a9c', 0.5), FL), b = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), FL * 8); a.frustumCulled = b.frustumCulled = false; a.castShadow = a.receiveShadow = true; b.setColorAt(0, new THREE.Color()); return {slab: a, win: b}; }, []);
  const M = new THREE.Matrix4(), C = new THREE.Color();
  for (let i = 0; i < FL; i++) { const p = clamp(done - i), drop = (1 - p) * 3, s = p > 0 ? 1 : 0; M.makeScale(9.4 * s, H * 0.96 * s, 9.4 * s); M.setPosition(0, (i + 0.5) * H + drop, 0); slab.setMatrixAt(i, M);
    for (let j = 0; j < 8; j++) { const side = j >= 4; M.makeScale((side ? 0.1 : 1.6) * s, 0.55 * s, (side ? 1.6 : 0.1) * s); const q = ((j % 4) - 1.5) * 2.15; M.setPosition(side ? 4.72 : q, (i + 0.5) * H + drop, side ? q : 4.72); win.setMatrixAt(i * 8 + j, M); const l = hash(i * 9 + j); win.setColorAt(i * 8 + j, C.set(l > 0.72 ? '#5fe8ff' : '#ffc46b').multiplyScalar(l < 0.25 ? 0.08 : 0.45 + l * 0.7)); } }
  slab.instanceMatrix.needsUpdate = win.instanceMatrix.needsUpdate = win.instanceColor!.needsUpdate = true;
  const glow = once('rulerGlow', () => new THREE.MeshBasicMaterial({color: new THREE.Color(2.4, 0.95, 0.12)}));
  return <>
    <Stage shot={{pos: [lerp(17, 27, smooth(0, 1, u)), lerp(12, 34, smooth(0, 0.85, u)), lerp(52, 63, u)], target: [3.8, lerp(17, 27.5, smooth(0, 0.42, u)), 0], fov: 46, roll: lerp(0.06, 0, u)}} fx={{aperture: 0.3, bloom: 0.6, flash: f === 0 ? 0.04 : 0}} lights={{...COLD, key: 14, keyPos: [22, 46, 32], env: 1.3}}>
      <Sky dist={0} near={false} /><DeletePlane t={f / 30} cell={3} /><primitive object={slab} /><primitive object={win} />
      <mesh material={glow} position={[8.2, FL * H * 0.5, 3]}><boxGeometry args={[0.16, FL * H, 0.16]} /></mesh>
      {Array.from({length: 11}, (_, i) => <mesh key={i} material={glow} position={[8.2, (i / 10) * FL * H, 3]}><boxGeometry args={[i % 5 ? 1 : 2, 0.16, 0.16]} /></mesh>)}
      <Platform p={[13, FL * H, 1]} w={6.4} d={6.4} color="#ffb01f" /><group position={[13.2, FL * H, 2]} scale={0.9} rotation={[0, 0.25, 0]}><Blocky look={LOOK} face={done > 39 ? 'shock' : 'flat'} pose={{head: [0.4, -0.3, 0], arms: done > 39 ? [-2.4 + 0.3 * Math.sin(f * 0.8), -2.4 - 0.3 * Math.sin(f * 0.8)] : [0, 0], out: 0.25}} /></group>
    </Stage>
    <Big text={`${Math.min(FL, Math.floor(done + 0.001))}`} unit="FLOORS" color="#5fe8ff" pop={f > end ? Math.exp(-(f - end) / 5) : 0} />
  </>;
};
