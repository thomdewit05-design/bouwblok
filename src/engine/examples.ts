// Voorbeeldprojecten: kant-en-klare ontwerpen om mee te beginnen of van te leren.
// Ze worden opgebouwd uit een plattegrond (net als zelf getekend), met daarbij
// meubels, een dak en eventueel een trap. Zo blijven ze kloppen als de app verandert.
import { n_, t } from '../i18n';
import { ROOF_COLOR, roofHeight, stairLength } from './geometry';
import { findFurniture } from './library';
import { emptyPlan, planToObjects, type FloorPlan, type Pt } from './plan';
import { newId, type Level, type Obj } from './store';

export interface ExampleProject {
  id: string;
  name: string;
  description: string;
  build: () => ExampleData;
}

export interface ExampleData {
  objects: Obj[];
  levels: Level[];
  plans: Record<string, FloorPlan>;
}

// ------------------------------------------------------------------ hulpjes

/** Een plattegrond die je stap voor stap vult. */
function planner() {
  const plan = emptyPlan();
  const wall = (a: Pt, b: Pt, th: number) => {
    const id = newId();
    plan.walls.push({ id, a, b, t: th });
    return id;
  };
  const door = (w: string, pos: number, width = 0.9, h = 2.1) =>
    plan.openings.push({ id: newId(), wall: w, type: 'door', pos, w: width, h, sill: 0 });
  const window = (w: string, pos: number, width = 1.2, h = 1.2, sill = 0.9) =>
    plan.openings.push({ id: newId(), wall: w, type: 'window', pos, w: width, h, sill });
  const label = (x: number, z: number, name: string) => plan.labels.push({ id: newId(), x, z, name });
  /** Vier buitenmuren (hartlijnen), met de klok mee: noord, oost, zuid, west. */
  const box = (x0: number, z0: number, x1: number, z1: number, th: number) => ({
    n: wall([x0, z0], [x1, z0], th),
    e: wall([x1, z0], [x1, z1], th),
    s: wall([x0, z1], [x1, z1], th),
    w: wall([x0, z0], [x0, z1], th),
  });
  return { plan, wall, door, window, label, box };
}

/** Muren en vloeren van een plattegrond, met nette namen. */
function fromPlan(plan: FloorPlan, level: Level, start = 1): Obj[] {
  let n = start;
  const names: string[] = [];
  return planToObjects(plan, level, { wall: (i) => (names[i] ??= t('Muur {n}', { n: n++ })) });
}

/**
 * Een meubel uit de bibliotheek. (cx, cz) = midden; back = kant waar de rug
 * tegen staat ('n' = noord/kleine z, 'e' = oost/grote x, 's', 'w').
 */
function furniture(item: string, cx: number, cz: number, back: 'n' | 'e' | 's' | 'w', level: Level, size: Partial<Record<'w' | 'd' | 'h', number>> = {}): Obj {
  const def = findFurniture(item)!;
  const w = size.w ?? def.w;
  const d = size.d ?? def.d;
  const rot = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 }[back];
  return {
    id: newId(),
    name: t(def.name),
    shape: 'box',
    kind: 'furniture',
    item,
    x: cx - w / 2,
    z: cz - d / 2,
    y: level.y,
    w,
    d,
    h: size.h ?? def.h,
    rot,
    color: '#c8c2b6',
    level: level.id,
  };
}

/** Zadeldak over een rechthoek (buitenkant muren), nok in de lange richting. */
function gableRoof(x0: number, z0: number, x1: number, z1: number, top: number, level: Level, overhang = 0.4, pitch = 35): Obj {
  const W = x1 - x0 + 2 * overhang;
  const D = z1 - z0 + 2 * overhang;
  const alongX = W >= D;
  const w = alongX ? W : D;
  const d = alongX ? D : W;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return {
    id: newId(),
    name: t('Dak'),
    shape: 'box',
    kind: 'roof',
    roof: 'gable',
    x: cx - w / 2,
    z: cz - d / 2,
    w,
    d,
    y: top,
    h: roofHeight('gable', d, pitch),
    rot: alongX ? 0 : Math.PI / 2,
    color: ROOF_COLOR,
    level: level.id,
  };
}

/** Een terras of pad: een dunne vloer. */
function slab(name: string, x0: number, z0: number, x1: number, z1: number, color: string, level: Level): Obj {
  return { id: newId(), name, shape: 'box', kind: 'floor', x: x0, z: z0, w: x1 - x0, d: z1 - z0, y: level.y, h: 0.05, rot: 0, color, level: level.id };
}

/** Namen nummeren (Stoel 1, Stoel 2, …), zoals de app dat ook doet. */
function numberNames(objs: Obj[]): Obj[] {
  const count = new Map<string, number>();
  return objs.map((o) => {
    if (/ \d+$/.test(o.name) || o.kind === 'wall' || o.kind === 'floor') return o;
    const n = (count.get(o.name) ?? 0) + 1;
    count.set(o.name, n);
    return { ...o, name: `${o.name} ${n}` };
  });
}

