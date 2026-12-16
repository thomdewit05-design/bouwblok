import { describe, expect, it } from 'vitest';
import { findRooms, normalizePlans, openingProblem, planFromObjects, planToObjects, wallLen, type PlanOpening } from '../src/engine/plan';
import type { Level } from '../src/engine/store';
import { id, plan, roomWalls } from './helpers';

const L0: Level = { id: 'L0', name: 'Begane grond', y: 0, h: 2.8 };
const L1: Level = { id: 'L1', name: '1e verdieping', y: 2.8, h: 2.8 };
const names = { wall: (i: number) => `Muur ${i + 1}` };

describe('ruimtes herkennen (findRooms)', () => {
  it('een kamer van 5 x 4 m (hartlijnen) met muren van 20 cm is 4,8 x 3,8 = 18,24 m² binnen de muren', () => {
    const rooms = findRooms(plan(roomWalls(0, 0, 5, 4)));
    expect(rooms).toHaveLength(1);
    expect(rooms[0].area).toBeCloseTo(18.24, 1);
  });

  it('een open vorm (drie muren) is geen ruimte', () => {
    const w = roomWalls(0, 0, 5, 4).slice(0, 3);
    expect(findRooms(plan(w))).toHaveLength(0);
  });

  it('een tussenmuur deelt een kamer in tweeën', () => {
    const walls = [...roomWalls(0, 0, 6, 4), { id: id(), a: [3, 0] as [number, number], b: [3, 4] as [number, number], t: 0.1 }];
    const rooms = findRooms(plan(walls)).sort((a, b) => a.at[0] - b.at[0]);
    expect(rooms).toHaveLength(2);
    // links: 3 - 0,1 - 0,05 = 2,85 breed; 4 - 0,2 = 3,8 diep
    expect(rooms[0].area).toBeCloseTo(2.85 * 3.8, 1);
    expect(rooms[1].area).toBeCloseTo(2.85 * 3.8, 1);
  });

  it('een ruimtenaam wordt aan de juiste ruimte gekoppeld', () => {
    const walls = [...roomWalls(0, 0, 6, 4), { id: id(), a: [3, 0] as [number, number], b: [3, 4] as [number, number], t: 0.1 }];
    const rooms = findRooms(plan(walls, { labels: [{ id: 'k', x: 4.5, z: 2, name: 'Keuken' }] }));
    const keuken = rooms.find((r) => r.name === 'Keuken');
    expect(keuken).toBeDefined();
    expect(keuken!.at[0]).toBeGreaterThan(3);
  });

  it('kleine ruimtes (< 0,25 m²) tellen niet mee', () => {
    expect(findRooms(plan(roomWalls(0, 0, 0.6, 0.6)))).toHaveLength(0);
  });
});

describe('deuren en ramen controleren (openingProblem)', () => {
  const walls = roomWalls(0, 0, 5, 4);
  const door = (pos: number, w = 0.9): PlanOpening => ({ id: id('o'), wall: walls[0].id, type: 'door', pos, w, h: 2.1, sill: 0 });

  it('een deur midden in de muur is goed', () => {
    const d = door(2.5);
    expect(openingProblem(plan(walls, { openings: [d] }), d)).toBeNull();
  });
  it('een deur die uit de muur steekt', () => {
    const d = door(0.2);
    expect(openingProblem(plan(walls, { openings: [d] }), d)).toMatch(/buiten de muur/);
  });
  it('twee openingen die overlappen', () => {
    const a = door(2.5);
    const b = door(3);
    expect(openingProblem(plan(walls, { openings: [a, b] }), b)).toMatch(/overlapt/);
  });
  it('een opening breder dan de muur', () => {
    const d = door(2.5, 6);
    expect(openingProblem(plan(walls, { openings: [d] }), d)).toMatch(/breder/);
  });
});

