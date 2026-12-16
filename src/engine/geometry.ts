// Rekenhulp voor objecten (middelpunt, draaiing, snappunten) en het bouwen
// van de 3D-vorm van een object.
import * as THREE from 'three';
import { t } from '../i18n';
import { buildFurniture } from './library';
import { applyWorldUV, findMaterial, materialNormalMap,
  materialSurfaceMap, materialTexture, reliefScale } from './materials';
import { modelInstance } from './models';
import { FACE_IDS, type FaceId, type Obj, type Opening, type RoofType } from './store';

/** Gat in een vloer, in lokale coördinaten van die vloer (ten opzichte van het midden). */
export type Hole = [number, number][];

export const ACCENT = 0x2563eb;
export const AXIS_X = 0xd64545; // rood: breedte
export const AXIS_Z = 0x2f9e57; // groen: diepte
export const AXIS_Y = 0x3b6fd8; // blauw: hoogte

export function center(o: Obj) {
  return { x: o.x + o.w / 2, z: o.z + o.d / 2 };
}

/** Draait een lokale vector (lx, lz) met de draaiing van het object mee. */
export function rotVec(rot: number, lx: number, lz: number): [number, number] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [c * lx + s * lz, -s * lx + c * lz];
}

/** Lokaal punt (ten opzichte van het middelpunt) naar wereldcoördinaten. */
export function toWorld(o: Obj, lx: number, lz: number): [number, number] {
  const m = center(o);
  const [dx, dz] = rotVec(o.rot, lx, lz);
  return [m.x + dx, m.z + dz];
}

/** Wereldpunt naar lokale coördinaten (ten opzichte van het middelpunt, zonder draaiing). */
export function toLocal(o: Obj, wx: number, wz: number): [number, number] {
  const m = center(o);
  const dx = wx - m.x;
  const dz = wz - m.z;
  const c = Math.cos(o.rot);
  const s = Math.sin(o.rot);
  return [c * dx - s * dz, s * dx + c * dz];
}

/** Hoek houden tussen -180° en 180°. */
export function normAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export function snapStep(v: number, step: number) {
  return Math.round(v / step) * step;
}

export interface KeyPoint {
  v: THREE.Vector3;
  label: string;
}

/** Punten waar de muis naartoe springt: hoeken, randmiddens, middelpunt. */
export function keyPoints(o: Obj): KeyPoint[] {
  const out: KeyPoint[] = [];
  const hw = o.w / 2;
  const hd = o.d / 2;
  if (o.kind === 'roof') return roofKeyPoints(o);
  const levels = o.h > 0 ? [o.y, o.y + o.h] : [o.y];
  for (const y of levels) {
    const add = (lx: number, lz: number, label: string) => {
      const [x, z] = toWorld(o, lx, lz);
      out.push({ v: new THREE.Vector3(x, y, z), label });
    };
    if (o.shape === 'poly' && o.pts) {
      const pts = o.pts;
      pts.forEach(([px, pz], i) => {
        add(px * o.w, pz * o.d, t('Hoekpunt'));
        const [qx, qz] = pts[(i + 1) % pts.length];
        add(((px + qx) / 2) * o.w, ((pz + qz) / 2) * o.d, t('Midden van rand'));
      });
    } else if (o.shape === 'box') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sx * hw, sz * hd, t('Hoekpunt'));
      add(hw, 0, t('Midden van rand'));
      add(-hw, 0, t('Midden van rand'));
      add(0, hd, t('Midden van rand'));
      add(0, -hd, t('Midden van rand'));
    } else {
      add(0, 0, t('Middelpunt'));
      add(hw, 0, t('Op de rand'));
      add(-hw, 0, t('Op de rand'));
      add(0, hd, t('Op de rand'));
      add(0, -hd, t('Op de rand'));
    }
  }
  return out;
}

