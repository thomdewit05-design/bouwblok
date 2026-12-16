// Een meubel van een foto: het meubel uitknippen (achtergrond weg) en uit de
// vorm van voor- en zijkant een 3D-model maken ("visual hull"). Werkt zonder
// internet. Elke cel van een rooster blijft over als hij zowel op de voorfoto
// als op de zijfoto bij het meubel hoort; zo krijgt een stoel 4 poten.

/** Masker: 1 = meubel, 0 = achtergrond. */
export interface Mask {
  data: Uint8Array;
  w: number;
  h: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number; // exclusief
  y1: number; // exclusief
}

// ------------------------------------------------------------------ uitknippen

/** Een paar typische achtergrondkleuren, uit de rand van de foto (k-means). */
function borderColors(rgba: Uint8ClampedArray, w: number, h: number, k = 3): number[][] {
  const samples: number[][] = [];
  const step = Math.max(1, Math.floor((w + h) / 400));
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
  };
  for (let x = 0; x < w; x += step) {
    add(x, 0);
    add(x, 1);
    add(x, h - 1);
    add(x, h - 2);
  }
  for (let y = 0; y < h; y += step) {
    add(0, y);
    add(1, y);
    add(w - 1, y);
    add(w - 2, y);
  }
  // Begincentra verspreid over de rand
  let centers = Array.from({ length: k }, (_, n) => [...samples[Math.floor(((n + 0.5) / k) * samples.length)]]);
  for (let it = 0; it < 8; it++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (const s of samples) {
      let best = 0;
      let bd = Infinity;
      centers.forEach((c, n) => {
        const d = (s[0] - c[0]) ** 2 + (s[1] - c[1]) ** 2 + (s[2] - c[2]) ** 2;
        if (d < bd) {
          bd = d;
          best = n;
        }
      });
      sum[best][0] += s[0];
      sum[best][1] += s[1];
      sum[best][2] += s[2];
      sum[best][3]++;
    }
    // Lege groepjes vallen weg; kleine groepjes (een stukje meubel op de rand) ook
    centers = sum.filter((s) => s[3] > samples.length * 0.08).map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]]);
    if (!centers.length) centers = [[...samples[0]]];
  }
  return centers;
}

/** Kleuren van de onderrand van de foto (meestal de vloer). */
function bottomColors(rgba: Uint8ClampedArray, w: number, h: number): number[][] {
  const out: number[][] = [];
  const step = Math.max(1, Math.floor(w / 12));
  for (let x = Math.floor(step / 2); x < w; x += step) {
    let r = 0;
    let g = 0;
    let b = 0;
    for (let y = h - 3; y < h; y++) {
      const i = (y * w + x) * 4;
      r += rgba[i];
      g += rgba[i + 1];
      b += rgba[i + 2];
    }
    out.push([r / 3, g / 3, b / 3]);
  }
  return out;
}

function erode(m: Uint8Array, w: number, h: number, r: number, value: 0 | 1): Uint8Array {
  // value 1: krimpen van de 1-en; value 0: krimpen van de 0-en (= groeien van de 1-en)
  const out = new Uint8Array(m);
  const keep = value;
  // Eerst horizontaal, dan verticaal (vierkant venster)
  const tmp = new Uint8Array(m.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let all = true;
      for (let k = -r; k <= r && all; k++) {
        const xx = Math.min(w - 1, Math.max(0, x + k));
        if (m[y * w + xx] !== keep) all = false;
      }
      tmp[y * w + x] = all ? keep : 1 - keep;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let all = true;
      for (let k = -r; k <= r && all; k++) {
        const yy = Math.min(h - 1, Math.max(0, y + k));
        if (tmp[yy * w + x] !== keep) all = false;
      }
      out[y * w + x] = all ? keep : 1 - keep;
    }
  return out;
}

