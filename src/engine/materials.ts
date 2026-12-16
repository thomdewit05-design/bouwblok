// Materialen met structuur (baksteen, hout, dakpannen, ...). De patronen worden
// in de app zelf getekend op een canvas, dus er zijn geen plaatjes nodig.
// Eén patroon beslaat `size` meter in het echt; de vlakken krijgen hun
// textuurcoördinaten in meters (zie applyWorldUV), dus alles klopt op schaal.
import * as THREE from 'three';
import { n_ } from '../i18n';

export interface MaterialDef {
  id: string;
  name: string;
  group: MaterialGroup;
  /** Hoeveel meter één patroon in het echt is. */
  size: number;
  /** Gemiddelde kleur (voor lijsten en als iets geen patroon kan tonen). */
  base: string;
  roughness: number;
  draw: (g: CanvasRenderingContext2D, S: number, rnd: () => number) => void;
  /** Eigen materialen: hoe diep het reliëf is (0 = plat, 1 = diep). */
  relief?: number;
  /** Eigen materialen: hoog en laag omgedraaid (lichte delen liggen dan dieper). */
  reliefInvert?: boolean;
}

const S = 512; // pixels per patroon

/** Voorspelbare 'willekeur', zodat een patroon er elke keer hetzelfde uitziet. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shade(hex: string, amount: number) {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amount)));
  return `#${c.getHexString()}`;
}

function noise(g: CanvasRenderingContext2D, rnd: () => number, n: number, alpha: number, size = 2) {
  for (let i = 0; i < n; i++) {
    const v = rnd() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * rnd()})`;
    g.fillRect(rnd() * S, rnd() * S, size, size);
  }
}

function bricks(color: string, mortar: string) {
  return (g: CanvasRenderingContext2D, s: number, rnd: () => number) => {
    g.fillStyle = mortar;
    g.fillRect(0, 0, s, s);
    const rows = 8;
    const cols = 3;
    const rh = s / rows;
    const cw = s / cols;
    const joint = s * 0.016;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? cw / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        g.fillStyle = shade(color, (rnd() - 0.5) * 0.12);
        g.fillRect(c * cw + off + joint / 2, r * rh + joint / 2, cw - joint, rh - joint);
      }
    }
    noise(g, rnd, 9000, 0.12);
  };
}

function planks(color: string, count: number, staggered: boolean) {
  return (g: CanvasRenderingContext2D, s: number, rnd: () => number) => {
    const pw = s / count;
    for (let i = 0; i < count; i++) {
      const base = shade(color, (rnd() - 0.5) * 0.1);
      g.fillStyle = base;
      g.fillRect(i * pw, 0, pw, s);
      // Houtnerf
      for (let k = 0; k < 14; k++) {
        g.strokeStyle = `rgba(60,35,15,${0.05 + rnd() * 0.1})`;
        g.lineWidth = 1 + rnd() * 2;
        const x = i * pw + rnd() * pw;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + (rnd() - 0.5) * 10, s / 3, x + (rnd() - 0.5) * 10, (2 * s) / 3, x, s);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,25,10,0.45)';
      g.fillRect(i * pw, 0, 2, s);
      if (staggered) {
        const y = ((i * 0.37) % 1) * s;
        g.fillRect(i * pw, y, pw, 2);
      }
    }
  };
}

function tiles(color: string, joint: string, n: number) {
  return (g: CanvasRenderingContext2D, s: number, rnd: () => number) => {
    g.fillStyle = joint;
    g.fillRect(0, 0, s, s);
    const t = s / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = shade(color, (rnd() - 0.5) * 0.05);
        g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4);
      }
    noise(g, rnd, 4000, 0.06);
  };
}

function speckle(color: string, n: number, alpha: number, size = 2) {
  return (g: CanvasRenderingContext2D, s: number, rnd: () => number) => {
    g.fillStyle = color;
    g.fillRect(0, 0, s, s);
    noise(g, rnd, n, alpha, size);
  };
}

export const MATERIALS: MaterialDef[] = [
  { id: 'baksteen', name: n_('Baksteen rood'), group: 'Muur', size: 0.52, base: '#9c4a35', roughness: 0.9, draw: bricks('#a24e37', '#cfc6b8') },
  { id: 'baksteen-geel', name: n_('Baksteen geel'), group: 'Muur', size: 0.52, base: '#c9a46a', roughness: 0.9, draw: bricks('#cfa86b', '#e7e1d6') },
  { id: 'baksteen-grijs', name: n_('Baksteen antraciet'), group: 'Muur', size: 0.52, base: '#4a4a4a', roughness: 0.9, draw: bricks('#4b4b4d', '#9a9a98') },
  { id: 'stuc', name: n_('Stucwerk wit'), group: 'Muur', size: 1.5, base: '#eeebe5', roughness: 0.95, draw: speckle('#eeebe4', 30000, 0.05) },
  { id: 'beton', name: n_('Beton'), group: 'Muur', size: 2.4, base: '#a5a6a4', roughness: 0.85,
    draw: (g, s, rnd) => {
      speckle('#a6a7a5', 40000, 0.1)(g, s, rnd);
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.fillRect(0, s / 2, s, 2);
      for (const [x, y] of [[0.12, 0.25], [0.88, 0.25], [0.12, 0.75], [0.88, 0.75]]) {
        g.beginPath();
        g.arc(x * s, y * s, 4, 0, Math.PI * 2);
        g.fill();
      }
    } },
  { id: 'houten-gevel', name: n_('Houten gevel'), group: 'Muur', size: 1.2, base: '#8a6243', roughness: 0.8, draw: planks('#8d6444', 8, false) },
  { id: 'natuursteen', name: n_('Natuursteen'), group: 'Muur', size: 1.2, base: '#a49d90', roughness: 0.9,
    draw: (g, s, rnd) => {
      g.fillStyle = '#7d776d';
      g.fillRect(0, 0, s, s);
      let y = 0;
      while (y < s) {
        const h = s * (0.12 + rnd() * 0.1);
        let x = -rnd() * 60;
        while (x < s) {
          const w = s * (0.18 + rnd() * 0.25);
          g.fillStyle = shade('#a8a194', (rnd() - 0.5) * 0.18);
          g.fillRect(x + 3, y + 3, w - 6, Math.min(h, s - y) - 6);
          x += w;
        }
        y += h;
      }
      noise(g, rnd, 12000, 0.12);
    } },
  { id: 'parket', name: n_('Parket'), group: 'Vloer', size: 1.2, base: '#b88d5f', roughness: 0.6, draw: planks('#bb8f60', 6, true) },
  { id: 'eiken', name: n_('Donker eiken'), group: 'Vloer', size: 1.2, base: '#6b4a31', roughness: 0.6, draw: planks('#6d4b32', 6, true) },
  { id: 'tegels', name: n_('Tegels licht'), group: 'Vloer', size: 1.2, base: '#d9d6d0', roughness: 0.4, draw: tiles('#dcd9d3', '#b9b5ae', 4) },
  { id: 'tegels-donker', name: n_('Tegels donker'), group: 'Vloer', size: 1.2, base: '#55575a', roughness: 0.4, draw: tiles('#56585b', '#3d3f42', 2) },
  { id: 'dakpan', name: n_('Dakpannen rood'), group: 'Dak', size: 0.9, base: '#8a3b2b', roughness: 0.8,
    draw: (g, s, rnd) => {
      const rows = 3;
      const cols = 3;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const col = shade('#8c3c2b', (rnd() - 0.5) * 0.1);
          const grad = g.createLinearGradient(c * cw, 0, (c + 1) * cw, 0);
          grad.addColorStop(0, shade(col, -0.12));
          grad.addColorStop(0.5, shade(col, 0.08));
          grad.addColorStop(1, shade(col, -0.12));
          g.fillStyle = grad;
          g.fillRect(c * cw, r * rh, cw, rh);
          g.fillStyle = 'rgba(0,0,0,0.35)';
          g.fillRect(c * cw, (r + 1) * rh - 6, cw, 6);
        }
      noise(g, rnd, 6000, 0.08);
    } },
  { id: 'leien', name: n_('Leien'), group: 'Dak', size: 0.8, base: '#3f4348', roughness: 0.7,
    draw: (g, s, rnd) => {
      g.fillStyle = '#25282c';
      g.fillRect(0, 0, s, s);
      const rows = 4;
      const cols = 4;
      for (let r = 0; r < rows; r++)
        for (let c = -1; c < cols; c++) {
          const off = r % 2 ? s / cols / 2 : 0;
          g.fillStyle = shade('#41454a', (rnd() - 0.5) * 0.1);
          g.fillRect(c * (s / cols) + off + 2, r * (s / rows) + 2, s / cols - 4, s / rows - 4);
        }
      noise(g, rnd, 6000, 0.08);
    } },
  { id: 'zink', name: n_('Zink / staal'), group: 'Dak', size: 1.0, base: '#9aa0a4', roughness: 0.45,
    draw: (g, s, rnd) => {
      speckle('#9ca2a6', 8000, 0.05)(g, s, rnd);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 2; i++) g.fillRect(i * (s / 2), 0, 4, s);
      g.fillStyle = 'rgba(0,0,0,0.2)';
      for (let i = 0; i < 2; i++) g.fillRect(i * (s / 2) + 4, 0, 2, s);
    } },
  { id: 'gras', name: n_('Gras'), group: 'Buiten', size: 2, base: '#5f8f48', roughness: 1,
    draw: (g, s, rnd) => {
      g.fillStyle = '#5c8c45';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 26000; i++) {
        g.fillStyle = shade('#5f9047', (rnd() - 0.5) * 0.22);
        g.fillRect(rnd() * s, rnd() * s, 1.5, 4);
      }
    } },
  { id: 'grind', name: n_('Grind'), group: 'Buiten', size: 1, base: '#b3aa9a', roughness: 1,
    draw: (g, s, rnd) => {
      g.fillStyle = '#8f877a';
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2200; i++) {
        g.fillStyle = shade('#b5ac9c', (rnd() - 0.5) * 0.3);
        g.beginPath();
        g.ellipse(rnd() * s, rnd() * s, 3 + rnd() * 6, 3 + rnd() * 5, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
    } },
  { id: 'klinkers', name: n_('Klinkers'), group: 'Buiten', size: 0.8, base: '#8a7b6e', roughness: 0.9,
    draw: (g, s, rnd) => {
      g.fillStyle = '#6a6159';
      g.fillRect(0, 0, s, s);
      const n = 4;
      const t = s / n;
      // Keperverband-achtig: om en om liggend en staand
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          g.fillStyle = shade('#8c7d70', (rnd() - 0.5) * 0.14);
          if ((i + j) % 2) {
            g.fillRect(i * t + 2, j * t + 2, t - 4, t / 2 - 3);
            g.fillStyle = shade('#8c7d70', (rnd() - 0.5) * 0.14);
            g.fillRect(i * t + 2, j * t + t / 2 + 1, t - 4, t / 2 - 3);
          } else {
            g.fillRect(i * t + 2, j * t + 2, t / 2 - 3, t - 4);
            g.fillStyle = shade('#8c7d70', (rnd() - 0.5) * 0.14);
            g.fillRect(i * t + t / 2 + 1, j * t + 2, t / 2 - 3, t - 4);
          }
        }
    } },
  { id: 'water', name: n_('Water'), group: 'Buiten', size: 3, base: '#4f8fb8', roughness: 0.1,
    draw: (g, s, rnd) => {
      g.fillStyle = '#4d8db6';
      g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(255,255,255,0.25)';
      for (let i = 0; i < 60; i++) {
        const x = rnd() * s;
        const y = rnd() * s;
        g.lineWidth = 1 + rnd() * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 15, y - 6, x + 30 + rnd() * 30, y);
        g.stroke();
      }
    } },
];

export type MaterialGroup = 'Muur' | 'Vloer' | 'Dak' | 'Buiten' | 'Eigen';

// Groepsnamen zijn ook sleutels: toon ze met t(g).
export const MATERIAL_GROUPS = [n_('Muur'), n_('Vloer'), n_('Dak'), n_('Buiten')] as MaterialGroup[];

export function findMaterial(id: string | undefined): MaterialDef | undefined {
  return id ? (MATERIALS.find((m) => m.id === id) ?? custom.get(id)) : undefined;
}

// ------------------------------------------------------------------ eigen materialen

/** Een eigen materiaal: een foto die herhaald wordt (bewaard bij de bijlagen van het ontwerp). */
export interface CustomMaterialAsset {
  name: string;
  data: string; // dataURL (vierkant)
  kind?: 'material' | 'model';
  size?: number;
  roughness?: number;
  relief?: number;
  reliefInvert?: boolean;
}

