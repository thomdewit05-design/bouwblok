// Stap 2: maakt alle geluiden met code en mengt ze onder de stem tot public/<video>/mix.wav.
// Welke geluiden een scène krijgt, staat bij "geluid" in script.json.
import {execFileSync, spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {ROOT, videoArg, readJson} from './lib/paths.mjs';
import {readWavMono, resample, writeWav} from './lib/audio.mjs';
import * as S from './lib/synth.mjs';

const {smooth, SR} = S, id = videoArg();
const timing = readJson(join(ROOT, 'videos', id, 'timing.json')), script = readJson(join(ROOT, 'videos', id, 'script.json'));
const steady = (v) => () => v;
const FADE = 0.25;
const bang = (sec, len) => S.shape(S.drive(S.add(
  S.buf(sec).map((_, i) => { const t = i / SR; return 1.5 * Math.sin(2 * Math.PI * (48 * t + 1.6 * (1 - Math.exp(-t * 45)))) * Math.exp(-t / 0.13); }),
  S.shape(S.filter(S.noise(sec, 5), 'lp', (t) => 7000 * Math.exp(-t * 16) + 200), (t) => 1.6 * Math.exp(-t / 0.045)),
  S.clang(sec, [311, 437, 683, 1024, 1571, 2210, 3377], 0.12).map((v) => v * 1.4)), 2.2), (t) => 1 - smooth(len - 0.06, len, t));

// Elk effect: (lengte in s) => {x: geluid, gain, at?: start in s, fade?: in- en uitfaden}
const FX = {
  'motor-loopt-vast': (d) => ({x: S.shape(S.add(S.engine(d, (t) => 26 * (1 - smooth(0.05, 0.95, t)) + 4, steady(0.95), 2), S.scrape(d, (t) => 0.4 * (1 - smooth(0.7, 0.9, t)) * (0.4 + 0.6 * (Math.sin(t * 21) > -0.2)))), (t) => 1 - smooth(0.86, 0.92, t)), gain: 0.5}),
  'klap-zacht': () => ({x: bang(0.5, 0.4), gain: 0.55, at: 26 / 30}),
  'sissen': (d) => ({x: S.shape(S.filter(S.noise(d, 41), 'bp', 5200, 0.7), (t) => 0.8 + 0.2 * Math.sin(t * 7)), gain: 0.05, fade: 0.05}),
  'terugspoelen': () => ({x: S.shape(S.add(S.filter(S.noise(0.6, 8), 'bp', (t) => 500 + 5200 * (t / 0.55) ** 2, 2).map((v) => v * 2), S.buf(0.6).map((_, i) => { const t = i / SR; return 0.28 * Math.sin(2 * Math.PI * (300 * t + 900 * t * t) + 3 * Math.sin(t * 190)); })), (t) => smooth(0, 0.06, t) * (1 - smooth(0.48, 0.56, t))), gain: 0.4}),
  'motor-soepel': (d) => ({x: S.engine(d, steady(27), steady(0.05), 11), gain: 0.24, at: 0.5}),
  'motor-ruwer': (d) => ({x: S.engine(d, (t) => 27 - 9 * smooth(1.4, d, t), (t) => 0.1 + 0.4 * smooth(0.8, d, t), 12), gain: 0.27}),
  'motor-gedempt': (d) => ({x: S.filter(S.engine(d, (t) => 18 - 4 * smooth(1, d, t), steady(0.6), 13), 'lp', (t) => 520 - 300 * smooth(1.5, 3.4, t), 0.9), gain: 0.42}),
  'motor-kapot': (d) => ({x: S.engine(d, (t) => 17 + 14 * smooth(1.8, d, t), (t) => 0.65 + 0.35 * smooth(0, d, t), 14), gain: 0.36, fade: 0.03}),
  'olie': (d) => ({x: S.add(S.bubbles(d, steady(26), 260, 900), S.filter(S.noise(d, 33), 'bp', 700, 0.6).map((v) => v * 0.12)), gain: 0.1, at: 0.5}),
  'borrelen': (d) => ({x: S.bubbles(d, (t) => 17 * (1 - smooth(1.6, 3.6, t)), 90, 320, 35), gain: 0.3}),
  'schuren': (d) => ({x: S.scrape(d, (t) => 0.55 + 0.45 * smooth(0, d, t)), gain: 0.2, fade: 0.02}),
  'vonken': (d) => ({x: S.crackle(d, 55), gain: 0.12, fade: 0.02}),
  'klap': () => ({x: bang(0.3, 0.2), gain: 1.15, at: 2 / 30}),
  'stilte': () => null,
  'sissen-na-stilte': (d) => ({x: S.shape(S.filter(S.noise(d, 41), 'bp', 5200, 0.7), (t) => smooth(0.62, 1.1, t) * (0.8 + 0.2 * Math.sin(t * 7))), gain: 0.05, fade: 0}),
};

// Tijd (s) binnen een scène waarop een woord begint
const at = (sc, word, nth = 0) => { const w = sc.words.filter((x) => x.text.toLowerCase().replace(/[^a-z0-9']/g, '') === word)[nth]; if (!w) throw new Error(`Woord "${word}" niet gevonden in ${sc.id}`); return w.start - sc.from / timing.fps; };
/** Banden en wind: ruis met een donkere en een lichte laag. speed(t) 0..1 */
const road = (d, speed, seed) => S.shape(S.add(S.filter(S.noise(d, seed), 'bp', (t) => 120 + 300 * speed(t), 0.8).map((v) => v * 1.5), S.filter(S.noise(d, seed + 1), 'bp', (t) => 500 + 1500 * speed(t), 0.6).map((v) => v * 0.55)), (t) => speed(t) * (0.85 + 0.15 * Math.sin(t * 23)));
const rub = (d, level, f, seed) => S.shape(S.add(S.filter(S.noise(d, seed), 'bp', f, 1.4), S.filter(S.noise(d, seed + 1), 'bp', f * 2.3, 3).map((v) => v * 0.6)), level);
Object.assign(FX, {
  'pedaal': () => ({x: S.add(S.shape(S.filter(S.noise(0.35, 51), 'bp', (t) => 400 + 3000 * t, 1.5), (t) => smooth(0, 0.1, t) * (1 - smooth(0.17, 0.24, t)) * 0.9), Float32Array.from({length: 0.6 * SR}, (_, i) => { const t = i / SR - 0.22; return t < 0 ? 0 : 1.3 * Math.sin(2 * Math.PI * (70 * t + 0.8 * (1 - Math.exp(-t * 60)))) * Math.exp(-t / 0.07) + 0.3 * Math.sin(2 * Math.PI * 412 * t) * Math.exp(-t / 0.05); })), gain: 0.75}),
  'weg-snel': (d, sc) => ({x: road(d, (t) => 0.25 + 0.75 * smooth(at(sc, 'and') - 0.12, at(sc, 'and') - 0.05, t), 61), gain: 0.55, fade: 0.03}),
  'wind': (d, sc) => ({x: S.scrape(d, (t) => 0.7 * smooth(at(sc, 'and') - 0.1, at(sc, 'and'), t), 63), gain: 0.09, fade: 0.03}),
  'overgang': () => ({x: S.shape(S.filter(S.noise(0.5, 65), 'bp', (t) => 3500 * Math.exp(-t * 5) + 200, 1.5), (t) => smooth(0, 0.05, t) * (1 - smooth(0.2, 0.45, t))), gain: 0.5}),
  'weg-remt': (d, sc) => ({x: road(d, (t) => 0.6 - 0.5 * smooth(at(sc, 'squeeze'), at(sc, 'slow') + 0.8, t), 67), gain: 0.32}),
  'rem-aanleggen': (d, sc) => { const a = at(sc, 'squeeze'); return {x: S.add(rub(d, (t) => smooth(a, a + 0.15, t) * (1 - smooth(a + 1.8, d - 0.2, t)), 900, 69), S.shape(S.filter(S.noise(d, 70), 'lp', 300), (t) => (t > a ? 2.5 * Math.exp(-(t - a) / 0.04) : 0))), gain: 0.4}; },
  'remstoten': (d, sc) => { const a = at(sc, 'stop'), b = at(sc, 'three') - 0.07; return {x: S.add(rub(d, (t) => (t > a && t < b ? Math.sin(Math.PI * (((t - a) / (b - a)) * 9 % 1)) ** 1.5 : 0), 1100, 71), road(d, () => 0.4, 73).map((v) => v * 0.5)), gain: 0.45}; },
  // Echte remmen piepen rond 2 tot 4 kHz, met een licht zwevende toon
  'piep': (d, sc) => { const a = at(sc, 'metal'), q = at(sc, 'squeal') - 0.1; let p1 = 0, p2 = 0; return {x: Float32Array.from({length: Math.round(d * SR)}, (_, i) => { const t = i / SR, f = 2450 + 60 * Math.sin(t * 31) + 25 * Math.sin(t * 77); p1 += 2 * Math.PI * f / SR; p2 += 2 * Math.PI * f * 1.507 / SR; return Math.tanh(1.5 * (Math.sin(p1) + 0.35 * Math.sin(p2))) * (0.22 * smooth(a, a + 0.3, t) + 0.78 * smooth(q, q + 0.15, t)) * (0.8 + 0.2 * Math.sin(t * 43)); }), gain: 0.15}; },
  'weg-laag': (d) => ({x: road(d, () => 0.5, 75), gain: 0.3}),
  'koken': (d, sc) => { const a = at(sc, 'boils'); return {x: S.bubbles(d, (t) => 1 + 38 * smooth(a - 0.2, a + 2, t), 160, 700, 77), gain: 0.3}; },
  'gloed': (d) => ({x: S.add(S.filter(S.noise(d, 79), 'bp', 5200, 0.7).map((v) => v * 0.25), S.filter(S.noise(d, 80), 'bp', 210, 1).map((v) => v * 0.9)), gain: 0.22}),
  'pedaal-zakt': (d, sc) => { const a = at(sc, 'sinks') - 0.25, b = at(sc, 'floor') + 0.25; let p = 0; return {x: S.add(Float32Array.from({length: Math.round(d * SR)}, (_, i) => { const t = i / SR, g = smooth(a, a + 0.2, t) * (1 - smooth(b - 0.1, b, t)); p += (95 + 40 * Math.sin(t * 6) + 30 * Math.sin(t * 17)) / SR; return g * (((p % 1) * 2 - 1) * 0.3); }), S.filter(S.bubbles(d, (t) => (t > a && t < b ? 24 : 1), 120, 420, 81), 'lp', 1500), S.shape(S.filter(S.noise(d, 82), 'lp', 240), (t) => (t > b ? 3 * Math.exp(-(t - b) / 0.05) : 0))), gain: 0.32}; },
  'wind-op': (d) => ({x: road(d, (t) => 0.06 + 0.19 * smooth(d - 1.2, d, t), 61), gain: 0.55, fade: 0.01}),
});

/** Motor met een droge, tikkende bijklank: metaal zonder koeling. dry(t) 0..1 */
const hotEngine = (d, rev, dry, seed) => S.add(S.engine(d, rev, (t) => 0.1 + 0.6 * dry(t), seed), S.shape(S.filter(S.noise(d, seed + 40), 'bp', 1900, 6), (t) => 1.6 * dry(t) * Math.max(0, Math.sin(2 * Math.PI * 13 * t)) ** 12));
const hiss = (d, level, f, seed) => S.shape(S.filter(S.noise(d, seed), 'bp', f, 0.7), level);
/** Krakend rubber of kreunend metaal: haperende toon door een resonantie */
const creak = (d, level, f, seed) => { const r = S.rng(seed), x = S.buf(d); let next = 0; for (let i = 0; i < x.length; i++) if (i >= next) { x[i] = 6 * (0.6 + 0.4 * r()); next = i + SR / (f(i / SR) * (1 + 0.25 * r())); } return S.shape(S.add(S.filter(x, 'bp', 430, 7), S.filter(x, 'bp', 1130, 9)), level); };
Object.assign(FX, {
  'slang-barst': () => ({x: S.add(bang(0.5, 0.35).map((v) => v * 0.8), hiss(0.5, (t) => 1.6 * Math.exp(-t / 0.12), 1500, 91)), gain: 0.6}),
  'spuiten': (d, sc) => { const c = at(sc, 'now') - 0.1; return {x: S.add(hiss(d, (t) => 0.9 * (1 - 0.8 * smooth(c - 0.03, c + 0.03, t)), 2600, 92), S.bubbles(d, () => 34, 300, 1100, 93).map((v) => v * 0.6)), gain: 0.22, fade: 0.01}; },
  'motor-droog': (d, sc) => { const c = at(sc, 'now') - 0.1; return {x: S.shape(hotEngine(d, steady(27), (t) => 0.5 * smooth(c, d, t), 94), (t) => 0.35 + 0.65 * smooth(c - 0.03, c + 0.03, t)), gain: 0.27}; },
  'motor-rustig': (d, sc) => { const c = at(sc, 'that') - 0.07; return {x: S.shape(S.engine(d, steady(22), steady(0.05), 95), (t) => 1 - 0.75 * smooth(c - 0.05, c + 0.05, t)), gain: 0.3}; },
  'stromen': (d, sc) => { const c = at(sc, 'that') - 0.07; return {x: S.shape(S.add(S.bubbles(d, () => 22, 180, 620, 96), hiss(d, () => 0.35, 480, 97)), (t) => 0.25 + 0.75 * smooth(c - 0.05, c + 0.05, t)), gain: 0.32}; },
  'motor-heet': (d) => ({x: hotEngine(d, (t) => 25 - 4 * smooth(0, d, t), (t) => 0.3 + 0.7 * smooth(0, d, t), 98), gain: 0.34}),
  'tikken': (d) => ({x: S.add(S.crackle(d, 16, 99), hiss(d, (t) => 0.8 * (1 - smooth(1.2, 3, t)), 4200, 100)), gain: 0.14}),
  'motor-ver': (d) => ({x: S.filter(hotEngine(d, steady(21), steady(0.5), 101), 'lp', 420, 0.8), gain: 0.34}),
  'leeglopen': (d, sc) => { const a = at(sc, 'its') - 0.7; return {x: S.bubbles(d, (t) => (t < a ? 5 : 30 * (1 - smooth(a, a + 1.9, t)) + 2.2), 170, 640, 102), gain: 0.3}; },
  'kreunen': (d, sc) => { const a = at(sc, 'warps') - 0.2, b = at(sc, 'blows') - 0.07; return {x: S.add(creak(d, (t) => smooth(a, a + 0.4, t) * (1 - smooth(b - 0.05, b, t)), (t) => 34 + 50 * smooth(a, b, t), 103), S.shape(hotEngine(d, steady(22), steady(0.8), 104), (t) => (t < b ? 0.6 : 0.95))), gain: 0.25}; },
  'pakking': (d, sc) => { const b = at(sc, 'blows') - 0.07, k = bang(0.4, 0.3), x = hiss(d, (t) => (t < b ? 0 : 0.9 * (0.55 + 0.45 * Math.abs(Math.sin((t - b) * 2 * Math.PI * 6.5)))), 2100, 105); k.forEach((v, i) => { const j = Math.round(b * SR) + i; if (j < x.length) x[j] += v * 1.3; }); return {x, gain: 0.45, fade: 0.05}; },
  'klemlopen': (d, sc) => { const s = at(sc, 'swell') - 0.1, j = at(sc, 'jam') + 0.03, k = bang(0.45, 0.35), x = S.add(S.shape(hotEngine(d, (t) => 24 * (1 - 0.7 * smooth(s, j, t)), steady(0.9), 106), (t) => (t < j ? 0.8 : 0)), S.scrape(d, (t) => (t < j ? 0.55 * smooth(s, j, t) : 0), 107)); k.forEach((v, i) => { const q = Math.round(j * SR) + i; if (q < x.length) x[q] += v * 1.5; }); return {x, gain: 0.3, fade: 0.02}; },
  'slang-kraakt': (d, sc) => { const a = at(sc, 'and', 1) - 0.1; return {x: S.add(creak(d, (t) => 0.8 * smooth(a, d, t), (t) => 22 + 70 * smooth(a, d, t), 108), hiss(d, (t) => 0.5 * smooth(a, d, t), 3000, 109)), gain: 0.15, fade: 0.01}; },
});

/** Doffe klappen van een band die dubbelvouwt: rate slagen per seconde */
const thumps = (d, rate, level, seed) => { const r = S.rng(seed), x = S.buf(d); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; ph += rate(t) / SR; const p = (ph % 1) / rate(t); x[i] = level(t) * (Math.sin(2 * Math.PI * (82 * p + 1.1 * (1 - Math.exp(-p * 50)))) * Math.exp(-p / 0.06) * 1.2 + r() * 0.35 * Math.exp(-p / 0.02)); } return S.add(x, S.filter(x, 'bp', 420, 1.2).map((v) => v * 1.4)); };
const put = (x, k, t, g) => { k.forEach((v, i) => { const q = Math.round(t * SR) + i; if (q < x.length) x[q] += v * g; }); return x; };
Object.assign(FX, {
  'knal-band': () => ({x: S.add(bang(0.9, 0.7).map((v) => v * 1.3), hiss(0.9, (t) => 1.8 * Math.exp(-t / 0.16), 900, 121), S.shape(S.filter(S.noise(0.9, 122), 'lp', 260), (t) => 3 * Math.exp(-t / 0.2))), gain: 0.75}),
  'velg-schuurt': (d, sc) => { const c = at(sc, 'and') - 0.1; return {x: S.add(thumps(d, (t) => 11 - 3 * smooth(0.3, d, t), (t) => 0.75 * smooth(0.25, 0.5, t), 123), S.scrape(d, (t) => 0.75 * smooth(c - 0.05, c + 0.05, t), 124), road(d, (t) => 0.7 * smooth(0.2, 0.6, t), 125)), gain: 0.3, fade: 0.01}; },
  'band-rolt': (d) => ({x: road(d, () => 0.42, 126), gain: 0.32}),
  'lucht-lekt': (d, sc) => { const a = at(sc, 'half') - 0.1; return {x: S.add(hiss(d, (t) => smooth(a, a + 0.05, t) * (1 - smooth(a + 0.75, a + 1.1, t)), 4300, 127).map((v) => v * 0.8), road(d, () => 0.35, 128)), gain: 0.32}; },
  // Beide ritmes lopen gelijk met het beeld: 21 en 9 frames per omwenteling
  'walken': (d, sc) => { const a = at(sc, 'but') - 0.1; return {x: thumps(d, () => 30 / 21, (t) => (t > a ? 1 : 0), 129), gain: 0.5}; },
  'walken-snel': (d, sc) => { const a = at(sc, 'and') - 0.1; return {x: S.add(road(d, (t) => 0.8 - 0.35 * smooth(a, a + 0.1, t), 130), thumps(d, (t) => (t < a ? 13 : 30 / 9), (t) => (t < a ? 0.3 : 0.95), 131)), gain: 0.36}; },
  'loslaten': (d, sc) => { const a = at(sc, 'rubber'), b = at(sc, 'go'); return {x: S.add(creak(d, (t) => 0.9 * smooth(a, a + 0.3, t) * (1 - smooth(b + 0.8, d, t)), (t) => 30 + 90 * smooth(a, b + 0.5, t), 132), S.crackle(d, 22, 133).map((v) => v * 0.5), rub(d, (t) => 0.7 * smooth(b - 0.1, b + 0.3, t), 700, 134)), gain: 0.27}; },
  'naar-hobbel': (d) => ({x: S.add(road(d, (t) => 0.8 - 0.6 * smooth(d - 1.15, d - 0.3, t), 135), S.shape(S.buf(d).map((_, i) => { const t = i / SR; return Math.sin(2 * Math.PI * (150 * t - 24 * t * t)); }), (t) => 0.35 * smooth(d - 1.2, d - 0.1, t))), gain: 0.36, fade: 0.01}),
});

/** Holle plastic klap: korte tik met een paar resonanties */
const clack = (f, seed, len = 0.28) => { const r = S.rng(seed), x = S.buf(len); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.035) + 0.6 * Math.sin(2 * Math.PI * f * 2.42 * t) * Math.exp(-t / 0.018) + r() * 0.6 * Math.exp(-t / 0.006)) * 0.8; } return x; };
const slide = (len, f0, f1, level) => { const x = S.buf(len); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR, u = t / len; p += (f0 * (f1 / f0) ** u) / SR; x[i] = level * Math.sin(2 * Math.PI * p) * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.6; } return x; };
const wind = (d, level, seed) => S.shape(S.filter(S.noise(d, seed), 'bp', (t) => 300 + 1300 * level(t), 1), level);
const F = 1 / 30;
Object.assign(FX, {
  'breuk': () => { const x = S.buf(1.2); put(x, bang(0.6, 0.45), 0, 1.0); [[0, 520], [0.03, 340], [0.07, 610]].forEach(([t, f], i) => put(x, clack(f, 140 + i), t, 1.1)); return {x, gain: 0.8}; },
  'blokken': (d, sc) => { const x = S.buf(d), r = S.rng(150); for (let i = 0; i < 16; i++) put(x, clack(480 + 900 * Math.abs(r()), 151 + i, 0.15), 0.45 + 0.9 * (i / 16) + 0.04 * r(), 0.45 * (1 - i / 20)); put(x, clack(300, 170), 0.78, 0.9); put(x, clack(260, 171), 0.92, 0.9); put(x, clack(330, 172), at(sc, 'jump') + 0.4, 1); return {x, gain: 0.3}; },
  'spelsprong': (d, sc) => { const x = S.buf(d); [['jump', 16], ['than', 44], ['single', 16]].forEach(([w, n], i) => { const t = at(sc, w) - 2 * F; put(x, slide(n * F * 0.6, 190, 520, 0.5), t, 1); put(x, clack(230, 180 + i), t + n * F, 1.2); }); return {x, gain: 0.3}; },
  'twee-vallen': (d, sc) => { const g = at(sc, 'five') - 2 * F, a = g + 2 * Math.sqrt(18 / 196.2), b = g + 2 * Math.sqrt(18 / 35), x = wind(d, (t) => (t > g && t < b ? 0.5 * smooth(g, b, t) : 0), 190); put(x, clack(700, 191), g, 0.8); put(x, bang(0.5, 0.35), a, 1); put(x, clack(420, 192), a, 1.2); put(x, clack(230, 193), b, 0.9); return {x, gain: 0.45}; },
  'harde-landing': (d, sc) => { const a = at(sc, 'land') - 6 * F, h = at(sc, 'hour'), c = at(sc, 'like') - 4 * F, e = c + 7 * F + Math.sqrt(80 / 35), x = wind(d, (t) => (t < h ? 0.4 * smooth(a + 0.6, h, t) : t > c + 7 * F && t < e ? 0.5 * smooth(c, e, t) : 0), 200); put(x, bang(0.5, 0.35), h, 0.9); put(x, clack(300, 201), h, 1); put(x, bang(0.6, 0.45), e, 1.1); for (let i = 0; i < 7; i++) put(x, clack(420 + 90 * i, 202 + i, 0.15), e + 0.05 * i, 0.7); return {x, gain: 0.42}; },
  'lava': (d, sc) => { const c = at(sc, 'lava') - 4 * F, m = at(sc, 'melt') - 0.4; return {x: S.add(S.bubbles(d, (t) => (t < c ? 3 : 13 + 10 * smooth(m, d, t)), 60, 260, 210), wind(d, (t) => (t < c ? 0.7 * smooth(0, c, t) : 0), 211), hiss(d, (t) => (t < c ? 0 : 1.1 * Math.exp(-(t - c) / 0.35) + 0.12 + 0.35 * smooth(m, d, t)), 3000, 212)), gain: 0.34}; },
  'respawn': (d, sc) => { const x = S.buf(d), u = at(sc, 'jump') - 2 * F; [523, 659, 784, 1047].forEach((f, i) => put(x, S.shape(slide(0.45, f, f, 0.35), (t) => Math.exp(-t / 0.16)), 0.05 + i * 0.09, 1)); [0.15, 0.27, 0.38].forEach((t, i) => put(x, clack(420 + i * 120, 220 + i), t, 0.6)); put(x, slide(0.5, 190, 480, 0.5), u, 0.9); return {x: S.add(x, wind(d, (t) => 0.8 * smooth(u + 0.7, d, t), 224)), gain: 0.32, fade: 0.01}; },
});

