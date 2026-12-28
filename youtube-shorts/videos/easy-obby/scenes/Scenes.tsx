import React from 'react';
import {useCurrentFrame} from 'remotion';
import {Smoke} from '../../../src/shared/Particles';
import {Stage, type Fx, type Shot} from '../../../src/shared/Stage';
import {clamp, jitter, lerp, smooth} from '../../../src/shared/math';
import {wordFrame} from '../../../src/shared/timing';
import type {SceneProps} from '..';
import {Bits} from '../../real-physics/scenes/Blocky';
import {Actor, Arena, close, DUSK, film, Flying, HIT, NOOB, PRO, SPOT, STAND, Stuck, talk, wide} from './Arena';

const Set: React.FC<{shot: Shot; ang: number; f: number; t: SceneProps['t']; fx?: Fx; k?: string; children: React.ReactNode}> = ({shot, ang, f, t, fx, k, children}) => <Stage key={k} shot={shot} fx={{aperture: 0.75, bloom: 0.42, vignette: 0.42, ...fx}} lights={DUSK}><Arena ang={ang} t={(f + t.from) / 30} />{children}</Stage>;
const slow = 0.075; // gewone draaisnelheid van de balk, radialen per frame
const ImpactFx = (f: number): Fx => ({shock: f > 0 && f < 14 ? f * 0.08 : 0, shockAmp: 0.22 * Math.max(0, 1 - f / 14), aberration: 0.12 + 0.6 * Math.exp(-Math.max(0, f) / 5)});
const Puff: React.FC<{s: number; p: [number, number, number]}> = ({s, p}) => <Smoke t={s + 1} sources={[p, [p[0] + 0.6, p[1], p[2] + 0.4], [p[0] - 0.6, p[1] + 0.3, p[2]]]} amount={s > 0 ? clamp(s * 14) * (1 - smooth(0.3, 0.9, s)) : 0} count={26} size={1.5} rise={0.7} life={1} color="#e9c9d6" />;