function roofKeyPoints(o: Obj): KeyPoint[] {
  const out: KeyPoint[] = [];
  const hw = o.w / 2;
  const hd = o.d / 2;
  const add = (lx: number, lz: number, y: number, label: string) => {
    const [x, z] = toWorld(o, lx, lz);
    out.push({ v: new THREE.Vector3(x, y, z), label });
  };
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sx * hw, sz * hd, o.y, t('Hoek van dak'));
  const top = o.y + o.h;
  if (o.roof === 'gable') {
    add(-hw, 0, top, t('Nok'));
    add(hw, 0, top, t('Nok'));
    add(0, 0, top, t('Midden van nok'));
  } else if (o.roof === 'shed') {
    add(-hw, hd, top, t('Hoogste punt'));
    add(hw, hd, top, t('Hoogste punt'));
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(sx * hw, sz * hd, top, t('Hoekpunt'));
  }
  return out;
}

// ------------------------------------------------------------------ muren en daken

export const WALL_COLOR = '#ece8e1';
export const FLOOR_COLOR = '#b5835a';
export const ROOF_COLOR = '#7d3a2c';
const FRAME_COLOR = '#f7f5f0';
const FRAME = 0.06; // breedte van een kozijn
const SHED_MIN = 0.15; // dikte van een lessenaardak aan de lage kant

/** Muur (x, z, w, d, rot) tussen twee punten op de hartlijn. */
export function wallBetween(a: { x: number; z: number }, b: { x: number; z: number }, t: number) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  const cx = (a.x + b.x) / 2;
  const cz = (a.z + b.z) / 2;
  return { x: cx - len / 2, z: cz - t / 2, w: len, d: t, rot: Math.atan2(-dz, dx) };
}

/** Hoogte van een dak met een bepaalde helling (graden) over overspanning d. */
export function roofHeight(type: RoofType, d: number, pitchDeg: number) {
  const t = Math.tan(THREE.MathUtils.degToRad(Math.min(75, Math.max(5, pitchDeg))));
  if (type === 'flat') return 0.25;
  if (type === 'gable') return (d / 2) * t;
  return d * t + SHED_MIN;
}

/** Helling (graden) die bij de huidige hoogte van een dak hoort. */
export function roofPitch(o: Obj) {
  if (o.roof === 'gable') return THREE.MathUtils.radToDeg(Math.atan2(o.h, o.d / 2));
  if (o.roof === 'shed') return THREE.MathUtils.radToDeg(Math.atan2(Math.max(0, o.h - SHED_MIN), o.d));
  return 0;
}

/** Openingen die echt in de muur passen en elkaar niet overlappen (in volgorde van x). */
export function fittingOpenings(o: Obj): Opening[] {
  const out: Opening[] = [];
  const sorted = [...(o.openings ?? [])].sort((a, b) => a.x - b.x);
  for (const op of sorted) {
    if (op.x < 0.02 || op.x + op.w > o.w - 0.02) continue;
    if (op.y + op.h > o.h - 0.02 || op.w < 0.1 || op.h < 0.1) continue;
    const prev = out[out.length - 1];
    if (prev && op.x < prev.x + prev.w + 0.02) continue;
    out.push(op);
  }
  return out;
}

/** Past een nieuwe opening in de muur? Geeft een foutmelding of null. */
export function openingProblem(o: Obj, op: Opening): string | null {
  if (op.w + 0.04 > o.w) return t('Deze muur is te kort voor deze opening.');
  if (op.y + op.h > o.h - 0.02) return t('De opening is te hoog voor deze muur.');
  if (op.x < 0.02 || op.x + op.w > o.w - 0.02) return t('De opening past hier niet: te dicht bij het einde van de muur.');
  for (const other of o.openings ?? []) {
    if (other.id === op.id) continue;
    if (op.x < other.x + other.w + 0.02 && other.x < op.x + op.w + 0.02)
      return t('Hier zit al een deur of raam. Kies een andere plek.');
  }
  return null;
}