/** Digitaal wissen: dalende toon in trapjes met glasachtige tikjes */
const zap = (len, f0, f1, seed) => { const x = S.buf(len), r = S.rng(seed); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR, u = Math.floor((t / len) * 22) / 22; p += (f0 * (f1 / f0) ** u) / SR; x[i] = (0.5 * Math.tanh(3 * Math.sin(2 * Math.PI * p)) + 0.12 * r()) * (1 - t / len) ** 1.3; } return S.filter(x, 'lp', 3800, 0.8); };
const drone = (d, f, level) => S.buf(d).map((_, i) => { const t = i / SR; return level(t) * (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 1.503 * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.01 * t)) * (0.8 + 0.2 * Math.sin(t * 9)); });
Object.assign(FX, {
  'gewist': () => { const x = S.buf(1.4); put(x, bang(0.5, 0.35), 0, 0.8); put(x, zap(0.9, 1100, 90, 230), 0.01, 0.9); for (let i = 0; i < 18; i++) put(x, clack(1500 + ((i * 577) % 1900), 231 + i, 0.09), 0.06 + i * 0.055, 0.34 * (1 - i / 24)); return {x, gain: 0.55}; },
  'val-teller': (d, sc) => { const c = at(sc, 'part') + F, e = c + 2.26, x = wind(d, (t) => (t > c && t < e ? 0.55 * smooth(c, e, t) : 0), 250); for (let k = 0; k < 5; k++) put(x, clack(900 + k * 90, 251 + k, 0.08), c + k * 0.5, 0.5); return {x, gain: 0.32}; },
  'diepte': (d, sc) => { const b = at(sc, 'bottom') - 4 * F, a = at(sc, 'five') - 2 * F, x = drone(d, 55, (t) => 0.7 * smooth(b, b + 0.35, t) * (1 - 0.6 * smooth(b + 0.6, d, t))); for (let k = 0; k < 9; k++) put(x, clack(1300 - k * 80, 260 + k, 0.07), a + k * 0.065, 0.5); return {x, gain: 0.3}; },
  'toren': (d, sc) => { const e = at(sc, 'story') + 2 * F, x = S.buf(d); for (let k = 0; k < 40; k++) put(x, clack(260 + k * 14, 270 + k, 0.1), 0.1 + (e - 0.1) * ((k + 1) / 40) ** (1 / 0.85), 0.42); put(x, bang(0.4, 0.3), e + 0.02, 0.35); return {x, gain: 0.32}; },
  'razen': (d, sc) => { const g = at(sc, 'gravity') - 2 * F, h = at(sc, 'hour'), q = at(sc, 'faster') - 8 * F, x = wind(d, (t) => 0.6 * smooth(g, h, t), 280); const tr = S.shape(S.add(S.filter(S.noise(d, 281), 'bp', 260, 0.9).map((v) => v * 2), drone(d, 98, () => 0.25)), (t) => Math.exp(-(((t - q - 0.75) / 0.42) ** 2))); return {x: S.add(x, tr), gain: 0.32}; },
  'luchtstroom': (d, sc) => { const b = at(sc, 'but') - 3 * F, x = wind(d, (t) => (t < b ? 0.6 - 0.15 * smooth(0.2, b, t) : 0.12), 290); put(x, slide(0.4, 900, 180, 0.4), b, 1); return {x, gain: 0.34}; },
  'uitglijden': (d, sc) => { const s = at(sc, 'slip') - 2 * F, x = wind(d, (t) => (t > s ? 0.75 * smooth(s, d, t) : 0), 300); put(x, S.shape(slide(0.22, 700, 1500, 0.5), (t) => 1 - t / 0.25), s, 1); put(x, slide(d - s, 1000, 260, 0.35), s + 0.1, 1); for (let k = 0; k < 4; k++) put(x, clack(330 + 60 * (k % 2), 301 + k, 0.12), 0.25 + k * 0.42, 0.5); return {x, gain: 0.3, fade: 0.01}; },
});

