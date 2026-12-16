// Tekengereedschappen: Lijn, Rechthoek en Cirkel.
import * as THREE from 'three';
import { ACCENT, polyFromPoints, segmentsCross, snapStep, type KeyPoint } from '../geometry';
import { newId } from '../store';
import { fmt, fmtNum, parseLengths } from '../units';
import { Tool } from './Tool';
import { t } from '../../i18n';

const DEFAULT_COLOR = '#d8d2c4';

/** Kleur van het object waar je bovenop tekent, zodat het één geheel lijkt. */
function colorBelow(y: number, objects: { y: number; h: number; color: string }[]) {
  return objects.find((o) => o.h > 0 && Math.abs(o.y + o.h - y) < 1e-4)?.color ?? DEFAULT_COLOR;
}

export class RectTool extends Tool {
  protected start: THREE.Vector3 | null = null;
  private end = new THREE.Vector3();
  private hover: THREE.Vector3 | null = null;
  private preview = this.vp.makeFlat('rect');
  private labelW = this.vp.makeLabel();
  private labelD = this.vp.makeLabel();

  hint(): string {
    return this.start
      ? t('Klik het tweede hoekpunt, of typ de maten (bijv. 3;4) en druk op Enter. Esc = stoppen.')
      : t('Klik het eerste hoekpunt, op de grond of bovenop een object.');
  }

  measureLabel() {
    return t('Breedte; diepte');
  }

  onMove() {
    if (!this.start) {
      const hit = this.vp.pickTop(true);
      if (!hit) {
        this.hover = null;
        this.vp.hideSnap();
        return;
      }
      const s = this.vp.snap(hit.point, hit.y);
      this.hover = s.point;
      this.vp.showSnap(s.point, s.label);
      return;
    }
    const p = this.vp.rayAtY(this.start.y);
    if (!p) return;
    const s = this.vp.snap(p, this.start.y);
    this.end.copy(s.point);
    this.vp.showSnap(s.point, s.label);
    this.updatePreview();
  }

  onDown() {
    this.onMove(); // zorgt dat de positie klopt, ook zonder eerdere muisbeweging
    if (this.start) {
      this.finish();
      return false;
    }
    if (!this.hover) {
      this.vp.flash(t('Hier kun je niet tekenen. Klik op de grond of bovenop een object.'));
      return false;
    }
    this.start = this.hover.clone();
    this.end.copy(this.start);
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish();
  }

  applyMeasure(raw: string) {
    const vals = parseLengths(raw);
    if (!vals || vals.some((v) => v <= 0)) {
      this.vp.flash(t('Die maat begrijp ik niet. Typ bijvoorbeeld 3;4 of 350cm;2m.'));
      return;
    }
    if (!this.start) {
      this.vp.flash(t('Klik eerst het eerste hoekpunt, typ daarna de maten.'));
      return;
    }
    const a = this.start;
    const sx = Math.sign(this.end.x - a.x) || 1;
    const sz = Math.sign(this.end.z - a.z) || 1;
    const w = vals[0];
    const d = vals[1] ?? (Math.abs(this.end.z - a.z) || w);
    this.end.set(a.x + sx * w, a.y, a.z + sz * d);
    this.finish();
  }

  cancel() {
    if (!this.start) return false;
    this.reset();
    return true;
  }

  private updatePreview() {
    const a = this.start!;
    const b = this.end;
    const w = Math.abs(b.x - a.x);
    const d = Math.abs(b.z - a.z);
    const minX = Math.min(a.x, b.x);
    const minZ = Math.min(a.z, b.z);
    this.vp.setFlat(this.preview, minX + w / 2, a.y + 0.003, minZ + d / 2, w, d);
    if (w > 0) this.vp.setLabel(this.labelW, new THREE.Vector3(minX + w / 2, a.y, b.z), fmt(w));
    else this.labelW.visible = false;
    if (d > 0) this.vp.setLabel(this.labelD, new THREE.Vector3(b.x, a.y, minZ + d / 2), fmt(d));
    else this.labelD.visible = false;
    this.store.set({ measureLive: `${fmtNum(w)}; ${fmtNum(d)}` });
  }

