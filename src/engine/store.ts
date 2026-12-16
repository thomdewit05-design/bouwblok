import { t, n_ } from '../i18n';
import { normalizePlans, type FloorPlan } from './plan';

// Het model: alle objecten, hulplijnen, de selectie, het actieve gereedschap
// en de ongedaan-maken-geschiedenis. React en de 3D-viewport lezen hieruit.

export type ToolId =
  | 'select'
  | 'line'
  | 'rect'
  | 'circle'
  | 'pushpull'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'measure'
  | 'paint'
  | 'wall'
  | 'room'
  | 'opening'
  | 'roof'
  | 'stair'
  | 'place';

export type Shape = 'box' | 'cylinder' | 'poly';

/** Bouwdelen hebben een soort; gewone vormen niet. */
export type ObjKind = 'wall' | 'floor' | 'roof' | 'stair' | 'furniture' | 'model';
/**
 * Vlakken van een object, in zijn eigen (lokale) richtingen. Bij een muur zijn
 * front en back de twee kanten (binnen en buiten), left/right de kopse kanten.
 */
export type FaceId = 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back' | 'side';
export const FACE_IDS: FaceId[] = ['top', 'bottom', 'left', 'right', 'front', 'back', 'side'];
/** Eigen kleur of materiaal van één vlak. */
export interface FacePaint {
  color: string;
  material?: string;
}

/** Aan welke kant een trap een leuning heeft (gezien als je naar boven loopt). */
export type RailSide = 'none' | 'left' | 'right' | 'both';
export type RoofType = 'flat' | 'gable' | 'shed';
export type OpeningType = 'door' | 'window';

/**
 * Een deur of raam in een muur. x = afstand van het begin van de muur
 * (lokaal links) tot de linkerkant van de opening; y = hoogte van de
 * onderkant boven de onderkant van de muur (borstwering).
 */