const custom = new Map<string, MaterialDef>();
const images = new Map<string, HTMLImageElement>();
let lastAssets: unknown = null;
let onReady: (() => void) | null = null;

/** Wordt aangeroepen als een foto van een eigen materiaal klaar is met laden. */
export function onMaterialImage(cb: () => void) {
  onReady = cb;
}

/** De eigen materialen bijwerken uit de bijlagen van het ontwerp. */
export function syncCustomMaterials(assets: Record<string, CustomMaterialAsset>) {
  if (assets === lastAssets) return;
  lastAssets = assets;
  const ids = new Set<string>();
  for (const [id, a] of Object.entries(assets)) {
    if (a.kind !== 'material') continue;
    ids.add(id);
    const old = custom.get(id);
    const relief = clampRelief(a.relief);
    const invert = !!a.reliefInvert;
    if (old && images.get(id)?.src === a.data && old.size === (a.size ?? 1) && old.name === a.name) {
      // Alleen het reliëf veranderd: bijwerken zonder alles opnieuw te maken
      if (old.relief !== relief || old.reliefInvert !== invert) {
        const flipped = old.reliefInvert !== invert;
        old.relief = relief;
        old.reliefInvert = invert;
        reliefScale(id).setScalar(relief * RELIEF_SCALE);
        if (flipped) refreshNormal(id);
        else refreshSurface(id);
      }
      continue;
    }
    reliefScale(id).setScalar(relief * RELIEF_SCALE);
    let img = images.get(id);
    if (!img || img.src !== a.data) {
      img = new Image();
      img.onload = () => {
        // Patroon opnieuw tekenen nu de foto er is
        const def = custom.get(id);
        if (def) {
          const c = canvases.get(id);
          if (c) def.draw(c.getContext('2d')!, S, rng(1));
          const tex = textures.get(id);
          if (tex) tex.needsUpdate = true;
          thumbs.delete(id);
          refreshNormal(id);
        }
        onReady?.();
      };
      img.src = a.data;
      images.set(id, img);
    }
    const im = img;
    custom.set(id, {
      id,
      name: a.name,
      group: 'Eigen',
      size: a.size && a.size > 0 ? a.size : 1,
      base: '#b8b2a6',
      roughness: a.roughness ?? 0.85,
      relief,
      reliefInvert: invert,
      draw: (g, s) => {
        if (im.complete && im.naturalWidth) g.drawImage(im, 0, 0, s, s);
        else {
          g.fillStyle = '#d8d2c4';
          g.fillRect(0, 0, s, s);
        }
      },
    });
    canvases.delete(id);
    thumbs.delete(id);
    textures.get(id)?.dispose();
    textures.delete(id);
    normalCanvases.delete(id);
    normalTextures.get(id)?.dispose();
    normalTextures.delete(id);
    surfaceCanvases.delete(id);
    surfaceTextures.get(id)?.dispose();
    surfaceTextures.delete(id);
  }
  for (const id of [...custom.keys()])
    if (!ids.has(id)) {
      custom.delete(id);
      canvases.delete(id);
      thumbs.delete(id);
      normalCanvases.delete(id);
      reliefScales.delete(id);
      surfaceCanvases.delete(id);
    }
}

