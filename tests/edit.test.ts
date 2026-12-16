import { describe, expect, it } from 'vitest';
import { boundsOf, mirrorObjects, pasteObjects, repeatObjects } from '../src/engine/edit';
import { rotVec, toWorld, wallBetween } from '../src/engine/geometry';
import type { Level, Obj } from '../src/engine/store';

let n = 0;
const wall = (a: [number, number], b: [number, number], extra: Partial<Obj> = {}): Obj =>
  ({ id: `w${++n}`, name: 'Muur', shape: 'box', kind: 'wall', ...wallBetween({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }, 0.2), y: 0, h: 2.8, color: '#fff', openings: [], level: 'L0', ...extra }) as Obj;

const ends = (o: Obj) => [toWorld(o, -o.w / 2, 0), toWorld(o, o.w / 2, 0)];
const close = (p: number[], q: number[]) => p.every((v, i) => Math.abs(v - q[i]) < 1e-9);

describe('spiegelen', () => {
  const sel = [wall([0, 0], [6, 0]), wall([0, 0], [0, 4])];
  // Spiegellijn = midden van de selectie (inclusief muurdikte)
  const mid = (o: Obj[]) => (boundsOf(o).x0 + boundsOf(o).x1) / 2;

  it('links-rechts: muren komen op de gespiegelde plek', () => {
    const m = mirrorObjects(sel, 'x');
    for (let i = 0; i < sel.length; i++) {
      const [a, b] = ends(sel[i]);
      const [a2, b2] = ends(m[i]);
      const m2 = 2 * mid(sel);
      expect(close(a2, [m2 - a[0], a[1]])).toBe(true);
      expect(close(b2, [m2 - b[0], b[1]])).toBe(true);
    }
  });

  it('een raam blijft op dezelfde plek in de muur en spiegelt mee', () => {
    const w = wall([0, 0], [6, 0], { openings: [{ id: 'r', type: 'window', x: 1, y: 0.9, w: 1, h: 1.2 }] });
    const both = [w, wall([0, 0], [0, 4])];
    const [m] = mirrorObjects(both, 'x');
    const op = (o: Obj) => toWorld(o, -o.w / 2 + 1.5, 0);
    const before = op(w);
    expect(close(op(m), [2 * mid(both) - before[0], before[1]])).toBe(true);
  });

  it('voor-achter: twee keer spiegelen geeft weer hetzelfde', () => {
    const once = mirrorObjects(sel, 'z');
    const twice = mirrorObjects(once, 'z');
    twice.forEach((o, i) => {
      expect(o.x).toBeCloseTo(sel[i].x);
      expect(o.z).toBeCloseTo(sel[i].z);
      expect(Math.cos(o.rot)).toBeCloseTo(Math.cos(sel[i].rot));
      expect(Math.sin(o.rot)).toBeCloseTo(Math.sin(sel[i].rot));
    });
  });

  it('een meubel kijkt na spiegelen de gespiegelde kant op', () => {
    const bank: Obj = { id: 'b', name: 'Bank', shape: 'box', kind: 'furniture', item: 'bank', x: 1, z: 1, w: 2, d: 0.9, y: 0, h: 0.8, rot: 0.3, color: '#fff' };
    const [m] = mirrorObjects([bank, wall([0, 0], [6, 0])], 'x');
    const f = rotVec(bank.rot, 0, 1);
    const f2 = rotVec(m.rot, 0, 1);
    expect(f2[0]).toBeCloseTo(-f[0]);
    expect(f2[1]).toBeCloseTo(f[1]);
  });

  it('vrije vorm: alle hoekpunten spiegelen mee', () => {
    const poly: Obj = { id: 'p', name: 'Vorm', shape: 'poly', x: 0, z: 0, w: 4, d: 2, y: 0, h: 1, rot: 0.4, color: '#fff', pts: [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5]] };
    const both = [poly, wall([-3, 0], [3, 0])];
    const [m] = mirrorObjects(both, 'x');
    const world = (o: Obj) => o.pts!.map(([px, pz]) => toWorld(o, px * o.w, pz * o.d));
    const a = world(poly).map(([x, z]) => [2 * mid(both) - x, z]);
    const b = world(m);
    for (const p of a) expect(b.some((q) => close(p, q))).toBe(true);
  });

  it('trap: leuning wisselt van kant', () => {
    const st: Obj = { id: 's', name: 'Trap', shape: 'box', kind: 'stair', x: 0, z: 0, w: 3, d: 0.9, y: 0, h: 2.8, rot: 0, color: '#fff', rail: 'left' };
    expect(mirrorObjects([st], 'x')[0].rail).toBe('right');
  });
});

describe('herhalen', () => {
  it('maakt een rij kopieën met nieuwe id’s', () => {
    const w = wall([0, 0], [2, 0], { fromPlan: 'L0', openings: [{ id: 'd', type: 'door', x: 0.5, y: 0, w: 0.9, h: 2.1 }] });
    const copies = repeatObjects([w], 3, 2.5, 1);
    expect(copies).toHaveLength(3);
    copies.forEach((c, i) => {
      expect(c.x).toBeCloseTo(w.x + 2.5 * (i + 1));
      expect(c.z).toBeCloseTo(w.z + 1 * (i + 1));
      expect(c.id).not.toBe(w.id);
      expect(c.openings![0].id).not.toBe('d');
      expect(c.fromPlan).toBeUndefined();
    });
  });
});

describe('plakken', () => {
  const levels: Level[] = [
    { id: 'L0', name: 'Begane grond', y: 0, h: 2.8 },
    { id: 'L1', name: '1e verdieping', y: 2.8, h: 2.8 },
  ];
  it('op een andere verdieping: zelfde plek, juiste hoogte', () => {
    const w = wall([0, 0], [4, 0]);
    const [p] = pasteObjects([w], levels, 'L1', 0.5);
    expect(p.level).toBe('L1');
    expect(p.y).toBeCloseTo(2.8);
    expect(p.x).toBeCloseTo(w.x);
    expect(p.z).toBeCloseTo(w.z);
  });
  it('op dezelfde verdieping: iets verschoven', () => {
    const w = wall([0, 0], [4, 0]);
    const [p] = pasteObjects([w], levels, 'L0', 0.5);
    expect(p.x).toBeCloseTo(w.x + 0.5);
    expect(p.y).toBe(0);
  });
});
