import {bundle} from '@remotion/bundler';
import {selectComposition} from '@remotion/renderer';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {ROOT} from './paths.mjs';

// Op een computer met videokaart is 'angle' het snelst; zonder videokaart rekent de processor ('swangle').
const noGpu = process.platform === 'linux' && !existsSync('/dev/dri');
export const chromiumOptions = {enableMultiProcessOnLinux: true, gl: process.env.SHORTS_GL ?? (noGpu ? 'swangle' : 'angle')};
export const browserExecutable = process.env.SHORTS_BROWSER ?? (existsSync('/opt/pw-browsers/chromium_headless_shell') ? '/opt/pw-browsers/chromium_headless_shell' : null);
export const timeoutInMilliseconds = 180000;
export const prepare = async (id) => {
  const serveUrl = await bundle({entryPoint: join(ROOT, 'src', 'index.ts'), publicDir: join(ROOT, 'public'), outDir: join(ROOT, '.work', 'bundle')});
  const composition = await selectComposition({serveUrl, id, chromiumOptions, browserExecutable, timeoutInMilliseconds});
  return {serveUrl, composition};
};
