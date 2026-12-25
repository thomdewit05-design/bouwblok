// Haalt eenmalig de gratis stem (Kokoro) en de luisteraar (Whisper) op.
// Alles komt in de map models/ binnen dit project; er wordt niets elders geïnstalleerd.
import {existsSync, mkdirSync, createWriteStream, rmSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {join} from 'node:path';
import {ROOT, WHISPER, KOKORO} from './lib/paths.mjs';
import {addAttentionOutput, addMetadata} from './lib/onnx-patch.mjs';

const BASE = 'https://github.com/k2-fsa/sherpa-onnx/releases/download';
const models = join(ROOT, 'models');
mkdirSync(models, {recursive: true});

const get = async (dir, url) => {
  if (existsSync(dir)) return console.log('✓ al aanwezig:', dir);
  const name = url.split('/').pop();
  const file = join(models, name);
  console.log('Downloaden:', name, '(enkele honderden MB)');
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download mislukt (${res.status}): ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(file));
  execFileSync('tar', ['xjf', name], {cwd: models, stdio: 'inherit'});
  rmSync(file);
};

await get(KOKORO, `${BASE}/tts-models/kokoro-multi-lang-v1_0.tar.bz2`);
await get(WHISPER, `${BASE}/asr-models/sherpa-onnx-whisper-base.en.tar.bz2`);

// Whisper geeft standaard geen woordtijden. De benodigde aandachtslagen zitten wel in het
// model; hier maken we ze zichtbaar als extra uitvoer.
// Uitlijn-koppen (laag, kop) van base.en volgens openai/whisper.
const HEADS = [[3, 3], [4, 7], [5, 1], [5, 5], [5, 7]];
const dec = readFileSync(join(WHISPER, 'base.en-decoder.int8.onnx'));
writeFileSync(join(WHISPER, 'decoder-timestamps.onnx'), addAttentionOutput(dec, HEADS));
const enc = readFileSync(join(WHISPER, 'base.en-encoder.int8.onnx'));
writeFileSync(join(WHISPER, 'encoder-timestamps.onnx'), addMetadata(enc, {n_alignment_heads: String(HEADS.length)}));
console.log('✓ Klaar. Je kunt nu "npm run voice -- engine-oil" draaien.');
