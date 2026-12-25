import React, {useMemo} from 'react';
import * as THREE from 'three';
import {metal, once} from '../../../src/shared/materials';
import {useOil, type OilLook} from '../../../src/shared/Oil';

// Viercilinder-lijnmotor, opengewerkt op het vlak z = 0. De krukas ligt langs de x-as.
export const R = 0.75, ROD = 2.6, BORE = 0.8, PITCH = 2.3;
export const CYL_X = [-1.5, -0.5, 0.5, 1.5].map((k) => k * PITCH);
// Plaats in de viertaktcyclus (720°); ontstekingsvolgorde 1-3-4-2
export const CYCLE = [0, Math.PI, 3 * Math.PI, 2 * Math.PI];
const MAINS = [-2, -1, 0, 1, 2].map((k) => k * PITCH);
const CAM_Y = 6.04, CAM_RB = 0.24, CAM_LIFT = 0.2, HALF = 1.15;

/** Zuivere krukasmeetkunde: waar zit alles bij krukhoek a? */
export const kin = (a: number) => {
  const cy = R * Math.cos(a), cz = R * Math.sin(a), pistonY = cy + Math.sqrt(ROD * ROD - cz * cz);
  return {cy, cz, pistonY, rod: Math.atan2(-cz, pistonY - cy)};
};
const lobeR = (a: number) => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return CAM_RB + (d < HALF ? CAM_LIFT * Math.cos((d / HALF) * Math.PI / 2) ** 2 : 0); };
/** Hoe ver een vlakke klepstoter door de nok wordt weggedrukt */
const lift = (d: number) => { let m = 0; for (let i = -40; i <= 40; i++) { const a = (i / 40) * HALF; m = Math.max(m, lobeR(a) * Math.cos(a - Math.atan2(Math.sin(d), Math.cos(d)))); } return Math.max(0, m - CAM_RB); };

type M = THREE.Material | THREE.Material[];
export const Mesh: React.FC<{g: THREE.BufferGeometry; m: M; p?: [number, number, number]; r?: [number, number, number]; s?: [number, number, number]; noShadow?: boolean}> =
  ({g, m, p, r, s, noShadow}) => <mesh geometry={g} material={m} position={p} rotation={r} scale={s} castShadow={!noShadow} receiveShadow />;

/** Geeft vlakken die op het snijvlak z = 0 liggen een eigen materiaal */
const cutGroups = (src: THREE.BufferGeometry) => {
  const g = src.index ? src.toNonIndexed() : src; g.clearGroups(); g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, a: number[] = [], b: number[] = [];
  for (let i = 0; i < P.count; i += 3) (N.getZ(i) > 0.95 && P.getZ(i) > -0.02 && P.getZ(i + 1) > -0.02 && P.getZ(i + 2) > -0.02 ? b : a).push(i, i + 1, i + 2);
  const o = [...a, ...b], out = new THREE.BufferGeometry();
  const pick = (at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, n: number) => { const f = new Float32Array(o.length * n); o.forEach((s, d) => { for (let k = 0; k < n; k++) f[d * n + k] = at.getComponent(s, k); }); return new THREE.BufferAttribute(f, n); };
  out.setAttribute('position', pick(P, 3)); out.setAttribute('normal', pick(N, 3)); out.setAttribute('uv', pick(U, 2));
  out.addGroup(0, a.length, 0); out.addGroup(a.length, b.length, 1);
  return out;
};
const extrude = (s: THREE.Shape, depth: number, bevel = 0, curveSegments = 24) =>
  new THREE.ExtrudeGeometry(s, {depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments}).translate(0, 0, bevel);
const hole = (s: THREE.Shape, x: number, y: number, r: number) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); };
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