export interface Opening {
  id: string;
  type: OpeningType;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Een verdieping: alles wat je tekent, komt op de actieve verdieping. */
export interface Level {
  id: string;
  name: string;
  y: number; // vloerhoogte
  h: number; // verdiepingshoogte (= standaard muurhoogte)
}

/** Instellingen van de bouwgereedschappen (Muur, Kamer, Deur/raam, Dak). */
export interface BuildSettings {
  wallT: number;
  wallH: number;
  openingType: OpeningType;
  doorW: number;
  doorH: number;
  windowW: number;
  windowH: number;
  windowSill: number;
  roofType: RoofType;
  roofPitch: number; // graden
  roofOverhang: number;
  stairW: number;
  stairGoing: number; // aantrede (diepte van een trede)
  stairRail: RailSide;
}

export const DEFAULT_BUILD: BuildSettings = {
  wallT: 0.2,
  wallH: 2.8,
  openingType: 'door',
  doorW: 0.9,
  doorH: 2.1,
  windowW: 1.2,
  windowH: 1.2,
  windowSill: 0.9,
  roofType: 'gable',
  roofPitch: 35,
  roofOverhang: 0.3,
  stairW: 0.9,
  stairGoing: 0.23,
  stairRail: 'right',
};

// Opgeslagen naam (data): blijft Nederlands, toon hem met t(level.name).
export const BASE_LEVEL: Level = { id: 'L0', name: n_('Begane grond'), y: 0, h: 2.8 };

/**
 * Een object is een blok, cilinder of veelhoek. h = 0 betekent een plat vlak.
 * x/z/w/d beschrijven de omhullende rechthoek (alsof het object niet gedraaid
 * is); het object draait (rot) om het midden daarvan.
 */
export interface Obj {
  id: string;
  name: string;
  shape: Shape;
  x: number; // hoek met de kleinste x, als het object niet gedraaid zou zijn (meter)
  y: number; // onderkant boven de grond
  z: number; // hoek met de kleinste z, als het object niet gedraaid zou zijn
  w: number; // breedte (x-richting)
  d: number; // diepte (z-richting)
  h: number; // hoogte
  rot: number; // draaiing om de verticale as, in radialen
  color: string;
  /** Alleen bij een veelhoek: hoekpunten tussen -0,5 en 0,5, geschaald met w en d. */
  pts?: [number, number][];
  kind?: ObjKind;
  /** Alleen bij een muur: deuren en ramen (lengte = w, dikte = d). */
  openings?: Opening[];
  /** Alleen bij een dak. Nok/helling loopt langs de lokale x-as. */
  roof?: RoofType;
  /** Id van de verdieping. */
  level?: string;
  /** Materiaal met structuur (zie materials.ts); anders alleen de kleur. */
  material?: string;
  /** Alleen bij een meubel: welk meubel uit de bibliotheek. */
  item?: string;
  /** Alleen bij een geïmporteerd model: id in assets. */
  asset?: string;
  /**
   * Alleen bij een trap: loopt omhoog langs de lokale x-as (w = lengte, d = breedte,
   * h = totale hoogte). steps = aantal treden (anders zelf berekend), rail = leuning.
   */
  steps?: number;
  rail?: RailSide;
  /** Vlakken met een eigen kleur of materiaal (verven per vlak). */
  faces?: Partial<Record<FaceId, FacePaint>>;
  /** Gemaakt vanuit de plattegrond van deze verdieping (wordt vervangen bij opnieuw doorsturen). */
  fromPlan?: string;
}

/** Een bewaard camerastandpunt voor renders. */
export interface CameraView {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

/** Een geïmporteerd 3D-bestand (.glb), als base64 bewaard in het ontwerp. */
export interface Asset {
  name: string;
  data: string;
  /** 'material' = eigen materiaal (foto), anders een 3D-model. */
  kind?: 'material' | 'model';
  /** Eigen materiaal: hoeveel meter de foto in het echt beslaat. */
  size?: number;
  roughness?: number;
  /** Eigen materiaal: diepte van het reliëf, 0 (plat) tot 1 (diep). */
  relief?: number;
  /** Eigen materiaal: hoog en laag omgedraaid. */
  reliefInvert?: boolean;
}

/** Hulppunt met twee hulplijnen erdoor (langs de rode en de groene as). */
export interface Guide {
  id: string;
  x: number;
  y: number;
  z: number;
}

interface Snapshot {
  objects: Obj[];
  guides: Guide[];
  levels: Level[];
}

interface Saved extends Snapshot {
  assets: Record<string, Asset>;
  views: CameraView[];
  plans: Record<string, FloorPlan>;
}

export function normalizeViews(raw: unknown): CameraView[] {
  if (!Array.isArray(raw)) return [];
  const vec = (v: unknown): [number, number, number] | null =>
    Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)) ? [v[0], v[1], v[2]] : null;
  return raw.flatMap((r) => {
    const pos = vec(r?.pos);
    const target = vec(r?.target);
    if (!pos || !target) return [];
    return [{ id: typeof r.id === 'string' ? r.id : newId(), name: typeof r.name === 'string' ? r.name : t('Standpunt'), pos, target, fov: num(r.fov, 45) }];
  });
}

export interface UIState {
  objects: Obj[];
  guides: Guide[];
  levels: Level[];
  activeLevel: string;
  hiddenLevels: string[];
  build: BuildSettings;
  /** Gekozen materiaal bij Verf (null = alleen kleur). */
  paintMaterial: string | null;
  /** Gekozen meubel bij Meubels. */
  placeItem: string;
  assets: Record<string, Asset>;
  views: CameraView[];
  /** Plattegrond per verdieping (id). */
  plans: Record<string, FloorPlan>;
  selected: string[];
  tool: ToolId;
  hint: string;
  measureLabel: string;
  measureLive: string;
  canUndo: boolean;
  canRedo: boolean;
  paintColor: string;
  fileName: string | null;
  dirty: boolean;
  /** Tussentijds bewaren in de browser lukte niet (bijv. opslag vol). */
  saveError: boolean;
}