// ------------------------------------------------------------------ reliëf (3D-structuur)

/** Hoe sterk reliëf 1 ("diep") is in het 3D-beeld. */
export const RELIEF_SCALE = 3;
/** Standaard reliëf voor een nieuw eigen materiaal. */
export const DEFAULT_RELIEF = 0.5;

export function clampRelief(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/**
 * Vervaging met een vierkant venster. Standaard herhalend over de randen (het
 * patroon loopt door); met `clamp` wordt de rand herhaald (voor een gewone foto).
 */
function boxBlur(src: Float32Array, size: number, r: number, clamp = false): Float32Array<ArrayBuffer> {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  const wrap = clamp ? (v: number) => (v < 0 ? 0 : v >= size ? size - 1 : v) : (v: number) => ((v % size) + size) % size;
  for (let y = 0; y < size; y++) {
    const row = y * size;
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += src[row + wrap(k)];
    for (let x = 0; x < size; x++) {
      tmp[row + x] = sum / n;
      sum += src[row + wrap(x + r + 1)] - src[row + wrap(x - r)];
    }
  }
  for (let x = 0; x < size; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += tmp[wrap(k) * size + x];
    for (let y = 0; y < size; y++) {
      out[y * size + x] = sum / n;
      sum += tmp[wrap(y + r + 1) * size + x] - tmp[wrap(y - r) * size + x];
    }
  }
  return out;
}

function luminance(rgba: Uint8ClampedArray, count: number): Float32Array<ArrayBuffer> {
  const lum = new Float32Array(count);
  for (let i = 0; i < count; i++) lum[i] = (0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]) / 255;
  return lum;
}

