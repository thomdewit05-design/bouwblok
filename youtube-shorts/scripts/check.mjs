// Stap 5: controleert de video: formaat, luidheid, verstaanbaarheid, lus en losse frames.
//   npm run check -- engine-oil          (na het renderen)
//   npm run check -- engine-oil geluid   (alleen het geluid, vóór het renderen)
import {createRequire} from 'node:module';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, WHISPER, videoArg, readJson} from './lib/paths.mjs';
import {readWavMono} from './lib/audio.mjs';

const id = videoArg(), soundOnly = process.argv[3] === 'geluid', work = join(ROOT, '.work', 'check'); mkdirSync(work, {recursive: true});
const timing = readJson(join(ROOT, 'videos', id, 'timing.json')), mp4 = join(ROOT, 'out', `${id}.mp4`), src = soundOnly ? join(ROOT, 'public', id, 'mix.wav') : mp4;
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log(ok ? '✓' : '✗', t); };
if (!soundOnly) {
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', mp4], {encoding: 'utf8'}));
  const v = p.streams.find((s) => s.codec_type === 'video'), a = p.streams.find((s) => s.codec_type === 'audio'), d = +p.format.duration;
  say(v.width === 1080 && v.height === 1920, `beeld ${v.width}x${v.height}`); say(v.r_frame_rate === '30/1', `beeldsnelheid ${v.r_frame_rate}`);
  say(v.codec_name === 'h264' && a?.codec_name === 'aac', `codecs ${v.codec_name} / ${a?.codec_name}`); say(d >= 25 && d <= 30, `lengte ${d.toFixed(2)} s`);
}
const lt = spawnSync('ffmpeg', ['-hide_banner', '-i', src, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {encoding: 'utf8'}).stderr.split('Summary:')[1];
const I = +/I:\s+(-?[\d.]+)/.exec(lt)[1], TP = +/Peak:\s+(-?[\d.]+)/.exec(lt)[1];
say(Math.abs(I + 14) <= 1, `luidheid ${I} LUFS`); say(TP < -1, `hoogste piek ${TP} dBTP`);
const wav = join(work, 'a.wav');
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', src, '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-bitexact', wav]);
const {samples} = readWavMono(wav), sherpa = createRequire(import.meta.url)('sherpa-onnx-node');
const asr = new sherpa.OfflineRecognizer({featConfig: {sampleRate: 16000, featureDim: 80}, modelConfig: {whisper: {encoder: join(WHISPER, 'base.en-encoder.int8.onnx'), decoder: join(WHISPER, 'base.en-decoder.int8.onnx'), language: 'en', task: 'transcribe', tailPaddings: 400}, tokens: join(WHISPER, 'base.en-tokens.txt'), numThreads: 4}});
const hear = (y) => { const st = asr.createStream(); st.acceptWaveform({sampleRate: 16000, samples: y}); asr.decode(st); return asr.getResult(st).text.trim(); };
// Whisper schrijft getallen soms als cijfers ("3mm"), het script gebruikt woorden
const AS_WORD = {1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 30: 'thirty', mm: 'millimeters'};
const norm = (t) => t.toLowerCase().replace(/would have/g, "would've").replace(/(\d)mm\b/g, '$1 mm').replace(/-/g, ' ').replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean).map((w) => AS_WORD[w] ?? w);
for (const s of timing.scenes) { // verstaat Whisper de stem ook met alle geluiden eronder?
  const x = samples.slice(Math.max(0, (s.voiceStart - 0.1) * 16000 | 0), (s.voiceEnd + 0.05) * 16000 | 0), y = new Float32Array(x.length + 16000); y.set(x, 8000);
  const text = hear(y), got = norm(text), want = norm(s.words.map((w) => w.text).join(' ')), hit = want.filter((w) => got.includes(w)).length / want.length;
  say(hit >= 0.8, `verstaanbaar in "${s.id}": ${Math.round(hit * 100)}%  "${text}"`);
}
// Plak het eind aan het begin: loopt de zin over de lus heen door?
const L = timing.scenes.at(-1), F = timing.scenes[0], a0 = samples.slice((L.voiceStart - 0.1) * 16000 | 0, timing.totalFrames / timing.fps * 16000 | 0), b0 = samples.slice(0, (F.voiceEnd + 0.1) * 16000 | 0);
const joined = new Float32Array(a0.length + b0.length + 16000); joined.set(a0, 8000); joined.set(b0, 8000 + a0.length); const loop = hear(joined);
const first = norm(F.words.slice(0, 3).map((w) => w.text).join(' ')).join(' '), lastWord = norm(L.words.at(-1).text)[0];
say(norm(loop).join(' ').includes(`${lastWord} ${first}`), `lus gehoord als: "${loop}"`);
if (!soundOnly) {
  const n = 16, step = Math.floor(timing.totalFrames / n), pick = `select='not(mod(n-${step >> 1}\\,${step}))',scale=360:-2,tile=8x2`;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', mp4, '-vf', pick, '-frames:v', '1', join(work, 'frames.jpg')]);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-stream_loop', '1', '-i', mp4, '-c', 'copy', join(work, 'twee-keer.mp4')]);
  const N = timing.totalFrames;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(work, 'twee-keer.mp4'), '-vf', `select='between(n\\,${N - 4}\\,${N + 3})',scale=360:-2,tile=8x1`, '-frames:v', '1', join(work, 'lus.jpg')]);
  console.log(`Bekijk zelf: .work/check/frames.jpg, .work/check/lus.jpg en .work/check/twee-keer.mp4`);
}
console.log(bad ? `${bad} punt(en) niet in orde` : 'Alles in orde'); process.exit(bad ? 1 : 0);