/** Muurvorm met gaten: x langs de muur (vanaf -w/2), y omhoog (vanaf 0). */
function wallGeometry(o: Obj, ops: Opening[]): THREE.BufferGeometry {
  const hw = o.w / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  // Deuren raken de onderkant: die snijden we uit de omtrek
  for (const op of ops.filter((op) => op.y < 0.001)) {
    shape.lineTo(-hw + op.x, 0);
    shape.lineTo(-hw + op.x, op.h);
    shape.lineTo(-hw + op.x + op.w, op.h);
    shape.lineTo(-hw + op.x + op.w, 0);
  }
  shape.lineTo(hw, 0);
  shape.lineTo(hw, o.h);
  shape.lineTo(-hw, o.h);
  shape.closePath();
  for (const op of ops.filter((op) => op.y >= 0.001)) {
    const hole = new THREE.Path();
    hole.moveTo(-hw + op.x, op.y);
    hole.lineTo(-hw + op.x + op.w, op.y);
    hole.lineTo(-hw + op.x + op.w, op.y + op.h);
    hole.lineTo(-hw + op.x, op.y + op.h);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geom = new THREE.ExtrudeGeometry(shape, { depth: o.d, bevelEnabled: false }).translate(0, -o.h / 2, -o.d / 2);
  // Lijnen rechtstreeks uit de omtrek (muur en ramen): de driehoeken van de voorkant
  // hebben soms T-aansluitingen, en dan tekent EdgesGeometry losse lijnen over de muur.
  geom.userData.edgeLines = contourLines(shape, (x, y, e) => [x, y - o.h / 2, e - o.d / 2], o.d);
  return geom;
}

/**
 * Randlijnen van een uitgetrokken vorm: de omtrek (en gaten) voor en achter, plus
 * een lijn langs elke hoek. map zet (x, y in de vorm, e = diepte) om naar lokale coördinaten.
 */
function contourLines(shape: THREE.Shape, map: (x: number, y: number, e: number) => number[], depth: number): number[] {
  const lines: number[] = [];
  for (const pts of [shape.getPoints(), ...shape.holes.map((h) => h.getPoints())]) {
    const ring = pts.length > 1 && pts[0].equals(pts[pts.length - 1]) ? pts.slice(0, -1) : pts;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      for (const e of [0, depth]) lines.push(...map(p.x, p.y, e), ...map(q.x, q.y, e));
      lines.push(...map(p.x, p.y, 0), ...map(p.x, p.y, depth));
    });
  }
  return lines;
}

// ------------------------------------------------------------------ trappen

/** Kleinste en grootste optrede (hoogte van één trede) die we automatisch kiezen. */
const MAX_RISE = 0.188;
export const RAIL_H = 0.9;

/** Aantal treden, optrede en aantrede van een trap. */
export function stairInfo(o: Pick<Obj, 'w' | 'h' | 'steps'>) {
  const n = o.steps ?? Math.max(2, Math.ceil(o.h / MAX_RISE - 1e-6));
  return { n, rise: o.h / n, going: o.w / n };
}

/** Lengte van een trap voor een bepaalde hoogte en aantrede. */
export function stairLength(h: number, going: number) {
  return stairInfo({ w: 0, h }).n * going;
}

/** Zijprofiel van een trap: treden boven, een schuine onderkant (trapboom/plaat) eronder. */
function stairGeometry(o: Obj): THREE.BufferGeometry {
  const { n, rise, going } = stairInfo(o);
  const hw = o.w / 2;
  const slab = Math.min(0.18, o.h * 0.5);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  for (let i = 0; i < n; i++) {
    shape.lineTo(-hw + i * going, (i + 1) * rise);
    shape.lineTo(-hw + (i + 1) * going, (i + 1) * rise);
  }
  shape.lineTo(hw, o.h - slab);
  shape.lineTo(-hw + going, 0);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, { depth: o.d, bevelEnabled: false }).translate(0, -o.h / 2, -o.d / 2);
  geom.userData.edgeLines = contourLines(shape, (x, y, e) => [x, y - o.h / 2, e - o.d / 2], o.d);
  return geom;
}

