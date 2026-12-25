import * as THREE from 'three';
import {clamp, hash, lerp} from './math';

const noiseTexture = (stretch: number, seed: number, lo = 0, hi = 1) => {
  const n = 256, data = new Uint8Array(n * n * 4);
  const val = (x: number, y: number, p: number, q: number, s: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const h = (a: number, b: number) => hash((((a % p) + p) % p) * 13.7 + (((b % q) + q) % q) * 91.3 + s * 17 + seed * 5.5);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v);
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 0, a = 0.5;
    for (let o = 0; o < 5; o++) {
      const q = 8 * 2 ** o, p = Math.max(1, Math.round(q / stretch));
      v += a * val((x / n) * p, (y / n) * q, p, q, o); a *= 0.55;
    }
    const c = Math.round(clamp(lerp(lo, hi, clamp(v / 1.05))) * 255), i = (y * n + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = c; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
};
const cache = new Map<string, unknown>();
export const once = <T,>(key: string, make: () => T): T => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key) as T; };
export const grainTex = () => once('grain', () => noiseTexture(1, 1));
export const roughTex = () => once('rough', () => noiseTexture(1, 3, 0.5, 0.95));
/** Vlekkerige gloed: metaal wordt nooit overal even heet */
export const heatTex = () => once('heat', () => noiseTexture(1, 4, -0.15, 1.25));
export const brushedTex = () => once('brushed', () => noiseTexture(16, 2));

type MetalKind = 'cast' | 'steel' | 'alu' | 'cut' | 'bronze' | 'dark';
const KINDS: Record<MetalKind, {color: string; rough: number; metal: number; bump: number; env: number}> = {
  cast: {color: '#4a4f57', rough: 0.6, metal: 0.8, bump: 0.7, env: 0.8},
  dark: {color: '#23262b', rough: 0.5, metal: 0.7, bump: 0.5, env: 0.7},
  steel: {color: '#c9ccd2', rough: 0.24, metal: 1, bump: 0.25, env: 1.05},
  alu: {color: '#d9d9da', rough: 0.36, metal: 1, bump: 0.4, env: 0.95},
  cut: {color: '#a9adb4', rough: 0.34, metal: 1, bump: 0.35, env: 0.85},
  bronze: {color: '#c98a4b', rough: 0.3, metal: 1, bump: 0.3, env: 1},
};
/** Kleur van gloeiend metaal; heat 0..1, waarden boven 1 geven gloed in de nabewerking */
export const heatColor = (heat: number) => {
  const h = clamp(heat, 0, 1.4), c = new THREE.Color();
  c.setRGB(Math.min(3.4, h * h * 3.2), Math.pow(h, 4) * 0.85, Math.pow(h, 7) * 0.2);
  return c;
};
export const metal = (kind: MetalKind, heat = 0, side: THREE.Side = THREE.FrontSide) => {
  // Afgerond, zodat er maar een handvol varianten gemaakt wordt
  const q = Math.round(heat * 60) / 60;
  return once(`m:${kind}:${q}:${side}`, () => {
    const k = KINDS[kind];
    const m = new THREE.MeshStandardMaterial({
      color: k.color, roughness: k.rough, metalness: k.metal, envMapIntensity: k.env, side,
      bumpMap: kind === 'cast' || kind === 'dark' ? grainTex() : brushedTex(), bumpScale: k.bump,
      roughnessMap: roughTex(), emissive: heatColor(q), emissiveMap: q > 0 ? heatTex() : null,
    });
    m.roughness = k.rough * 1.4; // roughnessMap is gemiddeld ~0,7
    return m;
  });
};
