import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { boundsOf, clipPlane, frameFor } from '../src/engine/elevation';
import { buildObject, edgesOf } from '../src/engine/geometry';

describe('aanzichten (frameFor)', () => {
  it.each([
    ['front', [0, 0, 1], [1, 0, 0]],
    ['back', [0, 0, -1], [-1, 0, 0]],
    ['left', [-1, 0, 0], [0, 0, 1]],
    ['right', [1, 0, 0], [0, 0, -1]],
  ] as const)('%s: camera-richting en "rechts" kloppen', (side, dir, right) => {
    const f = frameFor({ kind: 'elevation', side });
    expect(f.dir.toArray()).toEqual(dir.map((v) => v + 0));
    f.right.toArray().forEach((v, i) => expect(v).toBeCloseTo(right[i]));
    expect(f.up.y).toBe(1);
  });

  it('bovenaanzicht: noord (−z) is boven, x naar rechts', () => {
    const f = frameFor({ kind: 'top', cutY: 1.5 });
    f.right.toArray().forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0][i]));
    expect(f.up.z).toBe(-1);
  });
});

describe('snijvlak (clipPlane)', () => {
  const keeps = (p: THREE.Plane, x: number, y: number, z: number) => p.distanceToPoint(new THREE.Vector3(x, y, z)) >= 0;

  it('doorsnede overdwars: houdt alles achter de snijlijn (van de camera af)', () => {
    const p = clipPlane({ kind: 'section', cut: { axis: 'z', at: 3, flip: false } })!;
    expect(keeps(p, 0, 0, 1)).toBe(true);
    expect(keeps(p, 0, 0, 5)).toBe(false);
    const q = clipPlane({ kind: 'section', cut: { axis: 'z', at: 3, flip: true } })!;
    expect(keeps(q, 0, 0, 1)).toBe(false);
    expect(keeps(q, 0, 0, 5)).toBe(true);
  });

  it('doorsnede in de lengte', () => {
    const p = clipPlane({ kind: 'section', cut: { axis: 'x', at: 2, flip: false } })!;
    expect(keeps(p, 1, 0, 0)).toBe(true);
    expect(keeps(p, 3, 0, 0)).toBe(false);
  });

  it('bovenaanzicht snijdt op hoogte', () => {
    const p = clipPlane({ kind: 'top', cutY: 1.5 })!;
    expect(keeps(p, 0, 1, 0)).toBe(true);
    expect(keeps(p, 0, 2, 0)).toBe(false);
  });

  it('gevels worden niet gesneden', () => {
    expect(clipPlane({ kind: 'elevation', side: 'front' })).toBeNull();
  });
});

describe('omvang in beeld (boundsOf)', () => {
  it('een blok van 8 × 3 × 6 m gezien van voren en van rechts', () => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(8, 3, 6));
    m.position.set(4, 1.5, 3);
    g.add(m);
    const front = boundsOf(g, frameFor({ kind: 'elevation', side: 'front' }))!;
    expect(front.u1 - front.u0).toBeCloseTo(8);
    expect(front.v0).toBeCloseTo(0);
    expect(front.v1).toBeCloseTo(3);
    const right = boundsOf(g, frameFor({ kind: 'elevation', side: 'right' }))!;
    expect(right.u1 - right.u0).toBeCloseTo(6);
  });

  it('leeg model geeft null', () => {
    expect(boundsOf(new THREE.Group(), frameFor({ kind: 'elevation', side: 'front' }))).toBeNull();
  });
});

describe('randen (edgesOf)', () => {
  it('een platte driehoek geeft geen losse lijn', () => {
    // Vierkant uit twee driehoeken + één platte driehoek over het midden
    const pos = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0.5, 0, 0.5, 0.5, 0, 1, 0.5, 0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const plain = new THREE.EdgesGeometry(g, 1).getAttribute('position').count / 2;
    const clean = edgesOf(g, 1).getAttribute('position').count / 2;
    expect(clean).toBe(4); // alleen de buitenrand van het vierkant
    expect(plain).toBeGreaterThan(clean);
  });
});

describe('muur met twee ramen op dezelfde hoogte', () => {
  it('geen losse lijn tussen de ramen', () => {
    const wall = {
      id: 'w', name: 'w', shape: 'box', kind: 'wall', x: 0, z: 0, w: 8.3, d: 0.3, y: 0, h: 2.8, rot: 0, color: '#fff',
      openings: [
        { id: 'a', type: 'window', x: 1.0, y: 0.9, w: 1.4, h: 1.3 },
        { id: 'b', type: 'window', x: 5.6, y: 0.9, w: 1.4, h: 1.3 },
      ],
    };
    let mesh: THREE.Mesh | null = null;
    buildObject(wall as never, false).traverse((c) => {
      if (!mesh && c instanceof THREE.Mesh) mesh = c;
    });
    const e = edgesOf((mesh as unknown as THREE.Mesh).geometry).getAttribute('position');
    // Raam a eindigt op x = -4,15 + 2,4 = -1,75; raam b begint op -4,15 + 5,6 = 1,45
    for (let i = 0; i < e.count; i += 2) {
      const x0 = Math.min(e.getX(i), e.getX(i + 1));
      const x1 = Math.max(e.getX(i), e.getX(i + 1));
      const between = x0 < 1.4 && x1 > -1.7 && Math.abs(e.getY(i) - e.getY(i + 1)) < 1e-6 && Math.abs(e.getY(i) - (0.9 - 1.4)) < 1e-6;
      expect(between).toBe(false);
    }
  });
});
