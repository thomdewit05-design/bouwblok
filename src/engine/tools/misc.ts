// Selecteren, Meten (met hulplijnen) en Verf.
import * as THREE from 'three';
import { ACCENT, center, faceOf } from '../geometry';
import { newId, type FaceId, type Obj } from '../store';
import type { MeshHit } from '../Viewport';
import { fmt, fmtNum, parseLengths } from '../units';
import { Tool } from './Tool';
import { n_, t } from '../../i18n';

export class SelectTool extends Tool {
  cursor = 'default';
  private boxStart: THREE.Vector2 | null = null;
  private additive = false;
  private box = this.vp.makeOverlay('select-box');

  hint() {
    return t('Klik op een object om het te selecteren. Shift+klik = erbij of eraf. Sleep over een lege plek voor een selectiekader. Ctrl+A = alles.');
  }

  onMove() {
    if (this.boxStart) {
      const a = this.boxStart;
      const b = this.vp.mousePx;
      Object.assign(this.box.style, {
        display: 'block',
        left: `${Math.min(a.x, b.x)}px`,
        top: `${Math.min(a.y, b.y)}px`,
        width: `${Math.abs(b.x - a.x)}px`,
        height: `${Math.abs(b.y - a.y)}px`,
      });
      return;
    }
    this.vp.setCursor(this.vp.pickObject() ? 'pointer' : 'default');
  }

  onDown(e: PointerEvent) {
    const hit = this.vp.pickObject();
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    const sel = this.store.state.selected;
    if (hit) {
      if (add) this.store.select(sel.includes(hit.id) ? sel.filter((id) => id !== hit.id) : [...sel, hit.id]);
      else this.store.select([hit.id]);
      return false;
    }
    if (!add) this.store.select([]);
    this.boxStart = this.vp.mousePx.clone();
    this.additive = add;
    return true;
  }

  onUp(moved: boolean) {
    const a = this.boxStart;
    this.boxStart = null;
    this.box.style.display = 'none';
    if (!a || !moved) return;
    const b = this.vp.mousePx;
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const minY = Math.min(a.y, b.y);
    const maxY = Math.max(a.y, b.y);
    // Een object hoort erbij als zijn middelpunt binnen het kader valt
    const inside = this.vp.visibleObjects()
      .filter((o) => {
        const m = center(o);
        const p = this.vp.toScreen(new THREE.Vector3(m.x, o.y + o.h / 2, m.z));
        return p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
      })
      .map((o) => o.id);
    const sel = this.additive ? [...new Set([...this.store.state.selected, ...inside])] : inside;
    this.store.select(sel);
    if (sel.length > 1) this.vp.flash(t('{n} objecten geselecteerd. Verplaatsen, Draaien en Schalen werken nu op allemaal.', { n: sel.length }));
  }

  cancel() {
    if (!this.boxStart) return false;
    this.boxStart = null;
    this.box.style.display = 'none';
    return true;
  }
}

export class MeasureTool extends Tool {
  private a: THREE.Vector3 | null = null;
  private b = new THREE.Vector3();
  private done = false;
  private line = this.vp.makeLine(ACCENT);
  private label = this.vp.makeLabel();
  private markA = this.vp.makeLabel('snap-mark');
  private markB = this.vp.makeLabel('snap-mark');
  private result = '';

  hint() {
    if (this.a && !this.done)
      return t('Klik het tweede punt (Shift+klik = daar een hulplijn). Of beweeg in een richting en typ een afstand om op die afstand een hulplijn te zetten.');
    if (this.done) return t('{result} Klik opnieuw voor een nieuwe meting.', { result: this.result });
    return t('Klik twee punten om de afstand te meten. De muis springt naar hoekpunten en hulplijnen.');
  }

  measureLabel() {
    return this.a && !this.done ? t('Hulplijn op') : t('Afstand');
  }

  onMove() {
    const s = this.vp.snap3D();
    if (!s) {
      this.vp.hideSnap();
      return;
    }
    let p = s.point;
    let label = s.label;
    if (this.a && !this.done && !s.label) {
      // Recht langs een as? Dan maken we het precies recht (handig voor hulplijnen).
      const d = p.clone().sub(this.a);
      const len = d.length();
      if (len > 0.05) {
        const ax = Math.abs(d.x) / len;
        const az = Math.abs(d.z) / len;
        if (ax > 0.995) {
          p = new THREE.Vector3(p.x, this.a.y, this.a.z);
          label = t('Langs rode as');
        } else if (az > 0.995) {
          p = new THREE.Vector3(this.a.x, this.a.y, p.z);
          label = t('Langs groene as');
        }
      }
    }
    this.vp.showSnap(p, label);
    if (this.a && !this.done) {
      this.b.copy(p);
      this.update();
    }
  }

  onDown(e: PointerEvent) {
    this.onMove();
    const s = this.vp.snap3D();
    if (!s) return false;
    if (!this.a || this.done) {
      this.clear();
      this.a = s.point.clone();
      this.b.copy(this.a);
      this.markA.visible = true;
      this.markA.position.copy(this.a);
      this.vp.refreshHint();
      return true;
    }
    this.update();
    this.finish();
    if (e.shiftKey) this.addGuide(this.b.clone());
    return false;
  }

  onUp(moved: boolean) {
    if (moved) this.finish();
  }