/** Leuning(en): palen, spijlen per trede en een schuine handregel. */
function stairRails(o: Obj): THREE.Object3D[] {
  const side = o.rail ?? 'right';
  if (side === 'none') return [];
  const { n, rise, going } = stairInfo(o);
  const mat = new THREE.MeshStandardMaterial({ color: '#3c4043', roughness: 0.5, metalness: 0.3 });
  const out: THREE.Object3D[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = true;
    m.userData.id = o.id;
    out.push(m);
  };
  const hw = o.w / 2;
  const bottom = -o.h / 2;
  // Handregel loopt evenwijdig aan de lijn door de voorkanten van de treden
  const x0 = -hw + going / 2;
  const x1 = hw - going / 2;
  const y0 = bottom + rise + RAIL_H;
  const y1 = bottom + n * rise + RAIL_H;
  const len = Math.hypot(x1 - x0, y1 - y0);
  const ang = Math.atan2(y1 - y0, x1 - x0);
  // Links (naar boven lopend) is lokaal -z
  const zs = side === 'both' ? [-1, 1] : [side === 'left' ? -1 : 1];
  for (const sz of zs) {
    const z = sz * (o.d / 2 - 0.04);
    box(len + 0.06, 0.045, 0.045, (x0 + x1) / 2, (y0 + y1) / 2, z, ang);
    for (let i = 0; i < n; i++) {
      const x = -hw + (i + 0.5) * going;
      const top = bottom + (i + 1) * rise;
      const railY = y0 + ((x - x0) / (x1 - x0 || 1)) * (y1 - y0);
      const end = i === 0 || i === n - 1;
      const t = end ? 0.05 : 0.022;
      box(t, railY - top, t, x, (top + railY) / 2, z);
    }
  }
  return out;
}

// ------------------------------------------------------------------ trapgaten

/** Hoekpunten van de omhullende rechthoek van een object, in wereldcoördinaten. */
export function footprint(o: Obj): [number, number][] {
  const hw = o.w / 2;
  const hd = o.d / 2;
  return [
    toWorld(o, -hw, -hd),
    toWorld(o, hw, -hd),
    toWorld(o, hw, hd),
    toWorld(o, -hw, hd),
  ];
}

/** Knipt een veelhoek af op een rechthoek (Sutherland–Hodgman). */
function clipToRect(poly: [number, number][], x0: number, x1: number, z0: number, z1: number): [number, number][] {
  const edges: [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= z0, (a, b) => [a[0] + ((b[0] - a[0]) * (z0 - a[1])) / (b[1] - a[1]), z0]],
    [(p) => p[1] <= z1, (a, b) => [a[0] + ((b[0] - a[0]) * (z1 - a[1])) / (b[1] - a[1]), z1]],
  ];
  let out = poly;
  for (const [inside, cut] of edges) {
    const src = out;
    out = [];
    src.forEach((p, i) => {
      const q = src[(i + 1) % src.length];
      const pin = inside(p);
      const qin = inside(q);
      if (pin) out.push(p);
      if (pin !== qin) out.push(cut(p, q));
    });
    if (out.length < 3) return [];
  }
  return out;
}

function polyArea(p: [number, number][]) {
  let a = 0;
  p.forEach(([x, z], i) => {
    const [x2, z2] = p[(i + 1) % p.length];
    a += x * z2 - x2 * z;
  });
  return Math.abs(a) / 2;
}

/**
 * Trapgaten in een vloer: overal waar een trap door de vloer heen naar boven komt.
 * De trap moet bovenaan in (of net onder/boven) de vloerplaat uitkomen.
 */