/** De fijne structuur van een patroon: helderheid min de omgeving (grote vlekken weg). */
function detail(rgba: Uint8ClampedArray, size: number): Float32Array<ArrayBuffer> {
  const count = size * size;
  const lum = luminance(rgba, count);
  const r = Math.max(2, Math.round(size / 20));
  const broad = boxBlur(boxBlur(lum, size, r), size, r);
  for (let i = 0; i < count; i++) lum[i] -= broad[i];
  return lum;
}

/**
 * Raadt of de voegen/naden in een patroon lichter zijn dan de rest (zoals
 * lichte mortel tussen rode stenen). Dan moet hoog en laag om: de lichte
 * lijnen liggen juist dieper. Kijkt naar de scheefheid van de fijne
 * structuur: weinig, maar sterk afwijkende pixels zijn de voegen.
 */
export function guessInvert(rgba: Uint8ClampedArray, size: number): boolean {
  const h = detail(rgba, size);
  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < h.length; i++) {
    m2 += h[i] * h[i];
    m3 += h[i] * h[i] * h[i];
  }
  m2 /= h.length;
  m3 /= h.length;
  if (m2 < 1e-6) return false;
  const skew = m3 / Math.pow(m2, 1.5);
  return skew > 0.25;
}

/**
 * Haalt de belichting uit een foto: grote lichte en donkere vlekken (zon,
 * schaduw, flitser) worden gelijkgetrokken, de fijne structuur blijft.
 * Werkt op een vierkante foto (nog niet herhalend).
 */
