import React, {useMemo} from 'react';
import * as THREE from 'three';
import {Mesh} from '../../../src/shared/geometry';
import {hash, lerp, smooth, type V3} from '../../../src/shared/math';
import {once} from '../../../src/shared/materials';
import type {SceneTiming} from '../../../src/shared/timing';
import type {Shot} from '../../../src/shared/Stage';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Blocky, plastic, Platform, type Face, type Look, type Pose} from '../../real-physics/scenes/Blocky';

export const NOOB: Look = {skin: '#f2b27a', shirt: '#21b573', pants: '#3a4fc4', hair: '#6b2d14', trim: '#ffe14d'};
export const PRO: Look = {skin: '#d99a66', shirt: '#e0322f', pants: '#23252f', hair: '#17181f', trim: '#ffffff', cap: true};
export const DUSK = {rimColor: '#ff8a5c', key: 2.0, keyPos: [-7, 17, 24] as V3, env: 1.1};
export const SPOT = 4.4, HIT = -0.2, STAND = 14; // plek op de schijf, raakhoek van de balk, midden van het startplatform
const rb = (w: number, h: number, d: number, r: number) => once(`ar${w}:${h}:${d}`, () => new RoundedBoxGeometry(w, h, d, 4, r));
/** Schemerlucht met blokwolken */
const Heaven: React.FC<{t: number}> = ({t}) => {
  const {sky, clouds} = useMemo(() => {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(44, 40, 30), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h=normalize(vP).y; vec3 c=mix(vec3(.85,.24,.13),vec3(.42,.07,.3),smoothstep(-.12,.16,h)); c=mix(c,vec3(.07,.035,.26),smoothstep(.1,.55,h)); c=mix(c,vec3(.2,.05,.24),smoothstep(-.05,-.5,h)); gl_FragColor=vec4(c,1.); }'}));
    const m = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 3, 0.16), new THREE.MeshStandardMaterial({color: '#f7a9b8', roughness: 0.9, emissive: '#7a2850', emissiveIntensity: 0.55}), 96); m.frustumCulled = false; return {sky, clouds: m};
  }, []);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) { const g = Math.floor(i / 4), a = hash(g) * 6.283, r = 21 + hash(g + 1) * 15, k = i % 4, s = 2.4 + hash(i + 2) * 3.4, low = g % 3 !== 0; M.makeScale(s * 1.5, s * 0.55, s); M.setPosition(Math.cos(a) * r + (k - 1.5) * 2.6 + Math.sin(t * 0.12 + g) * 1.2, (low ? -11 + hash(g + 3) * 5 : 9 + hash(g + 3) * 13) + hash(i + 4) * 1.4, Math.sin(a) * r + (hash(i + 5) - 0.5) * 3); clouds.setMatrixAt(i, M); }
  clouds.instanceMatrix.needsUpdate = true;
  return <><primitive object={sky} /><primitive object={clouds} /></>;
};
/** Schijf met één draaiende balk; hoek 0 wijst naar de speler (+z) */
export const Arena: React.FC<{ang: number; t: number; eye?: number}> = ({ang, t}) => {
  const disc = once('disc', () => new THREE.CylinderGeometry(6.4, 6.1, 1.1, 72)), ring = once('ringD', () => new THREE.TorusGeometry(6.35, 0.1, 10, 90).rotateX(Math.PI / 2)), inner = once('ringI', () => new THREE.TorusGeometry(SPOT, 0.06, 8, 80).rotateX(Math.PI / 2)), post = once('post', () => new THREE.CylinderGeometry(0.7, 0.85, 3, 40)), cap = once('capP', () => new THREE.SphereGeometry(0.72, 32, 20)), glow = once('discGlow', () => new THREE.MeshBasicMaterial({color: new THREE.Color(0.5, 1.7, 1.9)}));
  return <><Heaven t={t} />
    <Mesh g={disc} m={plastic('#4b56d8', 0.4)} p={[0, -0.55, 0]} /><Mesh g={ring} m={glow} noShadow /><Mesh g={inner} m={plastic('#8f97ff', 0.4)} p={[0, 0.02, 0]} noShadow />
    <Mesh g={post} m={plastic('#2b2d3a', 0.3)} p={[0, 1.5, 0]} /><group rotation={[0, ang, 0]}><Mesh g={cap} m={plastic('#ff3030', 0.2)} p={[0, 3, 0]} />
      {Array.from({length: 6}, (_, i) => <Mesh key={i} g={rb(0.8, 0.8, 1.02, 0.12)} m={plastic(i % 2 ? '#ffffff' : '#ff2626', 0.25)} p={[0, 1.75, 1.05 + i]} />)}<Mesh g={rb(1.0, 1.0, 0.5, 0.14)} m={plastic('#ffc21a', 0.25)} p={[0, 1.75, 6.7]} /></group>
    <Platform p={[0, 0, STAND]} w={8} d={6} color="#ffb01f" /><Platform p={[0, 1, -13]} w={6} d={5} color="#19c37d" />
    <Mesh g={rb(0.2, 5, 0.2, 0.06)} m={plastic('#ffffff')} p={[0, 3.5, -13]} /><Mesh g={rb(2.4, 1.5, 0.14, 0.05)} m={plastic('#ffe14d')} p={[1.25, 5.2, -13]} r={[0, 0.15 * Math.sin(t * 4), 0]} />
  </>;
};
/** Hoe ver de mond open staat, gelijk met de woorden */
export const talk = (t: SceneTiming, f: number) => { const s = (f + t.from + 0.5) / 30, w = t.words.find((x) => s >= x.start && s < x.end - 0.03); if (!w) return 0; const p = (s - w.start) / Math.max(0.08, w.end - w.start), n = Math.max(1, Math.round(w.text.length / 3.5)); return 0.25 + 0.75 * Math.abs(Math.sin(p * Math.PI * n)); };
export type ActorProps = {look: Look; p: V3; ry?: number; pose?: Pose; face?: Face; mouth?: number; shades?: number; brow?: number; squash?: number; r?: V3};
export const Actor: React.FC<ActorProps> = ({look, p, ry = 0, r = [0, 0, 0], ...rest}) => <group position={p} rotation={[0, ry, 0]}><group rotation={r}><Blocky look={look} {...rest} /></group></group>;
/** Met het hoofd in de vloer, benen in de lucht */
export const Stuck: React.FC<{look: Look; p: V3; ry?: number; f: number; kick?: number; land?: number}> = ({look, p, ry = 0, f, kick = 1, land = 1}) => (
  <group position={[p[0], p[1] + lerp(12, 3.75, land), p[2]]} rotation={[0, ry, Math.PI + 0.08 * Math.sin(f * 0.5) * kick]}><Blocky look={look} face="shock" pose={{legs: [0.75 * Math.sin(f * 0.7) * kick, -0.75 * Math.sin(f * 0.7 + 0.8) * kick], arms: [0.3, 0.3], out: 0.9 + 0.12 * Math.sin(f * 0.6) * kick}} /></group>);