export function floorHoles(floor: Obj, objects: Obj[]): Hole[] {
  if (floor.kind !== 'floor' || floor.h <= 0 || floor.shape === 'cylinder') return [];
  const holes: Hole[] = [];
  const m = 0.002; // gat net binnen de rand houden
  for (const s of objects) {
    if (s.kind !== 'stair') continue;
    const top = s.y + s.h;
    if (s.y >= floor.y - 0.01 || top < floor.y - 0.01 || top > floor.y + floor.h + 0.05) continue;
    const local = footprint(s).map(([x, z]) => toLocal(floor, x, z));
    const hole = clipToRect(local, -floor.w / 2 + m, floor.w / 2 - m, -floor.d / 2 + m, floor.d / 2 - m);
    if (hole.length >= 3 && polyArea(hole) > 0.01) holes.push(hole.map(([x, z]) => [Math.round(x * 1e4) / 1e4, Math.round(z * 1e4) / 1e4]));
  }
  return holes;
}

/** Vloerplaat met gaten (op ware grootte, niet geschaald). */
function floorGeometry(o: Obj, holes: Hole[]): THREE.BufferGeometry {
  const outline: [number, number][] =
    o.shape === 'poly' && o.pts
      ? o.pts.map(([px, pz]) => [px * o.w, pz * o.d])
      : [
          [-o.w / 2, -o.d / 2],
          [o.w / 2, -o.d / 2],
          [o.w / 2, o.d / 2],
          [-o.w / 2, o.d / 2],
        ];
  // In het XY-vlak (y = -z), daarna kantelen zoals bij een veelhoek
  const outer = outline.map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(outer);
  // Een gat moet andersom lopen dan de buitenrand, anders staan de zijkanten van het
  // gat binnenstebuiten (three.js draait gaten niet altijd zelf om)
  const outerCW = THREE.ShapeUtils.isClockWise(outer);
  for (const h of holes) {
    const pts = h.map(([x, z]) => new THREE.Vector2(x, -z));
    if (THREE.ShapeUtils.isClockWise(pts) === outerCW) pts.reverse();
    shape.holes.push(new THREE.Path(pts));
  }
  const geom = new THREE.ExtrudeGeometry(shape, { depth: o.h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -o.h / 2, 0);
  // Na het kantelen: (x, y, e) → (x, e, -y)
  geom.userData.edgeLines = contourLines(shape, (x, y, e) => [x, e - o.h / 2, -y], o.h);
  return geom;
}

/** Kozijn, glas of deurblad in een opening (in de lokale ruimte van de muur, midden = 0). */
function openingParts(o: Obj, op: Opening): THREE.Object3D[] {
  const parts: THREE.Object3D[] = [];
  const frameMat = new THREE.MeshStandardMaterial({ color: FRAME_COLOR, roughness: 0.6 });
  const depth = Math.min(o.d, 0.1);
  const cx = -o.w / 2 + op.x + op.w / 2;
  const by = -o.h / 2 + op.y;
  const box = (w: number, h: number, d: number, x: number, y: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, 0);
    m.castShadow = true;
    m.userData.id = o.id;
    m.userData.opening = op.id;
    parts.push(m);
  };
  // Bovenkant en zijkanten (en bij een raam ook de onderkant)
  box(op.w, FRAME, depth, cx, by + op.h - FRAME / 2, frameMat);
  box(FRAME, op.h, depth, cx - op.w / 2 + FRAME / 2, by + op.h / 2, frameMat);
  box(FRAME, op.h, depth, cx + op.w / 2 - FRAME / 2, by + op.h / 2, frameMat);
  if (op.type === 'window') {
    box(op.w, FRAME, depth, cx, by + FRAME / 2, frameMat);
    const glass = new THREE.MeshStandardMaterial({
      color: '#a9cbe0',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.35,
    });
    box(op.w - 2 * FRAME, op.h - 2 * FRAME, 0.012, cx, by + op.h / 2, glass);
    (parts[parts.length - 1] as THREE.Mesh).castShadow = false;
  } else {
    const leaf = new THREE.MeshStandardMaterial({ color: '#8a6446', roughness: 0.7 });
    box(op.w - 2 * FRAME, op.h - FRAME, 0.04, cx, by + (op.h - FRAME) / 2, leaf);
    // Deurklink
    const knob = new THREE.MeshStandardMaterial({ color: '#c9c4ba', metalness: 0.6, roughness: 0.3 });
    box(0.12, 0.025, 0.1, cx + op.w / 2 - FRAME - 0.12, by + 1.0, knob);
  }
  return parts;
}

