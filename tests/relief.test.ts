import { describe, expect, it } from 'vitest';
import { clampRelief, heightToNormal, reliefSurface, shadeWithRelief } from '../src/engine/materials';
import { normalizeAssets } from '../src/engine/store';

const N = 64;

/** Grijs plaatje met een donkere verticale voeg in kolom `col` (loopt door over de rand). */
function groove(col: number) {
  const px = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const d = Math.abs(x - col);
      const v = Math.min(d, N - d) <= 1 ? 40 : 200;
      const i = (y * N + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  return px;
}

const nx = (n: Uint8ClampedArray, x: number, y: number) => n[(y * N + x) * 4] / 255 - 0.5;

describe('reliëf uit een foto', () => {
  it('een egale foto blijft plat', () => {
    const px = new Uint8ClampedArray(N * N * 4).fill(150);
    const n = heightToNormal(px, N, false);
    for (let i = 0; i < n.length; i += 4) {
      expect(Math.abs(n[i] - 128)).toBeLessThanOrEqual(1);
      expect(Math.abs(n[i + 1] - 128)).toBeLessThanOrEqual(1);
      expect(n[i + 2]).toBeGreaterThan(250);
    }
  });

  it('een donkere voeg wordt een groef: de wanden kijken naar het midden', () => {
    const n = heightToNormal(groove(32), N, false);
    expect(nx(n, 29, 10)).toBeGreaterThan(0.05); // linkerwand kijkt naar rechts
    expect(nx(n, 35, 10)).toBeLessThan(-0.05); // rechterwand kijkt naar links
  });

  it('omdraaien maakt van de groef een rib', () => {
    const n = heightToNormal(groove(32), N, true);
    expect(nx(n, 29, 10)).toBeLessThan(-0.05);
    expect(nx(n, 35, 10)).toBeGreaterThan(0.05);
  });

  it('loopt naadloos door over de rand', () => {
    const n = heightToNormal(groove(0), N, false);
    expect(nx(n, N - 3, 10)).toBeGreaterThan(0.05); // de voeg op kolom 0 is ook vanaf de rechterkant te zien
    expect(nx(n, 3, 10)).toBeLessThan(-0.05);
  });

  it('zonder reliëf verandert het voorbeeld de kleuren niet', () => {
    const px = groove(32);
    const out = shadeWithRelief(px, heightToNormal(px, N, false), 0);
    for (let i = 0; i < px.length; i += 4) expect(Math.abs(out[i] - px[i])).toBeLessThanOrEqual(1);
  });

  it('met reliëf krijgt de voeg licht en schaduw', () => {
    const px = groove(32);
    const out = shadeWithRelief(px, heightToNormal(px, N, false), 1);
    // Licht komt van links: de linkerwand (kijkt naar rechts) is donkerder dan de rechterwand
    expect(out[(10 * N + 29) * 4]).toBeLessThan(out[(10 * N + 35) * 4]);
  });

  it('reliëf wordt bewaard en begrensd bij het openen van een ontwerp', () => {
    const a = normalizeAssets({
      a: { name: 'Tegel', data: 'x', kind: 'material', relief: 3, reliefInvert: true },
      b: { name: 'Oud', data: 'x', kind: 'material' },
    });
    expect(a.a.relief).toBe(1);
    expect(a.a.reliefInvert).toBe(true);
    expect(a.b.relief).toBeUndefined();
    expect(clampRelief(undefined)).toBe(0);
    expect(clampRelief(-1)).toBe(0);
  });

  it('de voeg is donkerder (minder omgevingslicht) en matter dan de steen', () => {
    const o = reliefSurface(groove(32), N, false, 1);
    const ao = (x: number) => o[(10 * N + x) * 4];
    const rough = (x: number) => o[(10 * N + x) * 4 + 1];
    expect(ao(32)).toBeLessThan(200);
    expect(ao(10)).toBeGreaterThan(245);
    expect(rough(32)).toBe(255);
    expect(rough(10)).toBeLessThan(rough(32));
  });

  it('zonder reliëf geen schaduw of glansverschil, en een egale foto blijft egaal', () => {
    const o = reliefSurface(groove(32), N, false, 0);
    for (let i = 0; i < o.length; i += 4) {
      expect(o[i]).toBe(255);
      expect(o[i + 1]).toBe(255);
    }
    // Een egale foto: overal even veel licht en even veel glans
    const flat = reliefSurface(new Uint8ClampedArray(N * N * 4).fill(150), N, false, 1);
    for (let i = 0; i < flat.length; i += 4) {
      expect(flat[i]).toBeGreaterThan(250);
      expect(flat[i + 1]).toBe(flat[1]);
    }
  });

  it('omgedraaid: de lichte voeg ligt diep', () => {
    const light = groove(32).map((v, i) => (i % 4 === 3 ? 255 : 240 - v));
    const o = reliefSurface(light, N, true, 1);
    expect(o[(10 * N + 32) * 4]).toBeLessThan(o[(10 * N + 10) * 4]);
  });
});
