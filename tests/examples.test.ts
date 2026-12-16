import { describe, expect, it } from 'vitest';
import { EXAMPLES } from '../src/engine/examples';
import { floorHoles, footprint, openingProblem } from '../src/engine/geometry';
import { findRooms } from '../src/engine/plan';
import { normalizeObj, type Obj } from '../src/engine/store';

/** Raken twee (gedraaide) vloerplannen elkaar? Scheidende-as-test op de omtrekken. */
function overlap(a: [number, number][], b: [number, number][], margin = 0.01) {
  for (const poly of [a, b])
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const nx = q[1] - p[1];
      const nz = p[0] - q[0];
      const proj = (pts: [number, number][]) => pts.map(([x, z]) => x * nx + z * nz);
      const pa = proj(a);
      const pb = proj(b);
      const len = Math.hypot(nx, nz);
      if (Math.max(...pa) <= Math.min(...pb) + margin * len || Math.max(...pb) <= Math.min(...pa) + margin * len) return false;
    }
  return true;
}

describe.each(EXAMPLES.map((e) => [e.id, e] as const))('voorbeeld %s', (_id, ex) => {
  const data = ex.build();

  it('alle objecten zijn geldig en blijven gelijk na opslaan en laden', () => {
    expect(data.objects.length).toBeGreaterThan(5);
    for (const o of data.objects) {
      const n = normalizeObj(JSON.parse(JSON.stringify(o)));
      expect(n, o.name).not.toBeNull();
      expect(n!.kind).toBe(o.kind);
      expect(data.levels.some((l) => l.id === (o.level ?? 'L0')), o.name).toBe(true);
    }
    expect(new Set(data.objects.map((o) => o.id)).size).toBe(data.objects.length);
  });

  it('elke verdieping heeft dichte ruimtes met een naam', () => {
    for (const lv of data.levels) {
      const rooms = findRooms(data.plans[lv.id]);
      expect(rooms.length).toBeGreaterThan(0);
      for (const r of rooms) expect(r.label, `${lv.id}: ${r.name}`).toBeDefined();
    }
  });

  it('alle deuren en ramen passen in hun muur', () => {
    const walls = data.objects.filter((o) => o.kind === 'wall');
    const n = data.plans[data.levels[0].id].openings.length;
    expect(walls.reduce((a, w) => a + (w.openings?.length ?? 0), 0)).toBeGreaterThanOrEqual(n);
    for (const w of walls)
      for (const op of w.openings ?? []) expect(openingProblem({ ...w, openings: w.openings!.filter((o) => o.id !== op.id) }, op), w.name).toBeNull();
  });

  it('meubels staan niet in een muur of in elkaar', () => {
    const solid = (o: Obj) => o.kind === 'furniture' || o.kind === 'wall' || o.kind === 'stair';
    for (const lv of data.levels) {
      const objs = data.objects.filter((o) => (o.level ?? 'L0') === lv.id && solid(o));
      const furn = objs.filter((o) => o.kind === 'furniture' && o.item !== 'boom');
      for (const f of furn)
        for (const o of objs) {
          if (o === f) continue;
          expect(overlap(footprint(f), footprint(o)), `${f.name} – ${o.name}`).toBe(false);
        }
    }
  });
});

it('huis met verdieping: de trap maakt een gat in de bovenste vloer', () => {
  const data = EXAMPLES.find((e) => e.id === 'twee-lagen')!.build();
  const floors = data.objects.filter((o) => o.kind === 'floor' && o.level === 'L1');
  const holes = floors.flatMap((f) => floorHoles(f, data.objects));
  expect(holes.length).toBe(1);
});
