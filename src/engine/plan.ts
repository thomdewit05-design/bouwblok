// Plattegronden: een eenvoudige 2D-tekening per verdieping (muren, deuren,
// ramen, ruimtenamen, eventueel een gescande tekening als onderlegger) die
// met één knop wordt omgezet naar 3D-muren, -vloeren, -deuren en -ramen.
import * as THREE from 'three';
import { t } from '../i18n';
import { FLOOR_COLOR, WALL_COLOR, polyFromPoints, stairInfo, toWorld, wallBetween } from './geometry';
import { newId, type Level, type Obj, type OpeningType } from './store';

export type Pt = [number, number]; // [x, z] in meter

export interface PlanWall {
  id: string;
  a: Pt;
  b: Pt;
  t: number; // dikte
}

export interface PlanOpening {
  id: string;
  wall: string;
  type: OpeningType;
  /** Afstand van het begin (a) van de muur tot het midden van de opening. */
  pos: number;
  w: number;
  h: number;
  sill: number; // borstwering (deur: 0)
  /** Deur: draait naar de andere kant open / scharnier aan de andere kant. */
  flip?: boolean;
  hinge?: boolean;
}

/** Naam van een ruimte: het punt ligt ergens in de ruimte. */
export interface PlanLabel {
  id: string;
  x: number;
  z: number;
  name: string;
}

/** Een plaatje (scan of foto van een bestaande plattegrond) om over te trekken. */
export interface Underlay {
  data: string; // dataURL (verkleind)
  x: number; // linkerbovenhoek in meter
  z: number;
  mpp: number; // meter per pixel
  pw: number; // breedte in pixels
  ph: number;
  opacity: number;
  /** Is de schaal ingesteld (twee punten met een bekende afstand)? */
  scaled?: boolean;
}

export interface FloorPlan {
  walls: PlanWall[];
  openings: PlanOpening[];
  labels: PlanLabel[];
  underlay?: Underlay;
}

export const emptyPlan = (): FloorPlan => ({ walls: [], openings: [], labels: [] });

// Gewone functies (geen const): store.ts roept normalizePlans al aan tijdens het laden van de modules.
function num(v: unknown, f = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : f;
}
function pt(v: unknown): Pt | null {
  return Array.isArray(v) && Number.isFinite(v[0]) && Number.isFinite(v[1]) ? [v[0], v[1]] : null;
}
function sid(v: unknown) {
  return typeof v === 'string' ? v : newId();
}

export function normalizePlans(raw: unknown): Record<string, FloorPlan> {
  const out: Record<string, FloorPlan> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [level, p] of Object.entries(raw as Record<string, Record<string, unknown>>)) {
    if (!p || typeof p !== 'object') continue;
    const walls = (Array.isArray(p.walls) ? p.walls : []).flatMap((w: Record<string, unknown>) => {
      const a = pt(w?.a);
      const b = pt(w?.b);
      return a && b ? [{ id: sid(w.id), a, b, t: Math.max(0.02, num(w.t, 0.2)) }] : [];
    });
    const ids = new Set(walls.map((w) => w.id));
    const openings = (Array.isArray(p.openings) ? p.openings : []).flatMap((o: Record<string, unknown>) =>
      o && ids.has(o.wall as string) && num(o.w) > 0 && num(o.h) > 0
        ? [
            {
              id: sid(o.id),
              wall: o.wall as string,
              type: (o.type === 'window' ? 'window' : 'door') as OpeningType,
              pos: num(o.pos),
              w: num(o.w),
              h: num(o.h),
              sill: Math.max(0, num(o.sill)),
              ...(o.flip ? { flip: true } : {}),
              ...(o.hinge ? { hinge: true } : {}),
            },
          ]
        : [],
    );
    const labels = (Array.isArray(p.labels) ? p.labels : []).flatMap((l: Record<string, unknown>) =>
      l && typeof l.name === 'string' ? [{ id: sid(l.id), x: num(l.x), z: num(l.z), name: l.name }] : [],
    );
    const u = p.underlay as Record<string, unknown> | undefined;
    const underlay =
      u && typeof u.data === 'string' && num(u.mpp) > 0
        ? { data: u.data, x: num(u.x), z: num(u.z), mpp: num(u.mpp), pw: num(u.pw, 1), ph: num(u.ph, 1), opacity: num(u.opacity, 0.5), ...(u.scaled ? { scaled: true } : {}) }
        : undefined;
    out[level] = { walls, openings, labels, ...(underlay ? { underlay } : {}) };
  }
  return out;
}

