// Alles hier is een zuivere functie van tijd of zaadgetal: geen klok, geen Math.random().
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** Vloeiende ruis rond 0, voor een camera uit de hand */
export const wobble = (t: number, seed = 0) =>
  (Math.sin(t * 1.3 + seed * 7.1) + Math.sin(t * 2.17 + seed * 3.3) * 0.6 + Math.sin(t * 3.71 + seed * 11.9) * 0.3) / 1.9;
/** Heftige trilling die per frame verandert */
export const jitter = (frame: number, seed = 0) => hash(frame * 1.618 + seed * 57.3) * 2 - 1;
export type V3 = [number, number, number];
export const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
