import {existsSync, readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const KOKORO = join(ROOT, 'models', 'kokoro-multi-lang-v1_0');
export const WHISPER = join(ROOT, 'models', 'sherpa-onnx-whisper-base.en');
export const FPS = 30;

export const videoArg = () => {
  const id = process.argv[2];
  if (!id || !existsSync(join(ROOT, 'videos', id, 'script.json'))) {
    console.error('Geef de naam van een video op, bijvoorbeeld: npm run voice -- engine-oil');
    process.exit(1);
  }
  return id;
};
export const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