export function evenLighting(rgba: Uint8ClampedArray, size: number): Uint8ClampedArray {
  const count = size * size;
  const lum = luminance(rgba, count);
  const r = Math.max(4, Math.round(size / 8));
  const broad = boxBlur(boxBlur(lum, size, r, true), size, r, true);
  let mean = 0;
  for (let i = 0; i < count; i++) mean += lum[i];
  mean /= count;
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < count; i++) {
    const f = Math.min(1.8, Math.max(0.55, mean / Math.max(broad[i], 0.02)));
    out[i * 4] = rgba[i * 4] * f;
    out[i * 4 + 1] = rgba[i * 4 + 1] * f;
    out[i * 4 + 2] = rgba[i * 4 + 2] * f;
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** Een punt op de foto (in pixels). Volgorde van hoeken: linksboven, rechtsboven, rechtsonder, linksonder. */
export type Pt = [number, number];

/** Rekent de perspectief-omzetting (homografie) uit die de 4 punten `from` op `to` legt. */
export function solveHomography(from: Pt[], to: Pt[]): number[] {
  // 8 vergelijkingen, 8 onbekenden (h8 = 1)
  const A: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i];
    const [u, v] = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c] || 1e-12;
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / d;
      for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
    }
  }
  const h = A.map((row, i) => row[8] / (A[i][i] || 1e-12));
  return [...h, 1];
}

export function applyHomography(H: number[], [x, y]: Pt): Pt {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

/**
 * Trekt een scheef gefotografeerd vlak recht: het stuk binnen de 4 hoeken
 * (linksboven, rechtsboven, rechtsonder, linksonder) wordt een vierkant van
 * `size` × `size` pixels.
 */
export function warpQuad(src: Uint8ClampedArray, w: number, h: number, corners: Pt[], size: number): Uint8ClampedArray {
  const H = solveHomography(
    [
      [0, 0],
      [size, 0],
      [size, size],
      [0, size],
    ],
    corners,
  );
  const out = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let [sx, sy] = applyHomography(H, [x + 0.5, y + 0.5]);
      sx = Math.min(w - 1, Math.max(0, sx - 0.5));
      sy = Math.min(h - 1, Math.max(0, sy - 0.5));
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(w - 1, x0 + 1);
      const y1 = Math.min(h - 1, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const o = (y * size + x) * 4;
      for (let n = 0; n < 3; n++) {
        const a = src[(y0 * w + x0) * 4 + n];
        const b = src[(y0 * w + x1) * 4 + n];
        const c = src[(y1 * w + x0) * 4 + n];
        const d = src[(y1 * w + x1) * 4 + n];
        out[o + n] = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      }
      out[o + 3] = 255;
    }
  return out;
}

/** Sterkste herhaling (in pixels) in een rondlopend profiel, met hoe duidelijk die is (0–1). */
function period(profile: Float32Array, min: number, max: number): { lag: number; strength: number } {
  const n = profile.length;
  let mean = 0;
  for (const v of profile) mean += v;
  mean /= n;
  const p = profile.map((v) => v - mean);
  let r0 = 0;
  for (const v of p) r0 += v * v;
  if (r0 < 1e-9) return { lag: 0, strength: 0 };
  const R = (k: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += p[i] * p[(i + k) % n];
    return s / r0;
  };
  const rs: number[] = [];
  for (let k = 0; k <= max + 1; k++) rs.push(k >= min - 1 ? R(k) : 0);
  let best = 0;
  for (let k = min; k <= max; k++) best = Math.max(best, rs[k]);
  if (best <= 0) return { lag: 0, strength: 0 };
  // De kleinste duidelijke top (niet een veelvoud ervan)
  for (let k = min; k <= max; k++) if (rs[k] >= rs[k - 1] && rs[k] >= rs[k + 1] && rs[k] >= 0.8 * best) return { lag: k, strength: rs[k] };
  return { lag: 0, strength: 0 };
}

/** Hoogte van één laag metselwerk (Waalformaat: 50 mm steen + 12,5 mm voeg). */
export const COURSE_HEIGHT = 0.0625;

/**
 * Herkent metselwerk: horizontale voegen op vaste afstand, en binnen elke laag
 * stootvoegen op ongeveer 3,5 keer die afstand (een steen is ± 21 cm lang).
 * Geeft het aantal lagen in het patroon, of null als het geen metselwerk lijkt.
 */
export function guessCourses(rgba: Uint8ClampedArray, size: number, invert: boolean): number | null {
  const h = detail(rgba, size);
  if (invert) for (let i = 0; i < h.length; i++) h[i] = -h[i];
  // Rijprofiel: voegen zijn laagtes over de hele breedte
  const rows = new Float32Array(size);
  for (let y = 0; y < size; y++) {
    let s = 0;
    for (let x = 0; x < size; x++) s += h[y * size + x];
    rows[y] = s / size;
  }
  const { lag, strength } = period(rows, Math.max(4, Math.round(size / 40)), Math.round(size / 3));
  if (!lag || strength < 0.3) return null;
  // Waar liggen de voegen? (fase met de laagste waarden)
  let phase = 0;
  let low = Infinity;
  for (let f = 0; f < lag; f++) {
    let s = 0;
    for (let y = f; y < size; y += lag) s += rows[y];
    if (s < low) {
      low = s;
      phase = f;
    }
  }
  // Binnen elke laag: stootvoegen op ± 3,5 keer de laaghoogte?
  let hits = 0;
  let bands = 0;
  const profiles: { col: Float32Array; len: number }[] = [];
  for (let y0 = phase; y0 + lag <= phase + size; y0 += lag) {
    const col = new Float32Array(size);
    const a = Math.round(lag * 0.3);
    const b = Math.round(lag * 0.7);
    for (let x = 0; x < size; x++) {
      let s = 0;
      for (let y = y0 + a; y <= y0 + b; y++) s += h[(y % size) * size + x];
      col[x] = s;
    }
    const p = period(col, Math.round(lag * 2.4), Math.min(Math.round(lag * 5), Math.floor(size / 2)));
    bands++;
    if (p.lag && p.strength > 0.25) hits++;
    profiles.push({ col, len: p.lag });
  }
  if (bands === 0 || hits / bands < 0.5) return null;
  // Halfsteens verband: de stootvoegen van de volgende laag liggen een halve steen verschoven
  const corr = (a: Float32Array, b: Float32Array, shift: number) => {
    let s = 0;
    for (let x = 0; x < size; x++) s += a[x] * b[(x + shift) % size];
    return s;
  };
  let pairs = 0;
  let staggered = 0;
  for (let i = 0; i + 1 < profiles.length; i++) {
    const { col: a, len } = profiles[i];
    if (!len) continue;
    pairs++;
    const b = profiles[i + 1].col;
    const half = Math.round(len / 2);
    if (corr(a, b, half) > corr(a, b, 0) && corr(a, b, size - half) > corr(a, b, 0)) staggered++;
  }
  if (pairs === 0 || staggered / pairs < 0.6) return null;
  return Math.round((size / lag) * 10) / 10;
}

/**
 * Maakt van een foto (RGBA-pixels, vierkant) een reliëfkaart ("normal map").
 * Donkere delen (voegen, nerven, kieren) worden laagtes, lichte delen hoogtes;
 * met `invert` andersom. Grote licht/donker-verschillen van de belichting
 * van de foto worden eerst weggefilterd, zodat alleen de fijne structuur telt.
 */
export function heightToNormal(rgba: Uint8ClampedArray, size: number, invert: boolean): Uint8ClampedArray {
  const count = size * size;
  let h: Float32Array = detail(rgba, size);
  if (invert) for (let i = 0; i < count; i++) h[i] = -h[i];
  h = boxBlur(h, size, 1);
  let sq = 0;
  for (let i = 0; i < count; i++) sq += h[i] * h[i];
  const std = Math.sqrt(sq / count) || 1;
  const K = (0.12 * size) / 512 / std;
  const out = new Uint8ClampedArray(count * 4);
  const at = (x: number, y: number) => h[(((y + size) % size) * size) + ((x + size) % size)];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // Sobel: helling naar rechts (dx) en naar beneden in het plaatje (dy)
      const dx = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1);
      const dy = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1) - at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1);
      // Textuur-v loopt omhoog, het plaatje omlaag: daarom +dy
      let nx = -dx * K;
      let ny = dy * K;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;
      const i = (y * size + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  return out;
}