/** Dak: nok (zadeldak) of hoge kant (lessenaar) loopt langs de lokale x-as. */
function roofGeometry(o: Obj): THREE.BufferGeometry {
  if (o.roof === 'flat') return new THREE.BoxGeometry(o.w, o.h, o.d);
  const hd = o.d / 2;
  const hh = o.h / 2;
  const shape = new THREE.Shape();
  // Doorsnede in het vlak (u = lokale z, v = hoogte)
  if (o.roof === 'gable') {
    shape.moveTo(-hd, -hh);
    shape.lineTo(hd, -hh);
    shape.lineTo(0, hh);
  } else {
    shape.moveTo(-hd, -hh);
    shape.lineTo(hd, -hh);
    shape.lineTo(hd, hh);
    shape.lineTo(-hd, -hh + Math.min(SHED_MIN, o.h));
  }
  shape.closePath();
  // Uitrekken langs z, dan draaien zodat die richting de lokale x-as wordt
  return new THREE.ExtrudeGeometry(shape, { depth: o.w, bevelEnabled: false })
    .translate(0, 0, -o.w / 2)
    .rotateY(-Math.PI / 2);
}

/**
 * Welk vlak van een object (lokale richting van de normaal). Schuin naar boven
 * (zoals een dakvlak) telt als bovenkant. sidesTogether: alle zijkanten zijn één
 * vlak (cilinder, vrije vorm).
 */
export function faceOf(nx: number, ny: number, nz: number, sidesTogether = false): FaceId {
  if (ny > 0.05) return 'top';
  if (ny < -0.05) return 'bottom';
  if (sidesTogether) return 'side';
  if (Math.abs(nx) >= Math.abs(nz)) return nx > 0 ? 'right' : 'left';
  return nz > 0 ? 'front' : 'back';
}

/** Zet de driehoeken op volgorde van vlak, met een groep (materiaal) per vlak. */
function groupByFace(src: THREE.BufferGeometry, sidesTogether: boolean): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  if (src !== g) src.dispose();
  g.clearGroups();
  const pos = g.getAttribute('position');
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const tris: number[][] = FACE_IDS.map(() => []);
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const n = b.sub(a).cross(c.sub(a)).normalize();
    tris[FACE_IDS.indexOf(faceOf(n.x, n.y, n.z, sidesTogether))].push(i);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const size = attr.itemSize;
    const arr = new Float32Array(pos.count * size);
    let k = 0;
    for (const list of tris)
      for (const i of list)
        for (let v = 0; v < 3; v++) for (let s = 0; s < size; s++) arr[k++] = attr.getComponent(i + v, s);
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  let start = 0;
  tris.forEach((list, m) => {
    if (list.length) out.addGroup(start, list.length * 3, m);
    start += list.length * 3;
  });
  g.dispose();
  return out;
}