// ------------------------------------------------------------------ meetkunde

export const wallLen = (w: PlanWall) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);

/** Eenheidsvector langs de muur en de normaal (links van a→b). */
export function wallAxes(w: PlanWall) {
  const len = wallLen(w) || 1;
  const ux = (w.b[0] - w.a[0]) / len;
  const uz = (w.b[1] - w.a[1]) / len;
  return { ux, uz, nx: uz, nz: -ux, len };
}

/** Punt op de muur op afstand s van a. */
export function along(w: PlanWall, s: number): Pt {
  const { ux, uz } = wallAxes(w);
  return [w.a[0] + ux * s, w.a[1] + uz * s];
}

/** Dichtstbijzijnde punt op een lijnstuk: afstand langs de muur (s) en tot de muur (dist). */
export function project(w: PlanWall, p: Pt) {
  const { ux, uz, len } = wallAxes(w);
  const s = Math.max(0, Math.min(len, (p[0] - w.a[0]) * ux + (p[1] - w.a[1]) * uz));
  const q = along(w, s);
  return { s, q, dist: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

export const same = (p: Pt, q: Pt, eps = 0.01) => Math.abs(p[0] - q[0]) < eps && Math.abs(p[1] - q[1]) < eps;

/** Waarom past een opening niet in zijn muur (of null als het goed is). */
export function openingProblem(plan: FloorPlan, o: PlanOpening): string | null {
  const w = plan.walls.find((x) => x.id === o.wall);
  if (!w) return t('De muur bestaat niet meer.');
  const len = wallLen(w);
  if (o.w > len - 0.05) return t('De opening is breder dan de muur.');
  if (o.pos - o.w / 2 < -0.001 || o.pos + o.w / 2 > len + 0.001) return t('De opening steekt buiten de muur uit.');
  for (const p of plan.openings) {
    if (p.id === o.id || p.wall !== o.wall) continue;
    if (Math.abs(p.pos - o.pos) < (p.w + o.w) / 2 + 0.05) return t('De opening overlapt een andere opening.');
  }
  return null;
}

// ------------------------------------------------------------------ ruimtes

export interface Room {
  /** Oppervlakte binnen de muren (m²). */
  area: number;
  /** Punt in de ruimte voor de naam/oppervlakte. */
  at: Pt;
  label?: PlanLabel;
  name: string;
  /** Omtrek van de vloer (tot halverwege de muren), voor 3D. */
  outline: Pt[];
}

/**
 * Zoekt alle dichte ruimtes: het plan wordt in kleine vakjes verdeeld; alles
 * wat niet onder een muur ligt en niet met de buitenkant verbonden is, is een ruimte.
 */
export function findRooms(plan: FloorPlan): Room[] {
  if (plan.walls.length < 3) return [];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const w of plan.walls)
    for (const p of [w.a, w.b]) {
      x0 = Math.min(x0, p[0]);
      z0 = Math.min(z0, p[1]);
      x1 = Math.max(x1, p[0]);
      z1 = Math.max(z1, p[1]);
    }
  x0 -= 1;
  z0 -= 1;
  x1 += 1;
  z1 += 1;
  const cell = Math.max(0.05, Math.sqrt(((x1 - x0) * (z1 - z0)) / 2e6));
  const nx = Math.ceil((x1 - x0) / cell);
  const nz = Math.ceil((z1 - z0) / cell);
  const N = nx * nz;
  const grid = new Int32Array(N); // -1 = muur, 0 = onbekend, >0 = gebied
  const idx = (i: number, j: number) => j * nx + i;

  // Muren tekenen (heel dunne muren iets dikker, zodat er geen kiertjes ontstaan)
  for (const w of plan.walls) {
    const r = Math.max(w.t / 2, cell * 0.75);
    const i0 = Math.max(0, Math.floor((Math.min(w.a[0], w.b[0]) - r - x0) / cell));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(w.a[0], w.b[0]) + r - x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(w.a[1], w.b[1]) - r - z0) / cell));
    const j1 = Math.min(nz - 1, Math.ceil((Math.max(w.a[1], w.b[1]) + r - z0) / cell));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const p: Pt = [x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell];
        if (project(w, p).dist <= r) grid[idx(i, j)] = -1;
      }
  }

  // Gebieden vullen
  const queue = new Int32Array(N);
  const regions: { id: number; cells: number; sx: number; sz: number; border: boolean }[] = [];
  let next = 1;
  for (let start = 0; start < N; start++) {
    if (grid[start] !== 0) continue;
    const id = next++;
    let head = 0, tail = 0, cells = 0, sx = 0, sz = 0, border = false;
    queue[tail++] = start;
    grid[start] = id;
    while (head < tail) {
      const c = queue[head++];
      const i = c % nx;
      const j = (c - i) / nx;
      cells++;
      sx += i;
      sz += j;
      if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) border = true;
      const nb = [i > 0 ? c - 1 : -1, i < nx - 1 ? c + 1 : -1, j > 0 ? c - nx : -1, j < nz - 1 ? c + nx : -1];
      for (const n of nb)
        if (n >= 0 && grid[n] === 0) {
          grid[n] = id;
          queue[tail++] = n;
        }
    }
    regions.push({ id, cells, sx, sz, border });
  }

  const rooms: Room[] = [];
  let unnamed = 0;
  const dil = Math.max(1, Math.round(maxT(plan) / 2 / cell));
  for (const r of regions) {
    if (r.border) continue;
    const area = r.cells * cell * cell;
    if (area < 0.25) continue;
    const label = plan.labels.find((l) => {
      const i = Math.floor((l.x - x0) / cell);
      const j = Math.floor((l.z - z0) / cell);
      return i >= 0 && j >= 0 && i < nx && j < nz && grid[idx(i, j)] === r.id;
    });
    // Punt in de ruimte dat het dichtst bij het zwaartepunt ligt
    const ci = r.sx / r.cells;
    const cj = r.sz / r.cells;
    let best = -1, bestD = Infinity;
    for (let c = 0; c < N; c++) {
      if (grid[c] !== r.id) continue;
      const i = c % nx;
      const d = (i - ci) ** 2 + ((c - i) / nx - cj) ** 2;
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    const bi = best % nx;
    const at: Pt = label ? [label.x, label.z] : [x0 + (bi + 0.5) * cell, z0 + ((best - bi) / nx + 0.5) * cell];
    rooms.push({
      area,
      at,
      label,
      name: label?.name ?? t('Ruimte {n}', { n: ++unnamed }),
      outline: outline(grid, nx, nz, r.id, dil, cell, x0, z0),
    });
  }
  return rooms;
}

