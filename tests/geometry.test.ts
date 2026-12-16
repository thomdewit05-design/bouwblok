import { describe, expect, it } from 'vitest';
import { roofHeight, roofPitch, toLocal, toWorld, wallBetween } from '../src/engine/geometry';
import type { Obj } from '../src/engine/store';

describe('muur tussen twee punten (wallBetween)', () => {
  it('langs de x-as', () => {
    const w = wallBetween({ x: 0, z: 0 }, { x: 4, z: 0 }, 0.2);
    expect(w).toMatchObject({ w: 4, d: 0.2, x: 0, z: -0.1 });
    expect(w.rot).toBeCloseTo(0);
  });
  it('schuin: lengte klopt en het begin- en eindpunt liggen op de hartlijn', () => {
    const a = { x: 1, z: 1 };
    const b = { x: 4, z: 5 };
    const w = wallBetween(a, b, 0.3);
    expect(w.w).toBeCloseTo(5);
    const o = { ...w, y: 0, h: 2.8, shape: 'box', id: 'x', name: 'x', color: '#fff' } as Obj;
    // Lokaal is ten opzichte van het midden: de uiteinden liggen op -w/2 en +w/2
    const [ax, az] = toWorld(o, -w.w / 2, 0);
    const [bx, bz] = toWorld(o, w.w / 2, 0);
    expect(ax).toBeCloseTo(a.x);
    expect(az).toBeCloseTo(a.z);
    expect(bx).toBeCloseTo(b.x);
    expect(bz).toBeCloseTo(b.z);
    const [lx, lz] = toLocal(o, bx, bz);
    expect(lx).toBeCloseTo(w.w / 2);
    expect(lz).toBeCloseTo(0);
  });
});

describe('daken', () => {
  it('zadeldak van 45° over 8 m is 4 m hoog, en de helling komt terug', () => {
    const h = roofHeight('gable', 8, 45);
    expect(h).toBeCloseTo(4);
    expect(roofPitch({ roof: 'gable', h, d: 8 } as Obj)).toBeCloseTo(45);
  });
  it('lessenaarsdak: helling komt terug', () => {
    const h = roofHeight('shed', 5, 20);
    expect(roofPitch({ roof: 'shed', h, d: 5 } as Obj)).toBeCloseTo(20);
  });
  it('plat dak is altijd 25 cm', () => {
    expect(roofHeight('flat', 10, 40)).toBe(0.25);
  });
  it('helling wordt begrensd tussen 5° en 75°', () => {
    expect(roofHeight('gable', 4, 89)).toBeCloseTo(2 * Math.tan((75 * Math.PI) / 180));
  });
});
