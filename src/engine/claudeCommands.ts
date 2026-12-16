// De opdrachten die Claude (via de koppeling met de Claude-app) in Bouwblok kan
// uitvoeren. Elke opdracht krijgt eenvoudige gegevens (meters, graden) en geeft
// een antwoord terug dat Claude kan lezen. Alles gaat via de store, dus je ziet
// het meteen gebeuren en Ongedaan maken werkt gewoon.
import { objectsFor, parseDescription } from './describe';
import { center, footprint, openingProblem, roofHeight, stairLength, toWorld, wallBetween, WALL_COLOR } from './geometry';
import { FURNITURE, findFurniture } from './library';
import { allMaterials, findMaterial } from './materials';
import { emptyPlan, findRooms, planToObjects, type FloorPlan, type Pt } from './plan';
import { FACE_IDS, newId, store, type FaceId, type Level, type Obj, type RoofType } from './store';
import { t } from '../i18n';
import type { Viewport } from './Viewport';

type Args = Record<string, unknown>;
export type CommandResult = { text: string } | { text: string; image: string };

const deg = (r: number) => Math.round(((r * 180) / Math.PI) * 10) / 10;
const rad = (d: number) => (d * Math.PI) / 180;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

class CmdError extends Error {}
const fail = (msg: string): never => {
  throw new CmdError(msg);
};

function num(a: Args, key: string, fallback?: number, min = -1e4, max = 1e4): number {
  const v = a[key];
  if (v === undefined || v === null) {
    if (fallback === undefined) fail(`'${key}' ontbreekt (een getal in meter).`);
    return fallback!;
  }
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : (v as number);
  if (typeof n !== 'number' || !Number.isFinite(n)) fail(`'${key}' moet een getal zijn.`);
  if (n < min || n > max) fail(`'${key}' moet tussen ${min} en ${max} liggen.`);
  return n;
}

function pt(a: unknown, what: string): Pt {
  if (!Array.isArray(a) || a.length < 2 || !a.every((v) => typeof v === 'number' && Number.isFinite(v))) fail(`${what} moet [x, z] zijn (meter).`);
  return [(a as number[])[0], (a as number[])[1]];
}

function levelOf(a: Args): Level {
  const v = a.verdieping;
  const st = store.state;
  if (v === undefined || v === null || v === '') return store.activeLevelObj();
  if (typeof v === 'number') return st.levels[v] ?? fail(`Verdieping ${v} bestaat niet (0 = begane grond, er zijn er ${st.levels.length}).`);
  const s = String(v).toLowerCase();
  return st.levels.find((l) => l.id.toLowerCase() === s || l.name.toLowerCase() === s || t(l.name).toLowerCase() === s) ?? fail(`Verdieping '${v}' bestaat niet. Kies uit: ${st.levels.map((l) => `${l.id} (${t(l.name)})`).join(', ')}.`);
}

function findObj(id: unknown): Obj {
  const o = store.state.objects.find((x) => x.id === id || x.name === id);
  return o ?? fail(`Object '${String(id)}' bestaat niet. Gebruik ontwerp_bekijken voor de ids.`);
}

const COLORS: Record<string, string> = {
  wit: '#f2f0eb', zand: '#d8d2c4', beton: '#a7a9a8', hout: '#b5835a', 'donker hout': '#6e4a30', baksteen: '#a5523d',
  dakpan: '#7d3a2c', gras: '#6f9a5b', water: '#5b9bc4', blauw: '#5b84b1', geel: '#e2b84b', antraciet: '#3c4043',
  rood: '#b5483a', groen: '#6f9a5b', zwart: '#2b2d2f', grijs: '#a7a9a8', bruin: '#6e4a30', oranje: '#d9823b',
};
function color(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const s = String(v).trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return COLORS[s] ?? fail(`Kleur '${v}' ken ik niet. Gebruik #rrggbb of een van: ${Object.keys(COLORS).join(', ')}.`);
}

function material(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const s = String(v).toLowerCase();
  const m = allMaterials().find((x) => x.id === s || x.name.toLowerCase() === s || t(x.name).toLowerCase() === s);
  return m?.id ?? fail(`Materiaal '${v}' bestaat niet. Kies uit: ${allMaterials().map((x) => x.id).join(', ')}.`);
}

