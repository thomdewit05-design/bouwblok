import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import {Stage} from '../../../src/shared/Stage';
import {clamp, hash, lerp, smooth, wobble} from '../../../src/shared/math';
import {useOil} from '../../../src/shared/Oil';
import {brushedTex, grainTex} from '../../../src/shared/materials';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';

const LEN = 16, NA = 170, NZ = 240, PLUG = -7.2;
const h3 = (x: number, y: number, z: number) => hash(x * 12.9 + y * 78.2 + z * 37.7);
const vn = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), s = (v: number) => v * v * (3 - 2 * v), u = s(x - xi), v = s(y - yi), w = s(z - zi);
  const q = (k: number) => lerp(lerp(h3(xi, yi, zi + k), h3(xi + 1, yi, zi + k), u), lerp(h3(xi, yi + 1, zi + k), h3(xi + 1, yi + 1, zi + k), u), v);
  return lerp(q(0), q(1), w);
};
/** Loopt vloeiend naar nul, zodat de prop zacht dichtgroeit */
const softMin = (r: number) => (r > 0.12 ? r : 0.12 * Math.exp((r - 0.12) / 0.12));
/** Vaste ruis per punt; alleen de dikte van de smurrie verandert met de tijd */
const field = () => { const a = new Float32Array((NA + 1) * (NZ + 1)); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) { const t = ((i % NA) / NA) * Math.PI * 2, z = -(j / NZ) * LEN, x = Math.cos(t), y = Math.sin(t);
  a[j * (NA + 1) + i] = vn(x * 1.5 + 9, y * 1.5 + 9, z * 0.9 + 40) * 0.6 + vn(x * 3.4 + 9, y * 3.4 + 9, z * 2.1 + 40) * 0.28 + vn(x * 8 + 9, y * 8 + 9, z * 5 + 90) * 0.12; } return a; };

const SludgeTube: React.FC<{clog: number; camZ: number}> = ({clog, camZ}) => {
  const {geo, noise, mat} = useMemo(() => {
    const g = new THREE.BufferGeometry(), n = (NA + 1) * (NZ + 1), idx: number[] = [], uv = new Float32Array(n * 2);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) { const k = j * (NA + 1) + i; uv[k * 2] = (i / NA) * 6; uv[k * 2 + 1] = (j / NZ) * 14; if (i < NA && j < NZ) idx.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    return {geo: g, noise: field(), mat: new THREE.MeshPhysicalMaterial({color: '#2b170b', roughness: 0.55, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.3, bumpMap: grainTex(), bumpScale: 2.5, side: THREE.DoubleSide, envMapIntensity: 0.8})};
  }, []);
  const lump = useMemo(() => { const g = new THREE.SphereGeometry(1, 90, 60), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 0.72 + 0.4 * vn(x * 2 + 9, y * 2 + 9, z * 2 + 9) + 0.16 * vn(x * 6 + 9, y * 6 + 9, z * 6 + 9); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; }, []);
  const P = geo.attributes.position as THREE.BufferAttribute;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NA; i++) {
    const k = j * (NA + 1) + i, t = ((i % NA) / NA) * Math.PI * 2, z = -(j / NZ) * LEN, low = 0.5 - 0.5 * Math.sin(t);
    const plug = Math.exp(-(((z - PLUG) / 1.15) ** 2)), th = clog * 1.25 * (noise[k] - 0.42 + low * 0.18) + clog * clog * plug * 1.25 + clog * 0.12 + 0.14 * smooth(0.45, 0.95, clog) - 0.09;
    const r = softMin(1.03 - Math.max(-0.1, Math.min(th, lerp(0.05 + 0.75 * noise[k], 2, smooth(0.8, 4.5, camZ - z))))); P.setXYZ(k, Math.cos(t) * r, Math.sin(t) * r, z);
  }
  P.needsUpdate = true; geo.computeVertexNormals();
  const g = 0.75 * smooth(0.55, 1, clog); // laatste klont die het gat sluit
  return <><mesh geometry={geo} material={mat} frustumCulled={false} receiveShadow />{g > 0 && <mesh geometry={lump} material={mat} position={[0, -0.02, PLUG + 0.95]} scale={[g, g, g * 0.6]} />}</>;
};

