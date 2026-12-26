import React, {useMemo} from 'react';
import * as THREE from 'three';
import {cutGroups, cyl, extrude, hole, Mesh} from '../../../src/shared/geometry';
import {clamp, hash, lerp} from '../../../src/shared/math';
import {heatColor, metal, once} from '../../../src/shared/materials';
import {useOil} from '../../../src/shared/Oil';

// Schijfrem, as langs x. De remklauw zit bovenaan en is opengewerkt op het vlak z = 0.
export const DISC_R = 2.6, FACE = 0.31, MM = 0.035, BACK = 0.17, PAD_Y = 2.02, PISTON_R = 0.5;
const CHAMBER = 1.78, PISTON_L = 0.72;
/** Plaats van het remblok (binnenkant van de rugplaat) bij een dikte in mm en een kier in eenheden */
export const padX = (mm: number, gap: number) => FACE + gap + mm * MM;

const lathe = (pts: number[][], seg = 120) => new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), seg).rotateZ(-Math.PI / 2);
const G = () => once('brakeGeo', () => {
  const plate = () => { // één wrijvingsring met boorgaten
    const s = new THREE.Shape(); s.absarc(0, 0, DISC_R, 0, Math.PI * 2, false); hole(s, 0, 0, 1.38);
    for (let i = 0; i < 12; i++) for (let k = 0; k < 3; k++) { const a = ((i + k * 0.28) / 12) * Math.PI * 2, r = 1.68 + k * 0.33; hole(s, Math.cos(a) * r, Math.sin(a) * r, 0.055); }
    return extrude(s, 0.2, 0.012, 200).translate(0, 0, -0.1).rotateY(Math.PI / 2);
  };
  const vanes = () => { const v = new THREE.BoxGeometry(0.22, 1.12, 0.07), out: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 40; i++) out.push(v.clone().translate(0, 1.98, 0).rotateX((i / 40) * Math.PI * 2)); return out; };
  const sector = (r0: number, r1: number, half: number, depth: number) => { // blokvorm rond +y, uitgerekt langs x vanaf 0
    const s = new THREE.Shape(), a = Math.PI / 2; s.absarc(0, 0, r1, a, a + half, false); s.absarc(0, 0, r0, a + half, a, true); s.closePath();
    return cutGroups(extrude(s, depth, 0, 40).rotateY(Math.PI / 2)); // z < 0 is de zichtbare helft achter het snijvlak
  };
  const body = () => {
    const s = new THREE.Shape(); s.moveTo(-2.12, 1.45); s.lineTo(-2.2, 1.75); s.lineTo(-2.2, 2.75); s.quadraticCurveTo(-2.15, 3.25, -1.6, 3.3); s.lineTo(1.6, 3.3); s.quadraticCurveTo(2.15, 3.25, 2.2, 2.75); s.lineTo(2.2, 1.75); s.lineTo(2.12, 1.45);
    s.lineTo(1.0, 1.45); s.lineTo(1.0, 1.47); s.lineTo(CHAMBER, 1.47); s.lineTo(CHAMBER, 2.57); s.lineTo(1.0, 2.57); s.lineTo(1.0, 2.82); s.lineTo(-1.0, 2.82); s.lineTo(-1.0, 2.57); s.lineTo(-CHAMBER, 2.57); s.lineTo(-CHAMBER, 1.47); s.lineTo(-1.0, 1.47); s.lineTo(-1.0, 1.45); s.closePath();
    return cutGroups(extrude(s, 1.3, 0, 16).translate(0, 0, -1.3));
  };
  const liner = () => { const s = new THREE.Shape(); s.absarc(0, 0, 0.545, 0, Math.PI, false); s.absarc(0, 0, PISTON_R + 0.015, Math.PI, 0, true); s.closePath(); // z<0-helft
    return extrude(s, CHAMBER - 1.0, 0, 40).rotateX(-Math.PI / 2).rotateZ(-Math.PI / 2).translate(1.0, 0, -0.012); };
  const spoke = () => { const s = new THREE.Shape(); s.moveTo(-0.44, 0.4); s.lineTo(-0.27, 1.6); s.lineTo(-0.36, 3.2); s.lineTo(0.36, 3.2); s.lineTo(0.27, 1.6); s.lineTo(0.44, 0.4); s.closePath(); return extrude(s, 0.3, 0.05).rotateY(Math.PI / 2); };
  const tread = () => { const t = new THREE.BoxGeometry(0.72, 0.1, 0.3), o: THREE.BufferGeometry[] = []; for (let i = 0; i < 56; i++) for (const s of [-1, 1]) o.push(t.clone().rotateY(s * 0.35).translate(s * 0.42, 4.42, 0).rotateX(((i + (s > 0 ? 0.5 : 0)) / 56) * Math.PI * 2)); return o; };
  return {
    plate: plate(), vanes: vanes(), hat: lathe([[0, 0.72], [0.95, 0.72], [1.02, 0.66], [1.05, 0.1], [1.42, 0.06], [1.42, -0.08], [0.98, -0.08], [0.94, 0.55], [0, 0.55]]),
    hub: lathe([[0, 1.05], [0.3, 1.05], [0.36, 0.98], [0.36, 0.7], [0, 0.7]], 48), stud: cyl(0.075, 0.6, 20), nut: new THREE.CylinderGeometry(0.15, 0.15, 0.16, 6).rotateZ(Math.PI / 2),
    ring: (d: number) => once(`groove${Math.round(d * 40)}`, () => { // ingesleten ring op de schijf, met groeven
      const p: number[][] = []; for (let i = 0; i <= 60; i++) { const r = 1.5 + (i / 60) * 1.04, e = Math.min(1, i / 3, (60 - i) / 3); p.push([r, 0.012 - d * e * (0.045 + 0.05 * Math.abs(Math.sin(i * 1.7) * Math.sin(i * 0.61)))]); } return lathe(p, 140); }),
    pad: sector(1.53, 2.52, 0.42, 1), back: sector(1.48, 2.6, 0.46, BACK), body: body(), liner: liner(),
    piston: lathe([[0, 0.14], [0.3, 0.14], [0.36, 0], [PISTON_R - 0.02, 0], [PISTON_R, 0.02], [PISTON_R, 0.24], [PISTON_R - 0.04, 0.26], [PISTON_R - 0.04, 0.34], [PISTON_R, 0.36], [PISTON_R, PISTON_L - 0.03], [PISTON_R - 0.03, PISTON_L], [0, PISTON_L]], 64),
    seal: new THREE.TorusGeometry(PISTON_R, 0.035, 10, 60).rotateY(Math.PI / 2), unit: cyl(1, 1, 64), box: new THREE.BoxGeometry(1, 1, 1), bolt: cyl(0.16, 0.2, 6), line: cyl(0.07, 1).rotateZ(Math.PI / 2),
    spoke: spoke(), rimBarrel: lathe([[3.3, -1.15], [3.42, -1.15], [3.2, -0.9], [3.05, -0.6], [3.05, 0.75], [3.25, 0.95], [3.42, 1.1], [3.34, 1.16], [2.92, 0.85], [2.92, -0.8], [3.3, -1.15]]), rimHub: cyl(0.72, 0.4), tyre: lathe([[3.3, -1.02], [3.7, -1.22], [4.15, -1.12], [4.4, -0.85], [4.42, 0], [4.4, 0.85], [4.15, 1.12], [3.7, 1.22], [3.3, 1.02]]), tread: tread(),
  };
});
const Many: React.FC<{geos: THREE.BufferGeometry[]; m: THREE.Material}> = ({geos, m}) => <>{geos.map((g, i) => <mesh key={i} geometry={g} material={m} castShadow receiveShadow />)}</>;