  private reset() {
    this.start = null;
    this.preview.visible = false;
    this.labelW.visible = this.labelD.visible = false;
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }

  private finish() {
    const a = this.start;
    if (!a) return;
    const b = this.end.clone();
    this.reset();
    const w = Math.abs(b.x - a.x);
    const d = Math.abs(b.z - a.z);
    if (w < 0.01 || d < 0.01) {
      this.vp.flash(t('De rechthoek was te klein. Klik twee verschillende hoekpunten.'));
      return;
    }
    this.create(Math.min(a.x, b.x), Math.min(a.z, b.z), w, d, a.y);
  }

  /** Maakt het object; Kamer doet hier iets anders. */
  protected create(x: number, z: number, w: number, d: number, y: number) {
    this.store.add({
      id: newId(),
      name: this.store.nextName(t('Vorm')),
      shape: 'box',
      x,
      y,
      z,
      w,
      d,
      h: 0,
      rot: 0,
      color: colorBelow(y, this.store.state.objects),
    });
    this.vp.flash(t('Rechthoek gemaakt. Tip: kies Optrekken (P) om er een blok van te maken.'));
  }
}

export class CircleTool extends Tool {
  private c: THREE.Vector3 | null = null;
  private r = 0;
  private hover: THREE.Vector3 | null = null;
  private preview = this.vp.makeFlat('disc');
  private radiusLine = this.vp.makeLine();
  private labelR = this.vp.makeLabel();

  hint() {
    return this.c
      ? t('Beweeg naar buiten en klik, of typ de straal (bijv. 1,5) en druk op Enter. Esc = stoppen.')
      : t('Klik het middelpunt van de cirkel, op de grond of bovenop een object.');
  }

  measureLabel() {
    return t('Straal');
  }

  onMove() {
    if (!this.c) {
      const hit = this.vp.pickTop(true);
      if (!hit) {
        this.hover = null;
        this.vp.hideSnap();
        return;
      }
      const s = this.vp.snap(hit.point, hit.y);
      this.hover = s.point;
      this.vp.showSnap(s.point, s.label);
      return;
    }
    const p = this.vp.rayAtY(this.c.y);
    if (!p) return;
    const s = this.vp.snap(p, this.c.y, undefined, false);
    const edge = s.label ? s.point : p;
    this.r = s.label ? edge.distanceTo(this.c) : snapStep(edge.distanceTo(this.c), 0.05);
    if (s.label) this.vp.showSnap(s.point, s.label);
    else this.vp.hideSnap();
    this.updatePreview(edge);
  }

  onDown() {
    this.onMove();
    if (this.c) {
      this.finish();
      return false;
    }
    if (!this.hover) {
      this.vp.flash(t('Hier kun je niet tekenen. Klik op de grond of bovenop een object.'));
      return false;
    }
    this.c = this.hover.clone();
    this.r = 0;
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish();
  }

  applyMeasure(raw: string) {
    const r = parseLengths(raw)?.[0];
    if (!r || r <= 0) {
      this.vp.flash(t('Die maat begrijp ik niet. Typ de straal, bijvoorbeeld 1,5 of 75cm.'));
      return;
    }
    if (!this.c) {
      this.vp.flash(t('Klik eerst het middelpunt, typ daarna de straal.'));
      return;
    }
    this.r = r;
    this.finish();
  }

  cancel() {
    if (!this.c) return false;
    this.reset();
    return true;
  }

