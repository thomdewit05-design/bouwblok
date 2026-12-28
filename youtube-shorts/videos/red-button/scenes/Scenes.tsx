import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Smoke} from '../../../src/shared/Particles';
import {Stage, type Fx, type Shot} from '../../../src/shared/Stage';
import {clamp, jitter, lerp, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Actor, NOOB, PRO, talk} from '../../easy-obby/scenes/Arena';
import {Coins, HOLE, HOME, Island, near, pit, SUN, two} from './Island';

const L = Math.PI / 2; // naar rechts kijken; -L is naar links
const Set: React.FC<{shot: Shot; f: number; t: SceneProps['t']; press?: number; open?: number; fx?: Fx; k?: string; children: React.ReactNode}> = ({shot, f, t, press, open, fx, k, children}) => <Stage key={k} shot={shot} fx={{aperture: 0.6, bloom: 0.3, vignette: 0.36, ...fx}} lights={SUN}><Island t={(f + t.from) / 30} press={press} open={open} />{children}</Stage>;
const Puff: React.FC<{s: number; p: [number, number, number]}> = ({s, p}) => <Smoke t={s + 1} sources={[p, [p[0] + 0.7, p[1], p[2] + 0.4], [p[0] - 0.7, p[1] + 0.2, p[2]]]} amount={s > 0 ? clamp(s * 14) * (1 - smooth(0.25, 0.8, s)) : 0} count={24} size={1.4} rise={0.6} life={1} color="#dff0d8" />;
/** Camera voor het eind en het begin, zodat de lus sluit */
const loopShot = (f: number): Shot => { const u = smooth(-30, 30, f); return {pos: [lerp(-2.0, -1.0, u), lerp(3.9, 3.6, u), lerp(21.2, 20.0, u)], target: [-0.7, 6.0, 0.3], fov: 42, roll: 0.02}; };
/** f < 0: noob springt naar de knop en het luik lanceert de pro. f = 0: vlak voor de botsing */
const Dive: React.FC<{f: number}> = ({f}) => {
  const p = clamp((f + 9) / 13), hit = 4, b = clamp((f - hit) / 11), back = f >= hit;
  const nx = back ? lerp(-2.6, HOME[0] - 0.2, b) : lerp(HOME[0], -2.6, p), ny = back ? lerp(2.5, 0, b) + 1.2 * 4 * b * (1 - b) : 2.5 * Math.sin(p * L), sq = back && b >= 1 ? 0.6 * Math.exp(-(f - hit - 11) / 3) : f < -9 ? 0.5 * smooth(-15, -9, f) : 0;
  const q = clamp((f + 11) / 17), px = lerp(HOLE[0], 0.4, smooth(0.42, 1, q)), py = q < 1 ? lerp(-3.3, 0, smooth(0, 0.45, q)) + 2.6 * 4 * q * (1 - q) : 0, land = q >= 1 ? 0.6 * Math.exp(-(f - 6) / 3) : 0;
  return <><Actor look={NOOB} p={[nx, ny, 0.7]} ry={L - 0.45} r={[back ? -0.5 * Math.sin(b * Math.PI) : 0.5 * p, 0, 0]} squash={sq} face={back ? 'shock' : 'smile'} brow={-0.2} pose={{arms: [-1.9 * p, -1.9 * p], out: 0.15, legs: [0.7 * p * (1 - b), -0.4 * p * (1 - b)]}} />
    <Actor look={PRO} p={[px, py, 1.5 * smooth(0.3, 1, q) + 0.3]} ry={-L + 0.5} r={[0.3 * Math.sin(q * Math.PI), 0, 0]} squash={land} face="shock" brow={-0.3} pose={{arms: [-1.6, -1.6 * smooth(0.2, 0.7, q)], out: 0.35, legs: [0.6 * Math.sin(q * Math.PI), -0.6 * Math.sin(q * Math.PI)]}} /><Puff s={(f - 6) / 30} p={[0.4, 0.2, 2]} /></>;
};
const lid = (f: number) => (f < -13 ? 1 : 1 - smooth(-6, -1, f)); // het luik klapt dicht zodra de pro eruit is

