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
    if (old && images.get(id)?.src === a.data && old.size === (a.size ?? 1) && old.name === a.name) continue;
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
  }
  for (const id of [...custom.keys()])
    if (!ids.has(id)) {
      custom.delete(id);
      canvases.delete(id);
      thumbs.delete(id);
    }
}

/** Alle materialen: de vaste en de eigen. */
export function allMaterials(): MaterialDef[] {
  return [...MATERIALS, ...custom.values()];
}

/**
 * Maakt van een foto een vierkant patroon van 512 × 512. Met `seamless` lopen
 * de randen naadloos in elkaar over als het patroon herhaald wordt.
 */
export function photoToPattern(img: CanvasImageSource & { width: number; height: number }, seamless: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const side = Math.min(img.width, img.height);
  g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, S, S);
  if (!seamless) return c;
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
