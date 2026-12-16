import { describe, expect, it } from 'vitest';
import { binarize, detectWalls, estimateSkew, rotateGray } from '../src/engine/sketch';

const MPP = 0.02; // 2 cm per pixel (50 px per meter)
const W = 520, H = 440;
const M = 60; // marge in pixels

/** Een 'getekende' plattegrond: grijs papier met wat schaduw, lijnen van 3 px. */
function drawing(opts: { double?: boolean } = {}) {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 225 - Math.round((x / W) * 40); // schaduw van links naar rechts
  const px = (m: number) => Math.round(M + m / MPP);
  const line = (x0: number, y0: number, x1: number, y1: number, th = 3) => {
    const [a, b] = [px(x0), px(x1)].sort((p, q) => p - q);
    const [c, d] = [px(y0), px(y1)].sort((p, q) => p - q);
    for (let y = c - (th >> 1); y <= d + (th >> 1); y++) for (let x = a - (th >> 1); x <= b + (th >> 1); x++) if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = 30;
  };
  const wall = (x0: number, y0: number, x1: number, y1: number) => {
    if (!opts.double) return line(x0, y0, x1, y1);
    // Muur van 30 cm getekend als twee lijnen
    if (y0 === y1) [-0.15, 0.15].forEach((o) => line(x0 - 0.15, y0 + o, x1 + 0.15, y1 + o));
    else [-0.15, 0.15].forEach((o) => line(x0 + o, y0 - 0.15, x1 + o, y1 + 0.15));
  };
  wall(0, 0, 8, 0);
  wall(8, 0, 8, 6);
  wall(0, 6, 8, 6);
  wall(0, 0, 0, 6);
  // Binnenmuur op x = 5 met een deuropening van 0,9 m (z 2,0 – 2,9)
  line(5, 0, 5, 2.0);
  line(5, 2.9, 5, 6);
  // Maatlijn onder het huis (los, hoort er niet bij)
  line(0, 7.0, 8, 7.0, 2);
  // Gekrabbel / handschrift
  for (let i = 0; i < 6; i++) line(1 + i * 0.25, 3 + (i % 2) * 0.1, 1.15 + i * 0.25, 3.1, 2);
  return g;
}

const near = (a: number, b: number, tol = 0.12) => Math.abs(a - b) <= tol;

describe('plattegrond van papier herkennen', () => {
  it('vindt de buitenmuren, de binnenmuur en de deuropening', () => {
    const ink = binarize(drawing(), W, H);
    const res = detectWalls(ink, MPP, 0.2);
    const off = M * MPP;
    const walls = res.walls.map((w) => ({ ...w, a: [w.a[0] - off, w.a[1] - off], b: [w.b[0] - off, w.b[1] - off] }));
    // 4 buitenmuren + 1 binnenmuur; geen maatlijn en geen gekrabbel
    expect(walls).toHaveLength(5);
    const horiz = walls.filter((w) => w.a[1] === w.b[1]);
    const vert = walls.filter((w) => w.a[0] === w.b[0]);
    expect(horiz.map((w) => w.a[1]).sort((p, q) => p - q).every((v, i) => near(v, [0, 6][i]))).toBe(true);
    expect(vert.map((w) => w.a[0]).sort((p, q) => p - q).every((v, i) => near(v, [0, 5, 8][i]))).toBe(true);
    // Hoeken sluiten op elkaar aan
    const top = horiz.find((w) => near(w.a[1], 0))!;
    expect(near(Math.min(top.a[0], top.b[0]), 0) && near(Math.max(top.a[0], top.b[0]), 8)).toBe(true);
    // De binnenmuur loopt door, met een deur van ongeveer 0,9 m in het midden van het gat
    expect(res.doors).toHaveLength(1);
    const d = res.doors[0];
    const inner = res.walls[d.wall];
    expect(near(inner.a[0] - off, 5)).toBe(true);
    expect(near(d.w, 0.9, 0.15)).toBe(true);
    expect(near(Math.min(inner.a[1], inner.b[1]) - off + d.pos, 2.45, 0.15)).toBe(true);
    // Eén lijn getekend: standaarddikte
    expect(walls.every((w) => w.t === 0.2)).toBe(true);
  });

  it('twee evenwijdige lijnen worden één dikke muur', () => {
    const ink = binarize(drawing({ double: true }), W, H);
    const res = detectWalls(ink, MPP, 0.2);
    const outer = res.walls.filter((w) => w.t > 0.25);
    expect(outer).toHaveLength(4);
    for (const w of outer) expect(near(w.t, 0.32, 0.06)).toBe(true);
  });

  it('een scheve foto wordt rechtgezet', () => {
    const g = drawing();
    const tilted = rotateGray(g, W, H, 4); // 4 graden scheef gefotografeerd
    const skew = estimateSkew(binarize(tilted, W, H));
    expect(Math.abs(Math.abs(skew) - 4)).toBeLessThanOrEqual(0.3);
    const straight = rotateGray(tilted, W, H, -skew);
    const res = detectWalls(binarize(straight, W, H), MPP, 0.2);
    expect(res.walls.length).toBe(5);
  });

  it('een leeg vel geeft niets', () => {
    const g = new Uint8Array(W * H).fill(230);
    expect(detectWalls(binarize(g, W, H), MPP).walls).toHaveLength(0);
  });
});