const GROUND: Level = { id: 'L0', name: n_('Begane grond'), y: 0, h: 2.8 };

// ------------------------------------------------------------------ voorbeelden

function tuinhuis(): ExampleData {
  const lv: Level = { ...GROUND, h: 2.4 };
  const p = planner();
  const w = p.box(0, 0, 3, 2.5, 0.15);
  p.door(w.s, 1.0, 0.9, 2.0);
  p.window(w.e, 1.25, 0.8, 0.6, 1.2);
  p.window(w.w, 1.25, 0.8, 0.6, 1.2);
  p.label(1.5, 1.25, t('Tuinhuis'));
  const objs = [
    ...fromPlan(p.plan, lv),
    gableRoof(-0.075, -0.075, 3.075, 2.575, lv.h, lv, 0.3, 30),
    furniture('bureau', 1.5, 0.075 + 0.35 + 0.01, 'n', lv),
    furniture('bureaustoel', 1.5, 1.2, 's', lv),
    slab(t('Terras'), -0.5, 2.6, 3.5, 5.2, '#a7a9a8', lv),
    furniture('tuinset', 1.5, 3.9, 'n', lv),
    furniture('stoel', 1.0, 3.2, 'n', lv),
    furniture('stoel', 2.0, 3.2, 'n', lv),
    furniture('stoel', 1.0, 4.6, 's', lv),
    furniture('stoel', 2.0, 4.6, 's', lv),
    furniture('boom', -2.5, -1.5, 'n', lv),
    furniture('struik', 4.5, 0.5, 'n', lv),
    furniture('struik', 4.6, 2.2, 'n', lv),
    furniture('persoon', 3.0, 3.0, 'n', lv),
  ];
  return { objects: numberNames(objs), levels: [lv], plans: { [lv.id]: p.plan } };
}

function kleinHuis(): ExampleData {
  const lv = { ...GROUND };
  const p = planner();
  const w = p.box(0, 0, 9, 7, 0.3);
  const mid = p.wall([5, 0], [5, 7], 0.1);
  const bath = p.wall([5, 3.5], [9, 3.5], 0.1);
  p.door(w.s, 2.5, 1.0, 2.3);
  p.window(w.s, 4.0, 1.2, 1.4, 0.7);
  p.window(w.n, 2.5, 2.0, 1.4, 0.7);
  p.window(w.n, 7.0, 1.4, 1.2, 0.9);
  p.window(w.w, 3.5, 1.2, 1.4, 0.7);
  p.window(w.e, 5.25, 0.6, 0.6, 1.6);
  p.door(mid, 1.75);
  p.door(mid, 5.25);
  p.door(bath, 3.0, 0.8);
  p.label(2.5, 2.5, t('Woonkamer'));
  p.label(7, 1.75, t('Slaapkamer'));
  p.label(7, 5.25, t('Badkamer'));
  const i = 0.15; // binnenkant buitenmuur
  const objs = [
    ...fromPlan(p.plan, lv),
    gableRoof(-i, -i, 9 + i, 7 + i, lv.h, lv),
    // Woonkamer
    furniture('bank', 2.0, i + 0.45, 'n', lv),
    furniture('salontafel', 2.0, 1.9, 'n', lv),
    furniture('staande-lamp', 0.45, 0.45, 'n', lv),
    furniture('plant', 4.5, 0.5, 'n', lv),
    furniture('keukenblok', i + 0.31, 5.4, 'w', lv),
    furniture('koelkast', i + 0.325, 3.75, 'w', lv),
    furniture('eettafel', 2.6, 5.0, 'n', lv),
    furniture('stoel', 2.2, 4.3, 'n', lv),
    furniture('stoel', 3.0, 4.3, 'n', lv),
    furniture('stoel', 2.2, 5.7, 's', lv),
    furniture('stoel', 3.0, 5.7, 's', lv),
    // Slaapkamer
    furniture('bed2', 7.0, i + 1.05, 'n', lv),
    furniture('nachtkastje', 5.85, i + 0.2, 'n', lv),
    furniture('nachtkastje', 8.15, i + 0.2, 'n', lv),
    furniture('kledingkast', 9 - i - 0.3, 2.55, 'e', lv),
    // Badkamer
    furniture('douche', 9 - i - 0.45, 7 - i - 0.45, 'n', lv),
    furniture('wastafel', 6.3, 7 - i - 0.225, 's', lv),
    furniture('toilet', 7.4, 3.55 + 0.325, 'n', lv),
    // Buiten
    slab(t('Pad'), 1.9, 7.15, 3.1, 10, '#a7a9a8', lv),
    furniture('boom', -3, 9.5, 'n', lv),
    furniture('struik', 6, 8.5, 'n', lv),
    furniture('auto', 12.5, 3.5, 'e', lv, { w: 4.3, d: 1.8 }),
    furniture('persoon', 3.6, 8.2, 'n', lv),
  ];
  return { objects: numberNames(objs), levels: [lv], plans: { [lv.id]: p.plan } };
}

