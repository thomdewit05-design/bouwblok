// De opdrachten die Claude via de koppeling geeft (zonder 3D-beeld).
import { beforeEach, describe, expect, it } from 'vitest';
import { runCommand } from '../src/engine/claudeCommands';
import { center, toWorld } from '../src/engine/geometry';
import { findRooms } from '../src/engine/plan';
import { store } from '../src/engine/store';
import type { Viewport } from '../src/engine/Viewport';

const vp = {} as Viewport; // de opdrachten hieronder hebben het 3D-beeld niet nodig
const run = (cmd: string, args: Record<string, unknown> = {}) => runCommand(vp, cmd, args) as { text: string };

beforeEach(() => store.load([], [], null));

describe('opdrachten van Claude', () => {
  it('plattegrond_tekenen: van muren naar ruimtes en 3D', () => {
    const r = run('plattegrond_tekenen', {
      muren: [
        { van: [0, 0], naar: [6, 0], dikte: 0.3 },
        { van: [6, 0], naar: [6, 4], dikte: 0.3 },
        { van: [6, 4], naar: [0, 4], dikte: 0.3 },
        { van: [0, 4], naar: [0, 0], dikte: 0.3 },
        { van: [3, 0], naar: [3, 4], dikte: 0.1 },
      ],
      deuren: [{ muur: 2, positie: 1.5 }, { muur: 4, positie: 2 }],
      ramen: [{ muur: 0, positie: 1.5, breedte: 1.4 }],
      ruimtes: [{ naam: 'Keuken', x: 1.5, z: 2 }, { naam: 'Kamer', x: 4.5, z: 2 }],
    });
    expect(r.text).toMatch(/5 muren, 3 deuren\/ramen, 2 dichte ruimte/);
    const plan = store.state.plans.L0;
    expect(findRooms(plan).map((x) => x.name).sort()).toEqual(['Kamer', 'Keuken']);
    const walls = store.state.objects.filter((o) => o.kind === 'wall');
    expect(walls).toHaveLength(5);
    expect(walls.reduce((n, w) => n + (w.openings?.length ?? 0), 0)).toBe(3);
    expect(store.state.objects.filter((o) => o.kind === 'floor')).toHaveLength(2);
  });

  it('meubel_plaatsen: midden en rugkant kloppen, en waarschuwt bij overlap', () => {
    run('muur_maken', { van: [0, 0], naar: [5, 0], dikte: 0.2 });
    const r = run('meubel_plaatsen', { meubel: 'bank', x: 2.5, z: 0.1, rug: 'noord' });
    expect(r.text).toMatch(/overlapt met Muur/);
    const bank = store.state.objects.find((o) => o.item === 'bank')!;
    expect(center(bank).x).toBeCloseTo(2.5);
    expect(bank.rot).toBe(0);
    run('meubel_plaatsen', { meubel: 'bed2', x: 2, z: 3, rug: 'oost' });
    expect(store.state.objects.find((o) => o.item === 'bed2')!.rot).toBeCloseTo(-Math.PI / 2);
  });

  it('deur_of_raam_plaatsen: positie vanaf het begin van de muur, en controleert of het past', () => {
    run('muur_maken', { van: [10, 0], naar: [10, 5] });
    const wall = store.state.objects.find((o) => o.kind === 'wall')!;
    run('deur_of_raam_plaatsen', { muur: wall.id, type: 'raam', positie: 1, breedte: 1, borstwering: 1.2 });
    const op = store.state.objects.find((o) => o.id === wall.id)!.openings![0];
    expect(op).toMatchObject({ type: 'window', x: 0.5, w: 1, y: 1.2 });
    // midden van het raam ligt 1 m vanaf "van" langs de muur
    const w2 = store.state.objects.find((o) => o.id === wall.id)!;
    const [mx, mz] = toWorld(w2, -w2.w / 2 + op.x + op.w / 2, 0);
    expect(mx).toBeCloseTo(10);
    expect(mz).toBeCloseTo(1);
    expect(() => run('deur_of_raam_plaatsen', { muur: wall.id, type: 'raam', positie: 1.2, breedte: 1 })).toThrow();
  });

  it('verven per vlak, aanpassen en ongedaan maken', () => {
    run('muur_maken', { van: [0, 0], naar: [4, 0] });
    const id = store.state.objects[0].id;
    run('verven', { id, vlak: 'front', kleur: 'blauw' });
    expect(store.state.objects[0].faces).toEqual({ front: { color: '#5b84b1' } });
    run('verven', { id, materiaal: 'baksteen' });
    expect(store.state.objects[0]).toMatchObject({ material: 'baksteen', faces: undefined });
    run('object_aanpassen', { id, x: 10, z: 5, hoogte: 2 });
    expect(center(store.state.objects[0])).toMatchObject({ x: 10, z: 5 });
    run('ongedaan_maken', { stappen: 1 });
    expect(center(store.state.objects[0]).x).toBeCloseTo(2);
  });

  it('ontwerp_bekijken geeft muren met van/naar en openingen', () => {
    run('muur_maken', { van: [0, 0], naar: [4, 0] });
    const id = store.state.objects[0].id;
    run('deur_of_raam_plaatsen', { muur: id, type: 'deur' });
    const data = JSON.parse(run('ontwerp_bekijken').text);
    expect(data.objecten[0]).toMatchObject({ soort: 'wall', van: [0, 0], naar: [4, 0], lengte: 4 });
    expect(data.objecten[0].openingen[0]).toMatchObject({ type: 'deur', positie: 2 });
  });

  it('duidelijke foutmeldingen', () => {
    expect(() => run('meubel_plaatsen', { meubel: 'raket', x: 0, z: 0 })).toThrow(/bestaat niet/);
    expect(() => run('verven', { id: 'nee', kleur: 'rood' })).toThrow(/bestaat niet/);
    expect(() => run('muur_maken', { van: [0, 0] })).toThrow(/naar/);
    expect(() => run('vliegen')).toThrow(/Onbekende opdracht/);
  });
});
