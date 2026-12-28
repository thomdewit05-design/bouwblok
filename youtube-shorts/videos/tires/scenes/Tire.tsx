import React, {useMemo} from 'react';
import * as THREE from 'three';
import {cyl, extrude, Mesh} from '../../../src/shared/geometry';
import {clamp, hash, lerp, smooth} from '../../../src/shared/math';
import {brushedTex, grainTex, heatColor, heatTex, metal, once} from '../../../src/shared/materials';

// Een band die echt vervormt. As langs x, middelpunt in de oorsprong; de weg ligt op y = -H.
// Hoek phi loopt vanaf de onderkant naar achteren (z < 0). De doorsnede ligt op het vlak z = 0.
export const R = 4.4, RIM = 2.9, TW = 1.25;
type P2 = [number, number]; // [straal, x]
export type Form = {H: number; sep?: (phi: number) => number; ripple?: number; seed?: number};

const deform = (r: number, x: number, phi: number, f: Form, tread: boolean): P2 => {
  const c0 = Math.cos(phi), rg = c0 > 0.05 ? f.H / c0 : 99, c = Math.max(0, R - rg);
  const t = clamp((r - RIM - 0.08) / 0.85), hump = Math.sin(Math.PI * clamp((r - RIM) / 1.42)), side = smooth(0.55, 1.25, Math.abs(x));
  let rr = r - c * smooth(0, 1, t) ** 0.8 - (f.ripple ?? 0) * t * (0.5 + 0.5 * Math.sin(phi * 9 + (f.seed ?? 0))) * smooth(0.2, 1, Math.abs(phi));
  if (tread && f.sep) rr += f.sep(phi);
  return [rr, x + Math.sign(x) * side * hump * Math.min(1, c) * 0.95];
};
const mirror = (p: P2[]): P2[] => [...p, ...p.slice().reverse().filter(([, x]) => x !== 0).map(([r, x]) => [r, -x] as P2)];
const curve = (p: P2[], n: number): P2[] => new THREE.CatmullRomCurve3(p.map(([r, x]) => new THREE.Vector3(r, x, 0)), false, 'centripetal').getPoints(n).map((v) => [v.x, v.y]);
const PRO = () => once('tireProfile', () => {
  const out = curve(mirror([[2.93, -1.02], [3.02, -1.2], [3.3, -1.38], [3.6, -1.47], [3.85, -1.45], [4.02, -1.38], [4.11, -1.24], [4.14, -1.0], [4.15, -0.5], [4.15, 0]]), 90);
  const inn = curve(mirror([[2.93, -0.86], [3.1, -1.0], [3.35, -1.17], [3.6, -1.24], [3.78, -1.18], [3.9, -1.04], [3.94, -0.8], [3.96, 0]]), 70);
  // Loopvlak met vier diepe groeven
  const g = [-0.84, -0.3, 0.3, 0.84], top: P2[] = [[4.02, -1.4], [4.16, -1.33], [4.29, -1.18], [4.35, -1.04]];
  for (const x of g) top.push([4.39, x - 0.09], [4.375, x - 0.07], [4.24, x - 0.05], [4.24, x + 0.05], [4.375, x + 0.07], [4.39, x + 0.09]);
  top.push([4.35, 1.04], [4.29, 1.18], [4.16, 1.33], [4.02, 1.4]);
  const bot: P2[] = [[4.02, 1.4], [4.12, 1.26], [4.155, 1.0], [4.165, 0.4], [4.165, -0.4], [4.155, -1.0], [4.12, -1.26], [4.02, -1.4]];
  return {out, inn, top, bot};
});
/** Veegt een profiel rond van hoek a naar b en vervormt elk punt */
const sweep = (pro: P2[], a: number, b: number, n: number, f: Form, tread: boolean, flip = false) => {
  const m = pro.length, pos = new Float32Array((n + 1) * m * 3), uv = new Float32Array((n + 1) * m * 2), idx: number[] = [];
  for (let i = 0; i <= n; i++) { const phi = lerp(a, b, i / n), c = Math.cos(phi), s = Math.sin(phi);
    for (let j = 0; j < m; j++) { const [r, x] = deform(pro[j][0], pro[j][1], phi, f, tread), k = i * m + j; pos[k * 3] = x; pos[k * 3 + 1] = -r * c; pos[k * 3 + 2] = -r * s; uv[k * 2] = phi / (Math.PI * 2); uv[k * 2 + 1] = j / (m - 1);
      if (i < n && j < m - 1) flip ? idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m) : idx.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (b - a > 6.28) { const N = g.attributes.normal; for (let j = 0; j < m; j++) { const e = n * m + j, v = new THREE.Vector3(N.getX(j) + N.getX(e), N.getY(j) + N.getY(e), N.getZ(j) + N.getZ(e)).normalize(); N.setXYZ(j, v.x, v.y, v.z); N.setXYZ(e, v.x, v.y, v.z); } }
  return g;
};
/** Snijvlak bij hoek 0 (onder) of pi (boven) */
const cap = (pro: P2[], phi: number, f: Form, tread: boolean, z = 0) => {
  const s = new THREE.Shape(pro.map(([r, x]) => { const [q, y] = deform(r, x, phi, f, tread); return new THREE.Vector2(y, -q * Math.cos(phi)); }));
  return new THREE.ShapeGeometry(s).translate(0, 0, z);
};
// Texturen over de hele omtrek, zodat rollen alleen een verschuiving is
const tex = (key: string, w: number, h: number, fn: (u: number, v: number) => [number, number, number], srgb = false) => once(`tire:${key}`, () => {
  const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn((x + 0.5) / w, (y + 0.5) / h), i = (y * w + x) * 4; d[i] = c[0] * 255; d[i + 1] = c[1] * 255; d[i + 2] = c[2] * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
});
const g1 = (v: number): [number, number, number] => [v, v, v];
const sideOf = (v: number) => Math.min(v, 1 - v); // 0 = hiel, 0,5 = midden loopvlak
const sideBump = () => tex('sideBump', 2048, 128, (u, v) => { const s = sideOf(v), rib = s > 0.07 && s < 0.13 ? 0.5 + 0.5 * Math.sin(u * Math.PI * 2 * 150) : 0.5, ring = Math.abs(s - 0.155) < 0.007 || Math.abs(s - 0.225) < 0.007 ? 1 : 0.5; return g1(clamp(rib * 0.5 + ring * 0.5)); });
const sideMap = () => tex('sideMap', 2048, 128, (u, v) => { const s = sideOf(v), k = (u * 12) % 1, on = s > 0.172 && s < 0.205 && k > 0.2 && k < 0.62; return on ? [0.62, 0.62, 0.66] : [0.062, 0.062, 0.07]; }, true);
/** Warmte ontstaat waar het rubber het meest buigt: in de schouder en hoog in de wang */
const sideHeat = () => tex('sideHeat', 1024, 128, (u, v) => { const s = sideOf(v), n = 0.5 + 0.22 * Math.sin(u * 6.283 * 9 + 3 * Math.sin(u * 6.283 * 4)) + 0.18 * Math.sin(u * 6.283 * 23 + s * 40), k = Math.exp(-(((s - 0.27) / 0.075) ** 2)); return g1(clamp(k * (0.55 + 0.6 * n))); });
const treadBump = () => tex('treadBump', 2048, 128, (u, v) => { const x = (v - 0.5) * 2, a = (u * 74 + Math.abs(x) * 1.5 + (x > 0 ? 0.5 : 0)) % 1, b = (u * 74 + Math.abs(x) * 1.5 + 0.5) % 1; return g1(a < 0.17 ? 0 : b < 0.06 ? 0.45 : 1); });
const treadMap = () => tex('treadMap', 2048, 128, (u, v) => { const x = (v - 0.5) * 2, a = (u * 74 + Math.abs(x) * 1.5 + (x > 0 ? 0.5 : 0)) % 1; return a < 0.17 ? [0.02, 0.02, 0.025] : [0.085, 0.085, 0.095]; }, true);
const braid = () => tex('braid', 256, 256, (u, v) => { const a = Math.abs(Math.sin((u * 10 + v * 10) * Math.PI)), b = Math.abs(Math.sin((u * 10 - v * 10) * Math.PI)); return g1(Math.max(a ** 3, b ** 3 * 0.8)); });
/** Eigen materialen per band, omdat de textuur meedraait */
const useMats = () => useMemo(() => {
  const mk = (map: THREE.Texture, bump: THREE.Texture, scale: number) => { const m = new THREE.MeshStandardMaterial({color: '#ffffff', map: map.clone(), bumpMap: bump.clone(), bumpScale: scale, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, emissiveMap: heatTex(), envMapIntensity: 1.2}); return m; };
  const steel = new THREE.MeshStandardMaterial({color: '#b98d55', bumpMap: braid().clone(), bumpScale: 5, map: braid().clone(), roughness: 0.42, metalness: 0.85, side: THREE.DoubleSide, emissiveMap: heatTex()});
  for (const t of [steel.bumpMap!, steel.map!]) { t.repeat.set(26, 3); t.needsUpdate = true; }
  const inner = new THREE.MeshStandardMaterial({color: '#141417', roughness: 0.8, side: THREE.DoubleSide, bumpMap: grainTex(), bumpScale: 0.6, emissiveMap: heatTex()});
  const cut = new THREE.MeshStandardMaterial({color: '#4a4a54', roughness: 0.7, side: THREE.DoubleSide, emissiveMap: heatTex(), bumpMap: grainTex(), bumpScale: 0.8}), cutT = cut.clone(); cutT.color.set('#2c2c34');
  const wire = new THREE.MeshStandardMaterial({color: '#e0a860', metalness: 0.9, roughness: 0.35, side: THREE.DoubleSide, bumpMap: brushedTex(), bumpScale: 0.3});
  return {side: Object.assign(mk(sideMap(), sideBump(), 6), {emissiveMap: sideHeat()}), tread: mk(treadMap(), treadBump(), 14), steel, inner, cut, cutT, wire};
}, []);
const useGeo = (make: () => THREE.BufferGeometry[], deps: React.DependencyList) => { const g = useMemo(make, deps); React.useEffect(() => () => g.forEach((x) => x.dispose()), [g]); return g; }; // eslint-disable-line
export type TireLook = {H: number; roll: number; cut?: boolean; heat?: number; bare?: boolean; sep?: (phi: number) => number; sepKey?: number; ripple?: number; capAt?: number};
export const Tire: React.FC<TireLook> = ({H, roll, cut = false, heat = 0, bare = false, sep, sepKey = 0, ripple = 0, capAt = 0}) => {
  const m = useMats(), p = PRO(), f: Form = {H, sep, ripple, seed: Math.round(roll * 3)}, a = cut ? 0 : -Math.PI, b = Math.PI, n = cut ? 150 : 260;
  const [out, inn, top, bot] = useGeo(() => [sweep(p.out, a, b, n, f, false), sweep(p.inn, a, b, n, f, false, true), sweep(p.top, a, b, n * 2, f, true), sweep(p.bot, a, b, n, f, true)], [H, cut, sepKey, ripple, f.seed]);
  const layers = (z: number) => [0.08, 0.13].map((d) => [...[-1.08, -0.6, 0, 0.6, 1.08].map((x) => [4.14 - d - 0.02 * Math.abs(x) + 0.018, x] as P2), ...[1.08, 0.6, 0, -0.6, -1.08].map((x) => [4.14 - d - 0.02 * Math.abs(x) - 0.018, x] as P2)]).map((q) => cap(q, capAt, f, false, z));
  const caps = useGeo(() => cut ? [cap([...p.out, ...p.inn.slice().reverse()], capAt, f, false), cap([...p.top, ...p.bot], capAt, f, true), ...layers(0.006)] : [], [H, cut, sepKey, capAt]);
  const off = -roll / (Math.PI * 2); for (const x of [m.side, m.tread]) { x.map!.offset.x = off; x.bumpMap!.offset.x = off; } m.steel.map!.offset.x = m.steel.bumpMap!.offset.x = off * 26;
  // Rubber gloeit in het echt niet: dit is een warmtebeeld, het heetst in de schouders
  m.side.emissive.copy(heatColor(heat)); m.inner.emissive.copy(heatColor(heat * 0.72)); m.steel.emissive.copy(heatColor(heat * 0.55)); m.tread.emissive.copy(heatColor(heat * 0.3)); m.cut.emissive.copy(heatColor(heat * 0.95)); m.cutT.emissive.copy(heatColor(heat * 0.6)); m.wire.emissive.copy(heatColor(heat * 0.8));
  const belt = useGeo(() => (bare || sep) ? [sweep(curve([[4.13, -1.2], [4.165, -0.9], [4.175, 0], [4.165, 0.9], [4.13, 1.2]], 14), a, b, n, f, false)] : [], [bare, !!sep, H, cut, ripple, f.seed]);
  return (
    <group>
      <Mesh g={out} m={m.side} /><Mesh g={inn} m={m.inner} />{belt[0] && <Mesh g={belt[0]} m={m.steel} />}
      {!bare && <><Mesh g={top} m={m.tread} />{sep && <Mesh g={bot} m={m.inner} />}</>}
      {cut && <><Mesh g={caps[0]} m={m.cut} />{!bare && <Mesh g={caps[1]} m={m.cutT} />}{caps.slice(2).map((g, i) => <Mesh key={i} g={g} m={m.wire} />)}</>}
    </group>
  );
};
const RG = () => once('tireRim', () => {
  const L = (pts: P2[], half: boolean) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), 160, 0, Math.PI * 2).rotateZ(-Math.PI / 2);
  const barrel: P2[] = [[2.9, -0.84], [3.2, -0.98], [3.24, -1.08], [3.16, -1.12], [2.86, -1.04], [2.8, -0.8], [2.62, -0.55], [2.55, 0], [2.62, 0.5], [2.8, 0.8], [2.86, 1.04], [3.16, 1.12], [3.24, 1.08], [3.2, 0.98], [2.9, 0.84], [2.72, 0.5], [2.66, 0], [2.72, -0.5], [2.9, -0.84]];
  const ring = curve(barrel, 200);
  const spoke = () => { const s = new THREE.Shape(); s.moveTo(-0.15, 0.5); s.lineTo(-0.1, 1.5); s.lineTo(-0.34, 2.78); s.lineTo(-0.16, 2.8); s.lineTo(0, 1.85); s.lineTo(0.16, 2.8); s.lineTo(0.34, 2.78); s.lineTo(0.1, 1.5); s.lineTo(0.15, 0.5); s.closePath(); return extrude(s, 0.26, 0.035).rotateY(Math.PI / 2).translate(0.62, 0, 0); };
  const sec = new THREE.ShapeGeometry(new THREE.Shape(ring.slice(0, -1).map(([r, x]) => new THREE.Vector2(x, -r))));
  return {barrel: L(ring, false), spoke: spoke(), hub: cyl(0.62, 0.55), cap: cyl(0.3, 0.12), nut: new THREE.CylinderGeometry(0.1, 0.1, 0.14, 6).rotateZ(Math.PI / 2), sec, disc: cyl(1.9, 0.16, 90), box: new THREE.BoxGeometry(1, 1, 1)};
});
export const Rim: React.FC<{roll: number; cut?: boolean; dark?: boolean}> = ({roll, cut = false}) => {
  const g = RG(), clip = once('rimClip', () => { const m = metal('dark').clone(); m.color.set('#4a4b55'); m.side = THREE.DoubleSide; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCz;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCz=position.z;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCz;').replace('#include <clipping_planes_fragment>', 'if(vCz>0.) discard;'); }; return m; });
  if (cut) return <><Mesh g={g.barrel} m={clip} /><Mesh g={g.sec} m={once('rimSec', () => { const m = metal('cut').clone(); m.side = THREE.DoubleSide; return m; })} /><Mesh g={g.sec} m={metal('cut', 0, THREE.DoubleSide)} s={[1, -1, 1]} /></>;
  return <group rotation={[roll, 0, 0]}><Mesh g={g.barrel} m={metal('alu', 0, THREE.DoubleSide)} />{Array.from({length: 9}, (_, i) => <Mesh key={i} g={g.spoke} m={metal('dark')} r={[(i / 9) * Math.PI * 2, 0, 0]} />)}<Mesh g={g.hub} m={metal('dark')} p={[0.5, 0, 0]} /><Mesh g={g.cap} m={metal('steel')} p={[0.82, 0, 0]} />{[0, 1, 2, 3, 4].map((i) => <Mesh key={i} g={g.nut} m={metal('steel')} p={[0.82, Math.cos(i * 1.2566) * 0.44, Math.sin(i * 1.2566) * 0.44]} />)}<Mesh g={g.disc} m={metal('cast')} p={[-0.2, 0, 0]} /></group>;
};
/** Stukken loopvlak die na de klap wegvliegen; t = seconden sinds de klap */
export const Chunks: React.FC<{t: number; H: number}> = ({t, H}) => {
  const m = useMats(), geos = useMemo(() => Array.from({length: 13}, (_, i) => { const w = 0.16 + hash(i * 3.1) * 0.17, g = sweep(PRO().top, Math.PI - w, Math.PI + w, 14, {H: 99}, true), b = sweep(PRO().bot, Math.PI - w, Math.PI + w, 14, {H: 99}, true); return [g.translate(0, -4.25, 0), b.translate(0, -4.25, 0)]; }), []);
  return <>{geos.map(([g, b], i) => {
    const a = (i / 13) * Math.PI * 2 + 0.3, up = Math.cos(a), fw = Math.sin(a), v = 7 + hash(i + 5) * 9, vx = (hash(i + 7) - 0.32) * 13;
    const y0 = 4.25 * up, z0 = 4.25 * fw, vy = up * v + 5 + hash(i + 3) * 4, vz = fw * v + (up > 0 ? 7 : -5); let y = y0 + vy * t - 11 * t * t; y = Math.max(y, -H + 0.12);
    return <group key={i} position={[vx * t, y, z0 + vz * t]} rotation={[a + t * (hash(i) - 0.3) * 13, t * (hash(i + 1) - 0.5) * 9, t * (hash(i + 2) - 0.5) * 11]}><Mesh g={g} m={m.tread} /><Mesh g={b} m={m.steel} /></group>;
  })}</>;
};
export const Ground: React.FC<{dist: number; streaks?: number; bumpZ?: number}> = ({dist, streaks = 1, bumpZ}) => {
  const {mat, dash, lines, stone} = useMemo(() => {
    const t = grainTex().clone(); t.repeat.set(6, 9); t.needsUpdate = true;
    const inst = (n: number, c: THREE.ColorRepresentation, o: number) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({color: c, transparent: true, opacity: o}), n); m.frustumCulled = false; return m; };
    const s = new THREE.Shape(); s.absarc(0, 0, 0.42, 0, Math.PI, false); s.closePath();
    return {mat: new THREE.MeshStandardMaterial({color: '#202127', roughness: 0.72, metalness: 0.1, bumpMap: t, bumpScale: 4, roughnessMap: t}), dash: inst(10, '#cfcfe0', 1), lines: inst(60, new THREE.Color(0.75, 0.45, 1.8), 0.45), stone: extrude(s, 7, 0.05).translate(0, 0, -3.5).rotateY(Math.PI / 2)};
  }, []);
  mat.bumpMap!.offset.y = (((dist / 90) * 9) % 1 + 1) % 1; const M = new THREE.Matrix4(), wrap = (z: number, L: number) => ((z % L) + L) % L - L * 0.72;
  for (let i = 0; i < 10; i++) { M.makeScale(0.42, 0.02, 4.2); M.setPosition(-4.6, 0.02, wrap(i * 9 - dist, 90)); dash.setMatrixAt(i, M); }
  for (let i = 0; i < 60; i++) { M.makeScale(0.02, 0.02, (2 + hash(i) * 6) * streaks); M.setPosition(-4 - hash(i + 1) * 18, 0.4 + hash(i + 2) * 13, wrap(hash(i + 3) * 90 - dist * (0.8 + hash(i + 4) * 0.5), 90)); lines.setMatrixAt(i, M); }
  dash.instanceMatrix.needsUpdate = lines.instanceMatrix.needsUpdate = true;
  return <><mesh material={mat} position={[0, 0, -15]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow><planeGeometry args={[60, 90]} /></mesh><primitive object={dash} />{streaks > 0.02 && <primitive object={lines} />}{bumpZ !== undefined && <Mesh g={stone} m={metal('cast')} p={[0, 0, bumpZ]} />}</>;
};
