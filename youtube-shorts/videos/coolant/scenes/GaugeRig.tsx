import React, {useMemo} from 'react';
import * as THREE from 'three';
import {cyl, cutGroups, extrude, Mesh} from '../../../src/shared/geometry';
import {hash, lerp} from '../../../src/shared/math';
import {metal, once} from '../../../src/shared/materials';
import {Droplets} from '../../../src/shared/Particles';
import {useOil} from '../../../src/shared/Oil';
import {COOL} from './Cylinder';

// Boven de temperatuurmeter, onder de sensor in een opengewerkte koelbuis; een draad verbindt ze.
const PIPE_R = 0.95, PIPE_Y = -2.35, LEN = 6.4;
const halfPipe = (ri: number, ro: number) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI, false); s.absarc(0, 0, ri, Math.PI, 0, true); s.closePath(); return cutGroups(extrude(s, LEN, 0, 48).translate(0, 0, -LEN / 2).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2)); };
const L = (p: number[][], seg = 64) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const G = () => once('gaugeGeo', () => ({
  bezel: L([[1.62, -0.3], [1.86, -0.3], [1.9, 0.1], [1.8, 0.24], [1.66, 0.2], [1.62, 0.02]], 96).rotateX(Math.PI / 2), face: new THREE.CylinderGeometry(1.66, 1.66, 0.1, 96).rotateX(Math.PI / 2), back: new THREE.CylinderGeometry(1.7, 1.4, 0.7, 64).rotateX(Math.PI / 2), box: new THREE.BoxGeometry(1, 1, 1), hub: new THREE.CylinderGeometry(0.2, 0.24, 0.16, 40).rotateX(Math.PI / 2),
  needle: (() => { const s = new THREE.Shape(); s.moveTo(-0.065, -0.35); s.lineTo(0.065, -0.35); s.lineTo(0.018, 1.22); s.lineTo(-0.018, 1.22); s.closePath(); return extrude(s, 0.05, 0.01); })(),
  arc: (a: number, b: number) => once(`arc${a}${b}`, () => new THREE.RingGeometry(1.34, 1.46, 60, 1, a, b - a)),
  pipe: halfPipe(PIPE_R, PIPE_R + 0.16), boss: cyl(0.42, 0.5).rotateZ(Math.PI / 2), hex: new THREE.CylinderGeometry(0.44, 0.44, 0.32, 6), body: L([[0, 0], [0.3, 0], [0.3, 0.5], [0.2, 0.55], [0.2, 0.75], [0, 0.75]], 40), probe: L([[0, 0], [0.09, 0.015], [0.15, 0.08], [0.16, 0.2], [0.16, 0.95], [0, 0.95]], 40), thread: new THREE.TorusGeometry(0.3, 0.025, 8, 40).rotateX(Math.PI / 2),
}));
/** needle 0..1 (0 = koud, 1 = heet), level 0..1 vulling van de buis */
export const GaugeRig: React.FC<{needle: number; level: number; flow: number; heat: number; frame: number}> = ({needle, level, flow, heat, frame}) => {
  const g = G(), ang = lerp(2.25, -2.25, needle) / 1.6;
  const wire = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, -0.32, -0.02], [0, 0.1, -0.05], [0.5, 0.45, -0.35], [0.65, 0.75, -0.7], [0.2, 1.3, -1.0], [0, 1.8, -0.8]].map((p) => new THREE.Vector3(...(p as [number, number, number])))), 80, 0.065, 12), []);
  const glow = (c: string, k: number) => once(`glow${c}${k}`, () => new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide}));
  const insul = once('wire', () => { const m = metal('dark').clone(); m.color.set('#b5261a'); m.metalness = 0; return m; }), black = once('dial', () => new THREE.MeshStandardMaterial({color: '#0a0c0e', roughness: 0.6}));
  // De vloeistof is een liggend cirkelsegment tot aan het peil, achter het snijvlak
  const lv = Math.round(level * 60) / 60, h = -PIPE_R + 2 * PIPE_R * lv;
  const seg = useMemo(() => { const R = PIPE_R - 0.01, s = new THREE.Shape(), a = Math.asin(Math.max(-1, Math.min(1, h / R))); s.moveTo(0, -R); for (let i = 0; i <= 40; i++) { const q = -Math.PI / 2 + (i / 40) * (a + Math.PI / 2); s.lineTo(Math.cos(q) * R, Math.sin(q) * R); } s.lineTo(0, Math.sin(a) * R); s.closePath(); return new THREE.ExtrudeGeometry(s, {depth: LEN - 0.02, bevelEnabled: false, steps: 60}).translate(0, 0, -LEN / 2).rotateY(Math.PI / 2); }, [h]);
  React.useEffect(() => () => seg.dispose(), [seg]);
  const cool = useOil({age: 0.1, color: COOL, flow, along: 'pos', axis: [1, 0, 0], scale: 1.6, amp: 0.05, bump: 0.16, opacity: 0.95, glow: 0.6}), drip = useOil({age: 0.1, color: COOL, flow: 0, along: 'pos', amp: 0, bump: 0, glow: 1});
  return (
    <group>
      <group position={[0, 2.6, 0]}>
        <Mesh g={g.back} m={metal('dark')} p={[0, 0, -0.5]} /><mesh geometry={g.face} material={black} position={[0, 0, -0.08]} receiveShadow /><Mesh g={g.bezel} m={metal('steel')} />
        {/* koud blauw, normaal wit, gevaar rood */}
        <mesh geometry={g.arc(2.61, 2.98)} material={glow('#2f7dff', 1.6)} position={[0, 0, 0.0]} /><mesh geometry={g.arc(0.62, 2.55)} material={glow('#e8f4f2', 0.55)} position={[0, 0, 0.0]} /><mesh geometry={g.arc(0.16, 0.56)} material={glow('#ff2a14', 2.2)} position={[0, 0, 0.0]} />
        {Array.from({length: 13}, (_, i) => { const a = 1.41 - (i / 12) * 2.82, big = i % 3 === 0; return <mesh key={i} geometry={g.box} material={glow('#ffffff', 1.1)} position={[-Math.sin(a) * 1.18, Math.cos(a) * 1.18, 0.0]} rotation={[0, 0, a]} scale={[big ? 0.05 : 0.025, big ? 0.2 : 0.12, 0.01]} />; })}
        {/* thermometer-symbool */}
        <group position={[0, -0.72, 0]}><mesh material={glow('#e8f4f2', 0.9)} position={[0, -0.12, 0]}><circleGeometry args={[0.13, 32]} /></mesh><mesh geometry={g.box} material={glow('#e8f4f2', 0.9)} position={[0, 0.14, 0]} scale={[0.09, 0.5, 0.01]} />{[0.08, 0.2, 0.32].map((y) => <mesh key={y} geometry={g.box} material={glow('#e8f4f2', 0.9)} position={[0.13, y, 0]} scale={[0.12, 0.035, 0.01]} />)}</group>
        <group rotation={[0, 0, ang]} position={[0, 0, 0.07]}><mesh geometry={g.needle} material={glow('#ff6a14', 1.7)} castShadow /></group><Mesh g={g.hub} m={metal('dark')} p={[0, 0, 0.14]} />
      </group>
      <Mesh g={wire} m={insul} />
      <Mesh g={g.pipe} m={[metal('cast', heat, THREE.DoubleSide), metal('cut', heat * 1.1)]} p={[0, PIPE_Y, 0]} />
      <Mesh g={g.boss} m={metal('alu', heat * 0.6)} p={[0, PIPE_Y + PIPE_R + 0.22, 0]} /><Mesh g={g.hex} m={metal('bronze')} p={[0, PIPE_Y + PIPE_R + 0.62, 0]} /><Mesh g={g.body} m={metal('dark')} p={[0, PIPE_Y + PIPE_R + 0.76, 0]} /><Mesh g={g.probe} m={metal('bronze')} p={[0, PIPE_Y - 0.12, 0]} />
      {lv > 0.02 && <mesh geometry={seg} material={cool} position={[0, PIPE_Y, 0]} />}
      {level < 0.6 && <Droplets frame={frame * 0.7} origin={(s) => [(hash(s) - 0.5) * 0.12, PIPE_Y - 0.13, 0]} dir={() => [0, -0.2, 0]} material={drip} speed={0.2} rate={1} life={8} size={0.05} />}
    </group>
  );
};