/** Bouwt de 3D-vorm (vlakken + zwarte randen) van een object. */
export function buildObject(o: Obj, selected: boolean, holes: Hole[] = []): THREE.Group {
  if (o.kind === 'furniture' || o.kind === 'model') return buildItem(o, selected);
  const flat = o.h < 0.0005;
  const holed = holes.length > 0 && !flat;
  const stair = o.kind === 'stair' && !flat;
  const cyl = o.shape === 'cylinder' && !stair;
  const poly = o.shape === 'poly' && !!o.pts && !holed && !stair;
  const ops = o.kind === 'wall' && !flat ? fittingOpenings(o) : [];
  let geom: THREE.BufferGeometry;
  if (stair) geom = stairGeometry(o);
  else if (holed) geom = floorGeometry(o, holes);
  else if (o.kind === 'roof' && !flat) geom = roofGeometry(o);
  else if (ops.length) geom = wallGeometry(o, ops);
  else if (poly) {
    // Vorm in het XY-vlak; na het kantelen ligt hij plat en gaat het optrekken omhoog
    const shape = new THREE.Shape(o.pts!.map(([px, pz]) => new THREE.Vector2(px, -pz)));
    geom = flat
      ? new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2)
      : new THREE.ExtrudeGeometry(shape, { depth: o.h, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -o.h / 2, 0);
  } else if (cyl) geom = flat ? new THREE.CircleGeometry(0.5, 64).rotateX(-Math.PI / 2) : new THREE.CylinderGeometry(0.5, 0.5, o.h, 64);
  else geom = flat ? new THREE.PlaneGeometry(o.w, o.d).rotateX(-Math.PI / 2) : new THREE.BoxGeometry(o.w, o.h, o.d);

  const makeMat = (color: string, material: string | undefined) => {
    const def = findMaterial(material);
    const m = new THREE.MeshStandardMaterial({
      color: def ? '#ffffff' : color,
      map: def ? materialTexture(def) : null,
      // Eigen materialen van een foto krijgen reliëf; de sterkte is gedeeld en kan live veranderen
      normalMap: def ? materialNormalMap(def) : null,
      // Glans en schaduw per plek (voegen mat en donkerder)
      aoMap: def ? materialSurfaceMap(def) : null,
      roughnessMap: def ? materialSurfaceMap(def) : null,
      roughness: def?.roughness ?? 0.85,
      side: flat ? THREE.DoubleSide : THREE.FrontSide,
      emissive: selected ? ACCENT : 0x000000,
      emissiveIntensity: selected ? 0.08 : 0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    // Gedeelde vector (niet kopiëren), zodat de reliëf-schuif meteen overal zichtbaar is
    if (m.normalMap && def) m.normalScale = reliefScale(def.id);
    return m;
  };
  const uvScale = cyl || poly ? new THREE.Vector3(o.w, 1, o.d) : undefined;
  const sidesTogether = cyl || o.shape === 'poly';
  let mat: THREE.Material | THREE.Material[];
  if (o.faces && Object.keys(o.faces).length && !flat) {
    // Verven per vlak: driehoeken op vlak sorteren, elk vlak een eigen materiaal
    const keep = geom.userData.edgeLines;
    geom = groupByFace(geom, sidesTogether);
    if (keep) geom.userData.edgeLines = keep;
    const paints = FACE_IDS.map((f) => o.faces?.[f] ?? { color: o.color, material: o.material });
    const sizes = paints.map((p) => findMaterial(p.material)?.size ?? 1);
    const groupOf = new Int8Array(geom.getAttribute('position').count);
    for (const g of geom.groups) groupOf.fill(g.materialIndex ?? 0, g.start, g.start + g.count);
    if (sizes.some((sz, i) => findMaterial(paints[i].material) && sz)) applyWorldUV(geom, (v) => sizes[groupOf[v]], uvScale, cyl);
    mat = paints.map((p) => makeMat(p.color, p.material));
  } else {
    const matDef = findMaterial(o.material);
    if (matDef) applyWorldUV(geom, matDef.size, uvScale, cyl);
    mat = makeMat(o.color, o.material);
  }
  const mesh = new THREE.Mesh(geom, mat);
  mesh.userData.id = o.id;
  mesh.castShadow = !flat;
  mesh.receiveShadow = true;
  const edges = new THREE.LineSegments(
    edgesOf(geom, cyl ? 30 : 1),
    new THREE.LineBasicMaterial({ color: selected ? ACCENT : 0x2b2f33 }),
  );

  const inner = new THREE.Group();
  inner.add(mesh, edges);
  for (const op of ops) inner.add(...openingParts(o, op));
  if (stair) inner.add(...stairRails(o).map((r) => ((r.userData.part = 'rail'), r)));
  // Cilinder en veelhoek zijn 1 m breed gebouwd en worden op maat geschaald
  if (cyl || poly) inner.scale.set(o.w, 1, o.d);

  const group = new THREE.Group();
  group.add(inner);
  const m = center(o);
  group.position.set(m.x, o.y + (flat ? 0.002 : o.h / 2), m.z);
  group.rotation.y = o.rot;
  return group;
}

/** Meubel of geïmporteerd model; bij selectie een blauw kader eromheen. */
function buildItem(o: Obj, selected: boolean): THREE.Group {
  const inner = new THREE.Group();
  if (o.kind === 'furniture') {
    const parts = buildFurniture(o.item ?? '', o.w, o.d, o.h);
    for (const m of parts) {
      m.userData.id = o.id;
      m.position.y -= o.h / 2;
      inner.add(m);
    }
  } else {
    const model = modelInstance(o);
    if (model) inner.add(model);
    else {
      // Nog aan het laden (of kapot): tijdelijk een grijs blok
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(o.w, o.h, o.d),
        new THREE.MeshStandardMaterial({ color: '#c8c2b6', transparent: true, opacity: 0.5 }),
      );
      m.userData.id = o.id;
      inner.add(m);
    }
  }
  if (selected) {
    const box = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(o.w, o.h, o.d)),
      new THREE.LineBasicMaterial({ color: ACCENT }),
    );
    inner.add(box);
  }
  const group = new THREE.Group();
  group.add(inner);
  const m = center(o);
  group.position.set(m.x, o.y + o.h / 2, m.z);
  group.rotation.y = o.rot;
  return group;
}

