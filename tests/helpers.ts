import type { FloorPlan, PlanWall, Pt } from '../src/engine/plan';

let n = 0;
export const id = (p = 'w') => `${p}${++n}`;

/** Rechthoekige kamer op de hartlijnen van de muren, met de klok mee. */
export function roomWalls(x0: number, z0: number, x1: number, z1: number, t = 0.2): PlanWall[] {
  const c: Pt[] = [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
  return c.map((a, i) => ({ id: id(), a, b: c[(i + 1) % 4], t }));
}

export function plan(walls: PlanWall[], extra: Partial<FloorPlan> = {}): FloorPlan {
  return { walls, openings: [], labels: [], ...extra };
}
