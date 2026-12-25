// Stap 3: rendert van elke scène één stilstaand beeld.
//   npm run stills -- engine-oil                 één beeld per scène
//   npm run stills -- engine-oil 0 15 200        losse frames
//   npm run stills -- engine-oil hook:10 seize:0 frames geteld vanaf het begin van een scène
import {renderStill, openBrowser} from '@remotion/renderer';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT, videoArg, readJson} from './lib/paths.mjs';
import {prepare, chromiumOptions, browserExecutable, timeoutInMilliseconds} from './lib/remotion.mjs';

const id = videoArg(), args = process.argv.slice(3), scale = Number(process.env.SCALE ?? 1);
const timing = readJson(join(ROOT, 'videos', id, 'timing.json')), script = readJson(join(ROOT, 'videos', id, 'script.json'));
const jobs = args.length
  ? args.map((a) => { const [s, n] = a.split(':'); const sc = timing.scenes.find((x) => x.id === s); return {name: `frame-${a.replace(':', '-')}`, frame: sc ? sc.from + Number(n) : Number(a)}; })
  : timing.scenes.map((s, i) => ({name: `${i + 1}-${s.id}`, frame: s.from + Math.round(s.frames * (script.scenes[i].stilstaandBeeld ?? 0.5))}));
const dir = join(ROOT, args.length ? '.work/frames' : `out/stills/${id}`);
mkdirSync(dir, {recursive: true});
const {serveUrl, composition} = await prepare(id);
const puppeteerInstance = await openBrowser('chrome', {chromiumOptions, browserExecutable});
const queue = [...jobs];
await Promise.all([0, 1].map(async () => {
  for (let j; (j = queue.shift());) {
    const t = Date.now();
    await renderStill({serveUrl, composition, frame: Math.min(j.frame, timing.totalFrames - 1), output: join(dir, `${j.name}.${args.length ? 'jpg' : 'png'}`), imageFormat: args.length ? 'jpeg' : 'png', scale, chromiumOptions, puppeteerInstance, timeoutInMilliseconds, onBrowserLog: (l) => l.type === 'error' && console.error(l.text)});
    console.log(`✓ ${j.name} (frame ${j.frame}, ${((Date.now() - t) / 1000).toFixed(1)} s)`);
  }
}));
await puppeteerInstance.close({silent: true});
process.exit(0);