export const Disc: React.FC<{angle: number; heat?: number; groove?: number}> = ({angle, heat = 0, groove = 0}) => {
  const g = G(), face = metal('steel', heat), ring = g.ring(groove);
  return (
    <group rotation={[angle, 0, 0]}>
      <Mesh g={g.plate} m={face} p={[-0.2, 0, 0]} /><Mesh g={g.plate} m={face} p={[0.2, 0, 0]} />
      <Many geos={g.vanes} m={metal('cast', heat * 0.95)} />
      {groove > 0.02 && <><Mesh g={ring} m={metal('steel', heat, THREE.DoubleSide)} p={[FACE + 0.02 + 0.09 * groove, 0, 0]} /><Mesh g={ring} m={metal('steel', heat, THREE.DoubleSide)} p={[-FACE - 0.02 - 0.09 * groove, 0, 0]} s={[-1, 1, 1]} /></>}
      <Mesh g={g.hat} m={metal('dark', heat * 0.35, THREE.DoubleSide)} /><Mesh g={g.hub} m={metal('alu')} />
      {[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * Math.PI * 2; return <Mesh key={i} g={g.stud} m={metal('steel')} p={[0.95, Math.cos(a) * 0.66, Math.sin(a) * 0.66]} />; })}
    </group>
  );
};
/** Korrelig remmateriaal: grijs met lichte en koperkleurige spikkels */
const speckle = () => once('speckle', () => { const n = 256, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const h = hash(i * 1.37), v = 62 + hash(i * 2.11) * 46, c = h > 0.985 ? [214, 130, 74] : h > 0.95 ? [205, 205, 200] : h < 0.1 ? [26, 26, 28] : [v, v * 0.97, v * 0.93]; d.set([...c, 255], i * 4); } const t = new THREE.DataTexture(d, n, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.7, 0.7); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; });
const padMat = (heat: number) => once(`pad${Math.round(heat * 30)}`, () => { const m = metal('cast').clone(); m.color.set('#8d8880'); m.map = speckle(); m.metalness = 0.1; m.roughness = 1.15; m.bumpScale = 1.5; m.emissive = heatColor(heat); return m; });
export type CaliperLook = {mm: number; gap: number; heat?: number; cut?: boolean; tab?: boolean; tabShake?: number; fluidHeat?: number; bubbles?: React.ReactNode; paint?: string; push?: number};
/** Remklauw met twee zuigers. push = extra afstand tussen zuiger en blok (als de druk wegvalt) */
export const Caliper: React.FC<CaliperLook> = ({mm, gap, heat = 0, cut = true, tab = true, tabShake = 0, fluidHeat = 0, bubbles, paint = '#8f1410', push = 0}) => {
  const g = G(), x = padX(mm, gap) + BACK;
  const body = useMemo(() => { const m = metal('cast').clone(); m.color.set(paint); m.metalness = 0.35; m.roughness = 0.5; m.bumpScale = 0.25; m.envMapIntensity = 1; return m; }, [paint]);
  const cutM = metal('cut', fluidHeat * 0.35), fluid = useOil({age: 0.15, color: '#b98a35', flow: 0, along: 'pos', axis: [0, 0, 0], scale: 2, amp: 0, bump: 0.04, opacity: 0.5, glow: 0.7 + fluidHeat});
  const halves = cut ? [1] : [1, -1];
  return (
    <group>
      {halves.map((s) => <group key={s} scale={[1, 1, s]}>
        <Mesh g={g.body} m={[body, cutM]} />
        {[-1, 1].map((d) => <group key={d}>
          <Mesh g={g.back} m={[metal('steel', heat * 0.8), metal('steel', heat * 0.8)]} p={[d > 0 ? x - BACK : -x, 0, 0]} />
          {mm > 0.05 && <Mesh g={g.pad} m={[padMat(heat * 0.6), padMat(heat * 0.6)]} p={[d > 0 ? FACE + gap : -FACE - gap - mm * MM, 0, 0]} s={[mm * MM, 1, 1]} />}
          <Mesh g={g.bolt} m={metal('steel')} p={[d * 2.2, 2.95, -0.85]} /><Mesh g={g.bolt} m={metal('steel')} p={[d * 2.2, 1.75, -1.02]} />
        </group>)}
      </group>)}
      {[-1, 1].map((d) => <group key={d} position={[0, PAD_Y, 0]} rotation={[0, d > 0 ? 0 : Math.PI, 0]}>
        {cut && d > 0 && <Mesh g={g.liner} m={metal('steel', 0, THREE.DoubleSide)} />}
        {cut && d < 0 && <group scale={[1, 1, -1]}><Mesh g={g.liner} m={metal('steel', 0, THREE.DoubleSide)} /></group>}
        <Mesh g={g.piston} m={metal('alu', heat * 0.35)} p={[x + push, 0, 0]} /><Mesh g={g.seal} m={metal('dark')} p={[1.12, 0, 0]} />
        <mesh geometry={g.unit} material={fluid} position={[(x + push + PISTON_L + CHAMBER) / 2 + 0.005, 0, 0]} scale={[Math.max(0.02, CHAMBER - x - push - PISTON_L), PISTON_R - 0.01, PISTON_R - 0.01]} renderOrder={2} />
      </group>)}
      {bubbles}
      {/* slijtage-lipje: buigt om de rand van het blok en raakt de schijf bij 3 mm */}
      {tab && <group position={[x - BACK / 2 + tabShake, 1.42, 0.02]}>
        <Mesh g={g.box} m={metal('bronze')} p={[0, 0.06, 0]} s={[0.12, 0.2, 0.42]} />
        <Mesh g={g.box} m={metal('bronze')} p={[-(BACK / 2 + mm * MM - 3 * MM * 1) / 2 - 0.03, 0, 0]} s={[Math.max(0.05, BACK / 2 + 9 * MM * clamp(mm / 12, 0, 1) + 0.06), 0.055, 0.4]} />
        <Mesh g={g.box} m={metal('bronze')} p={[-(x - BACK / 2) + FACE + Math.max(gap, (mm - 3) * MM + gap) + 0.03, 0.1, 0]} s={[0.06, 0.26, 0.4]} />
      </group>}
    </group>
  );
};
export const Wheel: React.FC<{angle: number}> = ({angle}) => {
  const g = G(), rubber = once('rubber', () => { const m = metal('dark').clone(); m.color.set('#0d0d0f'); m.metalness = 0; m.roughness = 1.15; m.bumpScale = 1; return m; }), rim = metal('alu');
  return (
    <group rotation={[angle, 0, 0]}>
      <Mesh g={g.tyre} m={rubber} /><Many geos={g.tread} m={rubber} /><Mesh g={g.rimBarrel} m={metal('alu', 0, THREE.DoubleSide)} /><Mesh g={g.rimHub} m={rim} p={[0.85, 0, 0]} />
      {[0, 1, 2, 3, 4].map((i) => <React.Fragment key={i}><Mesh g={g.spoke} m={rim} p={[0.68, 0, 0]} r={[(i / 5) * Math.PI * 2, 0, 0]} /><Mesh g={g.nut} m={metal('steel')} p={[1.08, Math.cos(((i + 0.5) / 5) * 6.283) * 0.45, Math.sin(((i + 0.5) / 5) * 6.283) * 0.45]} /></React.Fragment>)}
    </group>
  );
};
export {lerp};
