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

const total = Math.round(timing.totalFrames / timing.fps * SR), fx = new Float32Array(total);
const v0 = readWavMono(join(ROOT, 'public', id, 'voice.wav')), voice = S.filter(resample(v0.samples, v0.rate, SR), 'hp', 80);
timing.scenes.forEach((sc, i) => {
  const from = sc.from / timing.fps, d = sc.frames / timing.fps;
  for (const name of script.scenes[i].geluid) {
    if (!FX[name]) throw new Error(`Onbekend geluid "${name}". Bekend: ${Object.keys(FX).join(', ')}`);
    const e = FX[name](d); if (!e) continue;
    const at = e.at ?? 0, len = Math.min(e.x.length, Math.round((d - at) * SR)), fade = (e.fade ?? FADE) || 0.002;
    for (let k = 0; k < len; k++) { const t = k / SR, o = Math.round((from + at) * SR) + k; if (o < total) fx[o] += e.x[k] * e.gain * (e.x.length < d * SR * 0.7 ? 1 : smooth(0, fade, t) * (1 - smooth(len / SR - fade, len / SR, t))); }
  }
});
// Stem naar vaste sterkte; effecten zakken weg zodra er gesproken wordt
let sq = 0, n = 0; voice.forEach((v) => { if (Math.abs(v) > 0.01) { sq += v * v; n++; } });
const vg = 0.16 / Math.sqrt(sq / n); let env = 0;
const mix = new Float32Array(total);
for (let i = 0; i < total; i++) { const v = (voice[i] ?? 0) * vg, a = Math.abs(v); env += (a - env) * (a > env ? 0.004 : 0.00009); mix[i] = Math.tanh(v * 1.25) / 1.1 + fx[i] * (1 - 0.62 * smooth(0.01, 0.07, env)); }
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
