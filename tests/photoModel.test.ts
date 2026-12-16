import { describe, expect, it } from 'vitest';
import { cutout, gridSize, maskBox, maskToGrid, textureFromPhoto, visualHull, voxelMesh } from '../src/engine/photoModel';

function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Foto van w × h met een effen (licht ruisende) muur en een meubel volgens `inside`. */
function photo(w: number, h: number, inside: (x: number, y: number) => boolean, wall = [225, 222, 215], obj = [120, 80, 50]) {
  const r = rnd(4);
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = inside(x, y) ? obj : wall;
      const n = (r() - 0.5) * 16;
      const i = (y * w + x) * 4;
      px[i] = c[0] + n;
      px[i + 1] = c[1] + n;
      px[i + 2] = c[2] + n;
      px[i + 3] = 255;
    }
  return px;
}

/** Stoel van voren: zitting, rugleuning en twee poten (tussen de poten is muur te zien). */
const chairFront = (x: number, y: number) => {
  const inX = x >= 40 && x < 160;
  const back = inX && y >= 20 && y < 100;
  const seat = inX && y >= 100 && y < 115;
  const legs = (x >= 40 && x < 52) || (x >= 148 && x < 160);
  return back || seat || (legs && y >= 115 && y < 190);
};

/** Stoel van opzij (voorkant links): rugleuning rechts, zitting, twee poten. */
const chairSide = (x: number, y: number) => {
  const back = x >= 140 && x < 152 && y >= 20 && y < 115;
  const seat = x >= 40 && x < 152 && y >= 100 && y < 115;
  const legs = (x >= 40 && x < 52) || (x >= 140 && x < 152);
  return back || seat || (legs && y >= 115 && y < 190);
};

describe('meubel uitknippen', () => {
  it('haalt een effen achtergrond weg en houdt het meubel over', () => {
    const W = 200;
    const H = 200;
    const m = cutout(photo(W, H, chairFront), W, H);
    const box = maskBox(m)!;
    expect(box.x0).toBeGreaterThanOrEqual(38);
    expect(box.x0).toBeLessThanOrEqual(42);
    expect(box.x1).toBeGreaterThanOrEqual(158);
    expect(box.x1).toBeLessThanOrEqual(162);
    expect(box.y0).toBeLessThanOrEqual(22);
    expect(box.y1).toBeGreaterThanOrEqual(188);
    // Tussen de poten is het open, de zitting is dicht
    expect(m.data[150 * W + 100]).toBe(0);
    expect(m.data[107 * W + 100]).toBe(1);
    expect(m.data[150 * W + 45]).toBe(1);
  });

  it('schaduw op de vloer hoort niet bij het meubel', () => {
    const W = 200;
    const H = 200;
    const r = rnd(8);
    const px = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let c = y < 150 ? [225, 222, 215] : [156, 143, 128]; // muur, vloer
        const shadow = y >= 180 && y < 196 && ((x - 100) / 70) ** 2 + ((y - 188) / 8) ** 2 < 1;
        if (shadow) c = c.map((v) => v * 0.7);
        if (chairFront(x, y)) c = [150, 95, 55];
        const n = (r() - 0.5) * 12;
        const i = (y * W + x) * 4;
        px[i] = c[0] + n;
        px[i + 1] = c[1] + n;
        px[i + 2] = c[2] + n;
        px[i + 3] = 255;
      }
    const m = cutout(px, W, H);
    expect(m.data[188 * W + 100]).toBe(0); // schaduw midden onder de stoel
    expect(m.data[185 * W + 45]).toBe(1); // poot
    // Met het vinkje uit blijft de schaduw (bij een grijs meubel op een grijze vloer handig)
    expect(cutout(px, W, H, 0.5, false).data[188 * W + 100]).toBe(1);
  });

  it('losse vlekjes in de achtergrond verdwijnen', () => {
    const W = 160;
    const H = 120;
    const m = cutout(photo(W, H, (x, y) => (x > 40 && x < 120 && y > 30 && y < 100) || (x === 5 && y === 5)), W, H);
    expect(m.data[5 * W + 5]).toBe(0);
    expect(m.data[60 * W + 80]).toBe(1);
  });

  it('een meubel in de kleur van de muur kan niet worden uitgeknipt', () => {
    const W = 100;
    const H = 100;
    const m = cutout(photo(W, H, () => false), W, H);
    expect(maskBox(m)).toBeNull();
  });
});

