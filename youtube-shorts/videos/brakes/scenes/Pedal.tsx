import React from 'react';
import * as THREE from 'three';
import {cutGroups, cyl, extrude, Mesh} from '../../../src/shared/geometry';
import {metal, once} from '../../../src/shared/materials';
import {useOil} from '../../../src/shared/Oil';

// Rempedaal met opengewerkte hoofdremcilinder, van opzij gezien (kijkend langs -z).
const TOP: [number, number] = [0, 5.6], ARM = 4.9, ROD_Y = 1.35;
const G = () => once('pedalGeo', () => {
  const arm = () => { const s = new THREE.Shape(); s.moveTo(-0.2, 0.25); s.lineTo(-0.24, -1.4); s.bezierCurveTo(-0.3, -2.6, 0.35, -3.4, 0.3, -ARM + 0.1); s.lineTo(0.62, -ARM + 0.1); s.bezierCurveTo(0.72, -3.2, 0.12, -2.4, 0.2, -1.4); s.lineTo(0.2, 0.25); s.closePath(); return extrude(s, 0.34, 0.04).translate(0, 0, -0.17); };
  const housing = () => { const s = new THREE.Shape(); s.moveTo(-0.4, -0.75); s.lineTo(3.6, -0.75); s.lineTo(3.6, 0.75); s.lineTo(-0.4, 0.75); s.lineTo(-0.4, 0.47); s.lineTo(3.2, 0.47); s.lineTo(3.2, -0.47); s.lineTo(-0.4, -0.47); s.closePath(); return cutGroups(extrude(s, 0.8, 0).translate(0, 0, -0.8)); };
  return {arm: arm(), housing: housing(), box: new THREE.BoxGeometry(1, 1, 1), piv: cyl(0.3, 0.7).rotateY(Math.PI / 2), unit: cyl(1, 1, 48), rod: cyl(0.09, 1), seal: new THREE.TorusGeometry(0.45, 0.04, 10, 48).rotateY(Math.PI / 2), tank: new THREE.CylinderGeometry(0.62, 0.55, 0.9, 40), cap: new THREE.CylinderGeometry(0.5, 0.5, 0.18, 24), neck: new THREE.CylinderGeometry(0.16, 0.16, 0.3, 20), ball: new THREE.SphereGeometry(1, 20, 14)};
});
const shoeGeo = () => once('shoe', () => {
  const sole = () => { const s = new THREE.Shape(); s.moveTo(-1.45, 0); s.lineTo(1.2, 0); s.quadraticCurveTo(1.65, 0.05, 1.62, 0.3); s.lineTo(-1.52, 0.34); s.quadraticCurveTo(-1.62, 0.1, -1.45, 0); return extrude(s, 1.3, 0.1).translate(0, 0, -0.65); };
  const upper = () => { const s = new THREE.Shape(); s.moveTo(-1.42, 0.3); s.lineTo(1.45, 0.3); s.bezierCurveTo(1.6, 0.75, 1.1, 0.95, 0.7, 1.0); s.bezierCurveTo(0.2, 1.1, -0.1, 1.5, -0.35, 1.75); s.lineTo(-1.3, 1.6); s.bezierCurveTo(-1.35, 1.1, -1.55, 0.8, -1.42, 0.3); return extrude(s, 1.16, 0.2, 30).translate(0, 0, -0.58); };
  return {sole: sole(), upper: upper(), leg: new THREE.CylinderGeometry(0.95, 0.68, 5.5, 40).translate(0, 2.75, 0), cuff: new THREE.TorusGeometry(0.67, 0.05, 10, 40).rotateX(Math.PI / 2), lace: new THREE.CapsuleGeometry(0.045, 0.8, 4, 10).rotateX(Math.PI / 2)};
});
const cloth = (color: string, rough: number) => once(`cloth${color}`, () => { const m = metal('cast').clone(); m.color.set(color); m.metalness = 0; m.roughness = rough; m.bumpScale = 1.4; m.envMapIntensity = 0.9; return m; });
/** Gympie met broekspijp, met de zool tegen het pedaal */
const Shoe: React.FC = () => { const g = shoeGeo(); return (
  <group position={[-0.3, -0.35, 0]} rotation={[0, 0, Math.PI / 2]}>
    <Mesh g={g.sole} m={cloth('#e9e6df', 0.9)} /><Mesh g={g.upper} m={cloth('#b3271a', 1.0)} />
    {[0, 1, 2, 3].map((i) => <Mesh key={i} g={g.lace} m={cloth('#f2efe8', 0.9)} p={[0.62 - i * 0.24, 1.06 + i * 0.13, 0]} />)}
    <group position={[-0.84, 1.5, 0]} rotation={[0, 0, -0.42]}><Mesh g={g.leg} m={cloth('#26344f', 1.2)} /><Mesh g={g.cuff} m={cloth('#26344f', 1.2)} /></group>
  </group>); };
