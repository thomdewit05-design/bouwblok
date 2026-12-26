import React, {useMemo} from 'react';
import * as THREE from 'three';
import {cyl, extrude, Mesh} from '../../../src/shared/geometry';
import {hash, lerp, smooth, type V3} from '../../../src/shared/math';
import {metal, once} from '../../../src/shared/materials';
import {Droplets, Smoke} from '../../../src/shared/Particles';
import {Stream, useOil} from '../../../src/shared/Oil';
import {COOL} from './Cylinder';

// Radiateur met de bovenste slang naar de motor. Op de plek BURST scheurt de slang open.
const HOSE: V3[] = [[1.75, 2.55, -1.7], [1.75, 2.6, -1.1], [1.6, 2.35, 0.1], [0.75, 1.55, 1.15], [-0.6, 0.75, 1.3], [-1.6, 0.35, 0.75], [-2.35, 0.25, 0.5], [-2.8, 0.25, 0.45]];
const curve = () => once('hoseCurve', () => new THREE.CatmullRomCurve3(HOSE.map((p) => new THREE.Vector3(...p))));
const BU = 0.47, HR = 0.36, W = 5.2, H = 5.0, TUBES = 17;
export const BURST: V3 = [0.42, 1.36, 1.6];
const rounded = (w: number, h: number, d: number, r: number) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); return extrude(s, d, 0.06).translate(0, 0, -d / 2); };
const G = () => once('radGeo', () => ({
  tank: rounded(W + 0.3, 0.95, 0.95, 0.25), frame: new THREE.BoxGeometry(0.16, H, 0.8), neck: cyl(HR - 0.05, 0.7, 40), clamp: cyl(HR + 0.045, 0.16, 48), screw: new THREE.CylinderGeometry(0.07, 0.07, 0.3, 6), cap: new THREE.CylinderGeometry(0.36, 0.4, 0.26, 24), house: rounded(1.1, 1.3, 1.2, 0.3), block: rounded(3.6, 5.6, 3, 0.2), rib: new THREE.BoxGeometry(0.12, 4.8, 0.14), floor: new THREE.PlaneGeometry(26, 16).rotateX(-Math.PI / 2), puddle: new THREE.CircleGeometry(1, 90).rotateX(-Math.PI / 2), bolt: new THREE.CylinderGeometry(0.13, 0.13, 0.16, 6),
  lip: new THREE.TorusGeometry(1, 0.2, 10, 40),
}));
/** Radiateurkern: platte buizen met gevouwen koelribben ertussen. temp(y 0..1, onder..boven) kleurt de buizen */
const Core: React.FC<{hot: number; shift: number}> = ({hot, shift}) => {
  const {tubes, fins} = useMemo(() => {
    const g = new THREE.BoxGeometry(0.11, H, 0.62, 1, 40, 1), n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const t = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({color: '#8b9099', metalness: 0.9, roughness: 0.4}), TUBES), M = new THREE.Matrix4();
    const mat = t.material as THREE.MeshStandardMaterial; const u = {uHot: {value: 0}, uShift: {value: 0}}; mat.userData.u = u;
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vY;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vY=position.y/${H.toFixed(1)}+.5;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vY; uniform float uHot,uShift;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n float pu=.7+.3*sin(vY*26.+uShift*3.); totalEmissiveRadiance+=mix(vec3(.0,.3,.21),vec3(1.5,.24,.02),smoothstep(.25,.95,vY))*uHot*pu;'); };
    for (let i = 0; i < TUBES; i++) t.setMatrixAt(i, M.makeTranslation((i / (TUBES - 1) - 0.5) * W, 0, 0));
    const rows = 58, f = new THREE.InstancedMesh(new THREE.BoxGeometry(W / (TUBES - 1), 0.018, 0.56), metal('alu'), rows * (TUBES - 1)), Q = new THREE.Quaternion(), E = new THREE.Euler(), O = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < TUBES - 1; i++) for (let r = 0; r < rows; r++) f.setMatrixAt(i * rows + r, M.compose(new THREE.Vector3(((i + 0.5) / (TUBES - 1) - 0.5) * W, ((r + 0.5) / rows - 0.5) * H, 0), Q.setFromEuler(E.set(0, 0, r % 2 ? 0.24 : -0.24)), O));
    t.castShadow = t.receiveShadow = f.receiveShadow = true; return {tubes: t, fins: f};
  }, []);
  const u = (tubes.material as THREE.Material).userData.u; u.uHot.value = hot; u.uShift.value = shift;
  return <><primitive object={tubes} /><primitive object={fins} /></>;
};
const Hose: React.FC<{bulge: number; clear: number; flow: number; open: number}> = ({bulge, clear, flow, open}) => {
  const q = Math.round(bulge * 50) / 50, g = G(), c = curve();
  const tube = useMemo(() => (r: number, b: number) => { const t = new THREE.TubeGeometry(c, 140, r, 40, false), P = t.attributes.position, N = t.attributes.normal, U = t.attributes.uv; for (let i = 0; i < P.count; i++) { const k = b * 0.26 * Math.exp(-(((U.getX(i) - BU) / 0.075) ** 2)); P.setXYZ(i, P.getX(i) + N.getX(i) * k, P.getY(i) + N.getY(i) * k, P.getZ(i) + N.getZ(i) * k); } t.computeVertexNormals(); return t; }, [c]);
  const skin = useMemo(() => tube(HR, q), [tube, q]); React.useEffect(() => () => skin.dispose(), [skin]);
  const core = once('hoseCore', () => tube(HR - 0.06, 0));
  const rubber = once('hoseRubber', () => { const m = metal('dark').clone(); m.color.set('#17191c'); m.metalness = 0; m.roughness = 0.85; m.bumpScale = 1.1; return m; });
  const glass = once('hoseGlass', () => new THREE.MeshPhysicalMaterial({color: '#cfe9e4', roughness: 0.05, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false, envMapIntensity: 1.6}));
  const fluid = useOil({age: 0.1, color: COOL, flow, scale: 2.2, amp: 0.02, bump: 0.24, glow: 0.6});
  const hole = once('hoseHole', () => new THREE.MeshBasicMaterial({color: '#04130f'})), ends = [0.045, 0.955];
  return (
    <group>
      <Mesh g={skin} m={clear > 0.5 ? glass : rubber} noShadow={clear > 0.5} />{clear > 0.5 && <mesh geometry={core} material={fluid} />}
      {ends.map((e) => { const p = c.getPointAt(e), t = c.getTangentAt(e), qn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), t); return <group key={e} position={p} quaternion={qn}><Mesh g={g.clamp} m={metal('steel')} /><Mesh g={g.screw} m={metal('steel')} p={[0, HR + 0.1, 0]} r={[Math.PI / 2, 0, 0]} /></group>; })}
      {open > 0 && <group position={BURST} rotation={[-0.25, 0.12, 0.62]} scale={[0.52 * open, 0.17 * open, 1]}><mesh material={hole}><circleGeometry args={[1, 40]} /></mesh><mesh geometry={g.lip} material={rubber} scale={[1, 1, 0.5]} /></group>}
    </group>
  );
};
/** Kogelbaan van een straal, afgekapt op de vloer */
const FLOOR = -3.6;
const arc = (v: V3, len: number): V3[] => { const T = (v[1] + Math.sqrt(v[1] ** 2 + 2 * 9 * (BURST[1] - FLOOR))) / 9 * Math.max(0.04, len); return Array.from({length: 9}, (_, i) => { const t = (i / 8) * T; return [BURST[0] + v[0] * t, BURST[1] + v[1] * t - 4.5 * t * t, BURST[2] + v[2] * t] as V3; }); };
const JETS: [V3, number][] = [[[1.0, 3.2, 1.9], 0.13], [[-1.2, 2.3, 2.3], 0.1], [[0.1, 1.2, 2.9], 0.12]];
/** since = frames sinds het knappen (negatief = nog heel) */
export const RadiatorBay: React.FC<{since: number; bulge?: number; clear?: number; hot?: number; flow?: number; air?: number}> = ({since, bulge = 0, clear = 0, hot = 0, flow = 0, air = 0}) => {
  const g = G(), on = since >= 0, t = since / 30, press = on ? lerp(1, 0.55, smooth(10, 70, since)) : 0, cast = metal('cast');
  const drop = useOil({age: 0.1, color: COOL, flow: 0, along: 'pos', axis: [0, 0, 0], amp: 0, bump: 0, glow: 0.5}), pud = useOil({age: 0.15, color: COOL, flow: since * 0.03, along: 'pos', axis: [1, 0, 0.4], scale: 1.1, amp: 0.03, bump: 0.22, opacity: 0.92, glow: 0.35});
  const streaks = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({color: new THREE.Color(0.5, 1.1, 1.3), transparent: true, opacity: 0.2, depthWrite: false}), 60); m.frustumCulled = false; return m; }, []);
  const M = new THREE.Matrix4(); for (let i = 0; i < 60; i++) { M.makeScale(0.014, 0.014, 0.5 + hash(i) * 1.1); M.setPosition((hash(i + 1) - 0.5) * W, (hash(i + 2) - 0.5) * H, 5 - ((hash(i + 3) * 9 + air * (0.8 + hash(i + 4) * 0.5)) % 9)); streaks.setMatrixAt(i, M); } streaks.instanceMatrix.needsUpdate = true;
  return (
    <group>
      <mesh geometry={g.floor} material={metal('dark')} position={[0, FLOOR, 0]} receiveShadow />
      <group position={[0, -0.45, -1.95]}>
        <Core hot={hot} shift={flow} /><Mesh g={g.tank} m={metal('alu')} p={[0, H / 2 + 0.45, 0]} /><Mesh g={g.tank} m={metal('alu')} p={[0, -H / 2 - 0.2, 0]} />
        {[-1, 1].map((s) => <Mesh key={s} g={g.frame} m={metal('steel')} p={[s * (W / 2 + 0.12), 0.1, 0]} />)}<Mesh g={g.cap} m={cast} p={[-1.5, H / 2 + 1.02, 0]} />
      </group>
      <Mesh g={g.neck} m={metal('alu')} p={[1.75, 2.55, -1.55]} r={[0, Math.PI / 2, 0]} />
      <Mesh g={g.block} m={cast} p={[-5.15, -0.85, -0.4]} />{[-1, 0, 1].map((i) => <Mesh key={i} g={g.rib} m={cast} p={[-4.2 + i * 0.5, -1.1, 1.12]} />)}<Mesh g={g.house} m={metal('alu')} p={[-3.4, 0.25, 0.45]} /><Mesh g={g.neck} m={metal('alu')} p={[-2.75, 0.25, 0.45]} />
      {[[-0.38, 0.48], [0.38, 0.48], [-0.38, -0.48], [0.38, -0.48]].map(([x, y]) => <Mesh key={`${x}${y}`} g={g.bolt} m={metal('steel')} p={[-3.4 + x, 0.25 + y, 1.1]} r={[Math.PI / 2, 0, 0]} />)}
      <Hose bulge={bulge} clear={clear} flow={flow} open={on ? smooth(-1, 3, since) : 0} />
      {air > 0 && <primitive object={streaks} />}
      {on && <>
        {JETS.map(([v, r], i) => { const w: V3 = [v[0] * (0.7 + 0.3 * press) + Math.sin(since * 0.9 + i * 2) * 0.12, v[1] * press, v[2] * (0.6 + 0.4 * press)]; return <Stream key={i} points={arc(w, smooth(-5, 10 + i * 2, since))} radius={r} seg={60} taper={(u) => 0.75 + 0.5 * u} look={{age: 0.1, color: COOL, flow: since * 0.55 + i * 7, amp: 0.22 * smooth(0, 10, since), bump: 0.2, scale: 1.6, glow: 0.5}} />; })}
        <Droplets frame={since} origin={() => BURST} dir={(s) => [(hash(s) - 0.45) * 1.7, 0.25 + hash(s + 1) * 0.85, 0.35 + hash(s + 2) * 0.6]} material={drop} speed={6.4 * press} rate={7} life={Math.min(26, since + 1)} size={0.085} />
        <Mesh g={g.puddle} m={pud} p={[0.5, FLOOR + 0.03, 3.1]} s={[3.4 * smooth(8, 90, since) + 0.01, 1, 1.9 * smooth(8, 90, since) + 0.01]} noShadow />
        <Smoke t={t + 1.2} sources={[BURST, [0.8, 1.8, 1.7], [0, 1.9, 1.5]]} amount={0.75 * smooth(0, 8, since)} count={44} size={1.7} rise={1.9} life={1.7} color="#b9cbc9" />
      </>}
    </group>
  );
};
