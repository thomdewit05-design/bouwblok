// "Beschrijf een object": je typt in gewone woorden wat je wilt ("tafel 2 x 1",
// "4 stoelen", "rode kast 1,2 hoog", "kamer 4 bij 3") en Bouwblok maakt het.
// Alles gebeurt op de computer zelf, zonder internet: we herkennen woorden uit
// een vaste lijst en maten met of zonder eenheid.
import { WALL_COLOR } from './geometry';
import { FURNITURE, findFurniture } from './library';
import { newId, type Obj } from './store';
import { n_, t } from '../i18n';

type Shape = 'box' | 'cylinder' | 'wall' | 'floor' | 'room';

/** Wat er herkend is in de tekst. */
export interface Description {
  /** Een meubel uit de bibliotheek, of een eenvoudige vorm. */
  item?: string;
  shape?: Shape;
  count: number;
  w?: number;
  d?: number;
  h?: number;
  color?: string;
  /** De woorden die we herkenden (om terug te laten zien). */
  word: string;
}

/** Woorden voor de meubels uit de bibliotheek (Nederlands en Engels). Langste woorden eerst zoeken. */
const ITEM_WORDS: Record<string, string[]> = {
  bank: ['bank', 'banken', 'sofa', "sofa's", 'bankstel', 'couch', 'driezitter'],
  fauteuil: ['fauteuil', 'fauteuils', 'leunstoel', 'armchair', 'stoel met leuning'],
  salontafel: ['salontafel', 'salontafels', 'koffietafel', 'bijzettafel', 'coffee table', 'lage tafel'],
  tvmeubel: ['tv-meubel', 'tvmeubel', 'tv meubel', 'tv', 'televisie', 'tv-kast', 'tv kast'],
  boekenkast: ['boekenkast', 'boekenkasten', 'kast', 'kasten', 'stellingkast', 'bookcase', 'bookshelf', 'shelf', 'cabinet', 'cupboard'],
  'staande-lamp': ['staande lamp', 'staande-lamp', 'lamp', 'lampen', 'vloerlamp', 'floor lamp'],
  plant: ['kamerplant', 'plant', 'planten', 'potplant'],
  eettafel: ['eettafel', 'eettafels', 'tafel', 'tafels', 'dining table', 'table'],
  stoel: ['stoel', 'stoelen', 'eetkamerstoel', 'chair', 'chairs'],
  keukenblok: ['keukenblok', 'keuken', 'aanrecht', 'kitchen'],
  koelkast: ['koelkast', 'koelkasten', 'ijskast', 'fridge', 'refrigerator'],
  bed2: ['tweepersoonsbed', 'bed', 'bedden', 'double bed', 'twijfelaar'],
  bed1: ['eenpersoonsbed', 'single bed', 'kinderbed', 'logeerbed'],
  nachtkastje: ['nachtkastje', 'nachtkastjes', 'nachtkast', 'bedside table', 'nightstand'],
  kledingkast: ['kledingkast', 'kledingkasten', 'klerenkast', 'garderobekast', 'wardrobe', 'closet'],
  bureau: ['bureau', 'bureaus', 'werktafel', 'desk'],
  bureaustoel: ['bureaustoel', 'bureaustoelen', 'office chair', 'draaistoel'],
  toilet: ['toilet', 'toiletten', 'wc', 'toiletpot'],
  wastafel: ['wastafel', 'wastafels', 'fonteintje', 'sink', 'washbasin'],
  bad: ['bad', 'badkuip', 'ligbad', 'bath', 'bathtub'],
  douche: ['douche', 'douchecabine', 'shower'],
  boom: ['boom', 'bomen', 'tree', 'trees'],
  struik: ['struik', 'struiken', 'heester', 'bush', 'shrub'],
  tuinset: ['tuintafel', 'tuinset', 'picknicktafel', 'garden table'],
  auto: ['auto', "auto's", 'autos', 'wagen', 'car', 'cars'],
  persoon: ['persoon', 'personen', 'mens', 'mensen', 'poppetje', 'person', 'people'],
};