/** Aaneengesloten stukken (4 buren); geeft per pixel een nummer en de grootte per nummer. */
function components(m: Uint8Array, w: number, h: number, value: number) {
  const label = new Int32Array(m.length).fill(-1);
  const sizes: number[] = [];
  const touchesEdge: boolean[] = [];
  const stack: number[] = [];
  for (let s = 0; s < m.length; s++) {
    if (m[s] !== value || label[s] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    let edge = false;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const x = p % w;
      const y = (p - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb)
        if (q >= 0 && m[q] === value && label[q] < 0) {
          label[q] = id;
          stack.push(q);
        }
    }
    sizes.push(n);
    touchesEdge.push(edge);
  }
  return { label, sizes, touchesEdge };
}

/**
 * Knipt het meubel uit: pixels die op de achtergrond (de rand van de foto)
 * lijken worden achtergrond. `sensitivity` 0–1: hoger = meer weghalen.
 * Daarna opruimen: kleine spikkels weg, kleine gaatjes dicht, alleen het
 * grootste stuk blijft over. Grote gaten (tussen stoelpoten) blijven open.
 */
export function cutout(rgba: Uint8ClampedArray, w: number, h: number, sensitivity = 0.5, removeShadow = true): Mask {
  const centers = borderColors(rgba, w, h);
  const floor = removeShadow ? bottomColors(rgba, w, h) : [];
  const limit = (12 + sensitivity * 90) ** 2;
  const shadowFrom = Math.floor(h * 0.6);
  let m: Uint8Array = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    let best = Infinity;
    for (const c of centers) best = Math.min(best, (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2);
    let bg = best <= limit;
    // Schaduw op de vloer: dezelfde kleur als de vloer, alleen donkerder (onderste deel van de foto)
    if (!bg && i >= shadowFrom * w)
      for (const c of floor) {
        const a = (r * c[0] + g * c[1] + b * c[2]) / (c[0] * c[0] + c[1] * c[1] + c[2] * c[2] || 1);
        if (a < 0.4 || a > 1) continue;
        const res = (r - a * c[0]) ** 2 + (g - a * c[1]) ** 2 + (b - a * c[2]) ** 2;
        if (res <= limit * 0.3 * a * a) {
          bg = true;
          break;
        }
      }
    m[i] = bg ? 0 : 1;
  }
  const r = Math.max(1, Math.round(Math.max(w, h) / 300));
  // Sluiten (gaatjes en ruis in het meubel dicht), dan openen (spikkels in de achtergrond weg)
  m = erode(erode(m, w, h, r, 0), w, h, r, 1);
  m = erode(erode(m, w, h, r, 1), w, h, r, 0);
  // Alleen het grootste stuk meubel
  const obj = components(m, w, h, 1);
  if (obj.sizes.length) {
    const big = obj.sizes.indexOf(Math.max(...obj.sizes));
    for (let i = 0; i < m.length; i++) m[i] = obj.label[i] === big ? 1 : 0;
  }
  // Kleine ingesloten gaatjes dicht (grote, zoals tussen poten, blijven open)
  const holes = components(m, w, h, 0);
  const small = (w * h) * 0.002;
  for (let i = 0; i < m.length; i++) {
    const l = holes.label[i];
    if (l >= 0 && !holes.touchesEdge[l] && holes.sizes[l] < small) m[i] = 1;
  }
  return { data: m, w, h };
}

/** Het kleinste rechthoekje om het meubel, of null als er niets is uitgeknipt. */
export function maskBox(m: Mask): Box | null {
  let x0 = m.w;
  let y0 = m.h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++)
      if (m.data[y * m.w + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

// ------------------------------------------------------------------ 3D-vorm

/**
 * Zet het uitgeknipte deel om naar een rooster van `nx` × `ny` cellen.
 * Rij 0 is de onderkant (y omhoog). Een cel hoort bij het meubel als het
 * grootste deel van de pixels erin dat doet.
 */
export function maskToGrid(m: Mask, box: Box, nx: number, ny: number): Uint8Array {
  const out = new Uint8Array(nx * ny);
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      let on = 0;
      let all = 0;
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const px = Math.min(m.w - 1, Math.floor(box.x0 + ((i + (sx + 0.5) / 3) / nx) * bw));
          const py = Math.min(m.h - 1, Math.floor(box.y1 - ((j + (sy + 0.5) / 3) / ny) * bh));
          on += m.data[py * m.w + px];
          all++;
        }
      out[j * nx + i] = on * 2 >= all ? 1 : 0;
    }
  return out;
}

