import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Obj } from '../src/engine/store';

const KEY = 'bouwblok-model-v1';

const box = (name: string, extra: Partial<Obj> = {}): Obj =>
  ({ id: name, name, shape: 'box', x: 0, z: 0, y: 0, w: 1, d: 1, h: 1, rot: 0, color: '#ffffff', level: 'L0', ...extra }) as Obj;

/** Laadt de store opnieuw, zoals bij het opstarten van de app. */
async function freshStore() {
  vi.resetModules();
  return (await import('../src/engine/store')).store;
}

beforeEach(() => localStorage.clear());

describe('opstarten en tussentijds bewaren', () => {
  it('begint leeg met een begane grond', async () => {
    const store = await freshStore();
    expect(store.state.objects).toEqual([]);
    expect(store.state.levels).toHaveLength(1);
  });

  it('bewaart wijzigingen en laadt ze bij de volgende start', async () => {
    const s1 = await freshStore();
    s1.add(box('a'), box('b'));
    expect(JSON.parse(localStorage.getItem(KEY)!).objects).toHaveLength(2);
    const s2 = await freshStore();
    expect(s2.state.objects.map((o) => o.name)).toEqual(['a', 'b']);
  });

  it('een kapotte plattegrond wist niet de rest van het ontwerp', async () => {
    localStorage.setItem(KEY, JSON.stringify({ objects: [box('muur')], plans: { L0: { walls: 'kapot', openings: { x: 1 } } } }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const store = await freshStore();
    expect(store.state.objects.map((o) => o.name)).toEqual(['muur']);
    warn.mockRestore();
  });

  it('volledig onleesbare opslag geeft een leeg ontwerp in plaats van een crash', async () => {
    localStorage.setItem(KEY, '{dit is geen json');
    const store = await freshStore();
    expect(store.state.objects).toEqual([]);
  });

  it('ongeldige objecten worden overgeslagen', async () => {
    localStorage.setItem(KEY, JSON.stringify({ objects: [box('goed'), { name: 'zonder maten' }, null, box('nul', { w: 0 })] }));
    const store = await freshStore();
    expect(store.state.objects.map((o) => o.name)).toEqual(['goed']);
  });
});

describe('ongedaan maken', () => {
  it('toevoegen, ongedaan maken en opnieuw', async () => {
    const store = await freshStore();
    store.add(box('a'));
    store.add(box('b'));
    expect(store.state.objects).toHaveLength(2);
    store.undo();
    expect(store.state.objects.map((o) => o.name)).toEqual(['a']);
    store.undo();
    expect(store.state.objects).toHaveLength(0);
    store.redo();
    store.redo();
    expect(store.state.objects).toHaveLength(2);
    expect(store.state.canRedo).toBe(false);
  });

  it('verwijderen is ongedaan te maken', async () => {
    const store = await freshStore();
    store.add(box('a'), box('b'));
    store.remove(['a']);
    expect(store.state.objects.map((o) => o.name)).toEqual(['b']);
    store.undo();
    expect(store.state.objects.map((o) => o.name).sort()).toEqual(['a', 'b']);
  });
});

describe('plattegrond naar 3D (replaceFromPlan)', () => {
  it('vervangt alleen wat eerder uit dezelfde plattegrond kwam, in één stap', async () => {
    const store = await freshStore();
    store.add(box('eigen muur'), box('meubel', { level: 'L1' }));
    store.replaceFromPlan('L0', [box('p1', { fromPlan: 'L0' }), box('p2', { fromPlan: 'L0' })]);
    store.replaceFromPlan('L0', [box('p3', { fromPlan: 'L0' })]);
    expect(store.state.objects.map((o) => o.name).sort()).toEqual(['eigen muur', 'meubel', 'p3']);
    store.undo();
    expect(store.state.objects.map((o) => o.name).sort()).toEqual(['eigen muur', 'meubel', 'p1', 'p2']);
  });
});

describe('verdiepingen', () => {
  it('een nieuwe verdieping komt bovenop de hoogste en wordt actief', async () => {
    const store = await freshStore();
    store.addLevel();
    const [g, v] = store.state.levels;
    expect(v.y).toBeCloseTo(g.y + g.h);
    expect(store.state.activeLevel).toBe(v.id);
  });
});
