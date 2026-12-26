import React, {useMemo} from 'react';
import * as THREE from 'three';
import {TessellateModifier} from 'three/examples/jsm/modifiers/TessellateModifier.js';
import {cutGroups, cyl, extrude, Mesh} from '../../../src/shared/geometry';
import {clamp, smooth} from '../../../src/shared/math';
import {metal, once} from '../../../src/shared/materials';
import {NOISE} from '../../../src/shared/noise.glsl';
import {useOil} from '../../../src/shared/Oil';

// Eén cilinder, opengewerkt op het vlak z = 0. De bovenkant van het blok ligt op y = 0, de krukas langs z.
export const COOL = '#04a57a';
const CR = 0.9, ROD = 2.7, CRANK_Y = -4.3, W = 2.3, BOW = 0.3;
/** Bovenkant van de zuiger bij krukhoek a (0 = bovenste stand) */
export const pistonTop = (a: number) => CRANK_Y + CR * Math.cos(a) + Math.sqrt(ROD * ROD - (CR * Math.sin(a)) ** 2) + 0.62;
/** Kromtrekken van de kop: de bouten houden de randen vast, het midden komt omhoog */
const bow = (x: number, w: number) => w * BOW * Math.max(0, Math.cos((x / (W - 0.15)) * Math.PI / 2));
const HALF = 1.1;
const lobeR = (a: number) => { const d = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return 0.24 + (d < HALF ? 0.2 * Math.cos((d / HALF) * Math.PI / 2) ** 2 : 0); };
const lift = (d: number) => { let m = 0; for (let i = -30; i <= 30; i++) { const a = (i / 30) * HALF; m = Math.max(m, lobeR(a) * Math.cos(a - Math.atan2(Math.sin(d), Math.cos(d)))); } return Math.max(0, m - 0.24); };
const TILT = 0.414, VALVES = [[-1, 470], [1, 250]] as const; // inlaat links, uitlaat rechts