export interface Voxels {
  data: Uint8Array;
  nx: number;
  ny: number;
  nz: number;
}

/**
 * Voor- en zijaanzicht combineren. `front`: nx × ny (x van links naar rechts
 * zoals op de voorfoto). `side`: nz × ny zoals op de zijfoto; `frontOnLeft`
 * zegt of de voorkant van het meubel links op de zijfoto staat. Zonder zijfoto
 * is het meubel overal even diep.
 * Index: (k * ny + j) * nx + i, met k = 0 achter en k = nz - 1 voor.
 */
export function visualHull(front: Uint8Array, nx: number, ny: number, side: Uint8Array | null, nz: number, frontOnLeft = true): Voxels {
  const data = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) {
    const c = frontOnLeft ? nz - 1 - k : k; // kolom op de zijfoto
    for (let j = 0; j < ny; j++) {
      if (side && !side[j * nz + c]) continue;
      for (let i = 0; i < nx; i++) if (front[j * nx + i]) data[(k * ny + j) * nx + i] = 1;
    }
  }
  return { data, nx, ny, nz };
}

export interface MeshData {
  positions: number[];
  normals: number[];
  uvs: number[];
  /** Driehoeken die de voorfoto gebruiken (voor, achter, boven, onder). */
  frontIndex: number[];
  /** Driehoeken die de zijfoto gebruiken (links en rechts). */
  sideIndex: number[];
}

/**
 * Maakt van het rooster een gesloten oppervlak: alleen de buitenkant van de
 * cellen, met aangrenzende vlakjes samengevoegd tot grotere rechthoeken
 * ("greedy meshing"). Maten in meter: breedte W (x), hoogte H (y), diepte D
 * (z); het midden van de onderkant ligt op (0, 0, 0). De voorkant kijkt naar +z.
 */
export function voxelMesh(v: Voxels, W: number, H: number, D: number, opts: { sidePhoto: boolean; frontOnLeft: boolean }): MeshData {
  const { nx, ny, nz } = v;
  const dims = [nx, ny, nz];
  const size = [W, H, D];
  const at = (i: number, j: number, k: number) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : v.data[(k * ny + j) * nx + i]);
  const out: MeshData = { positions: [], normals: [], uvs: [], frontIndex: [], sideIndex: [] };
  const world = (p: number[]) => [(p[0] / nx) * W - W / 2, (p[1] / ny) * H, (p[2] / nz) * D - D / 2];
  const uvOf = (axis: number, w: number[]) => {
    const [x, y, z] = w;
    const vv = y / H;
    if (axis === 0 && opts.sidePhoto) return [opts.frontOnLeft ? (D / 2 - z) / D : (z + D / 2) / D, vv];
    return [(x + W / 2) / W, vv];
  };

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const w = (d + 2) % 3;
    const x = [0, 0, 0];
    const q = [0, 0, 0];
    q[d] = 1;
    const mask = new Int8Array(dims[u] * dims[w]);
    for (x[d] = -1; x[d] < dims[d]; ) {
      // Masker van vlakjes tussen laag x[d] en x[d] + 1
      let n = 0;
      for (x[w] = 0; x[w] < dims[w]; x[w]++)
        for (x[u] = 0; x[u] < dims[u]; x[u]++) {
          const a = at(x[0], x[1], x[2]);
          const b = at(x[0] + q[0], x[1] + q[1], x[2] + q[2]);
          mask[n++] = a === b ? 0 : a ? 1 : -1; // 1: vlak kijkt naar +d, -1: naar -d
        }
      x[d]++;
      n = 0;
      for (let j = 0; j < dims[w]; j++)
        for (let i = 0; i < dims[u]; ) {
          const c = mask[n];
          if (!c) {
            i++;
            n++;
            continue;
          }
          let wd = 1;
          while (i + wd < dims[u] && mask[n + wd] === c) wd++;
          let hd = 1;
          outer: for (; j + hd < dims[w]; hd++)
            for (let k = 0; k < wd; k++) if (mask[n + k + hd * dims[u]] !== c) break outer;
          // Rechthoek: hoek x, randen du (lengte wd) en dv (lengte hd)
          const base = [0, 0, 0];
          base[d] = x[d];
          base[u] = i;
          base[w] = j;
          const du = [0, 0, 0];
          du[u] = wd;
          const dv = [0, 0, 0];
          dv[w] = hd;
          const corners = [base, [base[0] + du[0], base[1] + du[1], base[2] + du[2]], [base[0] + du[0] + dv[0], base[1] + du[1] + dv[1], base[2] + du[2] + dv[2]], [base[0] + dv[0], base[1] + dv[1], base[2] + dv[2]]];
          const start = out.positions.length / 3;
          const normal = [0, 0, 0];
          normal[d] = c;
          for (const p of corners) {
            const wp = world(p);
            out.positions.push(...wp);
            out.normals.push(...normal);
            out.uvs.push(...uvOf(d, wp));
          }
          // Volgorde zo dat de voorkant naar buiten kijkt
          const tri = c > 0 ? [start, start + 1, start + 2, start, start + 2, start + 3] : [start, start + 2, start + 1, start, start + 3, start + 2];
          (d === 0 && opts.sidePhoto ? out.sideIndex : out.frontIndex).push(...tri);
          for (let l = 0; l < hd; l++) for (let k = 0; k < wd; k++) mask[n + k + l * dims[u]] = 0;
          i += wd;
          n += wd;
        }
    }
  }
  void size;
  return out;
}