/** Frame 0: de balk raakt de noob. Daarna de pro, die het niet kan aanzien. */
export const Hook: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'literally') - 2, s = film(f), ang = HIT + s * 2.6;
  if (f < cut) { const w = wide(f), k = 0.25 * Math.exp(-f / 7); return <Set k="a" f={f} t={t} ang={ang} shot={{...w, pos: [w.pos[0] + jitter(f, 1) * k, w.pos[1] + jitter(f, 2) * k, w.pos[2]]}} fx={ImpactFx(f)}>
    <Flying look={NOOB} s={s} f={f} /><group position={[0, 1.6, SPOT]}><Bits t={s} n={22} power={0.8} colors={['#ffe14d', '#21b573', '#ffffff']} /></group><Puff s={s} p={[0, 1.8, SPOT]} />
    <Actor look={PRO} p={[2.4, 0, STAND - 1]} ry={Math.PI - 0.5} pose={{arms: [-0.3, -2.4 * smooth(4, 12, f)], out: 0.1}} /></Set>; }
  const n = f - cut, u = n / (t.frames - cut), one = wordFrame(t, 'one');
  return <Set k="b" f={f} t={t} ang={ang} shot={close(u, 0, 1, 10, 0, 0.55)}><Actor look={PRO} p={[0, 0, STAND]} ry={0.12} brow={-0.35} face="flat" mouth={talk(t, f)} pose={{arms: [-0.25 - 0.2 * Math.sin(f * 0.5), lerp(-0.6, -2.5, smooth(one - 5, one, f)) + 0.12 * Math.sin(f * 0.9)], outs: [0.5, 0.18], head: [0.05 + 0.1 * Math.sin(f * 0.45), 0.12 * Math.sin(f * 0.23), 0]}} /></Set>;
};
/** De noob zit met zijn hoofd in de vloer en praat gewoon door */
export const Excuse: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, land = smooth(-2, 6, f);
  return <Set f={f} t={t} ang={0.9 + f * slow} shot={{pos: [lerp(-3.0, -1.2, u) + jitter(f, 1) * 0.15 * Math.exp(-Math.abs(f - 6) / 3), 4.6, STAND + lerp(16.4, 15.2, u)], target: [0.1, 3.0, STAND], fov: 42, roll: -0.03}}>
    <Stuck look={NOOB} p={[1.7, 0, STAND + 0.6]} f={f} land={land} kick={0.35 + 0.9 * talk(t, f)} /><Puff s={(f - 5) / 30} p={[1.7, 0.2, STAND + 1.2]} />{f > 5 && <group position={[1.7, 0, STAND + 0.6]}><Bits t={(f - 5) / 30} n={16} power={0.45} colors={['#ffb01f', '#ffd980']} /></group>}
    <Actor look={PRO} p={[-1.8, 0, STAND]} ry={0.55} face="flat" brow={-0.2} pose={{arms: [-0.15, -0.15], out: 0.55, head: [0.18, 0.35, 0.1 * Math.sin(f * 0.12)]}} /></Set>;
};
export const Circle: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, on = smooth(0, 6, f), a = f * 0.36;
  return <Set f={f} t={t} ang={-1.2 + f * 0.17} shot={close(u, -0.4, -1, 8.4)}><Actor look={PRO} p={[-0.6, 0, STAND]} ry={-0.1} face="flat" brow={-0.45} mouth={talk(t, f)} pose={{arms: [-0.2, on * (-1.9 + 0.5 * Math.sin(a))], outs: [0.35, on * (0.35 + 0.45 * Math.cos(a))], head: [0.08 * Math.sin(f * 0.6), 0.1, 0.12]}} /></Set>;
};
/** Heldenmoment: laag camerastandpunt en langzaam naar voren */
export const Plan: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, up = smooth(wordFrame(t, 'plan') - 6, wordFrame(t, 'plan'), f);
  return <Set f={f} t={t} ang={2 + f * slow} shot={{pos: [lerp(-2.2, -0.9, u), 1.5, STAND + lerp(9.4, 6.9, u)], target: [0, 3.55, STAND], fov: 44, roll: lerp(0.07, 0, u)}}><Actor look={NOOB} p={[0, 0, STAND]} ry={-0.08} face="flat" brow={-0.5} mouth={talk(t, f)} pose={{arms: [-0.1, -2.9 * up], outs: [0.75, 0.1], head: [-0.05, 0.2 * (1 - smooth(2, 10, f)), 0]}} /></Set>;
};
export const OhNo: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames;
  return <Set f={f} t={t} ang={3.6 + f * slow} shot={close(u, 0, 1, 7.4)}><Actor look={PRO} p={[0, 0, STAND]} ry={0.05} face="flat" brow={0.4} mouth={talk(t, f) * 0.8} pose={{arms: [0, 0], out: 0.06, head: [0.32 * smooth(8, 22, f), 0.22 * Math.sin(f * 0.25), 0]}} /></Set>;
};
/** De balk stopt beleefd, wacht even, en slaat dan toch toe */
export const Ask: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), bar = wordFrame(t, 'stop'), hit = t.frames - 17, wind = smooth(hit - 9, hit - 4, f), ang = f < hit ? lerp(lerp(-2.7, -0.72, smooth(0, bar + 5, f)) - 0.4 * wind, HIT, smooth(hit - 4, hit, f)) : HIT + film(f - hit) * 5, s = film(f - hit), k = f >= hit ? 0.25 * Math.exp(-(f - hit) / 6) : 0, u = f / t.frames;
  return <Set f={f} t={t} ang={ang} shot={{pos: [lerp(-5.6, -4.4, u) + jitter(f, 1) * k, 3.7 + jitter(f, 2) * k, lerp(16.4, 15.2, u)], target: [lerp(-0.9, -0.2, u), 2.9, SPOT - 0.4], fov: 42, roll: 0.02}} fx={ImpactFx(f - hit)}>
    {f < hit ? <Actor look={NOOB} p={[0, 0, SPOT]} ry={-0.95} face={f > hit - 9 ? 'shock' : 'smile'} brow={0.3} mouth={f > hit - 9 ? undefined : talk(t, f)} pose={{arms: [-2.75 + 0.25 * Math.sin(f * 0.6) * (1 - smooth(bar + 6, bar + 10, f)), -0.1], outs: [0.15, 0.1], head: [0, -0.35, 0]}} /> : <><Flying look={NOOB} s={s} f={f} /><group position={[0, 1.6, SPOT]}><Bits t={s} seed={5} n={22} power={0.8} colors={['#ffe14d', '#21b573', '#ffffff']} /></group><Puff s={s} p={[0, 1.8, SPOT]} /></>}</Set>;
};
/** De zonnebril zakt naar beneden op "professional" */
export const Move: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, w = wordFrame(t, 'watch') - 2, p = wordFrame(t, 'professional'), z = lerp(-2.2, 0.6, smooth(0, w + 6, f)), step = Math.sin(f * 0.55) * (1 - smooth(w + 2, w + 8, f)), drop = 4.2 * (1 - smooth(p - 9, p + 5, f) ** 1.5);
  return <Set f={f} t={t} ang={1 + f * slow} shot={{pos: [lerp(2.6, 0.9, u), lerp(2.6, 2.2, u), STAND + lerp(9.8, 8.2, u)], target: [0, 3.35, STAND], fov: 43, roll: lerp(-0.06, 0.02, u)}}>
    <Stuck look={NOOB} p={[-3.0, 0, STAND - 1.4]} f={f} kick={0.7} /><Actor look={PRO} p={[0.3, 0.12 * Math.abs(step), STAND + z]} face="smile" brow={-0.3} shades={f > p - 9 ? drop : undefined} mouth={talk(t, f)} pose={{legs: [0.6 * step, -0.6 * step], arms: [-0.6 * step - 0.1, 0.6 * step - 1.4 * smooth(p, p + 8, f)], outs: [0.25, 0.2], head: [0, 0.1 * step, 0]}} /></Set>;
};
/** Salto over de balk; één rondje later komt de balk terug */
const APEX = 15, BACK = 10;
export const Trick: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), w = (Math.PI * 2 + HIT) / (t.frames - APEX + BACK), p = clamp((f - 1) / 27), y = 5.6 * 4 * p * (1 - p), sq = 0.7 * Math.exp(-Math.max(0, f - 28) / 3) * (f >= 28 ? 1 : 0), u = f / t.frames, arm = smooth(28, 34, f);
  return <Set f={f} t={t} ang={(f - APEX) * w} shot={{pos: [lerp(-5.4, 3.0, smooth(0, 1, u)), lerp(2.2, 3.6, u), 16.6 - 1.4 * u], target: [0, lerp(3.4, 2.9, u) + 0.35 * y, SPOT], fov: 42, roll: lerp(0.06, -0.02, u)}}>
    <group position={[0, y + 2.6, SPOT]} rotation={[-Math.PI * 2 * smooth(0.08, 0.92, p), 0, 0]}><group position={[0, -2.6, 0]}><Actor look={PRO} p={[0, 0, 0]} shades={0} face="smile" squash={sq} brow={-0.3} mouth={talk(t, f)} pose={{arms: [p < 1 ? -0.8 : -2.6 * arm, p < 1 ? -0.8 : -2.6 * arm], out: p < 1 ? 0.5 : 0.65 * arm, legs: p > 0 && p < 1 ? [-1.1 * Math.sin(p * Math.PI), -1.1 * Math.sin(p * Math.PI)] : [0, 0]}} /></group></group>
    <Puff s={(f - 28) / 30} p={[0, 0.2, SPOT + 0.6]} /></Set>;
};
export const Again: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = BACK + 13, s = film(f - BACK), ang = f < BACK ? HIT + (f - BACK) * 0.1 : HIT + s * 5, k = f >= BACK ? 0.25 * Math.exp(-(f - BACK) / 6) : 0;
  if (f < cut) return <Set k="a" f={f} t={t} ang={ang} shot={{pos: [3.0 + jitter(f, 1) * k, 3.6 + jitter(f, 2) * k, 15.2], target: [lerp(0, 5, smooth(BACK, cut, f)), lerp(2.9, 4.2, smooth(BACK, cut, f)), SPOT], fov: 42, roll: -0.02}} fx={ImpactFx(f - BACK)}>
    {f < BACK ? <Actor look={PRO} p={[0, 0, SPOT]} shades={0} face="smile" brow={-0.3} pose={{arms: [-2.6, -2.6], out: 0.65}} /> : <><Flying look={PRO} s={s} f={f} shades={s * 7} ry={0} /><group position={[0, 1.6, SPOT]}><Bits t={s} seed={8} n={22} power={0.8} colors={['#e0322f', '#ffffff', '#23252f']} /></group><Puff s={s} p={[0, 1.8, SPOT]} /></>}</Set>;
  const n = f - cut, u = n / (t.frames - cut), a = f * 0.36;
  return <Set k="b" f={f} t={t} ang={1 + n * 0.17} shot={close(u, 0, -1, 8.2)}><Actor look={NOOB} p={[-0.2, 0, STAND]} ry={-0.1} face="smile" brow={-0.4} mouth={talk(t, f)} pose={{arms: [-0.2, -1.9 + 0.5 * Math.sin(a)], outs: [0.35, 0.35 + 0.45 * Math.cos(a)], head: [0.08 * Math.sin(f * 0.6), 0.1, 0.12]}} /></Set>;
};
export const Nobody: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames;
  return <Set f={f} t={t} ang={2.4 + f * slow} shot={{pos: [lerp(3.0, 1.2, u) + jitter(f, 1) * 0.15 * Math.exp(-Math.abs(f - 6) / 3), 4.6, STAND + lerp(16.4, 15.2, u)], target: [-0.1, 3.0, STAND], fov: 42, roll: 0.03}}>
    <Stuck look={PRO} p={[-1.7, 0, STAND + 0.6]} f={f} land={smooth(-2, 6, f)} kick={0.35 + 0.9 * talk(t, f)} /><Puff s={(f - 5) / 30} p={[-1.7, 0.2, STAND + 1.2]} />{f > 5 && <group position={[-1.7, 0, STAND + 0.6]}><Bits t={(f - 5) / 30} seed={3} n={16} power={0.45} colors={['#ffb01f', '#ffd980']} /></group>}
    <Actor look={NOOB} p={[1.7, 0, STAND]} ry={-0.55} face="smile" brow={0.2} pose={{arms: [-0.15, -0.15], out: 0.55, head: [0.18, -0.35, -0.12]}} /></Set>;
};
/** De noob kijkt recht in de camera */
export const Saw: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), u = f / t.frames, turn = smooth(0, 7, f), wh = wordFrame(t, 'whole');
  return <Set f={f} t={t} ang={3.4 + f * slow} shot={{pos: [lerp(0.9, 0.4, u), 4.7, STAND + lerp(8.6, 6.6, smooth(0, 0.8, u))], target: [0.2, 3.7, STAND], fov: 42, roll: lerp(-0.03, 0.03, u)}}>
    <Stuck look={PRO} p={[-2.9, 0, STAND - 1.6]} f={f} kick={0.8} /><Actor look={NOOB} p={[0.4, 0, STAND]} ry={lerp(-0.8, 0.03, turn)} face="smile" brow={0.35} mouth={talk(t, f)} pose={{lean: 0.16 * turn, arms: [-1.35 * smooth(wh - 5, wh + 2, f) + 0.1 * Math.sin(f * 0.5), -0.2], outs: [0.12, 0.3], head: [-0.1, 0, 0.1 * Math.sin(f * 0.3)]}} /></Set>;
};
/** Aanloop, sprong, omdraaien, en op het frame ná het laatste raakt de balk */
export const Turn: React.FC<SceneProps> = ({t}) => {
  const f = useCurrentFrame(), cut = wordFrame(t, 'how') - 3, g = f - t.frames;
  if (f < cut) return <Set k="a" f={f} t={t} ang={-1 + f * slow} shot={close(f / cut, 0, 1, 8)}><Actor look={NOOB} p={[0, 0.5 * Math.abs(Math.sin(f * 0.35)), STAND]} face="smile" brow={0.25} mouth={talk(t, f)} pose={{arms: [-2.7, -2.7], out: 0.45 + 0.1 * Math.sin(f * 0.7), head: [0, 0, 0.1 * Math.sin(f * 0.35)]}} /></Set>;
  const n = f - cut, land = t.frames - cut - 15, jump = land - 17, run = clamp(n / jump), p = clamp((n - jump) / 17), z = p > 0 ? lerp(11.6, SPOT, p) : lerp(STAND + 1.4, 11.6, run), y = 3.4 * 4 * p * (1 - p), st = Math.sin(f * 0.85) * (p > 0 ? 0 : 1), tn = smooth(land, land + 6, n), sq = n >= land ? 0.6 * Math.exp(-(n - land) / 2.5) : 0;
  return <Set k="b" f={f} t={t} ang={HIT + g * (2.6 * 0.35) / 30 * lerp(3.2, 1, smooth(-12, 0, g))} shot={(() => { const w = wide(g), k = smooth(-36, -9, g), m = (a: number[], b: number[]) => a.map((v, i) => lerp(v, b[i], k)) as [number, number, number]; return {...w, pos: m([-9.5, 6.6, 29], w.pos), target: m([-0.2, 2.6, 11.5], w.target)}; })()}>
    <Actor look={NOOB} p={[0, y + 0.15 * Math.abs(st), z]} ry={lerp(-Math.PI + 0.35, -Math.PI / 2, tn)} squash={sq} face={tn > 0.5 ? 'shock' : 'smile'} mouth={tn > 0.5 ? undefined : talk(t, f)} pose={{legs: p > 0 && p < 1 ? [0.7, -0.7] : [0.8 * st, -0.8 * st], arms: [lerp(p > 0 ? -2.4 : -0.8 * st, -2.4, tn), lerp(p > 0 ? -2.4 : 0.8 * st, -2.4, tn)], out: 0.2 + 0.6 * tn}} />
    <Actor look={PRO} p={[2.4, 0, STAND - 1]} ry={Math.PI - 0.5} pose={{arms: [-0.3 * smooth(-14, -2, g), 0], out: 0.1}} /></Set>;
};
