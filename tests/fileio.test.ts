import { describe, expect, it, vi } from 'vitest';

describe('opslaan en openen (.bblok)', () => {
  it('serialize -> loadData geeft hetzelfde ontwerp terug, met plattegrond en verdiepingen', async () => {
    vi.resetModules();
    localStorage.clear();
    const { store } = await import('../src/engine/store');
    const { serialize, loadData } = await import('../src/engine/fileio');
    store.add({ id: 'a', name: 'Muur 1', shape: 'box', kind: 'wall', x: 1, z: 2, y: 0, w: 4, d: 0.2, h: 2.8, rot: 0.5, color: '#ece8e1', openings: [{ id: 'o', type: 'door', x: 1, y: 0, w: 0.9, h: 2.1 }] } as never);
    store.addLevel();
    store.setPlan('L0', { walls: [{ id: 'w', a: [0, 0], b: [3, 0], t: 0.2 }], openings: [], labels: [{ id: 'l', x: 1, z: 1, name: 'Keuken' }] });
    const text = serialize();
    const before = JSON.parse(text);

    store.load([], [], null);
    expect(store.state.objects).toHaveLength(0);

    loadData(JSON.parse(text), 'test');
    const after = JSON.parse(serialize());
    expect(after.objects).toEqual(before.objects);
    expect(after.levels).toEqual(before.levels);
    expect(after.plans).toEqual(before.plans);
    expect(store.state.fileName).toBe('test');
  });

  it('weigert een bestand zonder objecten', async () => {
    const { loadData } = await import('../src/engine/fileio');
    expect(() => loadData({ foo: 1 }, 'x')).toThrow(/geen Bouwblok-bestand/);
  });
});
