// Stap 1: maakt de voice-over en zoekt per woord uit wanneer het klinkt.
// De lengte van de stem bepaalt de lengte van elke scène.
import {createRequire} from 'node:module';
import {mkdirSync, writeFileSync, existsSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, KOKORO, WHISPER, FPS, videoArg, readJson} from './lib/paths.mjs';
import {writeWav, resample} from './lib/audio.mjs';

const id = videoArg();
if (!existsSync(join(WHISPER, 'decoder-timestamps.onnx'))) { console.error('Draai eerst eenmalig: npm run setup'); process.exit(1); }
const sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
const script = readJson(join(ROOT, 'videos', id, 'script.json'));

// Kokoro slaat woorden die niet in het uitspraakwoordenboek staan stil over. Daarom controleren
// we dat vooraf. Ontbrekende woorden voeg je toe aan scripts/lib/uitspraak.txt.
const LEXICON = join(KOKORO, 'lexicon-us-en.txt'), EXTRA = join(ROOT, 'scripts', 'lib', 'uitspraak.txt');
const known = new Set([EXTRA, LEXICON].flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l) => l.split(' ')[0])));
const bare = (w) => w.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, '');
const missing = script.scenes.flatMap((s) => (s.gesprokenAls ?? s.gesproken).split(/\s+/)).map(bare).filter((w) => w && !known.has(w));
if (missing.length) { console.error('Deze woorden kent de stem niet; voeg ze toe aan scripts/lib/uitspraak.txt:', missing.join(', ')); process.exit(1); }
// "the" klinkt voor een medeklinker als "thuh"
const forTts = (t) => t.replace(/\bthe(?= [^aeiou])/gi, 'thuh').replace(/^\.+/, '');

const tts = new sherpa.OfflineTts({
  model: {
    kokoro: {
      model: join(KOKORO, 'model.onnx'), voices: join(KOKORO, 'voices.bin'), tokens: join(KOKORO, 'tokens.txt'),
      lexicon: `${EXTRA},${LEXICON}`,
    }, numThreads: 4, provider: 'cpu',
  }, maxNumSentences: 1,
});
const asr = new sherpa.OfflineRecognizer({
  featConfig: {sampleRate: 16000, featureDim: 80},
  modelConfig: {
    whisper: {encoder: join(WHISPER, 'encoder-timestamps.onnx'), decoder: join(WHISPER, 'decoder-timestamps.onnx'),
      language: 'en', task: 'transcribe', tailPaddings: 400, enableTokenTimestamps: 1},
    tokens: join(WHISPER, 'base.en-tokens.txt'), numThreads: 4, provider: 'cpu',
  },
});

// Whisper schrijft getallen als cijfers; het script gebruikt woorden
const AS_WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', mm: 'millimeters'};
const norm = (w) => { const k = w.toLowerCase().replace(/[^a-z0-9]/g, ''); return AS_WORD[k] ?? k; };

// Stilte aan begin en eind weghalen
const edges = (x, rate) => {
  const win = Math.round(rate * 0.005), th = 0.012;
  const loud = (i) => { let m = 0; for (let k = i; k < Math.min(i + win, x.length); k++) m = Math.max(m, Math.abs(x[k])); return m > th; };
  let a = 0, b = x.length - win;
  while (a < b && !loud(a)) a += win;
  while (b > a && !loud(b)) b -= win;
  return [Math.max(0, a - rate * 0.012 | 0), Math.min(x.length, b + win + rate * 0.03 | 0)];
};

const recognise = (x, rate, lead) => {
  const s = asr.createStream();
  const y = resample(x, rate, 16000), padded = new Float32Array(y.length + lead * 16000 + 8000);
  padded.set(y, lead * 16000);
  s.acceptWaveform({sampleRate: 16000, samples: padded});
  asr.decode(s);
  const r = asr.getResult(s);
  const words = [];
  r.tokens.forEach((t, i) => {
    if (/^\s/.test(t) || !words.length) words.push({text: t, start: Math.max(0, r.timestamps[i] - lead)});
    else words.at(-1).text += t;
  });
  return {text: r.text, words: words.filter((w) => norm(w.text))};
};

// Koppelt de scripttekst aan de herkende woorden (Needleman-Wunsch).
// Whisper levert alleen de tijden; de tekst komt altijd uit het script.
const align = (wanted, heard) => {
  const n = wanted.length, m = heard.length;
  const same = (i, j) => { const a = norm(wanted[i]), b = norm(heard[j].text); return a === b ? 2 : a[0] === b[0] ? 0.3 : -1; };
  const S = Array.from({length: n + 1}, (_, i) => Array.from({length: m + 1}, (_, j) => (i && j ? 0 : -(i + j))));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
    S[i][j] = Math.max(S[i - 1][j - 1] + same(i - 1, j - 1), S[i - 1][j] - 1, S[i][j - 1] - 1);
  const start = Array(n).fill(null);
  for (let i = n, j = m; i > 0 && j > 0;) {
    if (S[i][j] === S[i - 1][j - 1] + same(i - 1, j - 1)) { i--; j--; start[i] = heard[j].start; }
    else if (S[i][j] === S[i - 1][j] - 1) i--; else j--;
  }
  return start;
};