  /** Getypte afstand: zet een hulplijn op die afstand, in de richting van de muis. */
  applyMeasure(raw: string) {
    const len = parseLengths(raw)?.[0];
    if (len === undefined || len <= 0) {
      this.vp.flash(t('Typ een afstand, bijvoorbeeld 1,2 of 120cm.'));
      return;
    }
    if (!this.a || this.done) {
      this.vp.flash(t('Klik eerst een beginpunt, beweeg in een richting en typ dan de afstand voor de hulplijn.'));
      return;
    }
    const dir = this.b.clone().sub(this.a);
    if (dir.lengthSq() < 1e-8) {
      this.vp.flash(t('Beweeg de muis eerst in de richting waarin de hulplijn moet komen.'));
      return;
    }
    this.b.copy(this.a).addScaledVector(dir.normalize(), len);
    this.update();
    this.finish();
    this.addGuide(this.b.clone());
  }

  cancel() {
    if (!this.a) return false;
    this.clear();
    return true;
  }

  private addGuide(p: THREE.Vector3) {
    const guides = this.store.state.guides;
    if (guides.some((g) => Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z) < 1e-4)) return;
    this.store.commitGuides([...guides, { id: newId(), x: p.x, y: p.y, z: p.z }]);
    this.vp.flash(t('Hulplijnen gezet (rood en groen door het punt). De muis springt er nu naartoe bij het tekenen.'));
  }

  private update() {
    const a = this.a!;
    const d = this.b.clone().sub(a);
    this.vp.setLine(this.line, a, this.b, this.vp.axisColor(d));
    this.vp.setLabel(this.label, a.clone().lerp(this.b, 0.5), fmt(d.length()));
    this.store.set({ measureLive: fmtNum(d.length()) });
  }

  private finish() {
    if (!this.a || this.a.distanceTo(this.b) < 1e-6) return;
    const d = this.b.clone().sub(this.a);
    this.done = true;
    this.markB.visible = true;
    this.markB.position.copy(this.b);
    const parts = [
      Math.abs(d.x) > 1e-4 ? t('breedte {v}', { v: fmtNum(Math.abs(d.x)) }) : '',
      Math.abs(d.z) > 1e-4 ? t('diepte {v}', { v: fmtNum(Math.abs(d.z)) }) : '',
      Math.abs(d.y) > 1e-4 ? t('hoogte {v}', { v: fmtNum(Math.abs(d.y)) }) : '',
    ].filter(Boolean);
    this.result = t('Afstand: {d}.', { d: `${fmt(d.length())}${parts.length > 1 ? ` (${parts.join(' · ')})` : ''}` });
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }

  private clear() {
    this.a = null;
    this.done = false;
    this.line.visible = this.label.visible = this.markA.visible = this.markB.visible = false;
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }
}

export class PaintTool extends Tool {
  cursor = 'default';

  hint() {
    return t('Kies rechts een materiaal of kleur en klik op een vlak om alleen dat vlak te verven (zoals de binnenkant van een muur). Ctrl + klik = het hele object. Alt + klik = overnemen.');
  }

  /** Het vlak onder de muis, of null (kozijn, leuning, meubel). */
  private faceHit(): { obj: Obj; face: FaceId; hit: MeshHit } | null {
    const hit = this.vp.pickMesh();
    if (!hit || hit.opening || hit.part || hit.obj.kind === 'furniture' || hit.obj.kind === 'model' || hit.obj.h <= 0) return null;
    const n = hit.normal;
    return { obj: hit.obj, face: faceOf(n.x, n.y, n.z, hit.obj.shape === 'cylinder' || hit.obj.shape === 'poly'), hit };
  }

  onMove(e: PointerEvent) {
    const obj = this.vp.pickObject();
    this.vp.setCursor(obj ? 'pointer' : 'default');
    const f = e.ctrlKey ? null : this.faceHit();
    this.vp.setHint(
      f
        ? t('{face} van {name} – klik om te verven, Ctrl+klik = het hele object.', { face: t(FACE_NAMES[f.face]), name: f.obj.name })
        : this.hint(),
    );
  }

  onDown(e: PointerEvent) {
    const obj = this.vp.pickObject();
    if (!obj) return false;
    const { paintColor, paintMaterial } = this.store.state;
    const f = this.faceHit();
    if (e.altKey) {
      const src = (f && obj.faces?.[f.face]) || { color: obj.color, material: obj.material };
      this.store.set({ paintColor: src.color, paintMaterial: src.material ?? null });
      this.vp.flash(
        src.material
          ? t('Materiaal van {name} overgenomen.', { name: obj.name })
          : t('Kleur van {name} overgenomen.', { name: obj.name }),
      );
      return false;
    }
    if (obj.kind === 'furniture' || obj.kind === 'model') {
      this.vp.flash(t('Meubels en geïmporteerde modellen houden hun eigen kleuren.'));
      return false;
    }
    const paint = paintMaterial ? { color: obj.color, material: paintMaterial } : { color: paintColor };
    if (e.ctrlKey || e.metaKey || !f) {
      // Hele object (ook als je op een kozijn of leuning klikt)
      if (paintMaterial) this.store.update(obj.id, { material: paintMaterial, faces: undefined });
      else this.store.update(obj.id, { color: paintColor, material: undefined, faces: undefined });
      return false;
    }
    const cur = obj.faces?.[f.face];
    if (cur && cur.color === paint.color && cur.material === paint.material) return false;
    this.store.update(obj.id, { faces: { ...obj.faces, [f.face]: paint } });
    return false;
  }

}

/** Namen van de vlakken, voor in de hulpregel. */
export const FACE_NAMES: Record<FaceId, string> = {
  top: n_('Bovenkant'),
  bottom: n_('Onderkant'),
  left: n_('Linker kopse kant'),
  right: n_('Rechter kopse kant'),
  front: n_('Voorkant'),
  back: n_('Achterkant'),
  side: n_('Zijkant'),
};
