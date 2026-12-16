import { describe, expect, it } from 'vitest';
import { freeSpot, objectsFor, parseDescription } from '../src/engine/describe';
import { buildObject, faceOf } from '../src/engine/geometry';
import { mirrorObjects } from '../src/engine/edit';
import { normalizeObj, type Obj } from '../src/engine/store';
import * as THREE from 'three';

describe('beschrijven (zonder internet)', () => {
  it('tafel met breedte × diepte', () => {
    const d = parseDescription('tafel 2 x 1')!;
    expect(d.item).toBe('eettafel');
    expect([d.w, d.d, d.h]).toEqual([2, 1, undefined]);
    expect(d.count).toBe(1);
  });
  it('aantal en meervoud', () => {
    expect(parseDescription('4 stoelen')).toMatchObject({ item: 'stoel', count: 4 });
    expect(parseDescription('twee bedden')).toMatchObject({ item: 'bed2', count: 2 });
  });
  it('maat met een woord: hoog, breed, lang', () => {
    expect(parseDescription('kast 1,2 hoog')).toMatchObject({ item: 'boekenkast', h: 1.2 });
    expect(parseDescription('rode bank 2,5 breed')).toMatchObject({ item: 'bank', w: 2.5, color: '#b5483a' });
    // bij een bed is de lange kant de diepte
    expect(parseDescription('bed 2,2 lang')).toMatchObject({ item: 'bed2', d: 2.2 });
    expect(parseDescription('hoogte 90 cm bureau')).toMatchObject({ item: 'bureau', h: 0.9 });
  });
  it('centimeters en het langste woord eerst', () => {
    expect(parseDescription('bureaustoel')!.item).toBe('bureaustoel');
    expect(parseDescription('tafel 200 x 90')).toMatchObject({ w: 2, d: 0.9 });
    expect(parseDescription('ronde zuil 30 cm 2,5 hoog')).toMatchObject({ shape: 'cylinder', w: 0.3, h: 2.5 });
  });
  it('vormen, kamers en Engels', () => {
    expect(parseDescription('muur 5 m')).toMatchObject({ shape: 'wall', w: 5 });
    expect(parseDescription('kamer 4 bij 3')).toMatchObject({ shape: 'room', w: 4, d: 3 });
    expect(parseDescription('table 2 x 1')).toMatchObject({ item: 'eettafel', w: 2, d: 1 });
    expect(parseDescription('4 chairs')).toMatchObject({ item: 'stoel', count: 4 });
  });
  it('onbekend: null', () => {
    expect(parseDescription('iets moois')).toBeNull();
  });
  it('maakt objecten naast elkaar op een vrije plek', () => {
    const lv = { id: 'L0', y: 0, h: 2.8 };
    const ctx = { objects: [] as Obj[], level: lv, wallT: 0.2, at: { x: 0, z: 0 }, nextName: (p: string, tk: Set<string>) => `${p} ${tk.size + 1}` };
    const objs = objectsFor(parseDescription('3 stoelen')!, ctx);
    expect(objs).toHaveLength(3);
    expect(objs.map((o) => o.name)).toEqual(['Stoel 1', 'Stoel 2', 'Stoel 3']);
    expect(objs[1].x - objs[0].x).toBeCloseTo(0.55);
    // Er staat al iets in het midden: ergens anders neerzetten, zonder overlap
    const block = { id: 'b', name: 'b', shape: 'box', x: -1, z: -1, y: 0, w: 2, d: 2, h: 1, rot: 0, color: '#fff', level: 'L0' } as Obj;
    const p = freeSpot({ objects: [block], level: lv, at: { x: 0, z: 0 } }, 1, 1);
    const overlap = p.x < 1 && p.x + 1 > -1 && p.z < 1 && p.z + 1 > -1;
    expect(overlap).toBe(false);
  });
});

describe('verven per vlak', () => {
  it('vlak uit de richting van de normaal', () => {
    expect(faceOf(0, 0, 1)).toBe('front');
    expect(faceOf(0, 0, -1)).toBe('back');
    expect(faceOf(1, 0, 0)).toBe('right');
    expect(faceOf(-1, 0, 0)).toBe('left');
    expect(faceOf(0, 1, 0)).toBe('top');
    expect(faceOf(0.5, 0.7, 0)).toBe('top'); // dakvlak
    expect(faceOf(1, 0, 0, true)).toBe('side');
  });
  const wall: Obj = { id: 'w', name: 'Muur', shape: 'box', kind: 'wall', x: 0, z: 0, y: 0, w: 4, d: 0.2, h: 2.6, rot: 0, color: '#ffffff', openings: [] };
  it('een muur met een geverfde binnenkant krijgt een eigen materiaal voor dat vlak', () => {
    const g = buildObject({ ...wall, faces: { front: { color: '#ff0000' } } }, false);
    const mesh = g.getObjectsByProperty('type', 'Mesh').find((m) => (m as THREE.Mesh).userData.id === 'w') as THREE.Mesh;
    expect(Array.isArray(mesh.material)).toBe(true);
    const mats = mesh.material as THREE.MeshStandardMaterial[];
    const groups = mesh.geometry.groups;
    const red = groups.filter((gr) => mats[gr.materialIndex!].color.getHexString() === 'ff0000');
    expect(red).toHaveLength(1);
    // Alle driehoeken van dat vlak wijzen naar +z
    const pos = mesh.geometry.getAttribute('position');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = red[0].start; i < red[0].start + red[0].count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      expect(b.sub(a).cross(c.sub(a)).z).toBeGreaterThan(0);
    }
  });
  it('zonder geverfde vlakken: één materiaal', () => {
    const g = buildObject(wall, false);
    const mesh = g.getObjectsByProperty('type', 'Mesh').find((m) => (m as THREE.Mesh).userData.id === 'w') as THREE.Mesh;
    expect(Array.isArray(mesh.material)).toBe(false);
  });
  it('vlakken blijven bewaard bij opslaan en laden', () => {
    const o = normalizeObj({ ...wall, faces: { back: { color: '#00ff00', material: 'baksteen' }, rubbish: 1 } } as unknown as Obj);
    expect(o?.faces).toEqual({ back: { color: '#00ff00', material: 'baksteen' } });
  });
  it('spiegelen wisselt binnen- en buitenkant mee', () => {
    const [m] = mirrorObjects([{ ...wall, faces: { front: { color: '#ff0000' } } }], 'z');
    expect(m.faces).toEqual({ back: { color: '#ff0000' } });
  });
});