const SHAPE_WORDS: Record<Shape, string[]> = {
  room: ['kamer', 'kamers', 'ruimte', 'vertrek', 'room'],
  wall: ['muur', 'muren', 'wand', 'wanden', 'schutting', 'wall', 'fence'],
  floor: ['vloer', 'vloerplaat', 'terras', 'plaat', 'floor', 'slab', 'patio'],
  cylinder: ['cilinder', 'cilinders', 'zuil', 'zuilen', 'paal', 'palen', 'pilaar', 'kolom', 'ronde', 'rond', 'cylinder', 'column', 'pole', 'pillar', 'round'],
  box: ['blok', 'blokken', 'kubus', 'doos', 'dozen', 'balk', 'kist', 'box', 'block', 'cube', 'beam'],
};

const COLOR_WORDS: Record<string, string> = {
  rood: '#b5483a', rode: '#b5483a', red: '#b5483a',
  blauw: '#5b84b1', blauwe: '#5b84b1', blue: '#5b84b1',
  groen: '#6f9a5b', groene: '#6f9a5b', green: '#6f9a5b',
  geel: '#e2b84b', gele: '#e2b84b', yellow: '#e2b84b',
  oranje: '#d9823b', orange: '#d9823b',
  wit: '#f2f0eb', witte: '#f2f0eb', white: '#f2f0eb',
  zwart: '#2b2d2f', zwarte: '#2b2d2f', black: '#2b2d2f',
  grijs: '#a7a9a8', grijze: '#a7a9a8', grey: '#a7a9a8', gray: '#a7a9a8',
  bruin: '#6e4a30', bruine: '#6e4a30', brown: '#6e4a30',
  houten: '#b5835a', wooden: '#b5835a',
  roze: '#d99aa5', pink: '#d99aa5',
  paars: '#7d5ba6', paarse: '#7d5ba6', purple: '#7d5ba6',
  beton: '#a7a9a8', betonnen: '#a7a9a8', concrete: '#a7a9a8',
  stenen: '#a5523d', bakstenen: '#a5523d', brick: '#a5523d',
};

const NUMBER_WORDS: Record<string, number> = {
  een: 1, één: 1, a: 1, an: 1, one: 1,
  twee: 2, two: 2, drie: 3, three: 3, vier: 4, four: 4, vijf: 5, five: 5,
  zes: 6, six: 6, zeven: 7, seven: 7, acht: 8, eight: 8, negen: 9, nine: 9,
  tien: 10, ten: 10, twaalf: 12, twelve: 12,
};

const H_WORDS = ['hoog', 'hoge', 'hoogte', 'high', 'tall', 'height'];
const W_WORDS = ['breed', 'brede', 'breedte', 'wide', 'width'];
const D_WORDS = ['diep', 'diepe', 'diepte', 'deep', 'depth', 'dik', 'dikte', 'thick'];
const L_WORDS = ['lang', 'lange', 'lengte', 'long', 'length'];