describe('plattegrond naar 3D (planToObjects)', () => {
  it('maakt 4 muren en 1 vloer, en trekt muren in de hoeken door', () => {
    const p = plan(roomWalls(0, 0, 5, 4));
    const objs = planToObjects(p, L0, names);
    const walls = objs.filter((o) => o.kind === 'wall');
    const floors = objs.filter((o) => o.kind === 'floor');
    expect(walls).toHaveLength(4);
    expect(floors).toHaveLength(1);
    // Hartlijn 5 m + aan beide kanten een halve dikte
    expect(walls[0].w).toBeCloseTo(5.2, 6);
    expect(walls[0].h).toBe(2.8);
    expect(objs.every((o) => o.fromPlan === 'L0' && o.level === 'L0')).toBe(true);
    // Vloer van de begane grond: 5 cm dik, op 0
    expect(floors[0].h).toBeCloseTo(0.05);
    expect(floors[0].y).toBe(0);
  });

  it('een deur komt op de juiste plek in de 3D-muur', () => {
    const walls = roomWalls(0, 0, 5, 4);
    const p = plan(walls, { openings: [{ id: 'd', wall: walls[0].id, type: 'door', pos: 2.5, w: 0.9, h: 2.1, sill: 0 }] });
    const wall = planToObjects(p, L0, names).find((o) => o.kind === 'wall' && o.openings?.length)!;
    const op = wall.openings![0];
    // muur begint 0,1 m vóór het hartlijnpunt: 0,1 + 2,5 - 0,45
    expect(op.x).toBeCloseTo(2.15, 6);
    expect(op.y).toBe(0);
    expect(op.w).toBe(0.9);
  });

  it('een raam dat te hoog is wordt ingekort tot onder het plafond', () => {
    const walls = roomWalls(0, 0, 5, 4);
    const p = plan(walls, { openings: [{ id: 'r', wall: walls[0].id, type: 'window', pos: 2.5, w: 1.2, h: 2.5, sill: 0.9 }] });
    const op = planToObjects(p, L0, names).find((o) => o.openings?.length)!.openings![0];
    expect(op.y + op.h).toBeLessThanOrEqual(2.8);
  });

  it('op een verdieping staat de vloer 20 cm dik onder het vloerniveau', () => {
    const floor = planToObjects(plan(roomWalls(0, 0, 5, 4)), L1, names).find((o) => o.kind === 'floor')!;
    expect(floor.h).toBeCloseTo(0.2);
    expect(floor.y).toBeCloseTo(2.6);
  });
});

describe('heen en terug: plattegrond -> 3D -> plattegrond', () => {
  it('geeft dezelfde muren, lengtes en deuren terug', () => {
    const walls = roomWalls(1, 2, 7, 6.5);
    const p = plan(walls, { openings: [{ id: 'd', wall: walls[2].id, type: 'door', pos: 1.5, w: 0.9, h: 2.1, sill: 0 }] });
    const back = planFromObjects(planToObjects(p, L0, names), 'L0');
    expect(back.walls).toHaveLength(4);
    const lens = back.walls.map(wallLen).sort();
    const want = walls.map(wallLen).sort();
    lens.forEach((l, i) => expect(l).toBeCloseTo(want[i], 3));
    expect(back.openings).toHaveLength(1);
    expect(back.openings[0].pos).toBeCloseTo(1.5, 3);
    expect(findRooms(back)[0].area).toBeCloseTo(findRooms(p)[0].area, 2);
  });
});

describe('kapotte of oude gegevens (normalizePlans)', () => {
  it('gooit onzin weg zonder te crashen', () => {
    expect(normalizePlans(null)).toEqual({});
    expect(normalizePlans('kapot')).toEqual({});
    const r = normalizePlans({ L0: { walls: [{ a: [0, 0], b: [3, 0], t: 0.2 }, { a: 'x' }, null], openings: 5, labels: [{ x: 1 }] } });
    expect(r.L0.walls).toHaveLength(1);
    expect(r.L0.openings).toEqual([]);
  });
});