/** Een object zoals Claude het te zien krijgt: midden, maten, draaiing in graden. */
function describeObj(o: Obj) {
  const c = center(o);
  const out: Record<string, unknown> = {
    id: o.id,
    naam: o.name,
    soort: o.kind ?? (o.shape === 'cylinder' ? 'cilinder' : o.shape === 'poly' ? 'vrije vorm' : 'blok'),
    verdieping: o.level ?? 'L0',
    midden: [r3(c.x), r3(c.z)],
    onderkant_y: r3(o.y),
    breedte: r3(o.w),
    diepte: r3(o.d),
    hoogte: r3(o.h),
    draaiing: deg(o.rot),
  };
  if (o.kind === 'wall') {
    out.van = toWorld(o, -o.w / 2, 0).map(r3);
    out.naar = toWorld(o, o.w / 2, 0).map(r3);
    out.dikte = r3(o.d);
    delete out.breedte;
    delete out.diepte;
    out.lengte = r3(o.w);
    if (o.openings?.length)
      out.openingen = o.openings.map((op) => ({ id: op.id, type: op.type === 'door' ? 'deur' : 'raam', positie: r3(op.x + op.w / 2), breedte: r3(op.w), hoogte: r3(op.h), borstwering: r3(op.y) }));
  }
  if (o.item) out.meubel = o.item;
  if (o.roof) out.dak = o.roof;
  if (o.material) out.materiaal = o.material;
  else out.kleur = o.color;
  if (o.faces) out.vlakken = o.faces;
  return out;
}

// ------------------------------------------------------------------ opdrachten