/** Weggemept; s = seconden sinds de klap */
export const Flying: React.FC<{look: Look; s: number; f: number; shades?: number; ry?: number}> = ({look, s, f, shades, ry = -Math.PI / 2}) => (
  <group position={[0.2 + 17 * s, 10.5 * s - 9 * s * s, SPOT + 1.5 * s]} rotation={[0, 0, -s * 9]}><group position={[0, 0, 0]} rotation={[0, ry, 0]}><Blocky look={look} face="shock" shades={shades} squash={0.7 * Math.exp(-s * 12)} pose={{arms: [-2.4 + Math.sin(f) * 0.4, -2.4 - Math.sin(f) * 0.4], out: 0.8, legs: [0.7 * Math.sin(f * 0.8), -0.7 * Math.sin(f * 0.8)]}} /></group></group>);
/** Vaste camera voor begin en eind, zodat de lus sluit */
export const wide = (f: number): Shot => { const u = smooth(-40, 30, f); return {pos: [lerp(-11.5, -10.6, u), lerp(4.4, 4.0, u), lerp(17.6, 16.8, u)], target: [lerp(-0.4, 1.0, u), 2.9, SPOT - 0.3], fov: 42, roll: 0.02}; };
/** Close-up op het startplatform; de draaiende balk blijft op de achtergrond zichtbaar */
export const close = (u: number, x = 0, side = 1, dist = 8.6, low = 0, up = 0): Shot => ({pos: [x + side * lerp(2.4, 1.5, u), 4.5 - low, STAND + dist - 0.7 * u], target: [x + side * 0.15, 3.35 - low * 0.1 + up, STAND - 0.4], fov: 42, roll: side * lerp(0.035, 0.0, u)});
export const film = (f: number) => { let s = 0; for (let n = 0; n < f; n++) s += lerp(0.35, 1, smooth(2, 14, n)); return s / 30; };