const SAVE_KEY = 'bouwblok-model-v1';
const MAX_HISTORY = 200;

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/** Maakt van onbekende data een geldig object (ook voor oude of kapotte bestanden). */
export function normalizeObj(raw: unknown): Obj | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const w = num(o.w);
  const d = num(o.d);
  if (w <= 0 || d <= 0) return null;
  let shape: Shape = o.shape === 'cylinder' ? 'cylinder' : o.shape === 'poly' ? 'poly' : 'box';
  let pts: [number, number][] | undefined;
  if (shape === 'poly') {
    pts = Array.isArray(o.pts)
      ? (o.pts as unknown[])
          .filter((p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
          .map((p) => [p[0], p[1]] as [number, number])
      : [];
    if (pts.length < 3) return null;
  }
  return {
    id: typeof o.id === 'string' ? o.id : newId(),
    name: typeof o.name === 'string' ? o.name : t('Vorm'),
    shape,
    x: num(o.x),
    y: Math.max(0, num(o.y)),
    z: num(o.z),
    w,
    d,
    h: Math.max(0, num(o.h)),
    rot: num(o.rot),
    color: typeof o.color === 'string' ? o.color : '#d8d2c4',
    ...(pts ? { pts } : {}),
    ...normalizeBuildPart(o),
  };
}

function normalizeBuildPart(o: Record<string, unknown>): Partial<Obj> {
  const out: Partial<Obj> = { level: typeof o.level === 'string' ? o.level : BASE_LEVEL.id };
  if (['wall', 'floor', 'roof', 'stair', 'furniture', 'model'].includes(o.kind as string)) out.kind = o.kind as ObjKind;
  if (typeof o.material === 'string') out.material = o.material;
  if (o.faces && typeof o.faces === 'object') {
    const faces: Partial<Record<FaceId, FacePaint>> = {};
    for (const f of FACE_IDS) {
      const v = (o.faces as Record<string, unknown>)[f] as Record<string, unknown> | undefined;
      if (v && typeof v.color === 'string') faces[f] = { color: v.color, ...(typeof v.material === 'string' ? { material: v.material } : {}) };
    }
    if (Object.keys(faces).length) out.faces = faces;
  }
  if (out.kind === 'furniture') out.item = typeof o.item === 'string' ? o.item : 'bank';
  if (out.kind === 'model' && typeof o.asset === 'string') out.asset = o.asset;
  if (out.kind === 'wall' && Array.isArray(o.openings)) {
    out.openings = (o.openings as Record<string, unknown>[])
      .filter((x) => x && typeof x === 'object' && num(x.w) > 0 && num(x.h) > 0)
      .map((x) => ({
        id: typeof x.id === 'string' ? x.id : newId(),
        type: x.type === 'window' ? 'window' : 'door',
        x: num(x.x),
        y: Math.max(0, num(x.y)),
        w: num(x.w),
        h: num(x.h),
      }));
  }
  if (typeof o.fromPlan === 'string') out.fromPlan = o.fromPlan;
  if (out.kind === 'stair') {
    out.rail = o.rail === 'none' || o.rail === 'left' || o.rail === 'both' ? o.rail : 'right';
    if (typeof o.steps === 'number' && o.steps >= 2 && o.steps <= 60) out.steps = Math.round(o.steps);
  }
  if (out.kind === 'roof') out.roof = o.roof === 'flat' || o.roof === 'shed' ? o.roof : 'gable';
  return out;
}

export function normalizeAssets(raw: unknown): Record<string, Asset> {
  const out: Record<string, Asset> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, a] of Object.entries(raw as Record<string, { name?: unknown; data?: unknown }>)) {
    if (a && typeof a.data === 'string') {
      const r = a as { kind?: unknown; size?: unknown; roughness?: unknown; relief?: unknown; reliefInvert?: unknown };
      out[id] = {
        name: typeof a.name === 'string' ? a.name : t('Model'),
        data: a.data,
        ...(r.kind === 'material'
          ? {
              kind: 'material' as const,
              size: num(r.size, 1) > 0 ? num(r.size, 1) : 1,
              roughness: num(r.roughness, 0.85),
              ...(typeof r.relief === 'number' ? { relief: Math.min(1, Math.max(0, num(r.relief))) } : {}),
              ...(r.reliefInvert === true ? { reliefInvert: true } : {}),
            }
          : {}),
      };
    }
  }
  return out;
}

export function normalizeLevels(raw: unknown): Level[] {
  if (!Array.isArray(raw)) return [{ ...BASE_LEVEL }];
  const list = raw
    .filter((l) => l && typeof l === 'object' && typeof l.id === 'string')
    .map((l) => ({
      id: l.id as string,
      name: typeof l.name === 'string' ? l.name : t('Verdieping'),
      y: num(l.y),
      h: num(l.h, 2.8) > 0 ? num(l.h, 2.8) : 2.8,
    }))
    .sort((a, b) => a.y - b.y);
  return list.length ? list : [{ ...BASE_LEVEL }];
}