describe('3D-vorm uit voor- en zijkant', () => {
  it('een stoel krijgt vier losse poten', () => {
    const W = 200;
    const fm = cutout(photo(W, W, chairFront), W, W);
    const sm = cutout(photo(W, W, chairSide), W, W);
    const { nx, ny, nz } = gridSize(0.5, 0.9, 0.5, 48);
    const front = maskToGrid(fm, maskBox(fm)!, nx, ny);
    const side = maskToGrid(sm, maskBox(sm)!, nz, ny);
    const v = visualHull(front, nx, ny, side, nz, true);
    // Op pootjeshoogte: alleen de 4 hoeken gevuld
    const j = 4;
    const at = (i: number, k: number) => v.data[(k * ny + j) * nx + i];
    expect(at(1, 1)).toBe(1); // links achter
    expect(at(nx - 2, 1)).toBe(1); // rechts achter
    expect(at(1, nz - 2)).toBe(1); // links voor
    expect(at(nx - 2, nz - 2)).toBe(1); // rechts voor
    expect(at(nx >> 1, nz >> 1)).toBe(0); // midden onder de zitting: leeg
    // Rugleuning alleen achter
    const top = ny - 3;
    expect(v.data[(1 * ny + top) * nx + (nx >> 1)]).toBe(1);
    expect(v.data[((nz - 2) * ny + top) * nx + (nx >> 1)]).toBe(0);
  });

  it('zonder zijfoto is het meubel overal even diep', () => {
    const front = new Uint8Array([1, 1, 1, 1]);
    const v = visualHull(front, 2, 2, null, 3);
    expect(v.data.every((x) => x === 1)).toBe(true);
  });
});

describe('oppervlak van het model', () => {
  it('een massief blok wordt 6 rechthoeken met de goede oppervlakte', () => {
    const v = visualHull(new Uint8Array(4 * 3).fill(1), 4, 3, null, 2);
    const mesh = voxelMesh(v, 0.8, 0.6, 0.4, { sidePhoto: false, frontOnLeft: true });
    const tris = (mesh.frontIndex.length + mesh.sideIndex.length) / 3;
    expect(tris).toBe(12);
    // Oppervlakte optellen
    let area = 0;
    const idx = [...mesh.frontIndex, ...mesh.sideIndex];
    const p = mesh.positions;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const cr = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      area += Math.hypot(...cr) / 2;
    }
    expect(area).toBeCloseTo(2 * (0.8 * 0.6 + 0.8 * 0.4 + 0.6 * 0.4), 6);
    // Onderkant op y = 0, midden op x = z = 0
    const ys = p.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(0, 9);
    expect(Math.max(...ys)).toBeCloseTo(0.6, 9);
  });

  it('vlakken kijken naar buiten', () => {
    const v = visualHull(new Uint8Array([1]), 1, 1, null, 1);
    const mesh = voxelMesh(v, 1, 1, 1, { sidePhoto: true, frontOnLeft: true });
    const p = mesh.positions;
    const idx = [...mesh.frontIndex, ...mesh.sideIndex];
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const centre = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3 - 0.5, (a[2] + b[2] + c[2]) / 3];
      expect(n[0] * centre[0] + n[1] * centre[1] + n[2] * centre[2]).toBeGreaterThan(0);
    }
    // Zijkanten gebruiken de zijfoto
    expect(mesh.sideIndex.length).toBe(12);
  });

  it('de textuur krijgt geen muurkleur langs de rand', () => {
    const W = 200;
    const px = photo(W, W, chairFront);
    const m = cutout(px, W, W);
    const tex = textureFromPhoto(px, m, maskBox(m)!, 64);
    // Tussen de poten (was muur) nu meubelkleur (bruin, niet lichtgrijs)
    const i = (60 * 64 + 32) * 4;
    expect(tex[i]).toBeLessThan(170);
  });
});
