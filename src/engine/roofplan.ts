// Daken op huizen die geen gewone rechthoek zijn (L, T, U): de plattegrond van de
// muren wordt opgedeeld in rechthoeken die elk een eigen dak krijgen. Die daken
// overlappen elkaar; waar ze elkaar snijden, tekenen we een kiellijn.
import { toLocal, toWorld } from './geometry';
import type { Obj } from './store';

export interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const EPS = 1e-3;

/** Merge waarden die (bijna) gelijk zijn. */
function uniq(vals: number[], tol = 0.05): number[] {
  const s = [...vals].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of s) if (!out.length || v - out[out.length - 1] > tol) out.push(v);
  return out;
}

/**
 * De binnenkant van een stel muren, als rechthoeken (op de hartlijnen van de muren).
 * Geeft null als het niet lukt: schuine muren, of de muren sluiten geen ruimte in.
 * Overlappende rechthoeken zijn de bedoeling: elke vleugel loopt helemaal door.
 */
export function footprintRects(walls: Obj[], maxRects = 4): Rect[] | null {
  const vert: { x: number; z0: number; z1: number }[] = [];
  const hor: { z: number; x0: number; x1: number }[] = [];
  for (const w of walls) {
    const [ax, az] = toWorld(w, -w.w / 2, 0);
    const [bx, bz] = toWorld(w, w.w / 2, 0);
    // Een muur sluit ook een halve dikte voorbij zijn hartlijn af (zo sluiten hoeken altijd)
    const e = w.d / 2;
    if (Math.abs(ax - bx) < EPS) vert.push({ x: (ax + bx) / 2, z0: Math.min(az, bz) - e, z1: Math.max(az, bz) + e });
    else if (Math.abs(az - bz) < EPS) hor.push({ z: (az + bz) / 2, x0: Math.min(ax, bx) - e, x1: Math.max(ax, bx) + e });
    else return null; // schuine muur
  }
  if (!vert.length || !hor.length) return null;
  // Rasterlijnen: de muren zelf, en ook hun uiteinden (zodat je om een open eind heen kunt)
  const xsIn = uniq([...vert.map((v) => v.x), ...hor.flatMap((h) => [h.x0, h.x1])], 0.01);
  const zsIn = uniq([...hor.map((h) => h.z), ...vert.flatMap((v) => [v.z0, v.z1])], 0.01);
  // Een rand buitenom, zodat het "buiten" één aaneengesloten gebied is
  const xs = [xsIn[0] - 1, ...xsIn, xsIn[xsIn.length - 1] + 1];
  const zs = [zsIn[0] - 1, ...zsIn, zsIn[zsIn.length - 1] + 1];
  const nx = xs.length - 1;
  const nz = zs.length - 1;
  const snap = (v: number, arr: number[]) => arr.reduce((b, a) => (Math.abs(a - v) < Math.abs(b - v) ? a : b), arr[0]);
  for (const v of vert) v.x = snap(v.x, xs);
  for (const h of hor) h.z = snap(h.z, zs);
  // Muur tussen cel (i,j) en (i+1,j)? En tussen (i,j) en (i,j+1)?
  const blockX = (i: number, j: number) => {
    const x = xs[i + 1];
    const m = (zs[j] + zs[j + 1]) / 2;
    return vert.some((v) => Math.abs(v.x - x) < EPS && v.z0 - EPS <= m && m <= v.z1 + EPS);
  };
  const blockZ = (i: number, j: number) => {
    const z = zs[j + 1];
    const m = (xs[i] + xs[i + 1]) / 2;
    return hor.some((h) => Math.abs(h.z - z) < EPS && h.x0 - EPS <= m && m <= h.x1 + EPS);
  };
  // Buiten = alles wat je vanaf de rand kunt bereiken zonder door een muur te gaan
  const outside = Array.from({ length: nx }, () => new Array<boolean>(nz).fill(false));
  const stack: [number, number][] = [[0, 0]];
  outside[0][0] = true;
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const go = (a: number, b: number, open: boolean) => {
      if (a < 0 || b < 0 || a >= nx || b >= nz || outside[a][b] || !open) return;
      outside[a][b] = true;
      stack.push([a, b]);
    };
    go(i + 1, j, i + 1 < nx && !blockX(i, j));
    go(i - 1, j, i > 0 && !blockX(i - 1, j));
    go(i, j + 1, j + 1 < nz && !blockZ(i, j));
    go(i, j - 1, j > 0 && !blockZ(i, j - 1));
  }
  const inside = (i: number, j: number) => !outside[i][j];
  const cells: [number, number][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (inside(i, j)) cells.push([i, j]);
  if (!cells.length) return null;

  // Alle rechthoeken die helemaal binnen liggen
  const cand: { i0: number; i1: number; j0: number; j1: number; area: number }[] = [];
  for (let i0 = 0; i0 < nx; i0++)
    for (let j0 = 0; j0 < nz; j0++) {
      if (!inside(i0, j0)) continue;
      for (let i1 = i0; i1 < nx && inside(i1, j0); i1++)
        for (let j1 = j0; j1 < nz; j1++) {
          let ok = true;
          for (let i = i0; i <= i1 && ok; i++) ok = inside(i, j1);
          if (!ok) break;
          cand.push({ i0, i1, j0, j1, area: (xs[i1 + 1] - xs[i0]) * (zs[j1 + 1] - zs[j0]) });
        }
    }
  // Steeds de rechthoek die het meeste nog niet bedekte oppervlak pakt
  const covered = new Set<string>();
  const cellArea = (i: number, j: number) => (xs[i + 1] - xs[i]) * (zs[j + 1] - zs[j]);
  const out: Rect[] = [];
  while (covered.size < cells.length && out.length < maxRects) {
    let best = null as (typeof cand)[number] | null;
    let bestGain = 0;
    for (const c of cand) {
      let gain = 0;
      for (let i = c.i0; i <= c.i1; i++) for (let j = c.j0; j <= c.j1; j++) if (!covered.has(`${i},${j}`)) gain += cellArea(i, j);
      if (gain > bestGain + 1e-9 || (best && Math.abs(gain - bestGain) < 1e-9 && c.area > best.area)) {
        best = c;
        bestGain = gain;
      }
    }
    if (!best || bestGain < 0.01) break;
    for (let i = best.i0; i <= best.i1; i++) for (let j = best.j0; j <= best.j1; j++) covered.add(`${i},${j}`);
    out.push({ x0: xs[best.i0], x1: xs[best.i1 + 1], z0: zs[best.j0], z1: zs[best.j1 + 1] });
  }
  return out;
}