export function normalizeList(raw: unknown): Obj[] {
  return Array.isArray(raw) ? raw.map(normalizeObj).filter((o): o is Obj => o !== null) : [];
}

export function normalizeGuides(raw: unknown): Guide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((g) => g && typeof g === 'object')
    .map((g) => ({ id: typeof g.id === 'string' ? g.id : newId(), x: num(g.x), y: Math.max(0, num(g.y)), z: num(g.z) }));
}

/** Een fout in de plattegronden mag nooit de rest van het ontwerp kosten. */
function safePlans(raw: unknown): Record<string, FloorPlan> {
  try {
    return normalizePlans(raw);
  } catch (e) {
    console.warn('Plattegronden konden niet geladen worden', e);
    return {};
  }
}

function loadSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? '[]');
    // Oude versie bewaarde alleen een lijst met objecten
    if (Array.isArray(raw)) return { objects: normalizeList(raw), guides: [], levels: [{ ...BASE_LEVEL }], assets: {}, views: [], plans: {} };
    return {
      objects: normalizeList(raw?.objects),
      guides: normalizeGuides(raw?.guides),
      levels: normalizeLevels(raw?.levels),
      assets: normalizeAssets(raw?.assets),
      views: normalizeViews(raw?.views),
      plans: safePlans(raw?.plans),
    };
  } catch {
    return { objects: [], guides: [], levels: [{ ...BASE_LEVEL }], assets: {}, views: [], plans: {} };
  }
}

export class Store {
  state: UIState;

  private listeners = new Set<() => void>();
  private past: Snapshot[] = [];
  private future: Snapshot[] = [];
  private txBase: Obj[] | null = null;

  constructor() {
    const saved = loadSaved();
    this.state = {
      objects: saved.objects,
      guides: saved.guides,
      levels: saved.levels,
      activeLevel: saved.levels[0].id,
      hiddenLevels: [],
      build: { ...DEFAULT_BUILD },
      paintMaterial: null,
      placeItem: 'bank',
      assets: saved.assets,
      views: saved.views,
      plans: saved.plans,
      selected: [],
      tool: 'rect',
      hint: '',
      measureLabel: 'Maat',
      measureLive: '',
      canUndo: false,
      canRedo: false,
      paintColor: '#b5835a',
      fileName: null,
      dirty: false,
      saveError: false,
    };
  }