/**
 * Glans en schaduw per plek ("ORM"-kaart): rood = hoeveel omgevingslicht er
 * komt (laag in voegen en kieren), groen = ruwheid (voegen mat, de vlakke
 * bovenkant iets glanzender). Hoe sterker het reliëf, hoe sterker beide.
 */
export function reliefSurface(rgba: Uint8ClampedArray, size: number, invert: boolean, relief: number): Uint8ClampedArray {
  const count = size * size;
  let h: Float32Array = detail(rgba, size);
  if (invert) for (let i = 0; i < count; i++) h[i] = -h[i];
  h = boxBlur(h, size, 1);
  let sq = 0;
  for (let i = 0; i < count; i++) sq += h[i] * h[i];
  const std = Math.sqrt(sq / count) || 1;
  // Hoe diep ligt een plek onder zijn omgeving? Dat bepaalt hoeveel licht er komt.
  const around = boxBlur(boxBlur(h, size, Math.max(2, Math.round(size / 48))), size, Math.max(2, Math.round(size / 48)));
  const out = new Uint8ClampedArray(count * 4);
  const r = Math.min(1, Math.max(0, relief));
  for (let i = 0; i < count; i++) {
    const hn = h[i] / std;
    const cavity = Math.min(1, Math.max(0, (around[i] - h[i]) / std / 2));
    const ao = 1 - r * 0.75 * cavity;
    const rough = 1 - r * 0.3 * (1 - Math.min(1, Math.max(0, -hn)));
    out[i * 4] = Math.round(ao * 255);
    out[i * 4 + 1] = Math.round(rough * 255);
    out[i * 4 + 2] = 0;
    out[i * 4 + 3] = 255;
  }
  return out;
}

