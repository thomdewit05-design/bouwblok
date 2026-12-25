import {readFileSync, writeFileSync} from 'node:fs';
// Schrijft 16-bits WAV. channels = [Float32Array, ...]
export const writeWav = (path, channels, rate) => {
  const n = channels[0].length, c = channels.length;
  const b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * c * 2, 40);
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2)
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[k][i])) * 32767), o);
  writeFileSync(path, b);
};
export const readWavMono = (path) => {
  const b = readFileSync(path);
  const rate = b.readUInt32LE(24), n = (b.length - 44) >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = b.readInt16LE(44 + i * 2) / 32768;
  return {rate, samples: out};
};
export const resample = (x, from, to) => {
  const n = Math.floor(x.length * to / from), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * from / to, a = Math.floor(p), f = p - a; y[i] = x[a] * (1 - f) + (x[a + 1] ?? 0) * f; }
  return y;
};