/** Tekenfilmgeluiden: verende plof, klap met een "boing", fluittoon en vrolijke tonen */
const boing = (len, f) => { const x = S.buf(len); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += f * (1 + 0.45 * Math.sin(2 * Math.PI * 13 * t) * Math.exp(-t * 4)) * (1 - 0.3 * t / len) / SR; x[i] = 0.6 * Math.sin(2 * Math.PI * p) * Math.exp(-t / (len * 0.35)); } return x; };
const bonk = (x, t) => { put(x, bang(0.4, 0.3), t, 0.75); put(x, clack(330, 401), t, 1.3); put(x, clack(610, 402), t + 0.015, 0.8); put(x, boing(0.6, 190), t + 0.03, 0.55); return put(x, slide(0.75, 420, 1500, 0.3), t + 0.1, 1); };
const bar = (d, level) => S.shape(S.filter(S.noise(d, 410), 'bp', 420, 1.1), (t) => level(t) * (0.35 + 0.65 * Math.max(0, Math.sin(2 * Math.PI * 0.8 * t)) ** 2));
const note = (f, len = 0.3) => S.shape(slide(len, f, f, 0.4), (t) => Math.exp(-t / (len * 0.4)));
Object.assign(FX, {
  'mep': (d) => ({x: bonk(S.buf(d), 0), gain: 0.62, fade: 0.002}),
  'plof': (d) => { const x = S.buf(d); put(x, slide(0.17, 1400, 420, 0.35), 0, 1); put(x, bang(0.4, 0.3), 5 * F, 0.8); put(x, clack(210, 420), 5 * F, 1.2); put(x, boing(0.5, 120), 6 * F, 0.6); return {x, gain: 0.6, fade: 0.002}; },
  'balk': (d) => ({x: bar(d, () => 1), gain: 0.3}),
  'held': (d) => { const x = S.buf(d); [392, 523, 659, 784].forEach((f, i) => put(x, note(f, 0.2), i * 0.06, 0.8)); return {x, gain: 0.2}; },
  'balk-stopt': (d, sc) => { const s = at(sc, 'stop') + 5 * F, h = d - 17 * F, x = bar(d, (t) => (t < s ? 1 : 0)); put(x, creak(0.3, (t) => 1 - t / 0.3, (t) => 120 - 250 * t, 421), s - 0.1, 0.5); [0.55, 0.85].forEach((b, i) => put(x, clack(1250 - i * 250, 422 + i, 0.1), s + (h - s) * b - 0.1, 0.5)); put(x, slide(0.16, 300, 900, 0.4), h - 0.16, 1); bonk(x, h); return {x, gain: 0.6, fade: 0.002}; },
  'bril': (d, sc) => { const p = at(sc, 'professional'), x = S.buf(d); for (let i = 0; i < 4; i++) put(x, clack(260, 425 + i, 0.12), 0.08 + i * 0.19, 0.5); put(x, slide(0.4, 1500, 500, 0.3), p - 0.3, 1); put(x, clack(1700, 430, 0.15), p + 0.15, 1); put(x, note(1568, 0.4), p + 0.17, 0.7); put(x, note(2093, 0.5), p + 0.24, 0.6); return {x, gain: 0.45}; },
  'salto': (d) => { const x = S.buf(d); put(x, slide(0.5, 260, 900, 0.45), F, 1); put(x, wind(0.7, (t) => 0.7 * Math.sin(Math.PI * t / 0.7), 431), 0.1, 1); put(x, clack(230, 432), 28 * F, 1.4); [523, 659, 784, 1047].forEach((f, i) => put(x, note(f, 0.45), 28 * F + 0.05 + i * 0.06, 0.8)); return {x, gain: 0.42, fade: 0.002}; },
  'mep-later': (d) => { const x = S.buf(d); put(x, slide(0.3, 300, 900, 0.3), 0, 1); return {x: bonk(x, 10 * F), gain: 0.62, fade: 0.002}; },
  // Zelfde tijden als in Turn: rennen, springen en landen vlak voor de klap van beeld 0
  'aanloop': (d, sc) => { const c = at(sc, 'how') - 3 * F, l = d - 15 * F, j = l - 17 * F, x = bar(d, (t) => 0.5 + 0.5 * smooth(l, d, t)); for (let t = c; t < j; t += 0.12) put(x, clack(250 + 60 * ((t * 100) % 2), 435, 0.1), t, 0.3); put(x, slide(0.4, 260, 620, 0.4), j, 0.45); put(x, clack(220, 436), l, 1.2); put(x, slide(0.3, 500, 1000, 0.25), d - 0.3, 1); return {x, gain: 0.28, fade: 0.002}; },
});