const G = () => once('engineGeo', () => {
  // blok: rechthoek met halfronde happen, langs y uitgerekt
  const slab = (r: number, y0: number, h: number) => {
    const s = new THREE.Shape(); s.moveTo(-4.85, 0);
    for (const x of CYL_X) { s.lineTo(x - r, 0); s.absarc(x, 0, r, Math.PI, 0, true); }
    s.lineTo(4.85, 0); s.lineTo(4.85, 1.55); s.lineTo(-4.85, 1.55); s.closePath();
    return cutGroups(extrude(s, h, 0, 40).rotateX(-Math.PI / 2).translate(0, y0, 0));
  };
  const half = (ri: number, ro: number, h: number) => {
    const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI, false); s.absarc(0, 0, ri, Math.PI, 0, true); s.closePath();
    return cutGroups(extrude(s, h, 0, 48).rotateX(-Math.PI / 2));
  };
  const bulk = () => {
    const s = new THREE.Shape(); s.moveTo(0, -0.95); s.lineTo(0, -0.43); s.absarc(0, 0, 0.43, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(0, 1.36); s.lineTo(1.5, 1.36); s.lineTo(1.5, -0.95); s.closePath();
    return cutGroups(extrude(s, 0.36, 0, 32).translate(0, 0, -0.18).rotateY(Math.PI / 2));
  };
  const shell = () => {
    const s = new THREE.Shape(); s.absarc(0, 0, 0.43, -Math.PI / 2, Math.PI / 2, false); s.absarc(0, 0, 0.385, Math.PI / 2, -Math.PI / 2, true); s.closePath();
    return extrude(s, 0.38, 0, 32).translate(0, 0, -0.19).rotateY(Math.PI / 2);
  };
  const head = () => {
    const s = new THREE.Shape(); s.moveTo(-4.85, 4.16); s.lineTo(4.85, 4.16); s.lineTo(4.85, 5.1); s.lineTo(-4.85, 5.1); s.closePath();
    for (const c of CYL_X) for (const d of [-0.38, 0.38]) {
      const h = new THREE.Path(), v = c + d; h.moveTo(v - 0.3, 4.18); h.lineTo(v - 0.27, 4.32); h.quadraticCurveTo(v - 0.16, 4.45, v - 0.16, 4.7); h.lineTo(v + 0.16, 4.7); h.quadraticCurveTo(v + 0.16, 4.45, v + 0.27, 4.32); h.lineTo(v + 0.3, 4.18); h.closePath(); s.holes.push(h);
    }
    for (const x of MAINS) hole(s, x * 0.985, 4.65, 0.17);
    return cutGroups(extrude(s, 1.55, 0, 10).translate(0, 0, -1.55));
  };
  const rod = () => {
    const s = new THREE.Shape(), w1 = 0.2, w2 = 0.13, r1 = 0.54, r2 = 0.3, a1 = Math.acos(w1 / r1), a2 = Math.acos(w2 / r2);
    s.absarc(0, 0, r1, a1, Math.PI - a1, true); // onderlangs om het grote oog
    s.quadraticCurveTo(-w1, r1 + 0.05, -w1 * 0.85, r1 + 0.35);
    s.lineTo(-w2, ROD - r2 - 0.12); s.absarc(0, ROD, r2, Math.PI + a2 * 0.8, -a2 * 0.8, true);
    s.lineTo(w2, ROD - r2 - 0.12); s.lineTo(w1 * 0.85, r1 + 0.35); s.quadraticCurveTo(w1, r1 + 0.05, r1 * Math.cos(a1), r1 * Math.sin(a1));
    hole(s, 0, 0, 0.36); hole(s, 0, ROD, 0.17);
    return extrude(s, 0.36, 0.03, 32).translate(0, 0, -0.18).rotateY(Math.PI / 2);
  };
  const web = () => {
    const s = new THREE.Shape(); s.absarc(0, R, 0.46, 0.15, Math.PI - 0.15, false);
    s.lineTo(-0.52, 0.05); s.lineTo(-0.98, -0.3); s.absarc(0, 0, 1.12, Math.PI + 0.28, -0.28, false); s.lineTo(0.52, 0.05); s.closePath();
    return extrude(s, 0.24, 0.03, 32).translate(0, 0, -0.12).rotateY(-Math.PI / 2);
  };
  const lobe = () => {
    const s = new THREE.Shape(); for (let i = 0; i < 90; i++) { const a = (i / 90) * 2 * Math.PI, r = lobeR(a), x = Math.sin(a) * r, y = Math.cos(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
    return extrude(s, 0.34, 0.02).translate(0, 0, -0.17).rotateY(-Math.PI / 2);
  };
  const L = (pts: number[][], seg = 64) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  class Helix extends THREE.Curve<THREE.Vector3> { getPoint(t: number, o = new THREE.Vector3()) { const a = t * Math.PI * 2 * 5.5; return o.set(Math.cos(a) * 0.17, t, Math.sin(a) * 0.17); } }
  const pr = 0.785;
  return {
    slab: slab(1.04, 1.6, 2.3), slabLow: slab(0.93, 1.35, 0.25), slabTop: slab(0.93, 3.9, 0.2), liner: half(BORE, 0.93, 2.82), bulk: bulk(), shell: shell(), head: head(), rod: rod(), web: web(), lobe: lobe(),
    piston: L([[0, -0.1], [pr - 0.13, -0.1], [pr - 0.1, -0.46], [pr, -0.46], [pr, 0.06], [pr - 0.05, 0.06], [pr - 0.05, 0.11], [pr, 0.11], [pr, 0.18], [pr - 0.05, 0.18], [pr - 0.05, 0.23], [pr, 0.23], [pr, 0.3], [pr - 0.05, 0.3], [pr - 0.05, 0.35], [pr, 0.35], [pr, 0.46], [pr - 0.04, 0.5], [0.45, 0.5], [0.3, 0.44], [0, 0.44]], 72),
    rings: new THREE.TorusGeometry(pr - 0.022, 0.024, 8, 72).rotateX(Math.PI / 2),
    pin: cyl(0.165, 1.25), crankpin: cyl(0.335, 0.62), main: cyl(0.38, 1.3), camshaft: cyl(0.14, 9.9), bush: cyl(0.2, 0.2),
    valve: L([[0, 0], [0.24, 0], [0.27, 0.03], [0.24, 0.07], [0.09, 0.2], [0.05, 0.36], [0.05, 1.56], [0, 1.56]], 32),
    bucket: L([[0, 0.14], [0.19, 0.14], [0.21, 0.12], [0.21, 0], [0.17, 0], [0.17, 0.1], [0, 0.1]], 32), spring: new THREE.TubeGeometry(new Helix(), 130, 0.026, 8),
    bolt: new THREE.CylinderGeometry(0.075, 0.075, 0.1, 6), box: new THREE.BoxGeometry(1, 1, 1),
    fly: gear(72, 1.4, 0.07, 0.26), flyIn: cyl(1.1, 0.34), g1: gear(18, 0.42, 0.07, 0.14), g2: gear(36, 0.84, 0.07, 0.14, 0.5), tube: cyl(0.13, 9.2), hub: cyl(0.2, 0.3), spoke: cyl(0.55, 0.08),
    bearing: new THREE.TorusGeometry(0.36, 0.02, 8, 40).rotateY(Math.PI / 2), film: cyl(0.4, 0.44), pool: new THREE.PlaneGeometry(9.5, 1.4, 60, 14).rotateX(-Math.PI / 2),
  };
});
const Chain: React.FC<{theta: number}> = ({theta}) => {
  const mesh = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.17, 0.1), metal('steel'), 110); m.castShadow = true; m.frustumCulled = false; return m; }, []);
  const r1 = 0.49, r2 = 0.91, D = CAM_Y, al = Math.asin((r2 - r1) / D), st = D * Math.cos(al), w1 = Math.PI - 2 * al, w2 = Math.PI + 2 * al;
  const total = 2 * st + r1 * w1 + r2 * w2, M = new THREE.Matrix4(), E = new THREE.Euler();
  for (let i = 0; i < 110; i++) {
    let s = ((((i / 110) * total + theta * r1) % total) + total) % total, y: number, z: number, a: number;
    // lus in het y-z-vlak: om het krukastandwiel, omhoog, om het nokkenastandwiel, omlaag
    if (s < r1 * w1) { a = -Math.PI + al + s / r1 + 0; y = r1 * Math.sin(a); z = r1 * Math.cos(a); a += Math.PI / 2; }
    else if ((s -= r1 * w1) < st) { a = -al; const t = s / st; const n = -al; y = r1 * Math.sin(n) * (1 - t) + (D + r2 * Math.sin(n)) * t; z = r1 * Math.cos(n) * (1 - t) + r2 * Math.cos(n) * t; a = Math.PI / 2 - al; }
    else if ((s -= st) < r2 * w2) { a = -al + s / r2; y = D + r2 * Math.sin(a); z = r2 * Math.cos(a); a += Math.PI / 2; }
    else { s -= r2 * w2; const n = Math.PI + al, t = s / st; y = (D + r2 * Math.sin(n)) * (1 - t) + r1 * Math.sin(n) * t; z = r2 * Math.cos(n) * (1 - t) + r1 * Math.cos(n) * t; a = -Math.PI / 2 + al; }
    M.makeRotationFromEuler(E.set(-a + Math.PI / 2, 0, 0)); M.setPosition(5.12, y, z); M.scale(new THREE.Vector3(i % 2 ? 1 : 0.55, 0.8, 1)); mesh.setMatrixAt(i, M);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return <primitive object={mesh} />;
};