  private updatePreview(edge: THREE.Vector3) {
    const c = this.c!;
    const dia = this.r * 2;
    this.vp.setFlat(this.preview, c.x, c.y + 0.003, c.z, dia, dia);
    const dir = edge.clone().sub(c).setY(0);
    if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0);
    const rim = c.clone().addScaledVector(dir.normalize(), this.r);
    this.vp.setLine(this.radiusLine, c, rim);
    this.vp.setLabel(this.labelR, c.clone().lerp(rim, 0.5), `r = ${fmt(this.r)}`);
    this.store.set({ measureLive: fmtNum(this.r) });
  }

  private reset() {
    this.c = null;
    this.preview.visible = false;
    this.radiusLine.visible = false;
    this.labelR.visible = false;
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }

  private finish() {
    const c = this.c;
    if (!c) return;
    const r = this.r;
    this.reset();
    if (r < 0.01) {
      this.vp.flash(t('De cirkel was te klein. Beweeg verder van het middelpunt.'));
      return;
    }
    this.store.add({
      id: newId(),
      name: this.store.nextName(t('Cirkel')),
      shape: 'cylinder',
      x: c.x - r,
      y: c.y,
      z: c.z - r,
      w: r * 2,
      d: r * 2,
      h: 0,
      rot: 0,
      color: colorBelow(c.y, this.store.state.objects),
    });
    this.vp.flash(t('Cirkel gemaakt. Met Optrekken (P) maak je er een cilinder van.'));
  }
}

/**
 * Lijn: teken een vrije vorm punt voor punt. Klik op het beginpunt (of druk
 * Enter) om hem te sluiten; dan wordt het een vlak dat je kunt optrekken.
 */
export class LineTool extends Tool {
  private pts: THREE.Vector3[] = [];
  private cur = new THREE.Vector3();
  private hover: THREE.Vector3 | null = null;
  private path = this.vp.makeLine(ACCENT);
  private rubber = this.vp.makeLine(ACCENT, true);
  private label = this.vp.makeLabel();

  hint() {
    if (this.pts.length === 0) return t('Klik het eerste punt van je vorm, op de grond of bovenop een object.');
    if (this.pts.length < 3)
      return t('Klik het volgende punt, of typ een lengte en druk op Enter. Backspace = laatste punt weg, Esc = stoppen.');
    return t('Klik op het beginpunt of druk op Enter om de vorm te sluiten. Backspace = laatste punt weg.');
  }

  measureLabel() {
    return t('Lengte');
  }

  onMove() {
    if (this.pts.length === 0) {
      const hit = this.vp.pickTop(true);
      if (!hit) {
        this.hover = null;
        this.vp.hideSnap();
        return;
      }
      const s = this.vp.snap(hit.point, hit.y);
      this.hover = s.point;
      this.vp.showSnap(s.point, s.label);
      return;
    }
    const last = this.pts[this.pts.length - 1];
    const p = this.vp.rayAtY(last.y);
    if (!p) return;
    const extra: KeyPoint[] = this.pts.map((v, i) => ({
      v,
      label: i === 0 && this.pts.length >= 3 ? t('Beginpunt – klik om te sluiten') : t('Hoekpunt'),
    }));
    const sn = this.vp.snap(p, last.y, undefined, false, extra);
    let label = sn.label;
    if (sn.label) {
      this.cur.copy(sn.point);
      this.vp.showSnap(sn.point, sn.label);
    } else {
      this.vp.hideSnap();
      const d = p.clone().sub(last);
      const ang = Math.atan2(Math.abs(d.z), Math.abs(d.x));
      const len = snapStep(d.length(), 0.05);
      if (ang < THREE.MathUtils.degToRad(4)) {
        this.cur.set(last.x + Math.sign(d.x) * len, last.y, last.z);
        label = t('Langs rode as');
      } else if (ang > THREE.MathUtils.degToRad(86)) {
        this.cur.set(last.x, last.y, last.z + Math.sign(d.z) * len);
        label = t('Langs groene as');
      } else {
        this.cur.set(snapStep(p.x, 0.05), last.y, snapStep(p.z, 0.05));
      }
    }
    const d = this.cur.clone().sub(last);
    this.vp.setLine(this.rubber, last, this.cur, this.vp.axisColor(d));
    const text = fmt(d.length());
    this.vp.setLabel(this.label, last.clone().lerp(this.cur, 0.5), label ? `${text} · ${label}` : text);
    this.store.set({ measureLive: fmtNum(d.length()) });
  }