/** Munt: twee heldere tonen, zoals in een spel */
const coin = (x, t, g = 1, k = 1) => { put(x, note(988 * k, 0.12), t, g); return put(x, note(1319 * k, 0.4), t + 0.06, g); };
const steps = (x, a, b, g) => { for (let t = a, i = 0; t < b; t += 0.2, i++) put(x, clack(250 + 50 * (i % 2), 450 + i, 0.12), t, g); return x; };
Object.assign(FX, {
  'duik': (d) => { const x = S.buf(d); put(x, wind(0.35, (t) => 0.6 * (1 - t / 0.35), 460), 0, 1); put(x, bang(0.35, 0.25), 5 * F, 0.45); put(x, clack(260, 461), 5 * F, 1); put(x, boing(0.5, 200), 6 * F, 0.5); return {x, gain: 0.5, fade: 0.002}; },
  'munt': (d) => ({x: coin(S.buf(d), 0, 0.8), gain: 0.32}),
  'dreiging': (d) => ({x: drone(d, 62, (t) => 0.6 * smooth(0, 0.3, t)), gain: 0.22}),
  'stappen': (d) => ({x: steps(S.buf(d), 0.2, d, 0.7), gain: 0.3}),
  'stop-stappen': (d) => ({x: steps(S.buf(d), 0, 0.3, 0.7), gain: 0.3}),
  // Stilte met krekels: getjirp in groepjes van drie
  'krekels': (d) => { const x = S.buf(d); for (let t = 0.08; t < d - 0.2; t += 0.62) for (let k = 0; k < 3; k++) put(x, slide(0.045, 4300, 4500, 0.4), t + k * 0.065, 1); return {x, gain: 0.3}; },
  'spanning': (d) => ({x: S.add(drone(d, 70, (t) => 0.5 * smooth(0, d, t)), S.shape(S.buf(d).map((_, i) => Math.sin(2 * Math.PI * 52 * i / SR)), (t) => 1.2 * Math.exp(-((t % 0.42) / 0.07)))), gain: 0.35}),
  // Zelfde frames als in Press: drukken op 9, bel op 20, luik op 22, vallen vanaf 30, plof op 41
  'luik': (d) => { const x = S.buf(d); put(x, clack(190, 465), 9 * F, 1.5); put(x, bang(0.25, 0.15), 9 * F, 0.4); put(x, note(1175, 0.5), 20 * F, 1); put(x, clack(420, 466), 23 * F, 1.4); put(x, creak(0.2, (t) => 1 - t / 0.2, () => 90, 467), 22 * F, 0.5); put(x, slide(0.36, 1500, 300, 0.5), 30 * F, 1); put(x, bang(0.4, 0.3), 41 * F, 0.8); put(x, clack(200, 468), 41 * F, 1); return {x, gain: 0.6, fade: 0.002}; },
  'muntregen': (d) => { const x = S.buf(d); for (let i = 0; i < 26; i++) coin(x, 0.2 + i * (d - 0.4) / 26, 0.6, [1, 1.122, 1.26, 1.498][(i * 7) % 4]); return {x, gain: 0.2}; },
  'munt-hoofd': (d) => { const x = S.buf(d); put(x, clack(880, 470), 5 * F, 1.2); coin(x, 5 * F, 0.8); return {x, gain: 0.4}; },
  'lanceer': (d) => { const x = S.buf(d); for (let i = 0; i < 9; i++) put(x, note(660 * 1.09 ** i, 0.18), 0.03 + i * 0.05, 0.6); put(x, boing(0.6, 170), d - 11 * F, 1.2); put(x, bang(0.25, 0.15), d - 11 * F, 0.4); put(x, slide(0.36, 350, 1300, 0.35), d - 11 * F, 1); return {x, gain: 0.45, fade: 0.002}; },
});

