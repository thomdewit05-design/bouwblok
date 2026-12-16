// Meubels: kies rechts een meubel en klik om het neer te zetten. Kom je bij
// een muur, dan draait het meubel vanzelf met de rug tegen de muur.
import * as THREE from 'three';
import { buildObject, disposeGroup, toLocal, toWorld } from '../geometry';
import { findFurniture } from '../library';
import { newId, type Obj } from '../store';
import { fmt } from '../units';
import { Tool } from './Tool';
import { getLang, t } from '../../i18n';

const WALL_REACH = 0.5; // binnen deze afstand (m) van een muur gaat het meubel ertegenaan

export class PlaceTool extends Tool {
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private hover: Obj | null = null;
  private turn = 0; // extra draaiing in kwartslagen (Tab)

  hint() {
    const f = findFurniture(this.store.state.placeItem);
    return f
      ? t('Klik om {name} neer te zetten. Bij een muur gaat hij er vanzelf tegenaan. Tab = draaien, Alt = niet tegen de muur.', {
          name: t(f.name).toLowerCase(),
        })
      : t('Klik om het meubel neer te zetten. Bij een muur gaat hij er vanzelf tegenaan. Tab = draaien, Alt = niet tegen de muur.');
  }

  measureLabel() {
    return t('Breedte; diepte; hoogte');
  }

  onMove(e: PointerEvent) {
    const def = findFurniture(this.store.state.placeItem);
    const hit = this.vp.pickTop(true);
    if (!def || !hit) {
      this.clear();
      return;
    }
    const size = this.size();
    let p = hit.point.clone();
    let rot = (this.turn * Math.PI) / 2;
    let label = '';
    const wall = def.wall && !e.altKey ? this.nearWall(p, size.d) : null;
    if (wall) {
      p = wall.p;
      rot = wall.rot;
      label = t('Tegen de muur');
    } else {
      const s = this.vp.snap(p, hit.y);
      p = s.point;
      label = s.label;
    }
    const obj: Obj = {
      id: 'meubel-voorbeeld',
      name: t(def.name),
      shape: 'box',
      kind: 'furniture',
      item: def.id,
      x: p.x - size.w / 2,
      z: p.z - size.d / 2,
      y: hit.y,
      w: size.w,
      d: size.d,
      h: size.h,
      rot,
      color: '#c8c2b6',
    };
    this.hover = obj;
    this.showGhost(obj);
    if (label) this.vp.showSnap(p, label);
    else this.vp.hideSnap();
  }

  onDown(e: PointerEvent) {
    this.onMove(e);
    if (!this.hover) {
      this.vp.flash(t('Kies rechts eerst een meubel en klik dan op de vloer.'));
      return false;
    }
    const o = { ...this.hover, id: newId(), name: this.store.nextName(this.hover.name) };
    this.store.add(o);
    this.store.select([]); // blijven plaatsen voelt prettiger zonder blauw kader
    this.vp.flash(
      t('{name} geplaatst ({w} × {d}). Klik nog eens voor er nog een, of kies Selecteren (V).', {
        name: o.name,
        w: fmt(o.w),
        d: fmt(o.d),
      }),
    );
    return false;
  }

  onKey(e: KeyboardEvent) {
    if (e.key !== 'Tab') return false;
    e.preventDefault();
    this.turn = (this.turn + 1) % 4;
    return true;
  }

  /** Typen: een andere maat voor het gekozen meubel (alleen voor de volgende keer). */
  applyMeasure(raw: string) {
    const v = raw
      .split(/[;x* ]+/)
      .map((t) => parseFloat(t.replace(',', '.')))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (!v.length) {
      this.vp.flash(t('Typ de maat als breedte;diepte;hoogte, bijvoorbeeld 2;0,9;0,8.'));
      return;
    }
    const def = findFurniture(this.store.state.placeItem);
    if (!def) return;
    this.custom = { id: def.id, w: v[0], d: v[1] ?? def.d, h: v[2] ?? def.h };
    const en = getLang() === 'en';
    this.vp.flash(
      t('Het volgende {name} wordt {size} m.', {
        name: t(def.name).toLowerCase(),
        size: v.map((n) => (en ? String(n) : String(n).replace('.', ','))).join(' × '),
      }),
    );
  }

  private custom: { id: string; w: number; d: number; h: number } | null = null;

  private size() {
    const def = findFurniture(this.store.state.placeItem)!;
    if (this.custom?.id === def.id) return this.custom;
    return { w: def.w, d: def.d, h: def.h };
  }

  cancel() {
    const had = this.hover !== null;
    this.clear();
    return had;
  }

  /** Dichtstbijzijnde muurkant: middelpunt en draaiing zodat de rug ertegen staat. */
  private nearWall(p: THREE.Vector3, depth: number): { p: THREE.Vector3; rot: number } | null {
    let best: { p: THREE.Vector3; rot: number; dist: number } | null = null;
    for (const w of this.vp.visibleObjects()) {
      if (w.kind !== 'wall' || p.y < w.y - 0.01 || p.y > w.y + w.h) continue;
      const [lx, lz] = toLocal(w, p.x, p.z);
      if (Math.abs(lx) > w.w / 2) continue;
      const side = lz >= 0 ? 1 : -1;
      const dist = Math.abs(lz) - w.d / 2;
      if (dist < -0.01 || dist > WALL_REACH) continue;
      if (best && dist >= best.dist) continue;
      const [x, z] = toWorld(w, lx, side * (w.d / 2 + depth / 2 + 0.005));
      // Lokaal -z van het meubel (de rug) wijst naar de muur
      const rot = side > 0 ? w.rot : w.rot + Math.PI;
      best = { p: new THREE.Vector3(x, p.y, z), rot: Math.atan2(Math.sin(rot), Math.cos(rot)), dist };
    }
    return best;
  }

  private showGhost(o: Obj) {
    const key = JSON.stringify(o);
    if (key === this.ghostKey && this.ghost) return;
    this.removeGhost();
    const g = buildObject(o, true);
    g.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        const orig = c.material as THREE.MeshStandardMaterial;
        const m = orig.clone();
        orig.dispose();
        m.transparent = true;
        m.opacity = 0.6;
        m.depthWrite = false;
        c.material = m;
        c.castShadow = false;
        c.userData = {};
      }
    });
    this.vp.scene.add(g);
    this.ghost = g;
    this.ghostKey = key;
  }

  private removeGhost() {
    if (!this.ghost) return;
    this.vp.scene.remove(this.ghost);
    disposeGroup(this.ghost);
    this.ghost = null;
    this.ghostKey = '';
  }

  private clear() {
    this.hover = null;
    this.removeGhost();
    this.vp.hideSnap();
  }
}