export const Camshaft: React.FC<{theta: number; heat?: number; valves?: boolean; film?: THREE.Material}> = ({theta, heat = 0, valves = true, film}) => {
  const g = G(), steel = metal('steel', heat);
  return (
    <group>
      <Mesh g={g.camshaft} m={steel} p={[0, CAM_Y, 0]} r={[theta / 2, 0, 0]} />
      {MAINS.map((x) => <React.Fragment key={x}>
        <Mesh g={g.bush} m={metal('bronze')} p={[x, CAM_Y, 0]} />
        <Mesh g={g.box} m={metal('cast')} p={[x, 5.48, -0.5]} s={[0.22, 0.78, 1.2]} />
      </React.Fragment>)}
      {CYL_X.flatMap((cx, i) => [-1, 1].map((sd) => {
        const psi = (theta + CYCLE[i] - ((sd < 0 ? 250 : 470) * Math.PI) / 180) / 2 + Math.PI, l = lift(psi - Math.PI), x = cx + sd * 0.38;
        return <group key={`${i}${sd}`}>
          <Mesh g={g.lobe} m={steel} p={[x, CAM_Y, 0]} r={[psi, 0, 0]} />
          {film && <Mesh g={g.lobe} m={film} p={[x, CAM_Y, 0]} r={[psi, 0, 0]} s={[1.06, 1.07, 1.07]} noShadow />}
          {valves && <>
            <Mesh g={g.bucket} m={metal('alu')} p={[x, 5.66 - l, 0]} />
            <Mesh g={g.valve} m={steel} p={[x, 4.16 - l, 0]} />
            <Mesh g={g.spring} m={metal(sd < 0 ? 'bronze' : 'steel')} p={[x, 5.1, 0]} s={[1, 0.58 - l, 1]} />
          </>}
        </group>;
      }))}
    </group>
  );
};

