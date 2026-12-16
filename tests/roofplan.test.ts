import { describe, expect, it } from 'vitest';
import { roofHeight, wallBetween } from '../src/engine/geometry';
import { footprintRects, roofValleys } from '../src/engine/roofplan';
import type { Obj } from '../src/engine/store';

let n = 0;
/** Muren langs een rij punten (hartlijn), rond. Met halve-dikte-verlenging zoals het Muur-gereedschap. */
function loop(pts: [number, number][], t = 0.3): Obj[] {
  return pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const dx = Math.sign(b[0] - a[0]);
    const dz = Math.sign(b[1] - a[1]);
    const s = { x: a[0] + (dx * t) / 2, z: a[1] + (dz * t) / 2 };
    const e = { x: b[0] + (dx * t) / 2, z: b[1] + (dz * t) / 2 };
    return { id: `w${++n}`, name: 'm', shape: 'box', kind: 'wall', ...wallBetween(s, e, t), y: 0, h: 2.8, color: '#fff', openings: [] } as Obj;
  });
}
const wall = (a: [number, number], b: [number, number], t = 0.1): Obj =>
  ({ id: `w${++n}`, name: 'm', shape: 'box', kind: 'wall', ...wallBetween({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }, t), y: 0, h: 2.8, color: '#fff', openings: [] }) as Obj;

const area = (r: { x0: number; x1: number; z0: number; z1: number }) => (r.x1 - r.x0) * (r.z1 - r.z0);

describe('plattegrond van de muren in rechthoeken', () => {
  it('gewone rechthoek: één rechthoek', () => {
    const r = footprintRects(loop([[0, 0], [8, 0], [8, 6], [0, 6]]))!;
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ x0: 0, x1: 8, z0: 0, z1: 6 });
  });

  it('binnenmuur maakt geen verschil', () => {
    const r = footprintRects([...loop([[0, 0], [8, 0], [8, 6], [0, 6]]), wall([4, 0], [4, 6])])!;
    expect(r).toHaveLength(1);
    expect(area(r[0])).toBeCloseTo(48);
  });

  it('L-vorm: twee vleugels die elkaar in de hoek overlappen', () => {
    // 10 × 4 lang stuk + een vleugel van 4 × 5 naar achteren
    const r = footprintRects(loop([[0, 0], [10, 0], [10, 4], [4, 4], [4, 9], [0, 9]]))!;
    expect(r).toHaveLength(2);
    const [a, b] = r;
    expect(area(a) + area(b) - 16).toBeCloseTo(10 * 4 + 4 * 5); // overlap 4 × 4
    expect(r).toContainEqual({ x0: 0, x1: 10, z0: 0, z1: 4 });
    expect(r).toContainEqual({ x0: 0, x1: 4, z0: 0, z1: 9 });
  });

  it('U-vorm: drie rechthoeken', () => {
    const r = footprintRects(loop([[0, 0], [12, 0], [12, 8], [8, 8], [8, 4], [4, 4], [4, 8], [0, 8]]))!;
    expect(r).toHaveLength(3);
  });

  it('open muren of schuine muren: niet op te delen', () => {
    expect(footprintRects([wall([0, 0], [5, 0]), wall([5, 0], [5, 4])])).toBeNull();
    expect(footprintRects([wall([0, 0], [5, 3]), wall([0, 0], [0, 4]), wall([0, 4], [5, 4])])).toBeNull();
  });
});

describe('kiellijnen', () => {
  const gable = (x0: number, x1: number, z0: number, z1: number): Obj => {
    const W = x1 - x0;
    const D = z1 - z0;
    const alongX = W >= D;
    const w = alongX ? W : D;
    const d = alongX ? D : W;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    return { id: `r${++n}`, name: 'Dak', shape: 'box', kind: 'roof', roof: 'gable', x: cx - w / 2, z: cz - d / 2, w, d, y: 2.8, h: roofHeight('gable', d, 35), rot: alongX ? 0 : Math.PI / 2, color: '#000' };
  };

  it('L-vorm met gelijke breedte: twee kiellijnen van de dakgoot naar de nok', () => {
    const lines = roofValleys([gable(0, 10, 0, 4), gable(0, 4, 0, 9)]);
    expect(lines.length).toBeGreaterThan(0);
    const segs: number[][] = [];
    for (let i = 0; i < lines.length; i += 6) segs.push(lines.slice(i, i + 6));
    const top = 2.8 + roofHeight('gable', 4, 35);
    const ys = segs.flatMap((s) => [s[1], s[4]]);
    expect(Math.min(...ys)).toBeCloseTo(2.8);
    expect(Math.max(...ys)).toBeCloseTo(top);
    // De binnenhoek (4, 4) ligt op een kiellijn, op gootHoogte
    expect(segs.some((s) => (Math.hypot(s[0] - 4, s[2] - 4) < 1e-6 && Math.abs(s[1] - 2.8) < 1e-6) || (Math.hypot(s[3] - 4, s[5] - 4) < 1e-6 && Math.abs(s[4] - 2.8) < 1e-6))).toBe(true);
  });

  it('losse daken: geen lijnen', () => {
    expect(roofValleys([gable(0, 4, 0, 4), gable(10, 14, 0, 4)])).toHaveLength(0);
  });
});