/**
 * Maakt van het uitgeknipte stuk een vierkant plaatje (de textuur), met de
 * achtergrond opgevuld met de kleuren van de rand van het meubel, zodat er
 * geen achtergrondkleur langs de randen van het model komt.
 */
export function textureFromPhoto(rgba: Uint8ClampedArray, m: Mask, box: Box, size: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(size * size * 4);
  const known = new Uint8Array(size * size);
  const bw = box.x1 - box.x0;
  const bh = box.y1 - box.y0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const px = Math.min(m.w - 1, Math.floor(box.x0 + ((x + 0.5) / size) * bw));
      const py = Math.min(m.h - 1, Math.floor(box.y0 + ((y + 0.5) / size) * bh));
      const s = (py * m.w + px) * 4;
      const o = (y * size + x) * 4;
      out[o] = rgba[s];
      out[o + 1] = rgba[s + 1];
      out[o + 2] = rgba[s + 2];
      out[o + 3] = 255;
      known[y * size + x] = m.data[py * m.w + px];
    }
  // Opvullen: telkens de onbekende buren van bekende pixels de gemiddelde kleur geven
  let mean = [0, 0, 0];
  let cnt = 0;
  for (let i = 0; i < size * size; i++)
    if (known[i]) {
      mean[0] += out[i * 4];
      mean[1] += out[i * 4 + 1];
      mean[2] += out[i * 4 + 2];
      cnt++;
    }
  mean = cnt ? mean.map((v) => v / cnt) : [180, 170, 160];
  for (let pass = 0; pass < 12; pass++) {
    const next = new Uint8Array(known);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        if (known[i]) continue;
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const xx = x + dx;
          const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= size || yy >= size || !known[yy * size + xx]) continue;
          const j = (yy * size + xx) * 4;
          r += out[j];
          g += out[j + 1];
          b += out[j + 2];
          n++;
        }
        if (n) {
          out[i * 4] = r / n;
          out[i * 4 + 1] = g / n;
          out[i * 4 + 2] = b / n;
          next[i] = 1;
        }
      }
    known.set(next);
  }
  for (let i = 0; i < size * size; i++)
    if (!known[i]) {
      out[i * 4] = mean[0];
      out[i * 4 + 1] = mean[1];
      out[i * 4 + 2] = mean[2];
    }
  return out;
}

/** Rooster-afmetingen: de grootste maat krijgt `res` cellen, de rest naar verhouding. */
export function gridSize(W: number, H: number, D: number, res = 96) {
  const cell = Math.max(W, H, D) / res;
  return { nx: Math.max(2, Math.round(W / cell)), ny: Math.max(2, Math.round(H / cell)), nz: Math.max(2, Math.round(D / cell)) };
}