/**
 * Laat zien hoe het materiaal eruitziet met licht van linksboven:
 * de kleur van de foto, met schaduw en licht uit de reliëfkaart.
 */
export function shadeWithRelief(rgba: Uint8ClampedArray, normal: Uint8ClampedArray, relief: number): Uint8ClampedArray {
  const s = relief * RELIEF_SCALE;
  const L = new THREE.Vector3(-0.6, 0.6, 0.55).normalize();
  const flat = 0.35 + 0.65 * L.z;
  const out = new Uint8ClampedArray(rgba.length);
  for (let i = 0; i < rgba.length; i += 4) {
    const nx = (normal[i] / 255 - 0.5) * 2 * s;
    const ny = (normal[i + 1] / 255 - 0.5) * 2 * s;
    const nz = (normal[i + 2] / 255 - 0.5) * 2;
    const len = Math.hypot(nx, ny, nz) || 1;
    const ndl = Math.max(0, (nx * L.x + ny * L.y + nz * L.z) / len);
    const f = (0.35 + 0.65 * ndl) / flat;
    out[i] = rgba[i] * f;
    out[i + 1] = rgba[i + 1] * f;
    out[i + 2] = rgba[i + 2] * f;
    out[i + 3] = 255;
  }
  return out;
}

const normalCanvases = new Map<string, HTMLCanvasElement>();
const normalTextures = new Map<string, THREE.Texture>();
const reliefScales = new Map<string, THREE.Vector2>();

/** Hoe sterk het reliëf van een materiaal getoond wordt (gedeeld, zodat schuiven meteen zichtbaar is). */
export function reliefScale(id: string): THREE.Vector2 {
  let v = reliefScales.get(id);
  if (!v) {
    v = new THREE.Vector2(0, 0);
    reliefScales.set(id, v);
  }
  return v;
}

function drawNormal(m: MaterialDef, c: HTMLCanvasElement) {
  const color = canvasFor(m).getContext('2d')!.getImageData(0, 0, S, S);
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  img.data.set(heightToNormal(color.data, S, !!m.reliefInvert));
  g.putImageData(img, 0, 0);
}

function refreshNormal(id: string) {
  const m = custom.get(id);
  const c = normalCanvases.get(id);
  if (m && c) {
    drawNormal(m, c);
    const tex = normalTextures.get(id);
    if (tex) tex.needsUpdate = true;
  }
  refreshSurface(id);
}

const surfaceCanvases = new Map<string, HTMLCanvasElement>();
const surfaceTextures = new Map<string, THREE.Texture>();

function drawSurface(m: MaterialDef, c: HTMLCanvasElement) {
  const color = canvasFor(m).getContext('2d')!.getImageData(0, 0, S, S);
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  img.data.set(reliefSurface(color.data, S, !!m.reliefInvert, m.relief ?? DEFAULT_RELIEF));
  g.putImageData(img, 0, 0);
}

function refreshSurface(id: string) {
  const m = custom.get(id);
  const c = surfaceCanvases.get(id);
  if (!m || !c) return;
  drawSurface(m, c);
  const tex = surfaceTextures.get(id);
  if (tex) tex.needsUpdate = true;
}

/** Glans en schaduw per plek van een eigen materiaal (rood = schaduw, groen = ruwheid). */
export function materialSurfaceMap(m: MaterialDef): THREE.Texture | null {
  if (m.group !== 'Eigen') return null;
  let t = surfaceTextures.get(m.id);
  if (!t) {
    let c = surfaceCanvases.get(m.id);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = S;
      drawSurface(m, c);
      surfaceCanvases.set(m.id, c);
    }
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    surfaceTextures.set(m.id, t);
  }
  return t;
}

/** De reliëfkaart van een eigen materiaal (null bij de vaste materialen). */
export function materialNormalMap(m: MaterialDef): THREE.Texture | null {
  if (m.group !== 'Eigen') return null;
  let t = normalTextures.get(m.id);
  if (!t) {
    let c = normalCanvases.get(m.id);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = S;
      drawNormal(m, c);
      normalCanvases.set(m.id, c);
    }
    t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    normalTextures.set(m.id, t);
  }
  return t;
}

/** Alle materialen: de vaste en de eigen. */
export function allMaterials(): MaterialDef[] {
  return [...MATERIALS, ...custom.values()];
}

/** De pixels van een foto (verkleind tot hoogstens `max` pixels breed of hoog). */
export interface PhotoPixels {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}

export function photoPixels(img: CanvasImageSource & { width: number; height: number }, max = 1600): PhotoPixels {
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k));
  const h = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.drawImage(img, 0, 0, w, h);
  return { data: g.getImageData(0, 0, w, h).data, w, h };
}

/** Standaard-hoeken: het grootste vierkant in het midden van de foto. */
export function defaultCorners(w: number, h: number): Pt[] {
  const side = Math.min(w, h);
  const x = (w - side) / 2;
  const y = (h - side) / 2;
  return [
    [x, y],
    [x + side, y],
    [x + side, y + side],
    [x, y + side],
  ];
}