  getState = () => this.state;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  set(patch: Partial<UIState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  // ---------------------------------------------------------------- selectie

  select(ids: string[]) {
    this.set({ selected: ids });
  }

  isSelected(id: string) {
    return this.state.selected.includes(id);
  }

  /** De geselecteerde objecten, in de volgorde van het model. */
  selectedObjects(): Obj[] {
    const sel = new Set(this.state.selected);
    return this.state.objects.filter((o) => sel.has(o.id));
  }

  // ---------------------------------------------------------------- wijzigen

  /** Een blijvende wijziging, met een stap in de geschiedenis. */
  commit(objects: Obj[], extra: Partial<UIState> = {}) {
    this.pushHistory(this.snapshot());
    this.set({ objects, ...extra, canUndo: true, canRedo: false, dirty: true });
    this.save();
  }

  commitGuides(guides: Guide[]) {
    this.pushHistory(this.snapshot());
    this.set({ guides, canUndo: true, canRedo: false, dirty: true });
    this.save();
  }

  /** Start een wijziging die live wordt getoond (bijv. optrekken met de muis). */
  begin() {
    this.txBase = this.state.objects;
  }

  /** Tussenstand tonen zonder geschiedenis. */
  preview(objects: Obj[]) {
    this.set({ objects });
  }

  /** Rond een live wijziging af: bewaren of terugdraaien. */
  end(keep: boolean) {
    const base = this.txBase;
    if (!base) return;
    this.txBase = null;
    if (keep && base !== this.state.objects) {
      this.pushHistory({ ...this.snapshot(), objects: base });
      this.set({ canUndo: true, canRedo: false, dirty: true });
      this.save();
    } else if (!keep) {
      this.restore({ ...this.snapshot(), objects: base });
    }
  }

  undo() {
    if (this.txBase) return;
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(this.snapshot());
    this.restore(prev, true);
    this.save();
  }

  redo() {
    if (this.txBase) return;
    const next = this.future.pop();
    if (!next) return;
    this.past.push(this.snapshot());
    this.restore(next, true);
    this.save();
  }

  /** Vervangt het hele model (nieuw of geopend bestand). Wist de geschiedenis. */
  load(
    objects: Obj[],
    guides: Guide[],
    fileName: string | null,
    levels: Level[] = [{ ...BASE_LEVEL }],
    assets: Record<string, Asset> = {},
    views: CameraView[] = [],
    plans: Record<string, FloorPlan> = {},
  ) {
    this.txBase = null;
    this.past = [];
    this.future = [];
    this.set({
      objects,
      guides,
      levels,
      assets,
      views,
      plans,
      activeLevel: levels[0].id,
      hiddenLevels: [],
      selected: [],
      fileName,
      dirty: false,
      canUndo: false,
      canRedo: false,
    });
    this.save();
  }

  markSaved(fileName: string) {
    this.set({ fileName, dirty: false });
  }

  /** Voegt objecten toe (op de actieve verdieping, als er geen is opgegeven) en selecteert ze. */
  add(...objs: Obj[]) {
    const lv = this.state.activeLevel;
    const list = objs.map((o) => (o.level ? o : { ...o, level: lv }));
    this.commit([...this.state.objects, ...list], { selected: list.map((o) => o.id) });
  }

  /** Bewaart een geïmporteerd bestand (niet in de ongedaan-maken-geschiedenis: het blijft gewoon bestaan). */
  addAsset(id: string, asset: Asset) {
    this.set({ assets: { ...this.state.assets, [id]: asset } });
  }

  /** Een eigen materiaal toevoegen (wordt meteen bewaard). */
  addMaterialAsset(id: string, asset: Asset) {
    this.set({ assets: { ...this.state.assets, [id]: { ...asset, kind: 'material' } }, dirty: true });
    this.save();
  }

  /** Een eigen materiaal weghalen (objecten die het gebruiken, krijgen weer hun kleur). */
  /** Het reliëf van een eigen materiaal aanpassen (diepte 0–1, hoog/laag omdraaien). */
  setMaterialRelief(id: string, relief: number, invert: boolean) {
    const a = this.state.assets[id];
    if (!a || a.kind !== 'material') return;
    const r = Math.min(1, Math.max(0, relief));
    if (a.relief === r && !!a.reliefInvert === invert) return;
    this.set({ assets: { ...this.state.assets, [id]: { ...a, relief: r, reliefInvert: invert } }, dirty: true });
    this.save();
  }

  removeAsset(id: string) {
    const { [id]: _gone, ...rest } = this.state.assets;
    void _gone;
    this.set({ assets: rest, dirty: true });
    this.save();
  }

  /** Alleen de bestanden die nog door een object gebruikt worden. */
  usedAssets(): Record<string, Asset> {
    const used = new Set(this.state.objects.map((o) => o.asset).filter(Boolean));
    // Eigen materialen blijven altijd bewaard (ook als ze nu nergens op zitten)
    return Object.fromEntries(Object.entries(this.state.assets).filter(([id, a]) => used.has(id) || a.kind === 'material'));
  }

  /** Camerastandpunten (niet in ongedaan maken: het zijn geen wijzigingen aan het ontwerp). */
  setViews(views: CameraView[]) {
    this.set({ views, dirty: true });
    this.save();
  }

  /** Plattegrond van een verdieping bewaren (heeft een eigen ongedaan-maken in de editor). */
  setPlan(levelId: string, plan: FloorPlan) {
    this.set({ plans: { ...this.state.plans, [levelId]: plan }, dirty: true });
    this.save();
  }

  /**
   * Plattegrond naar 3D: de eerder vanuit deze plattegrond gemaakte objecten
   * worden vervangen. Eén stap in ongedaan maken.
   */
  replaceFromPlan(levelId: string, objs: Obj[]) {
    const keep = this.state.objects.filter((o) => o.fromPlan !== levelId);
    this.commit([...keep, ...objs], { selected: [] });
  }

  setBuild(patch: Partial<BuildSettings>) {
    this.set({ build: { ...this.state.build, ...patch } });
  }

  // ---------------------------------------------------------------- verdiepingen

  activeLevelObj(): Level {
    return this.state.levels.find((l) => l.id === this.state.activeLevel) ?? this.state.levels[0];
  }

  setActiveLevel(id: string) {
    const lv = this.state.levels.find((l) => l.id === id);
    if (!lv) return;
    this.set({
      activeLevel: id,
      hiddenLevels: this.state.hiddenLevels.filter((h) => h !== id),
      selected: [],
      build: { ...this.state.build, wallH: lv.h },
    });
  }

  toggleLevel(id: string) {
    const hidden = this.state.hiddenLevels;
    if (id === this.state.activeLevel) return; // de actieve verdieping is altijd zichtbaar
    this.set({ hiddenLevels: hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id] });
  }