function huisMetVerdieping(): ExampleData {
  const l0 = { ...GROUND };
  const l1: Level = { id: 'L1', name: t('{n}e verdieping', { n: 1 }), y: l0.h, h: 2.8 };
  const i = 0.15;

  // Begane grond: woonkamer met open keuken
  const g = planner();
  const gw = g.box(0, 0, 8, 6, 0.3);
  g.door(gw.s, 4.0, 1.0, 2.3);
  g.window(gw.s, 1.5, 1.6, 1.5, 0.6);
  g.window(gw.s, 6.5, 1.6, 1.5, 0.6);
  g.window(gw.n, 6.0, 1.2, 1.2, 0.9);
  g.window(gw.w, 3.0, 1.2, 1.4, 0.7);
  g.label(4, 3, t('Woonkamer met keuken'));

  // Verdieping: overloop met trapgat en twee slaapkamers
  const u = planner();
  const uw = u.box(0, 0, 8, 6, 0.3);
  const hall = u.wall([0, 1.6], [8, 1.6], 0.1);
  const split = u.wall([4, 1.6], [4, 6], 0.1);
  u.door(hall, 2.0);
  u.door(hall, 6.0);
  u.window(uw.s, 2.0, 1.4, 1.2, 0.9);
  u.window(uw.s, 6.0, 1.4, 1.2, 0.9);
  u.window(uw.n, 6.0, 0.8, 0.8, 1.2);
  u.window(uw.e, 3.8, 1.0, 1.2, 0.9);
  u.window(uw.w, 3.8, 1.0, 1.2, 0.9);
  u.label(5.5, 0.8, t('Overloop'));
  u.label(2, 3.8, t('Slaapkamer'));
  u.label(6, 3.8, t('Slaapkamer 2'));
  void split;

  // Trap langs de noordmuur, omhoog naar het oosten (komt uit op de overloop)
  const rise = l1.y - l0.y;
  const len = stairLength(rise, 0.23);
  const stair: Obj = {
    id: newId(),
    name: t('Trap'),
    shape: 'box',
    kind: 'stair',
    x: 0.45,
    z: i + 0.05,
    w: len,
    d: 0.9,
    y: l0.y,
    h: rise,
    rot: 0,
    color: '#c9a27a',
    rail: 'right',
    level: l0.id,
  };

  const objs = [
    ...fromPlan(g.plan, l0),
    ...fromPlan(u.plan, l1, 5),
    stair,
    gableRoof(-i, -i, 8 + i, 6 + i, l1.y + l1.h, l1),
    // Begane grond
    furniture('bank', 2.2, 4.4, 's', l0),
    furniture('salontafel', 2.2, 3.3, 'n', l0),
    furniture('tvmeubel', i + 0.225, 3.3, 'w', l0),
    furniture('keukenblok', 8 - i - 0.31, 3.0, 'e', l0),
    furniture('eettafel', 5.8, 3.2, 'n', l0),
    furniture('stoel', 5.4, 2.5, 'n', l0),
    furniture('stoel', 6.2, 2.5, 'n', l0),
    furniture('stoel', 5.4, 3.9, 's', l0),
    furniture('stoel', 6.2, 3.9, 's', l0),
    furniture('plant', 7.4, 5.4, 'n', l0),
    // Verdieping
    furniture('bed2', 2.0, 6 - i - 1.05, 's', l1),
    furniture('nachtkastje', 0.85, 6 - i - 0.2, 's', l1),
    furniture('nachtkastje', 3.15, 6 - i - 0.2, 's', l1),
    furniture('kledingkast', 2.6, 1.65 + 0.3, 'n', l1, { w: 1.5 }),
    furniture('bed1', 6.6, 6 - i - 1.05, 's', l1),
    furniture('bureau', 8 - i - 0.35, 2.75, 'e', l1),
    furniture('bureaustoel', 6.7, 2.75, 'w', l1),
    // Buiten
    slab(t('Pad'), 3.4, 6.15, 4.6, 9, '#a7a9a8', l0),
    furniture('boom', -3, 8, 'n', l0),
    furniture('struik', 9.5, 7, 'n', l0),
  ];
  return { objects: numberNames(objs), levels: [l0, l1], plans: { [l0.id]: g.plan, [l1.id]: u.plan } };
}

export const EXAMPLES: ExampleProject[] = [
  {
    id: 'tuinhuis',
    name: n_('Tuinhuisje'),
    description: n_('Eén ruimte met deur, twee raampjes, een zadeldak en een terras. Goed om mee te beginnen.'),
    build: tuinhuis,
  },
  {
    id: 'klein-huis',
    name: n_('Klein huis'),
    description: n_('Woonkamer met keuken, slaapkamer en badkamer, helemaal ingericht. Met dak, pad en auto.'),
    build: kleinHuis,
  },
  {
    id: 'twee-lagen',
    name: n_('Huis met verdieping'),
    description: n_('Twee verdiepingen met een trap en trapgat, twee slaapkamers boven en een open keuken beneden.'),
    build: huisMetVerdieping,
  },
];