const maxT = (plan: FloorPlan) => plan.walls.reduce((m, w) => Math.max(m, w.t), 0.1);

/** Omtrek van een gebied (opgerekt tot halverwege de muren), vereenvoudigd tot rechte lijnen. */
function outline(grid: Int32Array, nx: number, nz: number, id: number, dil: number, cell: number, x0: number, z0: number): Pt[] {
  // Oprekken: vakjes binnen 'dil' afstand van het gebied horen erbij
  const W = nx + 1;
  const mask = new Uint8Array(nx * nz);
  for (let c = 0; c < grid.length; c++) if (grid[c] === id) mask[c] = 1;
  const grown = new Uint8Array(nx * nz);
  const tmp = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      let v = 0;
      for (let k = Math.max(0, i - dil); k <= Math.min(nx - 1, i + dil) && !v; k++) v = mask[j * nx + k];
      tmp[j * nx + i] = v;
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      let v = 0;
      for (let k = Math.max(0, j - dil); k <= Math.min(nz - 1, j + dil) && !v; k++) v = tmp[k * nx + i];
      grown[j * nx + i] = v;
    }
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < nz && grown[j * nx + i] === 1;

  // Randen met de binnenkant rechts (in schermcoördinaten): van hoekpunt naar hoekpunt
  const nextOf = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const l = nextOf.get(a);
    if (l) l.push(b);
    else nextOf.set(a, [b]);
  };
  const v = (i: number, j: number) => j * W + i;
  let startV = -1;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      if (!inside(i, j)) continue;
      if (!inside(i, j - 1)) add(v(i, j), v(i + 1, j));
      if (!inside(i + 1, j)) add(v(i + 1, j), v(i + 1, j + 1));
      if (!inside(i, j + 1)) add(v(i + 1, j + 1), v(i, j + 1));
      if (!inside(i - 1, j)) add(v(i, j + 1), v(i, j));
      if (startV < 0) startV = v(i, j); // bovenste-linkse hoek: zeker op de buitenrand
    }
  if (startV < 0) return [];
  const loop: number[] = [];
  let cur = startV;
  let guard = 0;
  do {
    loop.push(cur);
    const outs = nextOf.get(cur);
    if (!outs?.length) break;
    cur = outs.shift()!;
  } while (cur !== startV && ++guard < 1e6);

  const pts: Pt[] = loop.map((k) => [x0 + (k % W) * cell, z0 + Math.floor(k / W) * cell]);
  return simplify(pts, cell * 1.6);
}