/**
 * Randen van een vorm voor de lijnen. Platte (nul-oppervlak) driehoeken, die het
 * opdelen van een muur met ramen soms maakt, gooien we eerst weg: anders tekent
 * EdgesGeometry daar een losse lijn dwars over de muur.
 */
export function edgesOf(geom: THREE.BufferGeometry, angle = 1): THREE.BufferGeometry {
  const given = geom.userData.edgeLines as number[] | undefined;
  if (given) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(given, 3));
    return g;
  }
  const src = geom.index ? geom.toNonIndexed() : geom;
  const pos = src.getAttribute('position');
  const keep: number[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    const area = b.clone().sub(a).cross(c.clone().sub(a)).length();
    if (area > 1e-9) keep.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  }
  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  const edges = new THREE.EdgesGeometry(clean, angle);
  clean.dispose();
  if (src !== geom) src.dispose();
  return edges;
}

export function disposeGroup(g: THREE.Object3D) {
  g.traverse((c) => {
    if (c.userData.shared) return; // gedeeld met het geladen model: niet opruimen
    if (c instanceof THREE.Mesh || c instanceof THREE.Line || c instanceof THREE.Points) {
      c.geometry.dispose();
      const m = c.material as THREE.Material | THREE.Material[];
      (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
    }
  });
}

/**
 * Maakt van punten op de grond (of een bovenvlak) een veelhoek-object:
 * omhullende rechthoek + hoekpunten tussen -0,5 en 0,5.
 */
export function polyFromPoints(points: THREE.Vector3[]) {
  const xs = points.map((p) => p.x);
  const zs = points.map((p) => p.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const w = maxX - minX;
  const d = maxZ - minZ;
  const cx = minX + w / 2;
  const cz = minZ + d / 2;
  const pts = points.map((p) => [(p.x - cx) / w, (p.z - cz) / d] as [number, number]);
  return { x: minX, z: minZ, w, d, pts };
}

/** Kruisen twee lijnstukken (a-b en c-d, in het grondvlak) elkaar echt? */
export function segmentsCross(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) {
  const cross = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

/** Middelpunt (op de grond) van een groep objecten. */
export function groupCenter(objs: Obj[]) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const o of objs) {
    for (const k of keyPoints(o)) {
      minX = Math.min(minX, k.v.x);
      maxX = Math.max(maxX, k.v.x);
      minZ = Math.min(minZ, k.v.z);
      maxZ = Math.max(maxZ, k.v.z);
    }
    minY = Math.min(minY, o.y);
    maxY = Math.max(maxY, o.y + o.h);
  }
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, y: minY, top: maxY, size: Math.hypot(maxX - minX, maxZ - minZ) };
}
