// Stap 4: rendert de hele video en schrijft de tekst voor YouTube.
// Proefstukje: npm run render -- engine-oil 0-29
import {renderMedia} from '@remotion/renderer';
import {existsSync, writeFileSync, mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, videoArg, readJson} from './lib/paths.mjs';
import {prepare, chromiumOptions, browserExecutable, timeoutInMilliseconds} from './lib/remotion.mjs';

const id = videoArg(), range = process.argv[3]?.split('-').map(Number);
if (!existsSync(join(ROOT, 'public', id, 'mix.wav'))) { console.error(`Draai eerst: npm run voice -- ${id} en npm run sound -- ${id}`); process.exit(1); }
const s = readJson(join(ROOT, 'videos', id, 'script.json'));
mkdirSync(join(ROOT, 'out'), {recursive: true});
if (!range) writeFileSync(join(ROOT, 'out', `${id}.txt`), `TITEL\n${s.titel}\n\nBESCHRIJVING\n${s.beschrijving}\n\nVASTGEZETTE REACTIE\n${s.vastgezetteReactie}\n`);
const {serveUrl, composition} = await prepare(id);
const t0 = Date.now(); let last = -1;
const outputLocation = join(ROOT, range ? '.work' : 'out', `${id}${range ? '-proef' : ''}.mp4`);
await renderMedia({
  serveUrl, composition, outputLocation, codec: 'h264', audioCodec: 'aac', audioBitrate: '256k', sampleRate: 48000, videoBitrate: '14M', pixelFormat: 'yuv420p', colorSpace: 'bt709', imageFormat: 'jpeg', jpegQuality: 95,
  concurrency: Number(process.env.CONCURRENCY ?? 0) || null, chromiumOptions, browserExecutable, timeoutInMilliseconds, frameRange: range ?? null,
  onProgress: ({renderedFrames}) => { const p = Math.floor(renderedFrames / 30); if (p !== last) { last = p; console.log(`${renderedFrames} frames, ${Math.round((Date.now() - t0) / 1000)} s`); } },
});
console.log(`✓ ${outputLocation} (${Math.round((Date.now() - t0) / 1000)} s)`);
process.exit(0);