/** Alle woorden in één lijst, langste eerst (zodat "bureaustoel" vóór "stoel" komt). */
const ALL_WORDS: { word: string; item?: string; shape?: Shape }[] = [
  ...Object.entries(ITEM_WORDS).flatMap(([item, ws]) => ws.map((word) => ({ word, item }))),
  ...Object.entries(SHAPE_WORDS).flatMap(([shape, ws]) => ws.map((word) => ({ word, shape: shape as Shape }))),
].sort((a, b) => b.word.length - a.word.length);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Leest de tekst. Geeft null als er geen bekend object in staat. */
export function parseDescription(raw: string): Description | null {
  let text = ` ${raw.toLowerCase().replace(/[!?]/g, ' ').replace(/\s+/g, ' ')} `;
  // Een object zoeken
  let found: (typeof ALL_WORDS)[number] | undefined;
  for (const w of ALL_WORDS) {
    const re = new RegExp(`(^|[^a-zà-ÿ])${escape(w.word)}(?=$|[^a-zà-ÿ])`);
    if (re.test(text)) {
      found = w;
      text = text.replace(re, '$1 ');
      break;
    }
  }
  if (!found) return null;
  const out: Description = { item: found.item, shape: found.shape, count: 1, word: found.word };
  const def0 = findFurniture(found.item);

  // Kleur
  for (const [word, hex] of Object.entries(COLOR_WORDS))
    if (new RegExp(`(^|[^a-zà-ÿ])${escape(word)}(?=$|[^a-zà-ÿ])`).test(text)) {
      out.color = hex;
      text = text.replace(new RegExp(`(^|[^a-zà-ÿ])${escape(word)}(?=$|[^a-zà-ÿ])`), '$1 ');
      break;
    }

  // Getallen met een eenheid: "1,2 m", "80 cm", "2.5m"
  const num = String.raw`(\d+(?:[.,]\d+)?)\s*(?:(mm|cm|dm|meters?|m)(?![a-zà-ÿ]))?`;
  const value = (n: string, unit?: string) => {
    let v = parseFloat(n.replace(',', '.'));
    if (unit?.startsWith('meter')) unit = 'm';
    if (unit === 'mm') v /= 1000;
    else if (unit === 'cm') v /= 100;
    else if (unit === 'dm') v /= 10;
    else if (!unit && v >= 20) v /= 100; // "tafel 200 x 90": dat zijn centimeters
    return v;
  };

  // "2 x 1 (x 0,75)" of "2 bij 1 (bij 0,75)": breedte × diepte (× hoogte)
  const cross = new RegExp(`${num}\\s*(?:x|×|\\*|bij|by)\\s*${num}(?:\\s*(?:x|×|\\*|bij|by)\\s*${num})?`);
  const m = cross.exec(text);
  if (m) {
    const unit = m[2] ?? m[4] ?? m[6];
    out.w = value(m[1], m[2] ?? unit);
    out.d = value(m[3], m[4] ?? unit);
    if (m[5]) out.h = value(m[5], m[6] ?? unit);
    text = text.replace(m[0], ' ');
  }
  // Losse maten met een woord ervoor of erna: "1,2 hoog", "hoogte 1,2", "80 cm breed"
  const named = (words: string[]) => {
    const ws = words.map(escape).join('|');
    const after = new RegExp(`${num}\\s*(?:${ws})(?=$|[^a-zà-ÿ])`).exec(text);
    const before = after ?? new RegExp(`(?:${ws})\\s*(?:van|of|is|=|:)?\\s*${num}`).exec(text);
    if (!before) return undefined;
    text = text.replace(before[0], ' ');
    return value(before[1], before[2]);
  };
  out.h = named(H_WORDS) ?? out.h;
  out.w = named(W_WORDS) ?? out.w;
  const d = named(D_WORDS);
  if (d !== undefined) out.d = d;
  const len = named(L_WORDS);
  if (len !== undefined) {
    // "lang" is de lange kant: bij een bed is dat de diepte, bij een tafel de breedte
    const def = findFurniture(out.item);
    if (def && def.d > def.w) out.d = len;
    else out.w = len;
  }

  // Aantal: "twee bedden", "4 stoelen"
  for (const [word, n] of Object.entries(NUMBER_WORDS))
    if (n > 1 && new RegExp(`(^|\\s)${escape(word)}(?=\\s)`).test(text)) {
      out.count = n;
      break;
    }
  // Overgebleven getallen: met eenheid = breedte; zonder eenheid bij een meubel = aantal, bij een vorm = maat
  for (const r of text.matchAll(new RegExp(`(?:^|\\s)${num}(?=\\s|$)`, 'g'))) {
    const whole = /^\d+$/.test(r[1]);
    if (!r[2] && whole && def0 && Number(r[1]) <= 50) out.count = Number(r[1]);
    else if (out.w === undefined) out.w = value(r[1], r[2]);
    else if (out.d === undefined) out.d = value(r[1], r[2]);
  }
  out.count = Math.max(1, Math.min(out.count, 50));
  for (const k of ['w', 'd', 'h'] as const) if (out[k] !== undefined && !(out[k]! > 0.01 && out[k]! < 200)) delete out[k];
  return out;
}

/** Een paar voorbeelden voor in het venster (worden vertaald). */
export const DESCRIBE_EXAMPLES = [n_('tafel 2 x 1'), n_('4 stoelen'), n_('kast 1,2 hoog'), n_('rode bank 2,5 breed'), n_('kamer 4 bij 3'), n_('muur 5 m'), n_('ronde zuil 30 cm 2,5 hoog')];

interface Context {
  objects: Obj[];
  level: { id: string; y: number; h: number };
  wallT: number;
  /** Midden van het beeld: daar zetten we het neer. */
  at: { x: number; z: number };
  nextName: (prefix: string, taken: Set<string>) => string;
}

