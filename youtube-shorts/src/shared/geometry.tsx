import React from 'react';
import * as THREE from 'three';

type M = THREE.Material | THREE.Material[];
export const Mesh: React.FC<{g: THREE.BufferGeometry; m: M; p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number]; noShadow?: boolean}> =
  ({g, m, p, r, s, noShadow}) => <mesh geometry={g} material={m} position={p} rotation={r} scale={s} castShadow={!noShadow} receiveShadow />;

/** Geeft vlakken die op het snijvlak z = 0 liggen een eigen materiaal */
export const cutGroups = (src: THREE.BufferGeometry) => {
  const g = src.index ? src.toNonIndexed() : src; g.clearGroups(); g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, a: number[] = [], b: number[] = [];
  for (let i = 0; i < P.count; i += 3) (N.getZ(i) > 0.95 && P.getZ(i) > -0.02 && P.getZ(i + 1) > -0.02 && P.getZ(i + 2) > -0.02 ? b : a).push(i, i + 1, i + 2);
  const o = [...a, ...b], out = new THREE.BufferGeometry();
  const pick = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, n: number) => { const f = new Float32Array(o.length * n); o.forEach((s, d) => { for (let k = 0; k < n; k++) f[d * n + k] = at.getComponent(s, k); }); return new THREE.BufferAttribute(f, n); };
  out.setAttribute('position', pick(P, 3)); out.setAttribute('normal', pick(N, 3)); out.setAttribute('uv', pick(U, 2));
  out.addGroup(0, a.length, 0); out.addGroup(a.length, b.length, 1);
  return out;
};
export const extrude = (s: THREE.Shape, depth: number, bevel = 0, curveSegments = 24) =>
  new THREE.ExtrudeGeometry(s, {depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments}).translate(0, 0, bevel);
export const hole = (s: THREE.Shape, x: number, y: number, r: number) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); };
export const gear = (teeth: number, r: number, h: number, depth: number, bore = 0) => {
  const s = new THREE.Shape(), st = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) for (const [f, q] of [[0, 0], [0.18, h], [0.42, h], [0.6, 0]] as const) {
    const a = (i + f) * st, x = Math.cos(a) * (r + q), y = Math.sin(a) * (r + q); i + f === 0 ? s.moveTo(x, y) : s.lineTo(x, y);
  }
  if (bore) hole(s, 0, 0, bore);
  return extrude(s, depth, 0.02).translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
};
export const cyl = (r: number, len: number, seg = 48) => { // langs de x-as, met kleine afschuining
  const c = Math.min(0.025, r * 0.2);
  return new THREE.LatheGeometry([[0, -len / 2], [r - c, -len / 2], [r, -len / 2 + c], [r, len / 2 - c], [r - c, len / 2], [0, len / 2]].map(([x, y]) => new THREE.Vector2(x, y)), seg).rotateZ(-Math.PI / 2);
};