  /** Nieuwe verdieping bovenop de hoogste; wordt meteen de actieve. */
  addLevel() {
    const levels = this.state.levels;
    const top = levels[levels.length - 1];
    const n = levels.length;
    const lv: Level = { id: newId(), name: t('{n}e verdieping', { n }), y: top.y + top.h, h: top.h };
    this.pushHistory(this.snapshot());
    this.set({ levels: [...levels, lv], canUndo: true, canRedo: false, dirty: true });
    this.save();
    this.setActiveLevel(lv.id);
  }

  /** Verwijdert een verdieping met alles wat erop staat. */
  removeLevel(id: string) {
    const levels = this.state.levels;
    if (levels.length <= 1) return;
    const rest = levels.filter((l) => l.id !== id);
    this.pushHistory(this.snapshot());
    this.set({
      levels: rest,
      objects: this.state.objects.filter((o) => o.level !== id),
      selected: [],
      canUndo: true,
      canRedo: false,
      dirty: true,
    });
    this.save();
    if (this.state.activeLevel === id) this.setActiveLevel(rest[rest.length - 1].id);
  }

  update(id: string, patch: Partial<Obj>) {
    this.commit(this.state.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }

  /** Past een functie toe op een aantal objecten, als één stap. */
  updateMany(ids: string[], fn: (o: Obj) => Obj) {
    const set = new Set(ids);
    this.commit(this.state.objects.map((o) => (set.has(o.id) ? fn(o) : o)));
  }

  remove(ids: string[]) {
    const set = new Set(ids);
    this.commit(
      this.state.objects.filter((o) => !set.has(o.id)),
      { selected: this.state.selected.filter((id) => !set.has(id)) },
    );
  }

  find(id: string | null | undefined) {
    return id ? this.state.objects.find((o) => o.id === id) : undefined;
  }

  nextName(prefix: string, taken: Set<string> = new Set()) {
    const base = prefix.replace(/ \d+$/, '');
    const names = new Set([...this.state.objects.map((o) => o.name), ...taken]);
    let n = 1;
    while (names.has(`${base} ${n}`)) n++;
    return `${base} ${n}`;
  }

  // ---------------------------------------------------------------- intern

  private snapshot(): Snapshot {
    return { objects: this.state.objects, guides: this.state.guides, levels: this.state.levels };
  }

  private restore(s: Snapshot, history = false) {
    const alive = new Set(s.objects.map((o) => o.id));
    const active = s.levels.some((l) => l.id === this.state.activeLevel) ? this.state.activeLevel : s.levels[0].id;
    this.set({
      objects: s.objects,
      guides: s.guides,
      levels: s.levels,
      activeLevel: active,
      selected: this.state.selected.filter((id) => alive.has(id)),
      ...(history ? { canUndo: this.past.length > 0, canRedo: this.future.length > 0, dirty: true } : {}),
    });
  }

  private pushHistory(s: Snapshot) {
    this.past.push(s);
    if (this.past.length > MAX_HISTORY) this.past.shift();
    this.future = [];
  }

  private save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...this.snapshot(), assets: this.usedAssets(), views: this.state.views, plans: this.state.plans }));
      if (this.state.saveError) queueMicrotask(() => this.set({ saveError: false }));
    } catch {
      // Opslag vol of niet beschikbaar: laten zien, zodat iemand op tijd zelf opslaat
      if (!this.state.saveError) queueMicrotask(() => this.set({ saveError: true }));
    }
  }
}

export function newId() {
  return crypto.randomUUID();
}

export const store = new Store();