  onDown() {
    this.onMove();
    if (this.pts.length === 0) {
      if (!this.hover) {
        this.vp.flash(t('Hier kun je niet tekenen. Klik op de grond of bovenop een object.'));
        return false;
      }
      this.pts = [this.hover.clone()];
      this.cur.copy(this.hover);
      this.redraw();
      return false;
    }
    this.addPoint(this.cur.clone());
    return false;
  }

  onKey(e: KeyboardEvent) {
    if (this.pts.length === 0) return false;
    if (e.key === 'Enter') {
      e.preventDefault();
      this.close();
      return true;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.pts.pop();
      if (this.pts.length === 0) this.reset();
      else this.redraw();
      return true;
    }
    return false;
  }

  applyMeasure(raw: string) {
    const len = parseLengths(raw)?.[0];
    if (!len || len <= 0) {
      this.vp.flash(t('Die lengte begrijp ik niet. Typ bijvoorbeeld 2,4 of 240cm.'));
      return;
    }
    const last = this.pts[this.pts.length - 1];
    if (!last) {
      this.vp.flash(t('Klik eerst het eerste punt, beweeg in de richting van de lijn en typ dan de lengte.'));
      return;
    }
    const dir = this.cur.clone().sub(last);
    if (dir.lengthSq() < 1e-8) {
      this.vp.flash(t('Beweeg de muis eerst in de richting waarin de lijn moet lopen.'));
      return;
    }
    this.addPoint(last.clone().addScaledVector(dir.normalize(), len));
  }

  cancel() {
    if (this.pts.length === 0) return false;
    this.reset();
    return true;
  }

  private addPoint(p: THREE.Vector3) {
    const last = this.pts[this.pts.length - 1];
    if (this.pts.length >= 3 && p.distanceTo(this.pts[0]) < 1e-4) {
      this.close();
      return;
    }
    if (p.distanceTo(last) < 0.01) return;
    for (let i = 0; i < this.pts.length - 2; i++) {
      if (segmentsCross(this.pts[i], this.pts[i + 1], last, p)) {
        this.vp.flash(t('Lijnen van één vorm mogen elkaar niet kruisen. Kies een ander punt.'));
        return;
      }
    }
    this.pts.push(p);
    this.redraw();
  }

  private close() {
    const pts = this.pts;
    if (pts.length < 3) {
      this.vp.flash(t('Een vorm heeft minstens drie punten nodig.'));
      return;
    }
    const n = pts.length;
    for (let i = 1; i < n - 2; i++) {
      if (segmentsCross(pts[i], pts[i + 1], pts[n - 1], pts[0])) {
        this.vp.flash(t('De vorm kan zo niet gesloten worden: de lijnen zouden elkaar kruisen.'));
        return;
      }
    }
    const poly = polyFromPoints(pts);
    if (poly.w < 0.01 || poly.d < 0.01) {
      this.vp.flash(t('Deze vorm is te smal. Zet de punten verder uit elkaar.'));
      return;
    }
    const y = pts[0].y;
    this.reset();
    this.store.add({
      id: newId(),
      name: this.store.nextName(t('Vorm')),
      shape: 'poly',
      y,
      h: 0,
      rot: 0,
      color: colorBelow(y, this.store.state.objects),
      ...poly,
    });
    this.vp.flash(t('Vorm gemaakt. Met Optrekken (P) maak je er een 3D-vorm van.'));
  }

  private redraw() {
    this.vp.setPath(this.path, this.pts);
    this.vp.refreshHint();
  }

  private reset() {
    this.pts = [];
    this.path.visible = this.rubber.visible = this.label.visible = false;
    this.vp.hideSnap();
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }
}