// ------------------------------------------------------------------ kiellijnen

/** Hoogte van het dakvlak van een zadeldak op een punt (lineair per dakhelft). */
function gableHeight(o: Obj, x: number, z: number) {
  const [, lz] = toLocal(o, x, z);
  return o.y + o.h * (1 - Math.abs(lz) / (o.d / 2));
}

const axisAligned = (o: Obj) => Math.abs(Math.sin(2 * o.rot)) < 1e-6;

function aabb(o: Obj): Rect {
  const pts = [toWorld(o, -o.w / 2, -o.d / 2), toWorld(o, o.w / 2, o.d / 2)];
  return {
    x0: Math.min(pts[0][0], pts[1][0]),
    x1: Math.max(pts[0][0], pts[1][0]),
    z0: Math.min(pts[0][1], pts[1][1]),
    z1: Math.max(pts[0][1], pts[1][1]),
  };
}

/** Nok van een recht dak: x = c (langs z) of z = c (langs x). */
function ridge(o: Obj): { axis: 'x' | 'z'; c: number } {
  const [ax, az] = toWorld(o, -o.w / 2, 0);
  const [bx, bz] = toWorld(o, o.w / 2, 0);
  return Math.abs(ax - bx) < EPS ? { axis: 'x', c: ax } : { axis: 'z', c: (az + bz) / 2 };
}

/**
 * Lijnen (x,y,z, x,y,z, ...) waar twee zadeldaken elkaar snijden: de kielen (en
 * soms graten). Alleen voor daken die recht langs de assen liggen.
 */
export function roofValleys(objects: Obj[]): number[] {
  const roofs = objects.filter((o) => o.kind === 'roof' && o.roof === 'gable' && o.h > 0 && axisAligned(o));
  const out: number[] = [];
  for (let a = 0; a < roofs.length; a++)
    for (let b = a + 1; b < roofs.length; b++) {
      const A = roofs[a];
      const B = roofs[b];
      const ra = aabb(A);
      const rb = aabb(B);
      const ov = { x0: Math.max(ra.x0, rb.x0), x1: Math.min(ra.x1, rb.x1), z0: Math.max(ra.z0, rb.z0), z1: Math.min(ra.z1, rb.z1) };
      if (ov.x1 - ov.x0 < 0.05 || ov.z1 - ov.z0 < 0.05) continue;
      // Opdelen langs de nokken: daarbinnen zijn beide dakvlakken plat
      const xs = [ov.x0, ov.x1];
      const zs = [ov.z0, ov.z1];
      for (const r of [ridge(A), ridge(B)]) {
        if (r.axis === 'x' && r.c > ov.x0 + EPS && r.c < ov.x1 - EPS) xs.push(r.c);
        if (r.axis === 'z' && r.c > ov.z0 + EPS && r.c < ov.z1 - EPS) zs.push(r.c);
      }
      xs.sort((p, q) => p - q);
      zs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i++)
        for (let j = 0; j + 1 < zs.length; j++) {
          const seg = zeroSegment((x, z) => gableHeight(A, x, z) - gableHeight(B, x, z), xs[i], xs[i + 1], zs[j], zs[j + 1]);
          if (!seg) continue;
          for (const [x, z] of seg) out.push(x, gableHeight(A, x, z), z);
        }
    }
  return out;
}

/** Waar een (in dit vak lineaire) functie nul is: een lijnstuk, of niets. */
function zeroSegment(f: (x: number, z: number) => number, x0: number, x1: number, z0: number, z1: number): [number, number][] | null {
  const c: [number, number][] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  const v = c.map(([x, z]) => f(x, z));
  if (v.every((k) => Math.abs(k) < 1e-6)) return null; // vlakken vallen samen
  const pts: [number, number][] = [];
  for (let k = 0; k < 4; k++) {
    const p = c[k];
    const q = c[(k + 1) % 4];
    const fp = v[k];
    const fq = v[(k + 1) % 4];
    if (Math.abs(fp) < 1e-9) pts.push(p);
    else if (fp * fq < 0) {
      const t = fp / (fp - fq);
      pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  const uniqPts = pts.filter((p, i) => pts.findIndex((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) === i);
  if (uniqPts.length < 2) return null;
  const [p, q] = uniqPts;
  return Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.02 ? null : [p, q];
}