/** press: 0 = los, 1 = tegen de vloer */
export const PedalBox: React.FC<{press: number; gas?: number}> = ({press, gas = 0}) => {
  const g = G(), a = -0.36 + press * 0.62, steel = metal('steel'), cast = metal('cast');
  // Aanhechtpunt van de duwstang op de draaiende arm; de zuiger volgt daaruit
  const px = TOP[0] + Math.sin(a) * ROD_Y, py = TOP[1] - Math.cos(a) * ROD_Y, cy = 4.32, L = 1.5, pist = px + Math.sqrt(L * L - (py - cy) ** 2);
  const x0 = 1.55, fluid = useOil({age: 0.15, color: '#b98a35', flow: 0, along: 'pos', axis: [0, 0, 0], scale: 2, amp: 0, bump: 0.05, opacity: 0.55, glow: 0.9});
  const end = x0 + 3.2, start = pist + 0.62, len = end - start;
  return (
    <group>
      {/* vloer en schutbord */}
      <Mesh g={g.box} m={metal('dark')} p={[0.6, -0.9, -0.4]} s={[9, 0.16, 5]} /><Mesh g={g.box} m={metal('dark')} p={[2.3, 2.2, -1.9]} s={[0.12, 6.2, 2.2]} />
      <Mesh g={g.box} m={cast} p={[2.0, -0.2, -0.4]} s={[0.12, 1.9, 4]} r={[0, 0, -0.75]} />
      {[-2.2, -1.5, -0.8, -0.1, 0.6].map((x) => <Mesh key={x} g={g.box} m={cast} p={[x, -0.8, -0.2]} s={[0.32, 0.08, 3.6]} />)}
      <Mesh g={g.box} m={cast} p={[0.35, TOP[1] + 0.1, -0.75]} s={[2.1, 0.9, 0.3]} />
      <group position={[TOP[0], TOP[1], 0]} rotation={[0, 0, a]}>
        <Mesh g={g.arm} m={steel} /><Mesh g={g.piv} m={cast} />
        <group position={[0.42, -ARM, 0]} rotation={[0, 0, -0.52]}>
          <Mesh g={g.box} m={steel} s={[0.16, 1.5, 1.9]} /><Mesh g={g.box} m={metal('dark')} p={[-0.14, 0, 0]} s={[0.16, 1.6, 2]} />
          <Shoe />
          {[-0.56, -0.28, 0, 0.28, 0.56].map((y) => <Mesh key={y} g={g.box} m={metal('dark')} p={[-0.25, y, 0]} s={[0.09, 0.13, 1.8]} />)}
        </group>
      </group>
      <Mesh g={g.rod} m={steel} p={[(px + pist) / 2, (py + cy) / 2, 0.22]} s={[L, 1, 1]} r={[0, 0, Math.atan2(cy - py, pist - px)]} />
      <group position={[x0, cy, 0]}><Mesh g={g.housing} m={[cast, metal('cut')]} /></group>
      <Mesh g={g.unit} m={metal('alu')} p={[pist + 0.3, cy, 0]} s={[0.6, 0.45, 0.45]} /><Mesh g={g.seal} m={metal('dark')} p={[pist + 0.45, cy, 0]} />
      <mesh geometry={g.unit} material={fluid} position={[start + len / 2, cy, 0]} scale={[Math.max(0.05, len), 0.44, 0.44]} />
      {gas > 0 && Array.from({length: 12}, (_, i) => { const k = ((i * 0.618) % 1), r = (0.07 + 0.11 * ((i * 0.37) % 1)) * gas; return <Mesh key={i} g={g.ball} m={metal('alu')} p={[start + 0.12 + k * Math.max(0.1, len - 0.24), cy + 0.2 * Math.sin(i * 2.1), 0.34]} s={[r * (0.45 + 0.55 * (1 - press)), r, r]} />; })}
      <Mesh g={g.neck} m={cast} p={[x0 + 1.4, cy + 0.88, -0.35]} /><Mesh g={g.tank} m={metal('alu')} p={[x0 + 1.4, cy + 1.42, -0.35]} /><Mesh g={g.cap} m={metal('dark')} p={[x0 + 1.4, cy + 1.95, -0.35]} />
    </group>
  );
};
