// Bewerken van een selectie: kopiëren/plakken, spiegelen en herhalen (een reeks kopieën).
// De rekenfuncties zijn los van de store, zodat ze te testen zijn.
import { center, keyPoints } from './geometry';
import { newId, type FaceId, type Level, type Obj, type Store } from './store';
import { t } from '../i18n';

export type MirrorAxis = 'x' | 'z';

/** Een kopie met nieuwe id's (ook voor deuren en ramen), los van de plattegrond. */
export function cloneObj(o: Obj, name = o.name): Obj {
  const c: Obj = { ...o, id: newId(), name };
  delete c.fromPlan; // anders verdwijnt de kopie bij opnieuw doorsturen van de plattegrond
  if (o.openings) c.openings = o.openings.map((op) => ({ ...op, id: newId() }));
  if (o.pts) c.pts = o.pts.map((p) => [p[0], p[1]] as [number, number]);
  if (o.faces) c.faces = { ...o.faces };
  return c;
}

/** Omhullende (in wereldcoördinaten) van een aantal objecten. */
export function boundsOf(objs: Obj[]) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objs)
    for (const k of keyPoints(o)) {
      x0 = Math.min(x0, k.v.x);
      x1 = Math.max(x1, k.v.x);
      z0 = Math.min(z0, k.v.z);
      z1 = Math.max(z1, k.v.z);
    }
  return { x0, x1, z0, z1 };
}

const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Spiegelt objecten in een lijn door het midden van de selectie: 'x' = links en
 * rechts wisselen, 'z' = voor en achter wisselen. Een object zelf kan niet
 * "binnenstebuiten", dus we kiezen per soort de draaiing die klopt:
 * - muren, trappen, vrije vormen: de lengterichting spiegelt mee (deuren en ramen
 *   blijven op dezelfde plek in de muur), de hoekpunten van een vrije vorm ook;
 * - meubels, modellen, lessenaarsdaken: de voorkant spiegelt mee.
 */
export function mirrorObjects(objs: Obj[], axis: MirrorAxis): Obj[] {
  if (!objs.length) return [];
  const b = boundsOf(objs);
  const mx = (b.x0 + b.x1) / 2;
  const mz = (b.z0 + b.z1) / 2;
  return objs.map((o) => {
    const c = center(o);
    const cx = axis === 'x' ? 2 * mx - c.x : c.x;
    const cz = axis === 'z' ? 2 * mz - c.z : c.z;
    // Lengterichting (lokale x) spiegelt mee
    let rot = axis === 'x' ? Math.PI - o.rot : -o.rot;
    const out: Obj = { ...o, x: cx - o.w / 2, z: cz - o.d / 2 };
    const frontMatters = o.kind === 'furniture' || o.kind === 'model' || (o.kind === 'roof' && o.roof === 'shed');
    if (frontMatters) rot += Math.PI; // dan spiegelt de voorkant (lokale z) mee
    else if (o.pts) out.pts = o.pts.map(([px, pz]) => [px, -pz] as [number, number]);
    if (o.kind === 'stair' && (o.rail === 'left' || o.rail === 'right')) out.rail = o.rail === 'left' ? 'right' : 'left';
    // Vlakken met een eigen kleur: de kant die omdraait, wisselt van naam
    if (o.faces && o.shape === 'box') {
      const swap: [FaceId, FaceId] = frontMatters ? ['left', 'right'] : ['front', 'back'];
      const f = { ...o.faces };
      [f[swap[0]], f[swap[1]]] = [o.faces[swap[1]], o.faces[swap[0]]];
      for (const k of swap) if (!f[k]) delete f[k];
      out.faces = f;
    }
    if (o.shape === 'cylinder') rot = o.rot;
    out.rot = norm(rot);
    return out;
  });
}

/** count kopieën, elk dx/dz verder dan de vorige. */
export function repeatObjects(objs: Obj[], count: number, dx: number, dz: number, taken: (name: string) => string = (n) => n): Obj[] {
  const out: Obj[] = [];
  for (let i = 1; i <= count; i++)
    for (const o of objs) out.push({ ...cloneObj(o, taken(o.name)), x: o.x + dx * i, z: o.z + dz * i });
  return out;
}

/**
 * Plakken: op de actieve verdieping. Komt het van een andere verdieping, dan op
 * precies dezelfde plek (handig om een verdieping te herhalen); anders iets verschoven.
 */
export function pasteObjects(clip: Obj[], levels: Level[], active: string, shift: number, taken: (name: string) => string = (n) => n): Obj[] {
  const ly = (id?: string) => levels.find((l) => l.id === id)?.y ?? 0;
  const target = ly(active);
  return clip.map((o) => {
    const c = cloneObj(o, taken(o.name));
    const same = (o.level ?? 'L0') === active;
    return {
      ...c,
      level: active,
      y: Math.max(0, o.y + target - ly(o.level)),
      x: o.x + (same ? shift : 0),
      z: o.z + (same ? shift : 0),
    };
  });
}

// ---------------------------------------------------------------- met de store

let clipboard: Obj[] = [];
let pasteCount = 0;

/** Uniek-namen-maker voor een reeks nieuwe objecten. */
function namer(store: Store) {
  const taken = new Set<string>();
  return (name: string) => {
    const n = store.nextName(name, taken);
    taken.add(n);
    return n;
  };
}

export function hasClipboard() {
  return clipboard.length > 0;
}

/** Kopieert de selectie. Geeft het aantal terug. */
export function copySelection(store: Store): number {
  const objs = store.selectedObjects();
  if (!objs.length) return 0;
  clipboard = objs.map((o) => ({ ...o }));
  pasteCount = 0;
  return objs.length;
}

export function cutSelection(store: Store): number {
  const n = copySelection(store);
  if (n) store.remove(store.state.selected);
  return n;
}

export function paste(store: Store): number {
  if (!clipboard.length) return 0;
  pasteCount++;
  const s = store.state;
  const objs = pasteObjects(clipboard, s.levels, s.activeLevel, pasteCount * 0.5, namer(store));
  store.add(...objs);
  return objs.length;
}

export function mirrorSelection(store: Store, axis: MirrorAxis) {
  const objs = store.selectedObjects();
  if (!objs.length) return;
  const m = new Map(mirrorObjects(objs, axis).map((o) => [o.id, o]));
  store.updateMany([...m.keys()], (o) => m.get(o.id) ?? o);
}

export function repeatSelection(store: Store, count: number, dx: number, dz: number): number {
  const objs = store.selectedObjects();
  if (!objs.length || count < 1) return 0;
  const copies = repeatObjects(objs, Math.min(100, Math.round(count)), dx, dz, namer(store));
  store.add(...copies);
  return copies.length;
}

/** Standaardafstand voor herhalen: de breedte van de selectie plus wat ruimte. */
export function defaultStep(objs: Obj[]) {
  const b = boundsOf(objs);
  return { dx: Math.round((b.x1 - b.x0 + 0.5) * 100) / 100, dz: 0 };
}

export const editMessages = {
  copied: (n: number) => (n === 1 ? t('1 object gekopieerd. Plak met Ctrl+V.') : t('{n} objecten gekopieerd. Plak met Ctrl+V.', { n })),
  cut: (n: number) => (n === 1 ? t('1 object geknipt. Plak met Ctrl+V.') : t('{n} objecten geknipt. Plak met Ctrl+V.', { n })),
  pasted: (n: number) => (n === 1 ? t('1 object geplakt.') : t('{n} objecten geplakt.', { n })),
  empty: () => t('Er is nog niets gekopieerd. Selecteer iets en druk op Ctrl+C.'),
};
