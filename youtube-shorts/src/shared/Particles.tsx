import React, {useMemo} from 'react';
import * as THREE from 'three';
import {clamp, hash, type V3} from './math';
import {NOISE} from './noise.glsl';
import {heatColor, once} from './materials';

/** Rook: zachte plakkaten die opstijgen. t is een vrije tijd in seconden, mag ook negatief zijn. */
export const Smoke: React.FC<{t: number; sources: V3[]; count?: number; amount?: number; size?: number; rise?: number; life?: number; color?: string; seed?: number}> =
({t, sources, count = 60, amount = 1, size = 1.6, rise = 1.7, life = 2.4, color = '#8b8f96', seed = 0}) => {
  const {geo, mat} = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1);
    g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
    g.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3));
    g.instanceCount = count;
    const m = new THREE.ShaderMaterial({transparent: true, depthWrite: false, uniforms: {uColor: {value: new THREE.Color()}},
      vertexShader: `attribute vec4 aPos; attribute vec3 aFx; varying vec2 vUv; varying vec3 vFx; void main(){ vUv=uv-.5; vFx=aFx; float c=cos(aFx.y),s=sin(aFx.y); vec4 mv=modelViewMatrix*vec4(aPos.xyz,1.); mv.xy+=mat2(c,-s,s,c)*position.xy*aPos.w; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${NOISE} varying vec2 vUv; varying vec3 vFx; uniform vec3 uColor; void main(){ float r=length(vUv)*2.; float n=n_fbm(vec3(vUv*4.5+vFx.z*9.,vFx.z*3.+vFx.y)); float a=smoothstep(1.,.15,r+(n-.5)*1.1)*smoothstep(1.,.75,r); 
       float lit=.35+.9*smoothstep(.3,.75,n)+vUv.y*.5; gl_FragColor=vec4(uColor*lit+vec3(1.,.42,.1)*max(0.,vUv.x)*.25,a*vFx.x); if(gl_FragColor.a<.004) discard; }`});
    return {geo: g, mat: m};
  }, [count]);
  mat.uniforms.uColor.value.set(color);
  const P = geo.attributes.aPos as THREE.InstancedBufferAttribute, F = geo.attributes.aFx as THREE.InstancedBufferAttribute;
  for (let i = 0; i < count; i++) {
    const cyc = t / life + i / count, n = Math.floor(cyc), a = cyc - n, id = i * 31.7 + (((n % 50) + 50) % 50) * 7.3 + seed;
    const s = sources[Math.floor(hash(id) * sources.length) % sources.length], age = a * life;
    P.setXYZW(i, s[0] + (hash(id + 1) - 0.5) * 0.7 + (hash(id + 2) - 0.5) * age * 1.1 + Math.sin(age * 2 + i) * 0.12,
      s[1] + rise * age * (0.7 + hash(id + 3) * 0.6), s[2] + (hash(id + 4) - 0.5) * 0.6 + (hash(id + 5) - 0.3) * age * 0.6, size * (0.35 + a * 1.4) * (0.7 + hash(id + 6) * 0.6));
    F.setXYZ(i, 0.42 * amount * clamp(a * 7) * (1 - a) ** 1.3, hash(id + 7) * 6.28 + a * (hash(id + 8) - 0.5) * 2, hash(id + 9));
  }
  P.needsUpdate = F.needsUpdate = true;
  return <mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={10} />;
};

/** Vonken: elk vonkje volgt een kogelbaan die alleen van het framenummer afhangt */
export const Sparks: React.FC<{frame: number; origin: (seed: number) => V3; dir: V3; spread?: number; speed?: number; rate?: number; life?: number; seed?: number; size?: number; gravity?: number; burstAt?: number; burst?: number}> =
({frame, origin, dir, spread = 0.5, speed = 7, rate = 10, life = 16, seed = 0, size = 0.014, gravity = 9, burstAt, burst: bang = 0}) => {
  const max = Math.ceil(24 * life) + bang;
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(once('sparkGeo', () => new THREE.SphereGeometry(1, 8, 6)), new THREE.MeshBasicMaterial({color: '#fff'}), max);
    m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; return m;
  }, [max]);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), C = new THREE.Color();
  let k = 0;
  for (let b = 0; b < life; b++) {
    const born = Math.floor(frame) - b, burst = 0.35 + hash(born * 3.1 + seed) * 1.3;
    for (let j = 0; j < (born === burstAt ? bang : Math.min(24, rate * burst)) && k < max; j++) {
      const id = born * 41.3 + j * 7.7 + seed * 13, age = (frame - born + hash(id)) / 30, lf = (life / 30) * (0.35 + hash(id + 1) * 0.65);
      if (age > lf) continue;
      const o = origin(id + 2), v0 = speed * (0.35 + hash(id + 3) * 0.9);
      const v = new THREE.Vector3(dir[0] + (hash(id + 4) - 0.5) * 2 * spread, dir[1] + (hash(id + 5) - 0.5) * 2 * spread, dir[2] + (hash(id + 6) - 0.5) * 2 * spread).normalize().multiplyScalar(v0);
      const p = new THREE.Vector3(o[0] + v.x * age, o[1] + v.y * age - gravity * 0.5 * age * age, o[2] + v.z * age);
      v.y -= gravity * age;
      const f = 1 - age / lf;
      Q.setFromUnitVectors(X, v.clone().normalize());
      M.compose(p, Q, new THREE.Vector3(Math.max(size, v.length() * 0.017 * (0.4 + f)), size * (0.2 + f * 0.28), size * (0.2 + f * 0.28)));
      mesh.setMatrixAt(k, M); mesh.setColorAt(k, C.setRGB(7 * f + 2, 3.6 * f * f + 0.5, 1.1 * f * f * f)); k++;
    }
  }
  mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true;
  return <primitive object={mesh} />;
};
export {heatColor};

/** Druppels die van draaiende delen worden geslingerd */
export const Droplets: React.FC<{frame: number; origin: (seed: number) => V3; dir: (seed: number) => V3; material: THREE.Material; speed?: number; rate?: number; life?: number; size?: number; seed?: number; gravity?: number}> =
({frame, origin, dir, material, speed = 3, rate = 3, life = 22, size = 0.05, seed = 0, gravity = 9}) => {
  const max = Math.ceil(rate * life);
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(once('dropGeo', () => new THREE.SphereGeometry(1, 14, 10)), material, max); m.frustumCulled = false; return m; }, [max, material]);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0); let k = 0;
  for (let b = 0; b < life; b++) for (let j = 0; j < rate; j++) {
    const id = (Math.floor(frame) - b) * 17.3 + j * 5.1 + seed, age = (frame - Math.floor(frame) + b + hash(id)) / 30, o = origin(id + 1), d = dir(id + 2), v0 = speed * (0.4 + hash(id + 3) * 0.8);
    const v = new THREE.Vector3(d[0] * v0, d[1] * v0, d[2] * v0), p = new THREE.Vector3(o[0] + v.x * age, o[1] + v.y * age - gravity * 0.5 * age * age, o[2] + v.z * age);
    v.y -= gravity * age; Q.setFromUnitVectors(X, v.clone().normalize());
    const r = size * (0.35 + hash(id + 4) ** 2) * Math.min(1, age * 14) * (1 - (b / life) ** 4), st = 1 + v.length() * 0.09;
    M.compose(p, Q, new THREE.Vector3(r * st, r / Math.sqrt(st), r / Math.sqrt(st))); mesh.setMatrixAt(k++, M);
  }
  mesh.count = k; mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};
