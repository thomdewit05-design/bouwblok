import React, {useMemo} from 'react';
import * as THREE from 'three';
import {Mesh} from '../../../src/shared/geometry';
import {hash, lerp, smooth, type V3} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import type {Shot} from '../../../src/shared/Stage';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {plastic} from '../../real-physics/scenes/Blocky';

export const SUN = {rimColor: '#a8e6ff', key: 2.1, keyPos: [-8, 18, 23] as V3, env: 1.0};
export const BTN: V3 = [-0.8, 0, 0.3], HOLE: V3 = [2.3, 0, 0.3], HOME: V3 = [-3.7, 0, 0.8]; // knop, luik (plek van de pro), plek van de noob
const rb = (w: number, h: number, d: number, r: number) => once(`is${w}:${h}:${d}`, () => new RoundedBoxGeometry(w, h, d, 4, r));
const bx = (w: number, h: number, d: number) => once(`bx${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
const GLYPH: Record<string, string> = {};
Object.assign(GLYPH, {F: '1111110000111101000010000', R: '1111010001111101001010001', E: '1111110000111101000011111', C: '0111110000100001000001111', O: '0111010001100011000101110', I: '1111100100001000010011111', N: '1000111001101011001110001', S: '0111110000011100000111110'});
/** Bord met blokletters, knippert als de knop is ingedrukt */
const Sign: React.FC<{lit: number}> = ({lit}) => {
  const m = useMemo(() => {
    const p: [number, number][] = [], S = 0.24;
    ['FREE', 'COINS'].forEach((w, row) => [...w].forEach((c, i) => [...GLYPH[c]].forEach((v, k) => { if (v === '1') p.push([((i - (w.length - 1) / 2) * 6 + (k % 5) - 2) * S, (row ? -0.95 : 0.95) + (2 - Math.floor(k / 5)) * S]); })));
    const im = new THREE.InstancedMesh(new RoundedBoxGeometry(S * 0.94, S * 0.94, 0.2, 2, 0.04), new THREE.MeshStandardMaterial({color: '#ffd21f', roughness: 0.3, emissive: '#ff9d00', emissiveIntensity: 0.5}), p.length), M = new THREE.Matrix4();
    p.forEach(([x, y], i) => im.setMatrixAt(i, M.makeTranslation(x, y, 0))); im.frustumCulled = false; return im;
  }, []);
  (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + lit * 1.2;
  return <group position={[BTN[0], 8.1, -3.6]}><Mesh g={rb(8.0, 4.4, 0.5, 0.2)} m={plastic('#5b2bd1', 0.35)} /><Mesh g={rb(8.4, 4.8, 0.3, 0.2)} m={plastic('#ffffff', 0.35)} p={[0, 0, -0.15]} /><primitive object={m} position={[0, 0, 0.3]} />
    {[-3, 3].map((x) => <Mesh key={x} g={rb(0.4, 6.4, 0.4, 0.08)} m={plastic('#ffffff', 0.4)} p={[x, -5, -0.2]} />)}</group>;
};
const Sky: React.FC<{t: number}> = ({t}) => {
  const {sky, clouds} = useMemo(() => {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(44, 40, 30), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h=normalize(vP).y; vec3 c=mix(vec3(.42,.74,.85),vec3(.08,.4,.8),smoothstep(-.1,.3,h)); c=mix(c,vec3(.02,.17,.55),smoothstep(.2,.75,h)); gl_FragColor=vec4(c,1.); }'}));
    const m = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 3, 0.16), new THREE.MeshStandardMaterial({color: '#ffffff', roughness: 0.95, emissive: '#7fb4d8', emissiveIntensity: 0.45}), 80); m.frustumCulled = false; return {sky, clouds: m};
  }, []);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 80; i++) { const g = Math.floor(i / 4), a = hash(g + 40) * 6.283, r = 24 + hash(g + 41) * 13, s = 2.4 + hash(i + 42) * 3; M.makeScale(s * 1.6, s * 0.6, s); M.setPosition(Math.cos(a) * r + ((i % 4) - 1.5) * 2.6 + Math.sin(t * 0.14 + g) * 1.4, (g % 2 ? -9 + hash(g + 43) * 6 : 6 + hash(g + 43) * 14) + hash(i + 44) * 1.3, Math.sin(a) * r); clouds.setMatrixAt(i, M); }
  clouds.instanceMatrix.needsUpdate = true;
  return <><primitive object={sky} /><primitive object={clouds} /></>;
};
/** press: knop ingedrukt 0..1, open: luik open 0..1 (mag doorveren) */
export const Island: React.FC<{t: number; press?: number; open?: number}> = ({t, press = 0, open = 0}) => {
  const grass = plastic('#35b84b', 0.6), dirt = plastic('#8a5230', 0.8), dome = once('dome', () => new THREE.SphereGeometry(1.15, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2)), base = once('pbase', () => new THREE.CylinderGeometry(1.35, 1.6, 2.2, 48)), ring = once('pring', () => new THREE.TorusGeometry(1.25, 0.14, 14, 60).rotateX(Math.PI / 2)), dark = plastic('#20130c', 0.9);
  const parts: [number, number, number, number][] = [[-4.1, 0, 9.8, 12], [5.9, 0, 4.2, 12], [2.3, 3.9, 3, 4.2], [2.3, -3.6, 3, 4.8]];
  return <><Sky t={t} />
    {parts.map(([x, z, w, d], i) => <group key={i}><Mesh g={bx(w, 0.9, d)} m={grass} p={[x, -0.45, z]} /><Mesh g={bx(w, 4.6, d)} m={dirt} p={[x, -3.2, z]} /></group>)}
    <Mesh g={bx(3.1, 0.4, 3.1)} m={dark} p={[2.3, -5.3, 0.3]} />
    {([-1, 1] as const).map((s) => <group key={s} position={[2.3 + s * 1.5, -0.06, 0.3]} rotation={[0, 0, s * open * 1.5]}><Mesh g={rb(1.47, 0.14, 2.94, 0.04)} m={plastic('#2fa645', 0.55)} p={[-s * 0.75, 0, 0]} /></group>)}
    {Array.from({length: 26}, (_, i) => { const x = -8.6 + hash(i + 60) * 16, z = hash(i + 61) > 0.45 ? 2.4 + hash(i + 62) * 3.2 : -5.5 + hash(i + 62) * 3; if (z > 0 && x > -0.5 && x < 5.5) return null; return <group key={i} position={[x, 0, z]} rotation={[0.08 * Math.sin(t * 2 + i), 0, 0]}><Mesh g={rb(0.12, 0.5, 0.12, 0.03)} m={plastic('#2a9a3e')} p={[0, 0.25, 0]} /><Mesh g={rb(0.34, 0.2, 0.34, 0.06)} m={plastic(['#ff5da2', '#ffe14d', '#ffffff'][i % 3])} p={[0, 0.52, 0]} /></group>; })}
    <group position={BTN}><Mesh g={base} m={plastic('#e9ecf4', 0.3)} p={[0, 1.1, 0]} /><Mesh g={ring} m={plastic('#ffc21a', 0.25)} p={[0, 2.2, 0]} /><group position={[0, 2.2 - press * 0.42, 0]} scale={[1, 0.72, 1]}><Mesh g={dome} m={plastic('#ff1c1c', 0.16)} /></group></group>
    <Sign lit={press * (0.5 + 0.5 * Math.sin(t * 22))} />
  </>;
};
/** Munten die neervallen en blijven liggen; take 0..1 zuigt ze naar de noob */
export const Coins: React.FC<{s: number; n?: number; take?: number; to?: V3}> = ({s, n = 70, take = 0, to = [HOME[0], 3, HOME[2]]}) => {
  const g = once('coin', () => new THREE.CylinderGeometry(0.42, 0.42, 0.13, 28)), hub = once('coinHub', () => new THREE.CylinderGeometry(0.27, 0.27, 0.17, 24)), gold = once('gold', () => new THREE.MeshStandardMaterial({color: '#ffc21a', metalness: 0.35, roughness: 0.25, emissive: '#a05a00', emissiveIntensity: 0.45}));
  return <>{Array.from({length: n}, (_, i) => {
    const h = (k: number) => hash(i * 5.7 + k + 300), t = s - h(0) * 1.5, k = smooth(h(6) * 0.5, h(6) * 0.5 + 0.5, take); if (t < 0 || k >= 1) return null;
    const x = HOME[0] - 2.8 + h(1) * 5.0, z = -2 + h(2) * 6, T = Math.sqrt(13 / 24), b = t - T, y = b < 0 ? 13 - 24 * t * t : 0.08 + Math.abs(Math.sin(Math.min(b, 0.75) / 0.375 * Math.PI)) * (b < 0.375 ? 1.3 : b < 0.75 ? 0.4 : 0), spin = b < 0.75 ? t * (7 + 6 * h(3)) : 0;
    const settle = smooth(0.3, 0.75, b);
    return <group key={i} position={[lerp(x, to[0], k), lerp(y, to[1], k), lerp(z, to[2], k)]} rotation={[lerp(spin % 6.283, 0, settle) + take * 9 * k, 0, lerp(1.2, 0, settle)]} scale={1 - k * 0.7}><Mesh g={g} m={gold} /><Mesh g={hub} m={gold} /></group>;
  })}</>;
};
/** Totaal: noob, knop en pro in beeld */
export const two = (u: number, dx = 0): Shot => ({pos: [lerp(-2.6, -1.4, u) + dx, lerp(4.4, 4.0, u), lerp(21.5, 20, u)], target: [-0.75 + dx, 4.6, 0], fov: 42, roll: lerp(0.02, -0.01, u)});
export const near = (x: number, u: number, side = 1, dist = 9, up = 0): Shot => ({pos: [x + side * lerp(2.6, 1.6, u), 4.4 + up, 0.6 + dist - 0.7 * u], target: [x + side * 0.1, 3.45 + up, 0.4], fov: 42, roll: side * lerp(0.035, 0, u)});
/** Kijkt schuin naar beneden naar het luik */
export const pit = (u: number, side = 1): Shot => ({pos: [HOLE[0] + side * lerp(2.4, 1.4, u), 2.9, lerp(9.8, 8.9, u)], target: [HOLE[0], 0.55, 0.3], fov: 42, roll: side * 0.03});