/** Camera in een oliekanaal dat dichtslibt tot de stroom stopt */
export const Sludge: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), sl = wordFrame(t, 'sludge'), bl = wordFrame(t, 'blocks'), ch = wordFrame(t, 'channels');
  const clog = (n: number) => 0.16 * smooth(0, 22, n) + 0.5 * smooth(sl - 16, bl, n) + 0.36 * smooth(bl - 4, ch + 8, n);
  let flow = 0; for (let n = 0; n < f; n++) flow += 0.13 * (1 - smooth(sl - 10, ch + 4, n));
  const c = clog(f), open = 1 - smooth(bl - 6, ch + 6, f), u = f / t.frames;
  const wall = useMemo(() => { const b = brushedTex().clone(); b.repeat.set(1, 6); b.needsUpdate = true; return new THREE.MeshStandardMaterial({color: '#b9bcc2', metalness: 1, roughness: 0.38, bumpMap: b, bumpScale: 1.2, side: THREE.BackSide}); }, []);
  const oil = useOil({age: lerp(0.5, 0.86, smooth(0, sl, f)), flow, along: 'pos', axis: [0, 0, 1], scale: 1.5, amp: 0.3, bump: 0.45, glow: 0.9, grime: 0.8});
  const lumps = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshPhysicalMaterial({color: '#140a05', roughness: 0.35, clearcoat: 1}), 46); m.frustumCulled = false; return m; }, []);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 46; i++) { const z = -((hash(i) * LEN + flow * (0.8 + hash(i + 9) * 0.5)) % LEN), a = -Math.PI / 2 + (hash(i + 3) - 0.5) * 2.3, r = 0.42 + hash(i + 4) * 0.3, s = (0.015 + hash(i + 5) * 0.035) * smooth(4, 30, f) * (0.001 + open); M.makeScale(s * 1.2, s, s * 1.5); M.setPosition(Math.cos(a) * r, Math.sin(a) * r * 0.85, z); lumps.setMatrixAt(i, M); }
  lumps.instanceMatrix.needsUpdate = true;
  return (
    <Stage shot={{pos: [0.08 + wobble(f / 30, 1) * 0.05, 0.3 + wobble(f / 30, 2) * 0.04, lerp(0.6, -1.9, u)], target: [0, -0.02, lerp(-6, -7.5, u)], fov: 66, roll: lerp(-0.12, 0.14, u)}} fx={{aperture: 0.7, focus: 4, exposure: 1.1, vignette: 0.75, bloom: 0.4}} lights={{key: 0, rim: 0, env: 0.3}}>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -LEN / 2 + 1]} material={wall}><cylinderGeometry args={[1, 1, LEN + 2, 96, 1, true]} /></mesh>
      {/* licht aan het eind, dat achter de prop verdwijnt */}
      <mesh position={[0, 0, -LEN]}><circleGeometry args={[1, 48]} /><meshBasicMaterial color={[2.2, 1.15, 0.4]} /></mesh>
      <pointLight position={[0, 0.1, -LEN + 1.5]} intensity={5} decay={1.5} color="#ffb060" />
      <pointLight position={[0, 0.25, -10.2]} intensity={2.2 * (0.25 + 0.75 * open)} decay={1.6} color="#ff8a30" />
      <pointLight position={[0.35, 0.6, lerp(0.4, -2.2, u)]} intensity={2.6} decay={1.5} color="#fff0dc" />
      <pointLight position={[-0.4, 0.4, lerp(-2.8, -4.6, u)]} intensity={2} decay={1.6} color="#ff7a24" />
      <mesh material={oil} rotation={[-Math.PI / 2, 0, 0]} position={[0, lerp(-0.42, -0.62, clamp(1 - open)), -LEN / 2]}><planeGeometry args={[2, LEN, 60, 260]} /></mesh>
      <primitive object={lumps} />
      <SludgeTube clog={c} camZ={lerp(0.6, -1.9, u)} />
    </Stage>
  );
};