export function runCommand(vp: Viewport, cmd: string, a: Args): Promise<CommandResult> | CommandResult {
  const st = store.state;
  switch (cmd) {
    case 'ontwerp_bekijken': {
      const lv = a.verdieping !== undefined ? levelOf(a) : null;
      const objs = st.objects.filter((o) => !lv || (o.level ?? 'L0') === lv.id);
      const plans = Object.fromEntries(
        st.levels.map((l) => [l.id, findRooms(st.plans[l.id] ?? emptyPlan()).map((r) => ({ naam: r.name, oppervlakte_m2: Math.round(r.area * 10) / 10, punt: r.at.map(r3) }))]),
      );
      return {
        text: JSON.stringify(
          {
            uitleg:
              'Maten in meter. x = naar rechts (oost), z = naar voren (zuid, naar de kijker in vooraanzicht), y = omhoog. "midden" is het midden van het grondvlak. draaiing in graden om de verticale as. Muren: van/naar = hartlijn.',
            bestand: st.fileName ?? 'Naamloos',
            verdiepingen: st.levels.map((l) => ({ id: l.id, naam: t(l.name), vloerhoogte: l.y, verdiepingshoogte: l.h, actief: l.id === st.activeLevel })),
            ruimtes: plans,
            geselecteerd: st.selected,
            objecten: objs.map(describeObj),
          },
          null,
          1,
        ),
      };
    }

    case 'schermafbeelding': {
      const view = String(a.aanzicht ?? 'huidig');
      const map: Record<string, Parameters<Viewport['setView']>[0]> = { iso: 'iso', '3d': 'iso', boven: 'top', voor: 'front', zij: 'side', alles: 'fit' };
      if (map[view]) vp.setView(map[view]);
      return new Promise((resolve, reject) =>
        // even wachten tot het nieuwe beeld getekend is
        setTimeout(() => vp.snapshotBase64(1).then((image) => resolve({ text: `Schermafbeelding (${view}).`, image }), reject), 120),
      );
    }

    case 'bibliotheek':
      return {
        text: JSON.stringify(
          {
            meubels: FURNITURE.map((f) => ({ id: f.id, naam: t(f.name), breedte: f.w, diepte: f.d, hoogte: f.h, groep: t(f.group) })),
            meubel_uitleg: 'Bij draaiing 0 staat de rugkant van een meubel aan de noordkant (kleine z) en kijkt het naar het zuiden (+z). Draaiing 90 = rug naar het westen, -90 = rug naar het oosten, 180 = rug naar het zuiden. Makkelijker: geef in meubel_plaatsen rug = noord/oost/zuid/west.',
            materialen: allMaterials().map((m) => ({ id: m.id, naam: t(m.name), groep: t(m.group), patroon_m: m.size })),
            kleuren: COLORS,
          },
          null,
          1,
        ),
      };

    case 'verdieping_toevoegen': {
      store.addLevel();
      const lv = store.activeLevelObj();
      if (a.hoogte !== undefined) {
        const h = num(a, 'hoogte', 2.8, 1.8, 6);
        store.set({ levels: store.state.levels.map((l) => (l.id === lv.id ? { ...l, h } : l)) });
      }
      return { text: `Verdieping ${lv.id} (${t(lv.name)}) toegevoegd op ${lv.y} m en actief gemaakt.` };
    }

    case 'verdieping_kiezen': {
      const lv = levelOf(a);
      store.setActiveLevel(lv.id);
      return { text: `Actieve verdieping: ${lv.id} (${t(lv.name)}).` };
    }

    case 'plattegrond_tekenen':
      return drawPlan(a);

    case 'kamer_maken': {
      const lv = levelOf(a);
      store.setActiveLevel(lv.id);
      const w = num(a, 'breedte', undefined, 0.5, 100);
      const d = num(a, 'diepte', undefined, 0.5, 100);
      const before = new Set(st.objects.map((o) => o.id));
      vp.makeRoom(w, d, { x: num(a, 'x'), z: num(a, 'z') });
      const made = store.state.objects.filter((o) => !before.has(o.id));
      return { text: `Kamer gemaakt (binnenmaat ${w} × ${d} m): ${made.map((o) => `${o.id} = ${o.name}`).join(', ')}.` };
    }

    case 'muur_maken': {
      const lv = levelOf(a);
      const p = pt(a.van, 'van');
      const q = pt(a.naar, 'naar');
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.05) fail('De muur is te kort.');
      const o: Obj = {
        id: newId(),
        name: store.nextName(t('Muur')),
        shape: 'box',
        kind: 'wall',
        ...wallBetween({ x: p[0], z: p[1] }, { x: q[0], z: q[1] }, num(a, 'dikte', st.build.wallT, 0.02, 1)),
        y: lv.y,
        h: num(a, 'hoogte', lv.h, 0.1, 20),
        color: color(a.kleur) ?? WALL_COLOR,
        openings: [],
        level: lv.id,
      };
      store.add(o);
      return { text: `Muur ${o.id} (${o.name}) gemaakt, ${r3(o.w)} m lang.` };
    }

    case 'deur_of_raam_plaatsen': {
      const wall = findObj(a.muur);
      if (wall.kind !== 'wall') fail(`'${wall.name}' is geen muur.`);
      const door = String(a.type ?? 'raam').toLowerCase().startsWith('d');
      const w = num(a, 'breedte', door ? st.build.doorW : st.build.windowW, 0.2, 10);
      const h = num(a, 'hoogte', door ? st.build.doorH : st.build.windowH, 0.2, 10);
      const y = door ? 0 : num(a, 'borstwering', st.build.windowSill, 0, 10);
      const pos = num(a, 'positie', wall.w / 2, 0, wall.w);
      const op = { id: newId(), type: door ? ('door' as const) : ('window' as const), x: pos - w / 2, y, w, h };
      const problem = openingProblem(wall, op);
      if (problem) fail(problem);
      store.update(wall.id, { openings: [...(wall.openings ?? []), op] });
      return { text: `${door ? 'Deur' : 'Raam'} ${op.id} geplaatst in ${wall.name}, midden op ${r3(pos)} m vanaf het begin (van) van de muur.` };
    }

    case 'meubel_plaatsen': {
      const def = findFurniture(String(a.meubel ?? '')) ?? fail(`Meubel '${String(a.meubel)}' bestaat niet. Gebruik bibliotheek voor de ids.`);
      const lv = levelOf(a);
      const w = num(a, 'breedte', def.w, 0.05, 30);
      const d = num(a, 'diepte', def.d, 0.05, 30);
      const rug = String(a.rug ?? '').toLowerCase();
      const rot = rug ? ({ noord: 0, n: 0, zuid: Math.PI, z: Math.PI, west: Math.PI / 2, w: Math.PI / 2, oost: -Math.PI / 2, o: -Math.PI / 2 } as Record<string, number>)[rug] ?? fail("'rug' moet noord, oost, zuid of west zijn.") : rad(num(a, 'draaiing', 0));
      const cx = num(a, 'x'), cz = num(a, 'z');
      const o: Obj = {
        id: newId(),
        name: store.nextName(t(def.name)),
        shape: 'box',
        kind: 'furniture',
        item: def.id,
        x: cx - w / 2,
        z: cz - d / 2,
        y: lv.y + num(a, 'y', 0, 0, 50),
        w,
        d,
        h: num(a, 'hoogte', def.h, 0.05, 30),
        rot,
        color: '#c8c2b6',
        level: lv.id,
      };
      store.add(o);
      return { text: `${o.name} (${o.id}) geplaatst, midden op [${r3(cx)}, ${r3(cz)}].${overlapNote(o)}` };
    }

    case 'vorm_maken': {
      const lv = levelOf(a);
      const cyl = String(a.vorm ?? 'blok').toLowerCase().startsWith('c');
      const w = num(a, 'breedte', 1, 0.01, 500), d = num(a, 'diepte', w, 0.01, 500);
      const cx = num(a, 'x'), cz = num(a, 'z');
      const o: Obj = {
        id: newId(),
        name: typeof a.naam === 'string' && a.naam ? a.naam : store.nextName(cyl ? t('Cilinder') : t('Blok')),
        shape: cyl ? 'cylinder' : 'box',
        x: cx - w / 2,
        z: cz - d / 2,
        y: lv.y + num(a, 'y', 0, -50, 200),
        w,
        d,
        h: num(a, 'hoogte', 1, 0, 500),
        rot: rad(num(a, 'draaiing', 0)),
        color: color(a.kleur) ?? '#d8d2c4',
        material: material(a.materiaal),
        level: lv.id,
      };
      if (!o.material) delete o.material;
      store.add(o);
      return { text: `${o.name} (${o.id}) gemaakt.` };
    }

    case 'dak_plaatsen': {
      const lv = levelOf(a);
      const type = String(a.type ?? 'zadeldak').toLowerCase();
      const roof: RoofType = type.startsWith('plat') ? 'flat' : type.startsWith('les') ? 'shed' : 'gable';
      const pitch = num(a, 'helling', st.build.roofPitch, 0, 70);
      const old = st.build;
      store.setBuild({ roofType: roof, roofPitch: pitch, ...(a.overstek !== undefined ? { roofOverhang: num(a, 'overstek', 0.3, 0, 2) } : {}) });
      try {
        const roofs = vp.roofsForLevel(lv.id).map((r) => ({ ...r, h: roofHeight(roof, r.d, pitch), level: lv.id }));
        if (!roofs.length) fail(`Op ${t(lv.name)} staan geen muren om een dak op te zetten.`);
        store.add(...roofs);
        return { text: `${roofs.length} dak(en) geplaatst: ${roofs.map((r) => `${r.id} = ${r.name}`).join(', ')}.` };
      } finally {
        store.setBuild({ roofType: old.roofType, roofPitch: old.roofPitch, roofOverhang: old.roofOverhang });
      }
    }

    case 'trap_plaatsen': {
      const lv = levelOf(a);
      const idx = st.levels.findIndex((l) => l.id === lv.id);
      const next = st.levels[idx + 1];
      const rise = num(a, 'hoogte', next ? next.y - lv.y : lv.h, 0.3, 10);
      const len = stairLength(rise, st.build.stairGoing);
      const w = num(a, 'breedte', st.build.stairW, 0.5, 3);
      const ang = rad(num(a, 'richting', 0));
      const ux = Math.cos(ang), uz = Math.sin(ang);
      const fx = num(a, 'x'), fz = num(a, 'z');
      const cx = fx + (ux * len) / 2, cz = fz + (uz * len) / 2;
      const o: Obj = {
        id: newId(),
        name: store.nextName(t('Trap')),
        shape: 'box',
        kind: 'stair',
        x: cx - len / 2,
        z: cz - w / 2,
        w: len,
        d: w,
        y: lv.y,
        h: rise,
        rot: Math.atan2(-uz, ux),
        color: '#c9a27a',
        rail: st.build.stairRail,
        level: lv.id,
      };
      store.add(o);
      return { text: `Trap ${o.id} geplaatst: ${r3(len)} m lang, van [${fx}, ${fz}] tot [${r3(fx + ux * len)}, ${r3(fz + uz * len)}]. ${next ? 'De vloer erboven krijgt vanzelf een trapgat.' : ''}` };
    }

    case 'object_aanpassen': {
      const o = findObj(a.id);
      const c = center(o);
      const w = a.breedte !== undefined ? num(a, 'breedte', o.w, 0.01, 500) : a.lengte !== undefined ? num(a, 'lengte', o.w, 0.01, 500) : o.w;
      const d = a.diepte !== undefined ? num(a, 'diepte', o.d, 0.01, 500) : a.dikte !== undefined ? num(a, 'dikte', o.d, 0.01, 5) : o.d;
      const cx = num(a, 'x', c.x), cz = num(a, 'z', c.z);
      const patch: Partial<Obj> = { w, d, x: cx - w / 2, z: cz - d / 2 };
      if (a.hoogte !== undefined) patch.h = num(a, 'hoogte', o.h, 0, 500);
      if (a.onderkant_y !== undefined) patch.y = num(a, 'onderkant_y', o.y, -50, 500);
      if (a.draaiing !== undefined) patch.rot = rad(num(a, 'draaiing', 0));
      if (typeof a.naam === 'string' && a.naam) patch.name = a.naam;
      if (a.kleur !== undefined) Object.assign(patch, { color: color(a.kleur), material: undefined, faces: undefined });
      if (a.materiaal !== undefined) Object.assign(patch, { material: material(a.materiaal), faces: undefined });
      store.update(o.id, patch);
      return { text: `${o.name} aangepast.` };
    }

    case 'verven': {
      const o = findObj(a.id);
      if (o.kind === 'furniture' || o.kind === 'model') fail('Meubels en geïmporteerde modellen houden hun eigen kleuren.');
      const mat = material(a.materiaal);
      const col = color(a.kleur);
      if (!mat && !col) fail("Geef 'kleur' of 'materiaal'.");
      const face = a.vlak ? (String(a.vlak) as FaceId) : null;
      if (face && !FACE_IDS.includes(face)) fail(`'vlak' moet een van ${FACE_IDS.join(', ')} zijn (bij een muur: front en back zijn de twee kanten).`);
      if (!face) store.update(o.id, mat ? { material: mat, faces: undefined } : { color: col!, material: undefined, faces: undefined });
      else store.update(o.id, { faces: { ...o.faces, [face]: mat ? { color: o.color, material: mat } : { color: col! } } });
      return { text: `${o.name}${face ? ` (${face})` : ''} geverfd met ${mat ? t(findMaterial(mat)!.name) : col}.` };
    }

    case 'verwijderen': {
      const ids = (Array.isArray(a.ids) ? a.ids : [a.ids]).map((id) => findObj(id).id);
      store.remove(ids);
      return { text: `${ids.length} object(en) verwijderd.` };
    }

    case 'beschrijving_maken': {
      const desc = parseDescription(String(a.tekst ?? '')) ?? fail('Die beschrijving herken ik niet. Gebruik woorden als tafel, bank, kast, bed, stoel, muur, kamer, blok of zuil.');
      if (desc.shape === 'room') {
        vp.makeRoom(desc.w ?? 4, desc.d ?? desc.w ?? 3);
        return { text: 'Kamer gemaakt.' };
      }
      const objs = objectsFor(desc, { objects: st.objects, level: store.activeLevelObj(), wallT: st.build.wallT, at: vp.viewCenter(), nextName: (p, tk) => store.nextName(p, tk) });
      store.add(...objs);
      return { text: `Gemaakt: ${objs.map((o) => `${o.id} = ${o.name}`).join(', ')}.` };
    }

    case 'ongedaan_maken': {
      const n = Math.round(num(a, 'stappen', 1, 1, 50));
      for (let i = 0; i < n; i++) store.undo();
      return { text: `${n} stap(pen) ongedaan gemaakt.` };
    }

    case 'selecteren': {
      const ids = (Array.isArray(a.ids) ? a.ids : a.ids ? [a.ids] : []).map((id) => findObj(id).id);
      store.select(ids);
      return { text: ids.length ? `${ids.length} object(en) geselecteerd.` : 'Selectie opgeheven.' };
    }
  }
  return fail(`Onbekende opdracht '${cmd}'.`);
}

