import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildObject, floorHoles, footprint, stairInfo, stairLength } from '../src/engine/geometry';
import type { Obj } from '../src/engine/store';

const stair = (over: Partial<Obj> = {}): Obj => ({
  id: 's', name: 'Trap', shape: 'box', kind: 'stair', x: 1, z: 1, w: 3.45, d: 0.9, y: 0, h: 2.8, rot: 0, color: '#c9a27a', rail: 'right', ...over,
});
const floor = (over: Partial<Obj> = {}): Obj => ({
  id: 'f', name: 'Vloer', shape: 'box', kind: 'floor', x: 0, z: 0, w: 8, d: 6, y: 2.6, h: 0.2, rot: 0, color: '#b5835a', ...over,
});

describe('trap: treden', () => {
  it('2,80 m hoog: 15 treden van hoogstens 18,8 cm', () => {
    const i = stairInfo(stair());
    expect(i.n).toBe(15);
    expect(i.rise).toBeCloseTo(2.8 / 15);
    expect(i.rise).toBeLessThanOrEqual(0.188);
    expect(i.going).toBeCloseTo(0.23);
  });

  it('lengte = aantal treden × aantrede', () => {
    expect(stairLength(2.8, 0.23)).toBeCloseTo(15 * 0.23);
  });

  it('zelf gekozen aantal treden', () => {
    expect(stairInfo(stair({ steps: 14 })).n).toBe(14);
  });

  it('bouwt een gesloten vorm met de juiste omvang', () => {
    const g = buildObject(stair(), false);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g);
    expect(b.min.y).toBeCloseTo(0);
    // handregel steekt 0,9 m boven de bovenste trede uit
    expect(b.max.y).toBeGreaterThan(2.8 + 0.8);
    expect(b.max.x - b.min.x).toBeGreaterThan(3.4);
  });

  it('zonder leuning is de trap precies even hoog als de verdieping', () => {
    const g = buildObject(stair({ rail: 'none' }), false);
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g);
    expect(b.max.y).toBeCloseTo(2.8);
  });
});

describe('trapgat', () => {
  it('vloer erboven krijgt een gat ter grootte van de trap', () => {
    const holes = floorHoles(floor(), [stair()]);
    expect(holes).toHaveLength(1);
    const xs = holes[0].map((p) => p[0]);
    const zs = holes[0].map((p) => p[1]);
    // Vloer-midden ligt op (4, 3); trap van x 1..4,45 en z 1..1,9
    expect(Math.min(...xs)).toBeCloseTo(1 - 4);
    expect(Math.max(...xs)).toBeCloseTo(4.45 - 4);
    expect(Math.min(...zs)).toBeCloseTo(1 - 3);
    expect(Math.max(...zs)).toBeCloseTo(1.9 - 3);
  });

  it('de vloer waar de trap op staat krijgt geen gat', () => {
    expect(floorHoles(floor({ y: 0, h: 0.05 }), [stair()])).toHaveLength(0);
  });

  it('een vloer veel hoger krijgt geen gat', () => {
    expect(floorHoles(floor({ y: 5.4 }), [stair()])).toHaveLength(0);
  });

  it('trap die deels buiten de vloer valt: gat wordt afgeknipt', () => {
    const holes = floorHoles(floor(), [stair({ x: -1 })]);
    expect(holes).toHaveLength(1);
    expect(Math.min(...holes[0].map((p) => p[0]))).toBeGreaterThanOrEqual(-4);
  });

  it('gedraaide trap: gat volgt de draaiing', () => {
    const s = stair({ rot: Math.PI / 2, x: 2, z: 2 });
    const holes = floorHoles(floor(), [s]);
    const fp = footprint(s);
    const span = (a: number[]) => Math.max(...a) - Math.min(...a);
    expect(span(holes[0].map((p) => p[0]))).toBeCloseTo(span(fp.map((p) => p[0])));
    expect(span(holes[0].map((p) => p[1]))).toBeCloseTo(span(fp.map((p) => p[1])));
  });

  it('vloer met gat heeft een gat in de vorm', () => {
    const f = floor();
    const g = buildObject(f, false, floorHoles(f, [stair()]));
    let mesh: THREE.Mesh | null = null;
    g.traverse((c) => {
      if (!mesh && c instanceof THREE.Mesh) mesh = c;
    });
    const geom = (mesh as unknown as THREE.Mesh).geometry;
    geom.computeBoundingBox();
    const bb = geom.boundingBox!;
    expect(bb.max.x - bb.min.x).toBeCloseTo(8);
    // Bovenvlak heeft minder oppervlak dan 8 × 6: tel driehoeken naar boven
    const pos = geom.getAttribute('position');
    const idx = geom.index;
    let area = 0;
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i < n; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
      const nrm = b.clone().sub(a).cross(c.clone().sub(a));
      if (nrm.y > 1e-9 && Math.abs(nrm.x) < 1e-9 && Math.abs(nrm.z) < 1e-9) area += nrm.length() / 2;
    }
    expect(area).toBeCloseTo(48 - 3.45 * 0.9, 2);
  });

  it('de zijkanten van het gat wijzen naar het gat toe (niet binnenstebuiten)', () => {
    const f = floor();
    const holes = floorHoles(f, [stair()]);
    const g = buildObject(f, false, holes);
    let mesh: THREE.Mesh | null = null;
    g.traverse((c) => {
      if (!mesh && c instanceof THREE.Mesh) mesh = c;
    });
    const geom = (mesh as unknown as THREE.Mesh).geometry;
    const pos = geom.getAttribute('position');
    const idx = geom.index;
    const cx = holes[0].reduce((a, p) => a + p[0], 0) / holes[0].length;
    const cz = holes[0].reduce((a, p) => a + p[1], 0) / holes[0].length;
    const inHole = (x: number, z: number) => {
      const xs = holes[0].map((p) => p[0]);
      const zs = holes[0].map((p) => p[1]);
      return x > Math.min(...xs) - 1e-3 && x < Math.max(...xs) + 1e-3 && z > Math.min(...zs) - 1e-3 && z < Math.max(...zs) + 1e-3;
    };
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const n = idx ? idx.count : pos.count;
    let checked = 0;
    for (let i = 0; i < n; i += 3) {
      const ia = idx ? idx.getX(i) : i, ib = idx ? idx.getX(i + 1) : i + 1, ic = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
      const nrm = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (Math.abs(nrm.y) > 0.5) continue; // boven- en onderkant
      const m = a.clone().add(b).add(c).divideScalar(3);
      if (!inHole(m.x, m.z) || Math.abs(Math.abs(m.x) - 4) < 1e-3 || Math.abs(Math.abs(m.z) - 3) < 1e-3) continue;
      // Wand van het gat: normaal wijst naar het midden van het gat
      expect(nrm.x * (cx - m.x) + nrm.z * (cz - m.z)).toBeGreaterThan(0);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(8);
  });
});