const total = Math.round(timing.totalFrames / timing.fps * SR), fx = new Float32Array(total);
const v0 = readWavMono(join(ROOT, 'public', id, 'voice.wav')), voice = S.filter(resample(v0.samples, v0.rate, SR), 'hp', 80);
timing.scenes.forEach((sc, i) => {
  const from = sc.from / timing.fps, d = sc.frames / timing.fps;
  for (const name of script.scenes[i].geluid) {
    if (!FX[name]) throw new Error(`Onbekend geluid "${name}". Bekend: ${Object.keys(FX).join(', ')}`);
    const e = FX[name](d, sc); if (!e) continue;
    const at = e.at ?? 0, len = Math.min(e.x.length, Math.round((d - at) * SR)), fade = (e.fade ?? FADE) || 0.002;
    for (let k = 0; k < len; k++) { const t = k / SR, o = Math.round((from + at) * SR) + k; if (o < total) fx[o] += e.x[k] * e.gain * (e.x.length < d * SR * 0.7 ? 1 : smooth(0, fade, t) * (1 - smooth(len / SR - fade, len / SR, t))); }
  }
});
// Stem naar vaste sterkte; effecten zakken weg zodra er gesproken wordt
let sq = 0, n = 0; voice.forEach((v) => { if (Math.abs(v) > 0.01) { sq += v * v; n++; } });
const vg = 0.16 / Math.sqrt(sq / n); let env = 0;
const duck = script.dempen ?? 0.62; // hoeveel de effecten zakken zolang er gesproken wordt
const mix = new Float32Array(total);
for (let i = 0; i < total; i++) { const v = (voice[i] ?? 0) * vg, a = Math.abs(v); env += (a - env) * (a > env ? 0.004 : 0.00009); mix[i] = Math.tanh(v * 1.25) / 1.1 + fx[i] * (1 - duck * smooth(0.01, 0.07, env)); }
let pk = 0; mix.forEach((v) => { pk = Math.max(pk, Math.abs(v)); });
const raw = join(ROOT, '.work', 'mix-raw.wav'), out = join(ROOT, 'public', id, 'mix.wav');
execFileSync(process.execPath, ['-e', `require('fs').mkdirSync(${JSON.stringify(join(ROOT, '.work'))},{recursive:true})`]);
writeWav(raw, [mix.map((v) => v / pk * 0.9)], SR);
// Luidheid: in een paar stappen naar -14 LUFS, met een begrenzer op 4x zo hoge resolutie
const loud = (f) => { const t = spawnSync('ffmpeg', ['-hide_banner', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {encoding: 'utf8'}).stderr.split('Summary:')[1]; return {i: +/I:\s+(-?[\d.]+)/.exec(t)[1], tp: +/Peak:\s+(-?[\d.]+)/.exec(t)[1]}; };
let gain = 0, r;
for (let k = 0; k < 5; k++) {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-af', `volume=${gain}dB,aresample=192000,alimiter=limit=0.79:level=0:attack=3:release=60,aresample=48000,pan=stereo|c0=c0|c1=c0`, '-c:a', 'pcm_s16le', out]);
  r = loud(out); if (Math.abs(r.i + 14) < 0.15) break; gain += -14 - r.i;
}
console.log(`✓ mix.wav: ${r.i} LUFS, piek ${r.tp} dBTP`);