/** Douglas-Peucker voor een gesloten lijn. */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 4) return pts;
  // Begin bij het punt dat het verst van het eerste punt ligt, zodat beide helften goed gaan
  let far = 0, fd = -1;
  pts.forEach((p, i) => {
    const d = (p[0] - pts[0][0]) ** 2 + (p[1] - pts[0][1]) ** 2;
    if (d > fd) {
      fd = d;
      far = i;
    }
  });
  const dp = (a: Pt[]): Pt[] => {
    if (a.length < 3) return a;
    const [s, e] = [a[0], a[a.length - 1]];
    const L = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1e-9;
    let mi = 0, md = -1;
    for (let i = 1; i < a.length - 1; i++) {
      const d = Math.abs((e[0] - s[0]) * (s[1] - a[i][1]) - (s[0] - a[i][0]) * (e[1] - s[1])) / L;
      if (d > md) {
        md = d;
        mi = i;
      }
    }
    if (md <= tol) return [s, e];
    const l = dp(a.slice(0, mi + 1));
    return [...l.slice(0, -1), ...dp(a.slice(mi))];
  };
  const first = dp(pts.slice(0, far + 1));
  const second = dp([...pts.slice(far), pts[0]]);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

// ------------------------------------------------------------------ naar 3D

/** Maakt 3D-objecten van een plattegrond. Ze krijgen fromPlan = level.id. */
export function planToObjects(plan: FloorPlan, level: Level, names: { wall: (i: number) => string }): Obj[] {
  const out: Obj[] = [];
  const y = level.y;
  plan.walls.forEach((w, i) => {
    const len = wallLen(w);
    if (len < 0.02) return;
    const { ux, uz } = wallAxes(w);
    // Aan een hoek (ander muureinde op hetzelfde punt) de muur een halve dikte doortrekken
    const joined = (p: Pt) => plan.walls.some((o) => o.id !== w.id && (same(o.a, p) || same(o.b, p)));
    const ea = joined(w.a) ? w.t / 2 : 0;
    const eb = joined(w.b) ? w.t / 2 : 0;
    const a = { x: w.a[0] - ux * ea, z: w.a[1] - uz * ea };
    const b = { x: w.b[0] + ux * eb, z: w.b[1] + uz * eb };
    const total = len + ea + eb;
    const openings = plan.openings
      .filter((o) => o.wall === w.id)
      .map((o) => ({
        id: o.id,
        type: o.type,
        x: Math.max(0.02, Math.min(total - o.w - 0.02, ea + o.pos - o.w / 2)),
        y: o.type === 'door' ? 0 : o.sill,
        w: o.w,
        h: Math.min(o.h, level.h - (o.type === 'door' ? 0 : o.sill) - 0.05),
      }))
      .filter((o) => o.h > 0.05 && o.w < total - 0.04);
    out.push({
      id: newId(),
      name: names.wall(i),
      shape: 'box',
      kind: 'wall',
      ...wallBetween(a, b, w.t),
      y,
      h: level.h,
      color: WALL_COLOR,
      openings,
      level: level.id,
      fromPlan: level.id,
    });
  });

  const slab = y > 0.001 ? 0.2 : 0.05;
  for (const r of findRooms(plan)) {
    if (r.outline.length < 3) continue;
    const poly = polyFromPoints(r.outline.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    if (poly.w < 0.1 || poly.d < 0.1) continue;
    out.push({
      id: newId(),
      name: t('{name} – vloer', { name: r.name }),
      shape: 'poly',
      kind: 'floor',
      ...poly,
      y: y > 0.001 ? y - slab : y,
      h: slab,
      rot: 0,
      color: FLOOR_COLOR,
      level: level.id,
      fromPlan: level.id,
    });
  }
  return out;
}

/** Plattegrond maken van de muren die al in 3D getekend zijn (zonder deuren/ramen-overname is het half werk). */
export function planFromObjects(objs: Obj[], levelId: string): FloorPlan {
  const plan = emptyPlan();
  for (const o of objs) {
    if (o.kind !== 'wall' || (o.level ?? 'L0') !== levelId) continue;
    const c = Math.cos(o.rot);
    const s = Math.sin(o.rot);
    const cx = o.x + o.w / 2;
    const cz = o.z + o.d / 2;
    // Lokale x-as in de wereld: (cos, -sin)
    const ux = c, uz = -s;
    const a: Pt = [cx - (ux * o.w) / 2, cz - (uz * o.w) / 2];
    const b: Pt = [cx + (ux * o.w) / 2, cz + (uz * o.w) / 2];
    const id = newId();
    plan.walls.push({ id, a, b, t: o.d });
    for (const op of o.openings ?? [])
      plan.openings.push({
        id: newId(),
        wall: id,
        type: op.type,
        pos: op.x + op.w / 2,
        w: op.w,
        h: op.h,
        sill: op.type === 'door' ? 0 : op.y,
      });
  }
  // Doorgetrokken hoeken terugzetten naar het snijpunt van de middellijnen
  for (const w of plan.walls)
    for (const o of plan.walls) {
      if (o === w) continue;
      const A = wallAxes(w);
      const B = wallAxes(o);
      const cross = A.ux * B.uz - A.uz * B.ux;
      if (Math.abs(cross) < 0.2) continue; // (bijna) evenwijdig
      // w.a + A·t = o.a + B·u
      const dx = o.a[0] - w.a[0];
      const dz = o.a[1] - w.a[1];
      const t = (dx * B.uz - dz * B.ux) / cross;
      const X: Pt = [w.a[0] + A.ux * t, w.a[1] + A.uz * t];
      const lim = Math.max(w.t, o.t) * 0.8;
      for (const end of ['a', 'b'] as const) {
        const p = w[end];
        if (Math.hypot(p[0] - X[0], p[1] - X[1]) > lim) continue;
        // De ander moet daar ook eindigen (een hoek), niet er middenin (een T)
        if (Math.min(Math.hypot(o.a[0] - X[0], o.a[1] - X[1]), Math.hypot(o.b[0] - X[0], o.b[1] - X[1])) > lim) continue;
        if (end === 'a') {
          const ds = (X[0] - p[0]) * A.ux + (X[1] - p[1]) * A.uz;
          for (const op of plan.openings) if (op.wall === w.id) op.pos -= ds;
        }
        w[end] = X;
      }
    }
  return plan;
}

// ------------------------------------------------------------------ uit het 3D-model

/** Iets uit het 3D-model dat in de plattegrond getekend wordt (meubel, trap, losse vorm). */
export interface PlanItem {
  kind: 'stair' | 'furniture' | 'shape';
  name: string;
  outline: Pt[];
  /** Trap: lijnen van de treden en een pijl naar boven. */
  treads?: [Pt, Pt][];
  arrow?: Pt[];
}

/** Meubels, trappen en losse vormen van een verdieping, als omtrekken voor de plattegrond. */
export function modelItems(objs: Obj[], levelId: string): PlanItem[] {
  const out: PlanItem[] = [];
  for (const o of objs) {
    if ((o.level ?? 'L0') !== levelId) continue;
    if (o.kind === 'wall' || o.kind === 'floor' || o.kind === 'roof') continue;
    if (!o.kind && o.h <= 0) continue; // platte vlakken: niet
    const at = (lx: number, lz: number): Pt => toWorld(o, lx, lz);
    let outline: Pt[];
    if (o.shape === 'poly' && o.pts) outline = o.pts.map(([px, pz]) => at(px * o.w, pz * o.d));
    else if (o.shape === 'cylinder' && o.kind !== 'stair')
      outline = Array.from({ length: 32 }, (_, i) => at((Math.cos((i / 32) * Math.PI * 2) * o.w) / 2, (Math.sin((i / 32) * Math.PI * 2) * o.d) / 2));
    else outline = [at(-o.w / 2, -o.d / 2), at(o.w / 2, -o.d / 2), at(o.w / 2, o.d / 2), at(-o.w / 2, o.d / 2)];
    const item: PlanItem = { kind: o.kind === 'stair' ? 'stair' : o.kind === 'furniture' || o.kind === 'model' ? 'furniture' : 'shape', name: o.name, outline };
    if (o.kind === 'stair') {
      const { n, going } = stairInfo(o);
      item.treads = [];
      for (let i = 1; i < n; i++) item.treads.push([at(-o.w / 2 + i * going, -o.d / 2), at(-o.w / 2 + i * going, o.d / 2)]);
      // Pijl in de looprichting (naar boven), door het midden
      const a = Math.min(0.25, o.d / 4);
      item.arrow = [at(-o.w / 2 + going / 2, 0), at(o.w / 2 - going / 2, 0)];
      item.treads.push([at(o.w / 2 - going / 2 - a, -a), at(o.w / 2 - going / 2, 0)], [at(o.w / 2 - going / 2 - a, a), at(o.w / 2 - going / 2, 0)]);
    }
    out.push(item);
  }
  return out;
}