const outScenes = [], chunks = [];
let rate = 24000, cursorFrame = 0;
for (const sc of script.scenes) {
  const spoken = sc.gesprokenAls ?? sc.gesproken;
  // Een scène mag een eigen stem hebben (dialoog). "toon" > 1 maakt de stem hoger zonder hem sneller te maken.
  const stem = sc.stem ?? script.stem, toon = stem.toon ?? 1;
  const audio = tts.generate({text: forTts(spoken), sid: stem.nummer, speed: stem.snelheid / toon});
  rate = audio.sampleRate;
  let x = toon === 1 ? audio.samples : resample(audio.samples, Math.round(rate * toon), rate);
  const [a, b] = edges(x, rate);
  x = x.slice(a, b);

  const all = spoken.split(/\s+/);
  // Whisper kan op korte zinnen haperen: probeer verschillende stiltes ervoor en neem de beste.
  let heard, best = -1;
  for (const lead of [0.5, 1, 0, 0.25, 1.5]) {
    const h = recognise(x, rate, lead), got = new Set(h.words.map((w) => norm(w.text)));
    const score = all.filter((w) => got.has(norm(w))).length / all.length - Math.max(0, h.words.length - all.length - 1) * 0.1;
    if (score > best) { best = score; heard = h; }
    if (score > 0.95) break;
  }
  if (best < 0.8) console.warn(`LET OP: scène "${sc.id}" is slecht verstaanbaar (${Math.round(best * 100)}% herkend)`);
  const keep = sc.gesproken.split(/\s+/);
  if (heard.words.length && heard.words.every((w) => w.start == null)) throw new Error('Whisper gaf geen woordtijden');
  const starts = align(all, heard.words);
  starts[0] = 0;
  for (let i = 1; i < starts.length; i++) if (starts[i] == null) {
    let k = i; while (k < starts.length && starts[k] == null) k++;
    const to = starts[k] ?? x.length / rate;
    for (let q = i; q < k; q++) starts[q] = starts[i - 1] + (to - starts[i - 1]) * (q - i + 1) / (k - i + 1);
  }
  // Whisper legt woordbegins iets te vroeg, vooral na een pauze. Na een leesteken zoeken we daarom
  // de echte pauze in het geluid op en laten we het woord beginnen waar die eindigt.
  const lvl = (t) => { let e = 0; const p = Math.round(t * rate), w = rate * 0.01 | 0; for (let k = p; k < p + w; k++) e += (x[k] ?? 0) ** 2; return Math.sqrt(e / w); };
  for (let i = 1; i < starts.length; i++) {
    starts[i] += 0.05;
    if (!/[.,!?]$/.test(all[i - 1])) continue;
    let run = 0, longest = 0, found = null;
    for (let t = Math.max(starts[i - 1] + 0.1, starts[i] - 0.25); t < Math.min(starts[i] + 0.6, x.length / rate); t += 0.01) {
      if (lvl(t) < 0.012) run++; else { if (run > longest && run >= 6) { longest = run; found = t; } run = 0; }
    }
    if (found) starts[i] = found;
  }
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 0.05 + 0.035 * norm(all[i - 1]).length);
  // Is er meer ingesproken dan nodig (voor een doorlopende zinsmelodie)? Knip dan op het stilste punt.
  let end = x.length / rate;
  if (all.length > keep.length) {
    const t = starts[keep.length], w = Math.round(rate * 0.012);
    let low = Infinity, cut = t;
    // Niet vóór het laatste woord klaar kan zijn: een k of t midden in een woord is ook even stil
    const first = Math.min(t, Math.max(t - 0.13, starts[keep.length - 1] + 0.055 * norm(keep.at(-1)).length));
    for (let s = first; s < t + 0.07; s += 0.002) {
      const p = Math.round(s * rate); let e = 0;
      for (let k = p - w; k < p + w; k++) e += (x[k] ?? 0) ** 2;
      if (e < low) { low = e; cut = s; }
    }
    end = cut; x = x.slice(0, Math.round(cut * rate));
    const f = Math.round(rate * 0.012);
    for (let k = 0; k < f; k++) x[x.length - 1 - k] *= k / f;
  }
  const words = keep.map((w, i) => ({text: w, start: starts[i], end: Math.min(end, starts[i + 1] ?? end)}));

  const frames = Math.round((sc.stilteVoor + end + sc.stilteNa) * FPS);
  const offset = cursorFrame / FPS + sc.stilteVoor;
  outScenes.push({id: sc.id, from: cursorFrame, frames, voiceStart: offset, voiceEnd: offset + end,
    words: words.map((w) => ({text: w.text, start: +(offset + w.start).toFixed(3), end: +(offset + w.end).toFixed(3)}))});
  chunks.push({at: Math.round(offset * rate), x});
  cursorFrame += frames;
  console.log(`${sc.id.padEnd(8)} ${(frames / FPS).toFixed(2)} s  gehoord: "${heard.text.trim()}"`);
  console.log('         ' + words.map((w) => `${w.text}@${w.start.toFixed(2)}`).join(' '));
}
const mix = new Float32Array(Math.round(cursorFrame / FPS * rate));
for (const {at, x} of chunks) x.forEach((v, i) => { if (at + i < mix.length) mix[at + i] += v; });

mkdirSync(join(ROOT, 'public', id), {recursive: true});
writeWav(join(ROOT, 'public', id, 'voice.wav'), [mix], rate);
writeFileSync(join(ROOT, 'videos', id, 'timing.json'), JSON.stringify({fps: FPS, totalFrames: cursorFrame, scenes: outScenes}, null, 1));
console.log(`Totaal: ${(cursorFrame / FPS).toFixed(2)} s (${cursorFrame} frames)`);