/** De objecten die bij de beschrijving horen (nog niet toegevoegd). Een kamer maakt de Kamer-tool. */
export function objectsFor(desc: Description, ctx: Context): Obj[] {
  if (desc.shape === 'room') return [];
  const def = findFurniture(desc.item);
  let w: number, d: number, h: number;
  let name: string;
  let base: Partial<Obj>;
  if (def) {
    w = desc.w ?? def.w;
    d = desc.d ?? def.d;
    h = desc.h ?? def.h;
    name = t(def.name);
    base = { shape: 'box', kind: 'furniture', item: def.id, color: '#c8c2b6' };
  } else if (desc.shape === 'wall') {
    w = desc.w ?? 4;
    d = desc.d ?? ctx.wallT;
    h = desc.h ?? ctx.level.h;
    name = t('Muur');
    base = { shape: 'box', kind: 'wall', color: desc.color ?? WALL_COLOR };
  } else if (desc.shape === 'floor') {
    w = desc.w ?? 4;
    d = desc.d ?? desc.w ?? 3;
    h = desc.h ?? 0.1;
    name = t('Vloer');
    base = { shape: 'box', kind: 'floor', color: desc.color ?? '#d8d2c4' };
  } else if (desc.shape === 'cylinder') {
    w = desc.w ?? desc.d ?? 0.4;
    d = desc.d ?? w;
    h = desc.h ?? 2.5;
    name = t('Cilinder');
    base = { shape: 'cylinder', color: desc.color ?? '#a7a9a8' };
  } else {
    w = desc.w ?? 1;
    d = desc.d ?? w;
    h = desc.h ?? w;
    name = t('Blok');
    base = { shape: 'box', color: desc.color ?? '#d8d2c4' };
  }
  if (def && desc.color) base.color = desc.color;

  // Naast elkaar, met wat ruimte ertussen (stoelen: 10 cm, de rest 30 cm)
  const gap = def?.id === 'stoel' || def?.id === 'bureaustoel' ? 0.1 : 0.3;
  const total = desc.count * w + (desc.count - 1) * gap;
  const spot = freeSpot(ctx, total, d);
  const taken = new Set<string>();
  const out: Obj[] = [];
  for (let i = 0; i < desc.count; i++) {
    const nm = ctx.nextName(name, taken);
    taken.add(nm);
    out.push({
      id: newId(),
      name: nm,
      x: spot.x + i * (w + gap),
      z: spot.z,
      y: ctx.level.y,
      w,
      d,
      h,
      rot: 0,
      color: '#c8c2b6',
      level: ctx.level.id,
      ...base,
    } as Obj);
  }
  return out;
}

/** Een plek in het midden van het beeld waar nog niets staat (anders iets opzij). */
export function freeSpot(ctx: Pick<Context, 'objects' | 'level' | 'at'>, w: number, d: number): { x: number; z: number } {
  const others = ctx.objects
    .filter((o) => (o.level ?? 'L0') === ctx.level.id && o.kind !== 'floor' && o.kind !== 'roof' && !(o.h <= 0))
    .map((o) => box(o));
  const snap = (v: number) => Math.round(v * 20) / 20;
  const free = (x: number, z: number) => others.every((b) => x + w <= b.x0 + 0.05 || x >= b.x1 - 0.05 || z + d <= b.z0 + 0.05 || z >= b.z1 - 0.05);
  const x0 = snap(ctx.at.x - w / 2);
  const z0 = snap(ctx.at.z - d / 2);
  // In een spiraal naar buiten zoeken, in stappen van 50 cm
  for (let r = 0; r < 40; r++)
    for (let i = -r; i <= r; i++)
      for (const [dx, dz] of [[i, -r], [i, r], [-r, i], [r, i]])
        if (free(x0 + dx * 0.5, z0 + dz * 0.5)) return { x: x0 + dx * 0.5, z: z0 + dz * 0.5 };
  return { x: x0, z: z0 };
}

function box(o: Obj) {
  const c = Math.abs(Math.cos(o.rot)), s = Math.abs(Math.sin(o.rot));
  const hw = (o.w * c + o.d * s) / 2, hd = (o.w * s + o.d * c) / 2;
  const cx = o.x + o.w / 2, cz = o.z + o.d / 2;
  return { x0: cx - hw, x1: cx + hw, z0: cz - hd, z1: cz + hd };
}

/** Alle woorden die we kennen, voor de hulp onder het invulveld. */
export function knownWords(): string[] {
  return FURNITURE.map((f) => ITEM_WORDS[f.id]?.[0] ?? f.id);
}