/** Waarschuwt Claude als iets door een muur of ander meubel heen staat. */
function overlapNote(o: Obj): string {
  const mine = footprint(o);
  const hits = store.state.objects.filter((x) => x.id !== o.id && (x.level ?? 'L0') === (o.level ?? 'L0') && (x.kind === 'wall' || x.kind === 'furniture' || x.kind === 'stair') && overlaps(mine, footprint(x)));
  return hits.length ? ` Let op: het overlapt met ${hits.map((h) => h.name).join(', ')}.` : '';
}

function overlaps(a: [number, number][], b: [number, number][]) {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const nx = q[1] - p[1], nz = p[0] - q[0];
      const pa = a.map(([x, z]) => x * nx + z * nz), pb = b.map(([x, z]) => x * nx + z * nz);
      const eps = 0.01 * Math.hypot(nx, nz);
      if (Math.max(...pa) <= Math.min(...pb) + eps || Math.max(...pb) <= Math.min(...pa) + eps) return false;
    }
  return true;
}

/** Een hele plattegrond in één keer (bijv. overgenomen van een foto) en meteen naar 3D. */
function drawPlan(a: Args): CommandResult {
  const lv = levelOf(a);
  const walls = Array.isArray(a.muren) ? (a.muren as Args[]) : fail("'muren' moet een lijst zijn met {van: [x,z], naar: [x,z], dikte}.");
  if (!walls.length) fail('Geef minstens één muur.');
  const plan: FloorPlan = (a.vervangen === false ? structuredClone(store.state.plans[lv.id] ?? emptyPlan()) : { ...emptyPlan(), underlay: store.state.plans[lv.id]?.underlay }) as FloorPlan;
  if (!plan.underlay) delete plan.underlay;
  const ids = walls.map((w, i) => {
    const id = newId();
    plan.walls.push({ id, a: pt(w.van, `muren[${i}].van`), b: pt(w.naar, `muren[${i}].naar`), t: num(w, 'dikte', store.state.build.wallT, 0.02, 1) });
    return id;
  });
  const opening = (o: Args, type: 'door' | 'window', i: number) => {
    const wi = num(o, 'muur', undefined, 0, ids.length - 1);
    const w = plan.walls.find((x) => x.id === ids[Math.round(wi)])!;
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    const width = num(o, 'breedte', type === 'door' ? 0.9 : 1.2, 0.2, 10);
    plan.openings.push({
      id: newId(),
      wall: w.id,
      type,
      pos: num(o, 'positie', len / 2, width / 2, Math.max(width / 2, len - width / 2)),
      w: width,
      h: num(o, 'hoogte', type === 'door' ? 2.1 : 1.2, 0.2, 10),
      sill: type === 'door' ? 0 : num(o, 'borstwering', 0.9, 0, 10),
    });
    void i;
  };
  (Array.isArray(a.deuren) ? (a.deuren as Args[]) : []).forEach((o, i) => opening(o, 'door', i));
  (Array.isArray(a.ramen) ? (a.ramen as Args[]) : []).forEach((o, i) => opening(o, 'window', i));
  for (const r of Array.isArray(a.ruimtes) ? (a.ruimtes as Args[]) : []) plan.labels.push({ id: newId(), x: num(r, 'x'), z: num(r, 'z'), name: String(r.naam ?? t('Ruimte')) });
  store.setPlan(lv.id, plan);
  const rooms = findRooms(plan);
  let text = `Plattegrond van ${t(lv.name)}: ${plan.walls.length} muren, ${plan.openings.length} deuren/ramen, ${rooms.length} dichte ruimte(s)${rooms.length ? ` (${rooms.map((r) => `${r.name} ${Math.round(r.area * 10) / 10} m²`).join(', ')})` : ''}.`;
  if (a.naar_3d !== false) {
    const taken = new Set(store.state.objects.filter((o) => o.fromPlan !== lv.id).map((o) => o.name));
    const names: string[] = [];
    const wallName = (i: number) => {
      if (names[i]) return names[i];
      let n = 1;
      while (taken.has(t('Muur {n}', { n }))) n++;
      taken.add(t('Muur {n}', { n }));
      return (names[i] = t('Muur {n}', { n }));
    };
    const objs = planToObjects(plan, lv, { wall: wallName });
    store.replaceFromPlan(lv.id, objs);
    text += ` Omgezet naar 3D: ${objs.filter((o) => o.kind === 'wall').length} muren en ${objs.filter((o) => o.kind === 'floor').length} vloer(en).`;
  }
  if (!rooms.length) text += ' Let op: er is geen dichte ruimte gevonden; sluiten de muren op elkaar aan (zelfde hoekpunten)?';
  return { text };
}

export { CmdError };
