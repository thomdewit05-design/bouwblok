import React, {useMemo} from 'react';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {Mesh} from '../../../src/shared/geometry';
import {clamp, hash, lerp, smooth, type V3} from '../../../src/shared/math';
import {heatColor, once} from '../../../src/shared/materials';
import {NOISE} from '../../../src/shared/noise.glsl';

// Eigen blokpoppetje; 1 eenheid = 1 stud = 28 cm. Voeten op y = 0, kijkrichting +z, lengte ruim 5.
const box = (w: number, h: number, d: number, r = 0.1) => once(`rb:${w}:${h}:${d}:${r}`, () => new RoundedBoxGeometry(w, h, d, 5, r));
export const plastic = (color: string, rough = 0.32) => once(`pl:${color}:${rough}`, () => new THREE.MeshPhysicalMaterial({color, roughness: rough, clearcoat: 0.7, clearcoatRoughness: 0.18}));
export const SKIN = '#f0a060', SHIRT = '#12b886', PANTS = '#2f3fbf', HAIR = '#6b2d14';
export type Face = 'smile' | 'shock' | 'flat';
export type Pose = {legs?: [number, number]; arms?: [number, number]; out?: number; outs?: [number, number]; head?: V3; lean?: number};
/** Uiterlijk per video; zonder opgave het poppetje uit real-physics */
export type Look = {skin: string; shirt: string; pants: string; hair: string; trim: string; cap?: boolean};
const BASE: Look = {skin: SKIN, shirt: SHIRT, pants: PANTS, hair: HAIR, trim: '#ffd43b'};
const useSkin = (heat: number, l: Look) => {
  const m = useMemo(() => ({skin: plastic(l.skin).clone(), shirt: plastic(l.shirt).clone(), pants: plastic(l.pants).clone(), hair: plastic(l.hair).clone()}), [l]);
  for (const x of Object.values(m)) x.emissive.copy(heatColor(heat));
  return m;
};
const Head: React.FC<{face: Face; m: ReturnType<typeof useSkin>; cap?: boolean; mouth?: number; shades?: number; brow?: number}> = ({face, m, cap, mouth, shades, brow}) => {
  const black = plastic('#0b0b10', 0.2), white = once('eyeW', () => new THREE.MeshBasicMaterial({color: '#ffffff'})), wide = face === 'shock' ? 1.45 : 1;
  const eye = once('eye', () => new THREE.CapsuleGeometry(0.085, 0.13, 6, 16)), dot = once('dot', () => new THREE.SphereGeometry(0.032, 10, 8)), o = once('mO', () => new THREE.SphereGeometry(0.16, 24, 16)), arc = once('mA', () => new THREE.TorusGeometry(0.24, 0.045, 10, 30, Math.PI)), flat = once('mF', () => new THREE.CapsuleGeometry(0.045, 0.34, 6, 10).rotateZ(Math.PI / 2));
  return <group><Mesh g={box(1.22, 1.16, 1.16, 0.24)} m={m.skin} p={[0, 0.58, 0]} /><Mesh g={box(1.34, 0.42, 1.28, 0.16)} m={m.hair} p={[0, 1.1, -0.02]} /><Mesh g={box(1.34, 0.8, 0.36, 0.14)} m={m.hair} p={[0, 0.86, -0.48]} />{cap && <Mesh g={box(1.2, 0.14, 0.7, 0.06)} m={m.hair} p={[0, 1.0, 0.86]} />}
    {[-0.27, 0.27].map((x) => <group key={x} position={[x, 0.66, 0.585]} scale={[wide, wide, 0.4]}><Mesh g={eye} m={black} noShadow /><Mesh g={dot} m={white} p={[0.03, 0.07, 0.085]} noShadow /></group>)}
    {brow !== undefined && [-1, 1].map((s) => <Mesh key={s} g={box(0.36, 0.1, 0.1, 0.04)} m={m.hair} p={[s * 0.28, 0.9 + (face === 'shock' ? 0.06 : 0), 0.6]} r={[0, 0, -s * brow]} noShadow />)}
    {shades !== undefined && <group position={[0, 0.68 + shades, 0]}><Mesh g={box(1.1, 0.34, 0.12, 0.05)} m={black} p={[0, 0, 0.66]} /><Mesh g={box(1.3, 0.1, 1.0, 0.04)} m={black} p={[0, 0.1, 0.16]} /><Mesh g={box(0.3, 0.05, 0.02, 0.01)} m={white} p={[-0.22, 0.07, 0.725]} r={[0, 0, 0.5]} noShadow /></group>}
    {mouth !== undefined && mouth > 0.06 ? <group position={[0, 0.27, 0.565]} scale={[1.25 - mouth * 0.25, 0.25 + mouth * 0.95, 0.35]}><Mesh g={o} m={black} noShadow /><Mesh g={dot} m={plastic('#ff5d6c')} p={[0, -0.07, 0.1]} s={[3, 1.6, 3]} noShadow /></group> : face === 'shock' ? <Mesh g={o} m={black} p={[0, 0.29, 0.56]} s={[1, 1.15, 0.35]} noShadow /> : face === 'smile' ? <Mesh g={arc} m={black} p={[0, 0.4, 0.58]} r={[0, 0, Math.PI]} noShadow /> : <Mesh g={flat} m={black} p={[0, 0.3, 0.58]} noShadow />}
  </group>;
};
/** broken = seconden sinds de benen losschoten (undefined = heel) */
export const Blocky: React.FC<{pose?: Pose; face?: Face; squash?: number; broken?: number; twitch?: number; heat?: number; near?: number; look?: Look; mouth?: number; shades?: number; brow?: number}> = ({pose = {}, face = 'smile', squash = 0, broken, twitch = 0, heat = 0, near = 1, look = BASE, mouth, shades, brow}) => {
  const m = useSkin(heat, look), {legs = [0, 0], arms = [0, 0], out = 0, outs = [out, out], head = [0, 0, 0], lean = 0} = pose, b = broken, leg = box(0.96, 2, 0.98, 0.1), arm = box(0.9, 2, 0.94, 0.12);
  const hop = (t: number, T: number, h: number) => { if (t < T) { const p = t / T; return h * 4 * p * (1 - p); } const p = (t - T) / (T * 0.55); return p < 1 ? h * 0.22 * 4 * p * (1 - p) : 0; };
  let up = 2; if (b !== undefined) up = b < 0.2 ? 2 * (1 - (b / 0.2) ** 2) : hop(b - 0.2, 0.2, 0.5) * 0.7;
  const wob = b === undefined ? 0 : Math.sin(b * 17) * 0.13 * Math.exp(-b * 3) * smooth(0.12, 0.3, b);
  return (
    <group scale={[1 + squash * 0.22, 1 - squash * 0.3, 1 + squash * 0.22]}>
      {([-1, 1] as const).map((s, i) => {
        if (b === undefined) return <group key={s} position={[s * 0.5, 2, 0]} rotation={[legs[i], 0, 0]}><Mesh g={leg} m={m.pants} p={[0, -1, 0]} /></group>;
        const T = 0.52 + i * 0.1, e = 1 - Math.exp(-b * 5.5), k = 1 - Math.exp(-b * 6.5), end: V3 = s < 0 ? [-2.3 * near, 0.5, 3.2 * near] : [2.2 * near, 0.5, 2.9 * near];
        const lift = Math.max(0, Math.sin(twitch * Math.PI)) * 0.9;
        return <group key={s} position={[lerp(s * 0.55, end[0], e), lerp(1, end[1], clamp(b / T)) + hop(b, T, 2.6 + i * 0.8) + lift, lerp(0, end[2], e)]} rotation={[k * (Math.PI / 2 + Math.PI * 2 * (i ? 1 : -1)) + lift * 0.4, k * s * 0.55, 0]}><Mesh g={leg} m={m.pants} /></group>;
      })}
      <group position={[0, up, 0]} rotation={[lean, 0, wob]}>
        <Mesh g={box(2, 2, 1, 0.12)} m={m.shirt} p={[0, 1, 0]} />
        <Mesh g={box(2.04, 0.3, 1.04, 0.06)} m={plastic(look.trim)} p={[0, 1.2, 0]} /><Mesh g={box(2.04, 0.12, 1.04, 0.05)} m={plastic('#ffffff')} p={[0, 0.9, 0]} />
        {([-1, 1] as const).map((s, i) => <group key={s} position={[s * 1.47, 1.8, 0]} rotation={[arms[i], 0, s * outs[i]]}><Mesh g={arm} m={m.skin} p={[0, -0.8, 0]} /><Mesh g={box(0.98, 0.72, 1.02, 0.12)} m={m.shirt} p={[0, -0.12, 0]} /></group>)}
        <group position={[0, 2, 0]} rotation={head}><Head face={face} m={m} cap={look.cap} mouth={mouth} shades={shades} brow={brow} /></group>
      </group>
    </group>
  );
};
/** Plastic splinters; t in seconden sinds de klap */
export const Bits: React.FC<{t: number; n?: number; seed?: number; power?: number; colors?: string[]}> = ({t, n = 34, seed = 0, power = 1, colors = [PANTS, SHIRT, '#ffffff']}) => {
  if (t < 0) return null;
  return <>{Array.from({length: n}, (_, i) => { const h = (k: number) => hash(i * 7.3 + k + seed), a = h(0) * 6.283, v = (4 + h(1) * 9) * power, vy = (6 + h(2) * 13) * power, r = 0.07 + h(3) * 0.14, e = 1.6 * (1 - Math.exp(-t / 1.6)), T = vy / 22, y = Math.max(r, 0.4 + vy * t - 22 * t * t), k = Math.min(t, T * 1.15);
    return <Mesh key={i} g={box(1, 1, 1, 0.12)} m={plastic(colors[i % colors.length])} p={[Math.cos(a) * v * e * 0.5, y, Math.sin(a) * v * e * 0.5]} r={[k * 9 * h(4), k * 11 * h(5), 0]} s={[r, r, r]} />; })}</>;
};
/** Zwevend platform; bovenkant op y */
export const Platform: React.FC<{p: V3; w?: number; d?: number; color?: string; dent?: number; s?: number}> = ({p, w = 9, d = 9, color = '#7b3ff2', dent = 0, s = 1}) => {
  const glow = once(`gl:${color}`, () => new THREE.MeshBasicMaterial({color: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.15).multiplyScalar(1.7)}));
  if (s < 0.01) return null;
  return <group position={[p[0], p[1] - dent, p[2]]} scale={s}>
    <Mesh g={box(w, 1, d, 0.16)} m={plastic(color, 0.42)} p={[0, -0.5, 0]} /><Mesh g={box(w + 0.1, 0.12, d + 0.1, 0.05)} m={glow} p={[0, -0.72, 0]} noShadow />
    {useTiles(w, d).map(([x, z], i) => <Mesh key={i} g={box(1.7, 0.1, 1.7, 0.045)} m={plastic(color, 0.28)} p={[x, 0.0, z]} />)}
  </group>;
};
const useTiles = (w: number, d: number) => useMemo(() => { const o: [number, number][] = [], a = Math.floor((w - 0.5) / 1.95), b = Math.floor((d - 0.5) / 1.95); for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) o.push([(i - (a - 1) / 2) * 1.95, (j - (b - 1) / 2) * 1.95]); return o; }, [w, d]);
/** Lava met trage korst; de gloed komt van het materiaal zelf */
export const Lava: React.FC<{t: number; y?: number; scale?: number; hole?: [number, number, number]}> = ({t, y = -8, scale = 1, hole = [0, 0, 0]}) => {
  const m = useMemo(() => new THREE.ShaderMaterial({uniforms: {uT: {value: 0}, uS: {value: 1}, uH: {value: new THREE.Vector3()}},
    vertexShader: 'varying vec3 vP; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `${NOISE} varying vec3 vP; varying float vD; uniform float uT,uS; uniform vec3 uH; void main(){ vec2 p=vP.xz*uS; vec2 q=vec2(n_fbm(vec3(p*.35,uT*.16)),n_fbm(vec3(p*.35+9.,uT*.13)));
      float n=n_fbm(vec3(p*.55+q*2.6+vec2(uT*.1,0.),uT*.12)); float ridge=1.-abs(n*2.-1.); float hot=smoothstep(.8,1.,ridge)+.16*smoothstep(.45,.75,n);
      float d=length(vP.xz-uH.xy); hot+=uH.z*exp(-pow((d-1.9)/.8,2.))*.8; hot=clamp(hot,0.,1.3);
      vec3 c=mix(vec3(.035,.008,.01),vec3(.75,.05,.006),smoothstep(0.,.45,hot)); c=mix(c,vec3(2.6,.62,.05),smoothstep(.4,1.,hot)); c*=.86+.28*n_v(vec3(p*7.,1.));
      gl_FragColor=vec4(mix(c,vec3(.05,.012,.02),smoothstep(28.,75.,vD)),1.); }`}), []);
  m.uniforms.uT.value = t; m.uniforms.uS.value = scale; m.uniforms.uH.value.set(...hole);
  return <mesh material={m} position={[0, y, -20]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[140, 110]} /></mesh>;
};
const COL = ['#18a5ff', '#ff3d81', '#ffc21a', '#7b3ff2', '#19c37d'];
/** Hindernisbaan op de achtergrond, zwevend boven de lava */
export const World: React.FC<{t: number; lavaY?: number; far?: number}> = ({t, lavaY = -8, far = 1}) => (
  <>
    <Lava t={t} y={lavaY} /><directionalLight position={[2, -8, 3]} intensity={0.9} color="#ff5a1c" />
    {far > 0 && Array.from({length: 15}, (_, i) => { const x = (i % 2 ? 1 : -1) * (6.5 + hash(i + 2) * 15), z = -9 - hash(i + 4) * 34; return <Platform key={i} p={[x, -4 + hash(i + 6) * 20 + Math.sin(t * 0.9 + i) * 0.4, z]} w={i % 3 ? 4.4 : 6.4} d={4.4} color={COL[i % 5]} />; })}
  </>
);
