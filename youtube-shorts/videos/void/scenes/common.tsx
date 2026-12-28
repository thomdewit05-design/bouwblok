import React, {useMemo} from 'react';
import * as THREE from 'three';
import {FONT, SAFE} from '../../../src/shared/Subtitles';
import {hash, jitter, lerp, smooth, wobble, type V3} from '../../../src/shared/math';
import {NOISE} from '../../../src/shared/noise.glsl';
import type {Shot} from '../../../src/shared/Stage';
import {Platform, type Look} from '../../real-physics/scenes/Blocky';

export const LOOK: Look = {skin: '#f2b27a', shirt: '#ff6a1f', pants: '#23252f', hair: '#1f7be0', trim: '#ffffff', cap: true};
export const COLD = {rimColor: '#18e0c8', key: 1.7, keyPos: [7, 17, 13] as V3, env: 0.95};
export const GOLD = '#ffb01f', RED = '#ff2f6d';
// Echte waarden van het spel: 196,2 studs/s² en 500 studs diep; 1 stud = 28 cm
export const G = 196.2, DEPTH = 500, T_FALL = Math.sqrt((2 * DEPTH) / G); // 2,26 s
const OUTLINE = Array.from({length: 24}, (_, i) => `${(Math.cos(i * 0.2618) * 8).toFixed(1)}px ${(Math.sin(i * 0.2618) * 8).toFixed(1)}px 0 #0a0a0c`).join(',') + ',0 14px 40px rgba(0,0,0,.9)';
export const Big: React.FC<{text: string; unit?: string; color?: string; pop?: number; size?: number; left?: number; width?: number}> = ({text, unit, color = '#fff', pop = 0, size = 180, left = SAFE.left, width = SAFE.width}) => (
  <div style={{position: 'absolute', top: 225, left, width, textAlign: 'center', whiteSpace: 'nowrap', fontFamily: FONT, fontSize: size, lineHeight: 1, color, textShadow: OUTLINE, transform: `scale(${1 + pop * 0.16})`}}>{text}{unit && <span style={{fontSize: size * 0.5, marginLeft: 18}}>{unit}</span>}</div>
);
/** De grens waar het spel alles wist: een ondoorzichtig vlak met een gloeiend raster */
export const DeletePlane: React.FC<{y?: number; t: number; hit?: number; cell?: number; power?: number}> = ({y = 0, t, hit = -1, cell = 2, power = 1}) => {
  const m = useMemo(() => new THREE.ShaderMaterial({uniforms: {uT: {value: 0}, uHit: {value: -1}, uC: {value: 2}, uP: {value: 1}}, side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vP; varying float vD; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vec4 mv=viewMatrix*w; vD=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `${NOISE} varying vec3 vP; varying float vD; uniform float uT,uHit,uC,uP; void main(){ vec2 p=vP.xz/uC, g=abs(fract(p-.5)-.5), w=fwidth(p); vec2 l=smoothstep(w*1.2+.035,w*.2,g); float line=max(l.x,l.y), halo=exp(-min(g.x,g.y)*13.);
      float d=length(vP.xz), n=n_v(vec3(floor(p+.5),floor(uT*3.))), ring=uHit<0.?0.:exp(-pow((d-uHit*17.)/1.1,2.))*exp(-uHit*1.5), core=uHit<0.?0.:exp(-d*d/3.)*exp(-uHit*1.1);
      vec3 c=vec3(.02,.004,.016)+vec3(1.9,.07,.45)*(line*1.1+halo*.2)*(.65+.5*n)+vec3(.5,.02,.14)*step(.82,n)*.35+vec3(1.7,.2,.55)*ring+vec3(1.0,.2,.45)*core;
      c*=uP; gl_FragColor=vec4(mix(c,vec3(.006,.004,.012),smoothstep(26.,72.,vD)),1.); }`}), []);
  m.uniforms.uT.value = t; m.uniforms.uHit.value = hit; m.uniforms.uC.value = cell; m.uniforms.uP.value = power;
  return <mesh material={m} position={[0, y, -10]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[150, 130]} /></mesh>;
};
/** Blokjes in de leegte; dist = gevallen afstand, stretch = hoe lang de strepen zijn */
export const Sky: React.FC<{dist: number; stretch?: number; n?: number; near?: boolean}> = ({dist, stretch = 0, n = 170, near = true}) => {
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n); m.frustumCulled = false; const c = new THREE.Color(); for (let i = 0; i < n; i++) m.setColorAt(i, c.set(['#2fe6cf', '#7d8cff', '#ffffff', '#ff4f9a'][i % 4]).multiplyScalar(0.35 + hash(i + 9) * 0.9)); return m; }, [n]);
  const M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const close = near && i % 6 === 0, a = hash(i) * 6.283, r = close ? 4.5 + hash(i + 1) * 5 : 9 + hash(i + 1) * 30, z = close ? -Math.abs(Math.sin(a)) * r : -4 - hash(i + 2) * 36, x = close ? Math.cos(a) * r : (hash(i + 3) - 0.5) * 56, s = 0.05 + hash(i + 4) * 0.13, L = 60, y = ((((hash(i + 5) * L + dist * (close ? 1 : 0.45)) % L) + L) % L) - L / 2;
    M.makeScale(s, s + stretch * (close ? 7 : 3) * (0.4 + hash(i + 6)), s); M.setPosition(x, y, z); mesh.setMatrixAt(i, M); }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};
/** Eilanden die voorbijschieten tijdens de val */
export const Isles: React.FC<{dist: number; n?: number}> = ({dist, n = 9}) => <>{Array.from({length: n}, (_, i) => { const L = 90, y = ((((i / n) * L + hash(i) * 6 + dist) % L) + L) % L - L / 2, x = (i % 2 ? 1 : -1) * (7.5 + hash(i + 3) * 9); return <Platform key={i} p={[x, y, -7 - hash(i + 5) * 16]} w={4.4} d={4.4} color={['#18e0c8', '#ffb01f', '#7d5cff'][i % 3]} />; })}</>;
/** Camera bij de grens; f = 0 is het frame waarop de voeten het vlak raken */
export const endShot = (f: number): Shot => {
  const t = f / 30, s = f >= 0 ? 0.13 * Math.exp(-f / 9) : 0, u = smooth(0, 50, f);
  return {pos: [-4.6 + u * 1.8 + wobble(t, 1) * 0.1 + jitter(f, 1) * s, 3.7 - u * 0.5 + wobble(t, 2) * 0.08 + jitter(f, 2) * s, 14.8 - u * 2.4], target: [0, 2.9 - u * 0.9 + jitter(f, 3) * s * 0.5, 0], fov: 41, roll: -0.035 + 0.02 * wobble(t, 4)};
};
export const arms = (f: number, a = -2.6, k = 0.35): [number, number] => [a + k * Math.sin(f * 0.75), a - k * Math.sin(f * 0.75 + 0.6)];
export const kick = (f: number, k = 0.35): [number, number] => [k * Math.sin(f * 0.6), -k * Math.sin(f * 0.6)];
export {lerp};