export interface PatternOptions {
  /** Hoeken van het vlak op de foto (linksboven, rechtsboven, rechtsonder, linksonder). */
  corners?: Pt[] | null;
  /** Randen laten overlopen, zodat het herhalen niet opvalt. */
  seamless: boolean;
  /** Lichte en donkere vlekken van de belichting weghalen. */
  evenLight?: boolean;
}

/**
 * Maakt van een foto een vierkant patroon van 512 × 512: het stuk binnen de
 * hoeken wordt rechtgetrokken, desgewenst gelijkmatig belicht en naadloos
 * gemaakt (de randen lopen in elkaar over als het patroon herhaald wordt).
 */
export function photoToPattern(photo: PhotoPixels, opts: PatternOptions): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  let px = warpQuad(photo.data, photo.w, photo.h, opts.corners ?? defaultCorners(photo.w, photo.h), S);
  if (opts.evenLight) px = evenLighting(px, S);
  const id = g.createImageData(S, S);
  id.data.set(px);
  g.putImageData(id, 0, 0);
  if (!opts.seamless) return c;
  // Twee keer mengen met een half verschoven kopie: eerst links-rechts, dan boven-onder.
  // Aan de randen komt de verschoven kopie (die loopt daar door), in het midden het origineel.
  const h = S / 2;
  const weight = (v: number) => {
    const w = Math.min(1, (Math.min(v, S - 1 - v) / h) * 2);
    return w * w * (3 - 2 * w);
  };
  let src = g.getImageData(0, 0, S, S);
  let out = g.createImageData(S, S);
  for (const pass of [0, 1]) {
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const k = weight(pass === 0 ? x : y);
        const i = (y * S + x) * 4;
        const j = pass === 0 ? (y * S + ((x + h) % S)) * 4 : (((y + h) % S) * S + x) * 4;
        for (let n = 0; n < 3; n++) out.data[i + n] = src.data[i + n] * k + src.data[j + n] * (1 - k);
        out.data[i + 3] = 255;
      }
    [src, out] = [out, src];
  }
  out = src;
  g.putImageData(out, 0, 0);
  return c;
}

const canvases = new Map<string, HTMLCanvasElement>();
const textures = new Map<string, THREE.Texture>();
const thumbs = new Map<string, string>();

function canvasFor(m: MaterialDef) {
  let c = canvases.get(m.id);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = S;
    m.draw(c.getContext('2d')!, S, rng(m.id.length * 7919 + m.id.charCodeAt(0)));
    canvases.set(m.id, c);
  }
  return c;
}

/** De textuur van een materiaal (één keer gemaakt, daarna gedeeld). */
export function materialTexture(m: MaterialDef): THREE.Texture {
  let t = textures.get(m.id);
  if (!t) {
    t = new THREE.CanvasTexture(canvasFor(m));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    textures.set(m.id, t);
  }
  return t;
}

/** Klein plaatje van een materiaal voor in de interface. */
export function materialThumb(id: string): string {
  let url = thumbs.get(id);
  if (!url) {
    const m = findMaterial(id);
    if (!m) return '';
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    c.getContext('2d')!.drawImage(canvasFor(m), 0, 0, S / 2, S / 2, 0, 0, 64, 64);
    url = c.toDataURL();
    thumbs.set(id, url);
  }
  return url;
}

/**
 * Geeft een vorm textuurcoördinaten in meters (gedeeld door de patroongrootte).
 * Elk vlak wordt geprojecteerd langs zijn eigen richting; schuine dakvlakken
 * worden gecorrigeerd zodat pannen niet uitgerekt raken. `scale` = schaal die
 * de vorm later nog krijgt (bij cilinders en vrije vormen).
 */
export function applyWorldUV(geom: THREE.BufferGeometry, size: number | ((vertex: number) => number), scale = new THREE.Vector3(1, 1, 1), radial = false) {
  if (!geom.getAttribute('normal')) geom.computeVertexNormals();
  const pos = geom.getAttribute('position') as THREE.BufferAttribute;
  const nor = geom.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const avgR = ((scale.x + scale.z) / 2) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scale.x;
    const y = pos.getY(i) * scale.y;
    const z = pos.getZ(i) * scale.z;
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (radial && ny < 0.5) {
      u = Math.atan2(pos.getX(i), pos.getZ(i)) * avgR;
      v = y;
    } else if (ny >= nx && ny >= nz) {
      u = x;
      v = ny < 0.999 ? (nz >= nx ? z / ny : z) : z;
      if (ny < 0.999 && nx > nz) u = x / ny;
    } else if (nx >= nz) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    const sz = typeof size === 'number' ? size : size(i);
    uv[i * 2] = u / sz;
    uv[i * 2 + 1] = v / sz;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