export const Engine: React.FC<{theta: number; heat?: number; oil: OilLook; oilAmount?: number; children?: React.ReactNode}> = ({theta, heat = 0, oil, oilAmount = 1, children}) => {
  const g = G(), cast = metal('cast'), cut = metal('cut'), dark = metal('dark'), steel = metal('steel', heat), block: M = [cast, cut];
  const oilPos = useOil({...oil, along: 'pos', scale: 1.4, axis: [1, 0, 0], amp: 0.05, bump: 0.12});
  const oilTube = useOil({...oil, along: 'pos', scale: 2.2, axis: [1, 0, 0], amp: 0, bump: 0.05});
  const bolts = MAINS.flatMap((x) => [[x, 5.14, -0.75], [x, 5.14, -1.3]] as [number, number, number][]);
  return (
    <group>
      <Mesh g={g.slab} m={block} /><Mesh g={g.slabLow} m={block} /><Mesh g={g.slabTop} m={block} />
      <Mesh g={g.head} m={block} />
      <Mesh g={g.box} m={metal('bronze')} p={[0, 4.13, -0.78]} s={[9.72, 0.05, 1.56]} />
      {bolts.map((p, i) => <Mesh key={i} g={g.bolt} m={steel} p={p} />)}
      {/* carter en oliepan */}
      <Mesh g={g.box} m={cast} p={[0, 0, -1.55]} s={[9.7, 2.75, 0.12]} />
      <Mesh g={g.box} m={dark} p={[0, -2.42, -0.8]} s={[9.7, 0.08, 1.6]} /><Mesh g={g.box} m={dark} p={[0, -1.9, -1.55]} s={[9.7, 1.1, 0.12]} />
      <Mesh g={g.box} m={dark} p={[-4.82, -1.9, -0.8]} s={[0.08, 1.1, 1.6]} /><Mesh g={g.box} m={dark} p={[4.82, -1.9, -0.8]} s={[0.08, 1.1, 1.6]} />
      <Mesh g={g.box} m={cut} p={[0, -1.36, -1.5]} s={[9.8, 0.08, 0.2]} />
      {oilAmount > 0 && <>
        <mesh geometry={g.box} material={oilPos} position={[0, -2.38 + 0.36 * oilAmount, -0.75]} scale={[9.5, 0.72 * oilAmount, 1.46]} />
        <Mesh g={g.tube} m={oilTube} p={[0, 1.05, -1.33]} noShadow />
        {MAINS.map((x) => <Mesh key={x} g={g.box} m={oilTube} p={[x, 0.88, 0.0]} s={[0.09, 0.9, 0.03]} noShadow />)}
      </>}
      {/* kleppendeksel */}
      <Mesh g={g.box} m={dark} p={[0, 5.85, -1.5]} s={[9.7, 1.5, 0.1]} /><Mesh g={g.box} m={dark} p={[0, 6.62, -0.78]} s={[9.7, 0.1, 1.54]} />
      {MAINS.map((x) => <React.Fragment key={x}>
        <Mesh g={g.bulk} m={block} p={[x, 0, 0]} /><Mesh g={g.shell} m={metal('bronze')} p={[x, 0, 0]} />
        <Mesh g={g.main} m={steel} p={[x, 0, 0]} r={[theta, 0, 0]} />
      </React.Fragment>)}
      {CYL_X.map((x, i) => {
        const a = theta + CYCLE[i], k = kin(a);
        return <group key={i} position={[x, 0, 0]}>
          <Mesh g={g.liner} m={[metal('steel', heat * 0.4), cut]} p={[0, 1.3, 0]} />
          <group rotation={[a, 0, 0]}>
            <Mesh g={g.web} m={metal('cast', heat * 0.55)} p={[-0.43, 0, 0]} /><Mesh g={g.web} m={metal('cast', heat * 0.55)} p={[0.43, 0, 0]} />
            <Mesh g={g.crankpin} m={steel} p={[0, R, 0]} />
          </group>
          <group position={[0, k.cy, k.cz]} rotation={[k.rod, 0, 0]}>
            <Mesh g={g.rod} m={metal('steel', heat * 0.75)} /><Mesh g={g.bearing} m={metal('bronze')} p={[0.18, 0, 0]} />
            {[-1, 1].map((s) => <Mesh key={s} g={g.bolt} m={metal('steel')} p={[0, -0.36, s * 0.45]} s={[1, 2.6, 1]} />)}
          </group>
          <group position={[0, k.pistonY, 0]}>
            <Mesh g={g.piston} m={metal('alu', heat * 0.8)} /><Mesh g={g.pin} m={steel} />
            {[0.085, 0.205, 0.325].map((y) => <Mesh key={y} g={g.rings} m={metal('steel', heat)} p={[0, y, 0]} />)}
          </group>
        </group>;
      })}
      <Camshaft theta={theta} heat={heat * 0.4} />
      {/* vliegwiel en distributie: nokkenas draait precies half zo snel */}
      <group rotation={[theta, 0, 0]}><Mesh g={g.fly} m={metal('dark')} p={[-5.3, 0, 0]} /><Mesh g={g.flyIn} m={steel} p={[-5.3, 0, 0]} /><Mesh g={g.g1} m={steel} p={[5.12, 0, 0]} /><Mesh g={g.hub} m={steel} p={[5.15, 0, 0]} /></group>
      <group position={[5.12, CAM_Y, 0]} rotation={[theta / 2, 0, 0]}><Mesh g={g.g2} m={steel} /><Mesh g={g.spoke} m={metal('dark')} /><Mesh g={g.hub} m={steel} /></group>
      <Chain theta={theta} />
      {children}
    </group>
  );
};
export const engineGeo = G;