const G = () => once('coolCylGeo', () => {
  const halfRing = (ri: number, ro: number, h: number, y0: number) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI, false); s.absarc(0, 0, ri, Math.PI, 0, true); s.closePath(); return cutGroups(extrude(s, h, 0, 220).rotateX(-Math.PI / 2).translate(0, y0, 0)); };
  const slab = (r: number, h: number, y0: number) => { const s = new THREE.Shape(); s.moveTo(-W, 0); s.lineTo(-r, 0); s.absarc(0, 0, r, Math.PI, 0, true); s.lineTo(W, 0); s.lineTo(W, 2.1); s.lineTo(-W, 2.1); s.closePath(); return cutGroups(extrude(s, h, 0, 48).rotateX(-Math.PI / 2).translate(0, y0, 0)); };
  const cavity = (m: number) => [[1.42, 0], [1.42, 0.34], [1.86, 0.5], [1.86, 1.35], [1.14, 1.35], [1.14, 0]].map(([x, y]) => [x * m, y]);
  const head = () => {
    const c = Math.cos(TILT), n = Math.sin(TILT), pocket = (m: number) => { // klepkanaal, loodrecht op het schuine dak
      const at = (u: number, v: number) => [m * (0.5 + u * c + v * n), 0.28 - u * n + v * c];
      return [at(0.3, 0), at(0.22, 0.12), at(0.17, 0.5), at(-0.17, 0.5), at(-0.22, 0.12), at(-0.3, 0)];
    };
    const R = [[1, 0], [1, 0.06], ...pocket(1), [0, 0.5]], L = [...pocket(-1).reverse(), [-1, 0.06], [-1, 0]];
    const pts = [[-W, 0], ...cavity(-1), ...L.slice().reverse(), ...R.slice().reverse(), ...cavity(1).reverse(), [W, 0], [W, 1.75], [-W, 1.75]];
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath();
    let g: THREE.BufferGeometry = extrude(s, 2.1, 0).translate(0, 0, -2.1); g = g.index ? g.toNonIndexed() : g;
    return cutGroups(new TessellateModifier(0.22, 7).modify(g));
  };
  const cavCool = (m: number) => { const s = new THREE.Shape(); cavity(m).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return new TessellateModifier(0.3, 5).modify(extrude(s, 2.0, 0)).translate(0, 0, -2.03); };
  const L = (p: number[][], seg = 72) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const lobe = () => { const s = new THREE.Shape(); for (let i = 0; i < 90; i++) { const a = (i / 90) * 2 * Math.PI, r = lobeR(a); i ? s.lineTo(Math.sin(a) * r, Math.cos(a) * r) : s.moveTo(0, r); } return extrude(s, 0.4, 0.02).translate(0, 0, -0.2); };
  const rod = () => { const s = new THREE.Shape(); s.moveTo(-0.2, 0.3); s.lineTo(-0.13, ROD - 0.2); s.lineTo(0.13, ROD - 0.2); s.lineTo(0.2, 0.3); s.closePath(); return extrude(s, 0.3, 0.04).translate(0, 0, -0.15); };
  class Helix extends THREE.Curve<THREE.Vector3> { getPoint(t: number, o = new THREE.Vector3()) { const a = t * Math.PI * 9; return o.set(Math.cos(a) * 0.21, t, Math.sin(a) * 0.21); } }
  return {
    deck: slab(1.42, 0.35, -0.35), block: slab(1.5, 2.15, -2.5), low: slab(1.13, 0.5, -3.0), liner: halfRing(1.0, 1.14, 3.0, -3.0), jacket: halfRing(1.145, 1.495, 1, 0), jacketTop: halfRing(1.145, 1.415, 0.35, -0.35),
    head: head(), cavL: cavCool(-1), cavR: cavCool(1),
    gasket: (() => { const s = new THREE.Shape(); s.moveTo(1.44, 0); s.lineTo(W, 0); s.lineTo(W, 2.05); s.lineTo(1.44, 2.05); s.closePath(); return extrude(s, 0.07, 0).rotateX(-Math.PI / 2); })(), fire: halfRing(1.0, 1.12, 0.07, 0),
    piston: L([[0, -0.62], [0.55, -0.62], [0.6, -1.05], [0.94, -1.05], [0.94, -0.36], [0.89, -0.36], [0.89, -0.31], [0.94, -0.31], [0.94, -0.24], [0.89, -0.24], [0.89, -0.19], [0.94, -0.19], [0.94, -0.12], [0.89, -0.12], [0.89, -0.07], [0.94, -0.07], [0.94, -0.02], [0.92, 0], [0.5, 0], [0.4, -0.05], [0, -0.05]]),
    ring: new THREE.TorusGeometry(0.955, 0.025, 8, 80).rotateX(Math.PI / 2), pin: cyl(0.17, 1.5).rotateY(Math.PI / 2), eye: cyl(0.3, 0.34).rotateY(Math.PI / 2), big: cyl(0.52, 0.34).rotateY(Math.PI / 2), crank: cyl(0.32, 1.2).rotateY(Math.PI / 2), web: extrude(new THREE.Shape(new THREE.EllipseCurve(0, 0.15, 0.95, 1.2, 0, Math.PI * 2).getPoints(48)), 0.28, 0.03).translate(0, 0, -0.75), rod: rod(),
    valve: L([[0, 0], [0.24, 0], [0.27, 0.03], [0.24, 0.08], [0.09, 0.2], [0.05, 0.36], [0.05, 2.1], [0, 2.1]], 32), bucket: L([[0, 0.14], [0.24, 0.14], [0.26, 0.12], [0.26, 0], [0, 0]], 36), spring: new THREE.TubeGeometry(new Helix(), 120, 0.03, 8), lobe: lobe(), shaft: cyl(0.14, 2.4).rotateY(Math.PI / 2),
    plug: L([[0, -0.02], [0.08, -0.02], [0.08, 0.35], [0.12, 0.4], [0.12, 1.3], [0.24, 1.32], [0.24, 1.55], [0.13, 1.6], [0.1, 2.3], [0.06, 2.35], [0.06, 2.5], [0, 2.5]], 32), bolt: new THREE.CylinderGeometry(0.17, 0.17, 0.2, 6), washer: new THREE.CylinderGeometry(0.24, 0.24, 0.05, 28), box: new THREE.BoxGeometry(1, 1, 1),
    fire2: new THREE.PlaneGeometry(1, 1), ball: new THREE.SphereGeometry(1, 16, 12), flat: new THREE.PlaneGeometry(1, 1),
  };
});
/** Buigt een geometrie mee met de kop; per stand één keer uitgerekend */
const bent = (key: string, g: THREE.BufferGeometry, w: number) => {
  const q = Math.round(w * 40) / 40; if (q === 0) return g;
  return once(`bent:${key}:${q}`, () => { const c = g.clone(), P = c.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + bow(P.getX(i), q)); P.needsUpdate = true; return c; });
};
const Fire: React.FC<{top: number; power: number; seed: number}> = ({top, power, seed}) => {
  const m = useMemo(() => new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: {uP: {value: 0}, uS: {value: 0}, uH: {value: 1}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `${NOISE} varying vec2 vUv; uniform float uP,uS,uH; void main(){ vec2 p=(vUv-.5)*2.; float roof=1.-max(0.,abs(p.x)-.02)*.44/uH; float n=n_fbm(vec3(p.x*2.6,vUv.y*uH*2.4-uS*.25,uS*.13)); float e=smoothstep(1.,.86,abs(p.x))*smoothstep(0.,.05,vUv.y)*step(vUv.y,roof); float h=uP*(.45+1.1*n)*e; gl_FragColor=vec4(vec3(1.5,.34,.04)*h*h+vec3(.9,.55,.2)*pow(h,5.)*.12,1.); }`}), []);
  const h = 0.5 - top; m.uniforms.uP.value = power; m.uniforms.uS.value = seed; m.uniforms.uH.value = h;
  if (power < 0.02) return null;
  return <>{[-0.02, -0.4].map((z) => <mesh key={z} geometry={G().fire2} material={m} position={[0, top + h / 2, z]} scale={[1.96, h, 1]} renderOrder={4} />)}<pointLight position={[0, Math.min(0.2, top + 0.3), 0.5]} intensity={11 * power} decay={1.8} distance={9} color="#ff7a24" /></>;
};
export type CylLook = {theta: number; heat?: number; level?: number; flow?: number; fire?: number; warp?: number; swell?: number; bubbles?: number; frame?: number; children?: React.ReactNode};
/** level = koelvloeistof 0..1, warp = kromme kop 0..1, swell = uitgezette zuiger 0..1 */
export const Cylinder: React.FC<CylLook> = ({theta, heat = 0, level = 1, flow = 0, fire = 1, warp = 0, swell = 0, frame = 0, children}) => {
  const g = G(), h = (k: number) => metal('cut', heat * k), block = [metal('cast', heat * 0.3), h(0.42)], headM = [metal('alu', heat * 0.6), metal('cut', heat * 0.66)];
  const cool = useOil({age: 0.1, color: COOL, flow, along: 'pos', axis: [0, 1, 0], scale: 1.5, amp: 0, bump: 0.3, opacity: 0.94, glow: 0.55});
  const top = pistonTop(theta), a = ((theta % (4 * Math.PI)) + 4 * Math.PI) % (4 * Math.PI), power = fire * (a < 2.4 ? smooth(0, 0.25, a) * (1 - smooth(0.7, 2.4, a)) : 0);
  // Het peil loopt van boven in de kop (1,35) tot onder in de mantel (-2,5)
  const y = -2.5 + 3.85 * level, jac = clamp((y + 2.5) / 2.15), jt = clamp((y + 0.35) / 0.35), cav = clamp(y / 1.35), sw = 1 + 0.064 * swell;
  const cx = CR * Math.sin(theta), cy = CRANK_Y + CR * Math.cos(theta), pin = top - 0.62, HY = 0.07;
  return (
    <group>
      <Mesh g={g.deck} m={block} /><Mesh g={g.block} m={block} /><Mesh g={g.low} m={block} /><Mesh g={g.liner} m={[metal('steel', heat * 0.75), h(0.85)]} />
      {jac > 0.01 && <mesh geometry={g.jacket} material={cool} position={[0, -2.5, 0]} scale={[1, 2.15 * jac, 1]} />}
      {jt > 0.01 && <mesh geometry={g.jacketTop} material={cool} position={[0, -0.35 * (1 - jt), 0]} scale={[1, jt, 1]} />}
      {[-1, 1].map((s) => <Mesh key={s} g={g.gasket} m={metal('bronze', heat * 0.3)} p={[s > 0 ? 0 : -W - 1.44, 0, 0]} />)}<Mesh g={g.fire} m={[metal('bronze', heat * 0.5), metal('bronze', heat * 0.5)]} />
      <group position={[0, HY, 0]}>
        <Mesh g={bent('head', g.head, warp)} m={headM} />
        {cav > 0.02 && [g.cavL, g.cavR].map((c, i) => <mesh key={i} geometry={bent(`cav${i}`, c, warp)} material={cool} scale={[1, cav, 1]} />)}
        {VALVES.map(([s, deg]) => { const psi = (theta - (deg * Math.PI) / 180) / 2, l = lift(psi), up = bow(0.5, warp); return (
          <group key={s} position={[s * 0.5, 0.28 + up, -0.02]} rotation={[0, 0, -s * TILT]}>
            <Mesh g={g.valve} m={metal('steel', heat * (s > 0 ? 0.9 : 0.5))} p={[0, -l, 0]} /><Mesh g={g.spring} m={metal(s > 0 ? 'bronze' : 'steel')} p={[0, 1.62, 0]} s={[1, 0.46 - l, 1]} />
            <Mesh g={g.bucket} m={metal('alu')} p={[0, 2.08 - l, 0]} /><Mesh g={g.lobe} m={metal('steel')} p={[0, 2.46, 0]} r={[0, 0, -psi + Math.PI]} /><Mesh g={g.shaft} m={metal('steel')} p={[0, 2.46, -0.8]} />
          </group>); })}
        <Mesh g={g.plug} m={metal('steel', heat * 0.3)} p={[0, 0.42 + bow(0, warp), 0]} />
        {[-2.08, 2.08].map((x) => <group key={x} position={[x, 1.8, -0.55]}><Mesh g={g.washer} m={metal('steel')} /><Mesh g={g.bolt} m={metal('dark')} p={[0, 0.12, 0]} /></group>)}
      </group>
      <group position={[0, top, 0]} scale={[sw, 1, sw]}><Mesh g={g.piston} m={metal('alu', heat * 0.7)} />{[-0.095, -0.215, -0.335].map((yy) => <Mesh key={yy} g={g.ring} m={metal('steel', heat * 0.8)} p={[0, yy, 0]} />)}</group>
      <Mesh g={g.pin} m={metal('steel')} p={[0, pin, 0]} />
      <group position={[cx, cy, 0]} rotation={[0, 0, Math.asin(cx / ROD)]}><Mesh g={g.rod} m={metal('steel', heat * 0.25)} /><Mesh g={g.big} m={metal('steel')} /><Mesh g={g.eye} m={metal('steel', heat * 0.25)} p={[0, ROD, 0]} /></group>
      <group position={[0, CRANK_Y, 0]} rotation={[0, 0, -theta]}><Mesh g={g.web} m={metal('cast')} /><Mesh g={g.crank} m={metal('steel')} p={[0, CR, 0]} /></group>
      <Fire top={top} power={power} seed={frame} />
      {children}
    </group>
  );
};
