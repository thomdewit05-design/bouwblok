import React from 'react';
import * as THREE from 'three';
import {metal, once} from '../../../src/shared/materials';
import {useOil} from '../../../src/shared/Oil';
import {cyl, Mesh} from './Engine';

// Glijlager van dichtbij, gezien op de kop van de as (as langs z). De speling is sterk vergroot.
export const SHAFT = 1.1, SHELL = 1.24;
const G = () => once('bearingGeo', () => {
  const ring = (ri: number, ro: number, d: number, b = 0.015) => {
    const s = new THREE.Shape(); s.absarc(0, 0, ro - b, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, ri + b, 0, Math.PI * 2, true); s.holes.push(h);
    return new THREE.ExtrudeGeometry(s, {depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 90}).translate(0, 0, -d);
  };
  const cap = (up: number) => { // boven- en onderhelft van het lagerhuis, met een deelnaad
    const s = new THREE.Shape(), g = 0.012; s.moveTo(1.36, g); s.lineTo(2.35, g); s.lineTo(2.35, 0.75); s.quadraticCurveTo(2.3, 1, 1.95, 1.05);
    s.quadraticCurveTo(1.7, 1.95, 0.8, 2.02); s.lineTo(-0.8, 2.02); s.quadraticCurveTo(-1.7, 1.95, -1.95, 1.05); s.quadraticCurveTo(-2.3, 1, -2.35, 0.75); s.lineTo(-2.35, g); s.lineTo(-1.36, g); s.absarc(0, 0, 1.36, Math.PI, 0, true);
    return new THREE.ExtrudeGeometry(s, {depth: 1.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 60}).translate(0, 0, -1.4).rotateZ(up ? 0 : Math.PI);
  };
  const shaft = () => {
    const s = new THREE.Shape(); s.absarc(0, 0, SHAFT - 0.04, 0, Math.PI * 2, false);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, h = new THREE.Path(); h.absarc(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.1, 0, Math.PI * 2, true); s.holes.push(h); }
    const c = new THREE.Path(); c.absarc(0, 0, 0.3, 0, Math.PI * 2, true); s.holes.push(c);
    return new THREE.ExtrudeGeometry(s, {depth: 2.6, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 90}).translate(0, 0, -2.5);
  };
  return {top: cap(1), bottom: cap(0), shell: ring(SHELL, 1.355, 1.34), shaft: shaft(), film: ring(SHAFT - 0.03, SHELL + 0.03, 1.2, 0.04), core: cyl(0.32, 2.2).rotateY(Math.PI / 2), bolt: new THREE.CylinderGeometry(0.17, 0.17, 0.2, 6), washer: new THREE.CylinderGeometry(0.24, 0.24, 0.04, 32)};
});
export const Bearing: React.FC<{theta: number; heat?: number; film?: {age: number; flow: number} | null; sag?: number; shake?: [number, number]}> = ({theta, heat = 0, film, sag = 0, shake = [0, 0]}) => {
  const g = G();
  const oil = useOil({age: film?.age ?? 0, flow: film?.flow ?? 0, along: 'pos', axis: [0, 0, 1], scale: 2.6, amp: 0.05, bump: 0.12, glow: 1.5});
  return (
    <group>
      <Mesh g={g.top} m={metal('cast', heat * 0.35)} /><Mesh g={g.bottom} m={metal('cast', heat * 0.6)} />
      <Mesh g={g.shell} m={metal('bronze', heat * 0.9)} p={[0, 0, 0.03]} />
      {[-1, 1].map((s) => <group key={s} position={[s * 2.12, 0.86, -0.65]}><Mesh g={g.washer} m={metal('steel')} p={[0, -0.04, 0]} /><Mesh g={g.bolt} m={metal('steel')} p={[0, 0.07, 0]} /></group>)}
      <group position={[shake[0], -sag + shake[1], 0]}>
        <group rotation={[0, 0, theta]}><Mesh g={g.shaft} m={metal('steel', heat)} p={[0, 0, 0.12]} /><Mesh g={g.core} m={metal('dark', heat * 0.8)} p={[0, 0, -1.1]} /></group>
      </group>
      {film && <mesh geometry={g.film} material={oil} rotation={[0, 0, theta * 0.5]} position={[0, 0, 0.06]} receiveShadow />}
    </group>
  );
};
