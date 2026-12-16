import { describe, expect, it } from 'vitest';
import { applyHomography, evenLighting, guessCourses, guessInvert, solveHomography, warpQuad } from '../src/engine/materials';

const N = 256;

function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Vlak met een kleur per pixel. */
function image(size: number, color: (x: number, y: number) => number) {
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const v = color(x, y);
      const i = (y * size + x) * 4;
      px[i] = Math.min(255, v + 25);
      px[i + 1] = v;
      px[i + 2] = Math.max(0, v - 30);
      px[i + 3] = 255;
    }
  return px;
}

/** Halfsteens metselwerk: `courses` lagen in het plaatje, voeg `jointV`, steen `brickV`. */
function bricks(courses: number, brickV: number, jointV: number, seed = 3) {
  const r = rnd(seed);
  const lag = N / courses;
  const len = lag * 3.52; // steen 21 cm + voeg, laag 6,25 cm
  const shade: number[] = Array.from({ length: 400 }, () => (r() - 0.5) * 30);
  return image(N, (x, y) => {
    const row = Math.floor(y / lag);
    const inRow = y - row * lag;
    const xs = x + (row % 2 ? len / 2 : 0);
    const inBrick = xs % len;
    const joint = inRow < lag * 0.2 || inBrick < lag * 0.2;
    if (joint) return jointV + (r() - 0.5) * 20;
    return brickV + shade[(row * 7 + Math.floor(xs / len)) % 400] + (r() - 0.5) * 20;
  });
}

/** Liggende planken (geen stootvoegen op vaste afstand). */
function planks(count: number) {
  const r = rnd(9);
  const w = N / count;
  return image(N, (x, y) => (y % w < 3 ? 60 : 150 + Math.sin(x / 7 + Math.floor(y / w)) * 12 + (r() - 0.5) * 20));
}

describe('voegen licht of donker', () => {
  it('donkere voegen: niet omdraaien', () => {
    expect(guessInvert(bricks(16, 150, 50), N)).toBe(false);
  });
  it('lichte mortel tussen rode stenen: omdraaien', () => {
    expect(guessInvert(bricks(16, 110, 215), N)).toBe(true);
  });
  it('houtnerven met donkere naden: niet omdraaien', () => {
    expect(guessInvert(planks(6), N)).toBe(false);
  });
});

describe('metselwerk herkennen', () => {
  it('telt de lagen bij donkere voegen', () => {
    expect(guessCourses(bricks(16, 150, 50), N, false)).toBeCloseTo(16, 0);
  });
  it('telt de lagen bij lichte voegen (omgedraaid)', () => {
    expect(guessCourses(bricks(12, 110, 215), N, true)).toBeCloseTo(12, 0);
  });
  it('ook als de foto niet precies op een voeg begint of eindigt', () => {
    expect(guessCourses(bricks(12.6, 150, 50), N, false)).toBeCloseTo(12.6, 0);
    expect(guessCourses(bricks(9.3, 110, 215), N, true)).toBeCloseTo(9.3, 0);
  });
  it('planken zijn geen metselwerk', () => {
    expect(guessCourses(planks(6), N, false)).toBeNull();
  });
  it('ruis is geen metselwerk', () => {
    const r = rnd(5);
    expect(guessCourses(image(N, () => 120 + r() * 60), N, false)).toBeNull();
  });
});

describe('belichting gelijkmaken', () => {
  it('haalt een verloop van licht naar donker weg, de voegen blijven', () => {
    const base = bricks(16, 150, 50);
    const lit = new Uint8ClampedArray(base);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const f = 0.6 + (0.8 * x) / N; // links donker, rechts licht
        for (let n = 0; n < 3; n++) lit[(y * N + x) * 4 + n] = base[(y * N + x) * 4 + n] * f;
      }
    const half = (px: Uint8ClampedArray, left: boolean) => {
      let s = 0;
      for (let y = 0; y < N; y++) for (let x = left ? 0 : N / 2; x < (left ? N / 2 : N); x++) s += px[(y * N + x) * 4 + 1];
      return s / (N * N / 2);
    };
    const before = half(lit, false) / half(lit, true);
    const out = evenLighting(lit, N);
    const after = half(out, false) / half(out, true);
    expect(before).toBeGreaterThan(1.5);
    expect(after).toBeLessThan(1.15);
    // Voegen nog steeds donkerder dan stenen
    expect(guessCourses(out, N, false)).toBeCloseTo(16, 0);
  });
});

describe('scheve foto rechttrekken', () => {
  it('homografie legt de hoeken precies op elkaar', () => {
    const from: [number, number][] = [
      [0, 0],
      [100, 0],
      [100, 100],
      [0, 100],
    ];
    const to: [number, number][] = [
      [12, 20],
      [180, 5],
      [200, 160],
      [3, 140],
    ];
    const H = solveHomography(from, to);
    for (let i = 0; i < 4; i++) {
      const [u, v] = applyHomography(H, from[i]);
      expect(u).toBeCloseTo(to[i][0], 6);
      expect(v).toBeCloseTo(to[i][1], 6);
    }
  });

  it('een schuin gefotografeerd dambord wordt weer recht', () => {
    // Bron: dambord van 8 × 8 vakken, scheef in een groter plaatje gezet
    const W = 300;
    const quad: [number, number][] = [
      [40, 30],
      [260, 60],
      [250, 270],
      [20, 240],
    ];
    const toSrc = solveHomography(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      quad,
    );
    const fromSrc = solveHomography(quad, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    void toSrc;
    const src = new Uint8ClampedArray(W * W * 4);
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const [u, v] = applyHomography(fromSrc, [x + 0.5, y + 0.5]);
        const inside = u >= 0 && u < 1 && v >= 0 && v < 1;
        const c = inside ? ((Math.floor(u * 8) + Math.floor(v * 8)) % 2 ? 230 : 20) : 128;
        src.fill(c, (y * W + x) * 4, (y * W + x) * 4 + 3);
        src[(y * W + x) * 4 + 3] = 255;
      }
    const S = 64;
    const out = warpQuad(src, W, W, quad, S);
    // Midden van elk vak heeft de goede kleur
    let wrong = 0;
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        const x = Math.floor((i + 0.5) * 8);
        const y = Math.floor((j + 0.5) * 8);
        const want = (i + j) % 2 ? 230 : 20;
        if (Math.abs(out[(y * S + x) * 4] - want) > 40) wrong++;
      }
    expect(wrong).toBe(0);
  });
});