export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'not') - 2, press = wordFrame(t, 'press');
  if (f < cut) { const w = loopShot(f), k = 0.18 * Math.exp(-Math.abs(f - 5) / 3); return <Set k="a" f={f} t={t} shot={{...w, pos: [w.pos[0] + jitter(f, 1) * k, w.pos[1] + jitter(f, 2) * k, w.pos[2]]}}><Dive f={f} /></Set>; }
  const u = (f - cut) / (t.frames - cut);
  return <Set k="b" f={f} t={t} shot={near(0.4, u, 1, 11.2, 0.55)}><Actor look={PRO} p={[0.4, 0, 1.8]} ry={-0.1} face="flat" brow={0.45} mouth={talk(t, f)} pose={{arms: [lerp(-0.4, -1.5, smooth(press - 6, press, f)) + 0.08 * Math.sin(f), lerp(-0.4, -1.5, smooth(press - 6, press, f)) - 0.08 * Math.sin(f)], out: 0.4, head: [0.06 * Math.sin(f * 0.6), 0.15 * Math.sin(f * 0.5), 0]}} /></Set>;
};
/** De noob wijst naar het bord */
export const Free: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, up = smooth(wordFrame(t, 'says') - 5, wordFrame(t, 'says') + 2, f);
  return <Set f={f} t={t} shot={{pos: [lerp(-4.6, -3.4, u), lerp(2.6, 3.0, u), lerp(16.6, 15.6, u)], target: [-1.5, lerp(4.4, 5.0, up), 0], fov: 42, roll: lerp(0.05, 0, u)}}><Actor look={NOOB} p={HOME} ry={lerp(0.9, 0.35, up)} face="smile" brow={-0.3} mouth={talk(t, f)} pose={{arms: [-0.2, -2.6 * up + 0.12 * Math.sin(f * 0.8)], outs: [0.3, 0.15], head: [-0.1 * up, 0.25 * Math.sin(f * 0.3), 0]}} /></Set>;
};
export const Trap: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, tr = wordFrame(t, 'trap');
  return <Set f={f} t={t} shot={near(HOLE[0], u, -1, 9.2)}><Actor look={PRO} p={HOLE} ry={-0.2} face="flat" brow={0.45} mouth={talk(t, f)} pose={{arms: [-0.3 - 0.9 * smooth(tr - 6, tr, f), -0.3 - 0.9 * smooth(tr - 6, tr, f)], out: 0.35 + 0.25 * Math.sin(f * 0.35), head: [0.04, 0.3 * Math.sin(f * 0.55) * (1 - smooth(tr - 8, tr, f)), 0]}} /></Set>;
};
/** De noob schuift met grote ogen naar de camera */
export const Nice: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames;
  return <Set f={f} t={t} shot={near(HOME[0], u, 1, lerp(9.4, 7.6, u))}><Actor look={NOOB} p={HOME} ry={0.15} face="smile" brow={-0.45} mouth={talk(t, f)} pose={{lean: 0.12 * u, arms: [-1.2, -1.2], out: -0.28 + 0.05 * Math.sin(f * 0.7), head: [-0.05, 0, 0.16 * smooth(0, 12, f)]}} /></Set>;
};
export const Walk: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, w = wordFrame(t, 'home'), up = smooth(w - 5, w, f);
  return <Set f={f} t={t} shot={near(HOLE[0], u, 1, 9.4)}><Actor look={PRO} p={HOLE} ry={-0.35} face="flat" brow={0.55} mouth={talk(t, f)} pose={{arms: [-0.2, -1.5 * up], outs: [0.5, -0.1 + 1.1 * up * Math.abs(Math.sin((f - w) * 0.28))], head: [0.05 * Math.sin(f * 0.7), -0.2, 0]}} /></Set>;
};
/** De noob stampt weg; de pro blijft alleen achter met de knop */
export const Okay: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, s = Math.sin(f * 0.52), go = smooth(8, 18, f), x = HOME[0] + 1.2 - 0.075 * Math.max(0, f - 8);
  return <Set f={f} t={t} shot={two(u, -0.3)}><Actor look={NOOB} p={[x, 0.12 * Math.abs(s) * go, 1.4]} ry={lerp(0.4, -L + 0.5, go)} face="flat" brow={0.4} mouth={talk(t, f)} pose={{legs: [0.65 * s * go, -0.65 * s * go], arms: [-0.7 * s * go, 0.7 * s * go], out: 0.1, head: [-0.1, 0.3 * go, 0]}} />
    <Actor look={PRO} p={HOLE} ry={-0.6} face="smile" brow={0.1} pose={{arms: [-0.6, -0.6], out: -0.25, head: [0, -0.3, 0]}} /></Set>;
};
/** Ongemakkelijke stilte: het hoofd draait telkens naar de knop */
export const Alone: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, look = smooth(12, 17, f) * (1 - smooth(24, 28, f)) + smooth(t.frames - 13, t.frames - 5, f);
  return <Set f={f} t={t} shot={{pos: [lerp(1.6, 1.0, u), 4.2, lerp(13.4, 11.6, u)], target: [0.9, 3.5, 0.3], fov: 42, roll: 0}}><Actor look={PRO} p={HOLE} ry={-0.15} face="flat" brow={0.1} mouth={talk(t, f)} pose={{arms: [0, 0], out: 0.05, head: [0.12 * look, -0.95 * look, 0]}} /></Set>;
};
/** Steeds dichterbij, zwetend */
export const What: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames;
  return <Set f={f} t={t} shot={{pos: [HOLE[0] - lerp(1.6, 0.7, u), 4.9, lerp(8.0, 5.8, u)], target: [HOLE[0] - 0.05, 4.05, 0.3], fov: 42, roll: lerp(-0.05, 0.06, u)}}><Actor look={PRO} p={HOLE} ry={-0.3} face="smile" brow={-0.45} mouth={talk(t, f)} pose={{arms: [-0.9, -0.9], out: -0.3 + 0.06 * Math.sin(f * 1.1), head: [0.06, -0.25 + 0.03 * Math.sin(f * 1.7), 0.05]}} />
    {[0, 1, 2].map((i) => { const p = ((f + i * 13) % 38) / 38; return <mesh key={i} position={[HOLE[0] + [-0.52, 0.5, 0.3][i], 5.05 - 0.75 * p, 0.98]} scale={[0.05, 0.085, 0.04]}><sphereGeometry args={[1, 16, 12]} /><meshStandardMaterial color="#8fdcff" roughness={0.1} /></mesh>; })}</Set>;
};
/** Drukken (9), bel (20), luik open (22), nog even hangen, vallen (30) en plof (41) */
export const Press: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), press = smooth(8, 10, f) * (1 - 0.4 * smooth(14, 18, f)), open = f < 22 ? 0 : 1 + 0.12 * Math.exp(-(f - 22) / 5) * Math.cos((f - 22) * 0.9) - Math.exp(-(f - 22) * 1.2), cut = 43;
  if (f < cut) { const s = Math.max(0, f - 30) / 30, y = Math.max(-3.3, -0.5 * 50 * s * s), reach = smooth(2, 9, f) * (1 - smooth(16, 21, f)), k = 0.15 * Math.exp(-Math.abs(f - 41) / 2), wave = f > 22 ? Math.sin(f * 1.6) : 0;
    return <Set k="a" f={f} t={t} press={press} open={open} shot={{pos: [lerp(-1.4, -0.2, f / cut) + jitter(f, 1) * k, 5.0 + jitter(f, 2) * k, lerp(16.4, 15.0, f / cut)], target: [0.7, 3.5, 0.3], fov: 42, roll: 0.02}} fx={{shock: f > 9 && f < 18 ? (f - 9) * 0.06 : 0, shockAmp: 0.08}}>
      <Actor look={PRO} p={[HOLE[0] - 0.75 * reach, y, HOLE[2]]} ry={lerp(-L + 0.15, 0, smooth(17, 23, f))} face={f > 22 ? 'shock' : 'smile'} brow={f > 22 ? -0.4 : -0.3} pose={{lean: 0.4 * reach, legs: [0.5 * wave, -0.5 * wave], arms: [f > 24 ? -2.7 : 0, f > 24 ? -2.7 : lerp(0, f < 7 ? -2.6 : -1.25, reach)], outs: [f > 22 ? 0.5 : 0.1, f > 22 ? 0.5 : 0], head: [f > 22 && f < 29 ? 0.35 : 0, 0, 0]}} />
      <Puff s={(f - 41) / 30} p={[HOLE[0], 0.2, 0.6]} /></Set>; }
  const u = (f - cut) / (t.frames - cut);
  return <Set k="b" f={f} t={t} press={0.6} open={1} shot={pit(u, 1)}><Actor look={PRO} p={[HOLE[0], -3.3 + 0.25 * Math.sin(smooth(cut, cut + 8, f) * Math.PI), HOLE[2]]} face="flat" brow={0.3} mouth={talk(t, f)} pose={{arms: [-2.5, -2.5], out: 0.5, head: [-0.2, 0, 0.12]}} /></Set>;
};
/** De noob komt terug en kijkt over de rand */
export const Did: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, a = smooth(0, 9, f), s = Math.sin(f * 0.8) * (1 - a);
  return <Set f={f} t={t} press={0.6} open={1} shot={{pos: [lerp(3.4, 2.4, u), lerp(5.2, 4.8, u), lerp(17.2, 15.8, u)], target: [1.0, 1.6, 0.3], fov: 42, roll: -0.02}}><Actor look={NOOB} p={[lerp(-3.6, -0.7, a), 0.1 * Math.abs(s), 2.5]} ry={0.85} face="smile" brow={-0.3} mouth={talk(t, f)} pose={{lean: 0.3 * a, legs: [0.6 * s, -0.6 * s], arms: [-0.3, -0.3], out: 0.35, head: [0.25 * a, 0.1, 0.12 * Math.sin(f * 0.25)]}} />
    <Actor look={PRO} p={[HOLE[0], -3.3, HOLE[2]]} ry={-0.5} face="flat" brow={0.35} pose={{arms: [-2.5, -2.5], out: 0.5}} /></Set>;
};
export const No: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, j = wordFrame(t, 'just');
  return <Set f={f} t={t} press={0.6} open={1} shot={pit(u, -1)}><Actor look={PRO} p={[HOLE[0], -3.3, HOLE[2]]} ry={-0.2} face="smile" brow={-0.45} mouth={talk(t, f)} pose={{arms: [-2.5, -2.5], out: 0.45 + 0.1 * Math.sin(f * 0.5), head: [-0.2, (f < j ? 0.4 * Math.sin(f * 0.75) : -0.45), 0]}} /></Set>;
};
/** De munten vallen, maar op de verkeerde */
export const Rain: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, w = wordFrame(t, 'look') - 4, up = smooth(w - 4, w + 3, f), hop = Math.abs(Math.sin(Math.max(0, f - w) * 0.3));
  return <Set f={f} t={t} press={0.7} open={1} shot={{pos: [lerp(-5.4, -3.6, u), lerp(3.0, 3.8, u), lerp(16.8, 15.4, u)], target: [-2.4, 4.1, 0.5], fov: 42, roll: lerp(-0.04, 0.01, u)}}><Coins s={(f + 12) / 30} /><Actor look={NOOB} p={[HOME[0], 0.9 * hop, HOME[2]]} ry={0.2} face="smile" brow={-0.4} mouth={talk(t, f)} pose={{arms: [-2.7 * up, -2.7 * up], out: 0.5, head: [-0.3 * up, 0, 0.1 * Math.sin(f * 0.4)]}} /></Set>;
};
/** Eén munt stuitert precies op het hoofd van de pro */
export const Fair: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, b = (f - 5) / 30, bonk = f >= 5 ? Math.exp(-(f - 5) / 4) : 0, y = b < 0 ? 2.15 + 60 * b * b + 6 * -b : 2.15 + 6.5 * b - 14 * b * b;
  return <Set f={f} t={t} press={0.7} open={1} shot={pit(u, 1)}><group position={[-0.4, 0, 0]}><Coins s={5} n={40} /></group>{y > 0.05 && <group position={[HOLE[0] + Math.max(0, b) * 3.2, y, HOLE[2] + 0.1 + Math.max(0, b)]} rotation={[0.3 + f * 0.5, 0, 0.4]}><mesh castShadow><cylinderGeometry args={[0.42, 0.42, 0.14, 28]} /><meshStandardMaterial color="#ffc21a" metalness={0.35} roughness={0.25} emissive="#a05a00" emissiveIntensity={0.45} /></mesh></group>}
    <Actor look={PRO} p={[HOLE[0], -3.3 - 0.3 * bonk, HOLE[2]]} ry={-0.1} face="flat" brow={0.55} mouth={talk(t, f)} pose={{arms: [-2.5 + 0.3 * Math.sin(f * 0.9), -2.5 - 0.3 * Math.sin(f * 0.9)], out: 0.5, head: [0.35 * bonk - 0.2, 0.12 * Math.sin(f * 0.6), 0]}} /></Set>;
};
/** Munten opgezogen, aanloop, sprong; eindigt één frame voor Hook frame 0 */
export const Again: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), g = f - t.frames, cut = wordFrame(t, 'press') - 2;
  if (f < cut) { const u = f / cut; return <Set k="a" f={f} t={t} press={0.7} open={1} shot={near(HOME[0], u, 1, 10.6, 0.2)}><Coins s={5} take={smooth(0, cut - 1, f)} /><Actor look={NOOB} p={HOME} ry={0.1} face="smile" brow={-0.3} mouth={talk(t, f)} pose={{arms: [-1.3, -1.3], out: 0.6 - 0.5 * u}} /></Set>; }
  const w = smooth(-17, -10, g);
  return <Set k="b" f={f} t={t} press={0.6 * (1 - smooth(-20, -12, g))} open={lid(g)} shot={loopShot(g)}>
    {g >= -11 ? <Dive f={g} /> : <><Actor look={NOOB} p={[HOME[0], 0.35 * Math.abs(Math.sin(f * 0.4)) * (1 - w), 0.7]} ry={L - 0.45} squash={0.5 * smooth(-15, -9, g)} face="smile" brow={-0.2} mouth={talk(t, f)} pose={{arms: [0.6 * w, 0.6 * w], out: 0.15}} /><Actor look={PRO} p={[HOLE[0], -3.3, HOLE[2]]} ry={-L + 0.5} face="shock" brow={-0.3} pose={{arms: [-2.5, -2.5], out: 0.5}} /></>}</Set>;
};
