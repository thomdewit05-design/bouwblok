// Gereedschappen die bestaande objecten veranderen:
// Optrekken, Verplaatsen, Draaien en Schalen.
// Verplaatsen, Draaien en Schalen werken ook op meerdere geselecteerde objecten.
import * as THREE from 'three';
import { ACCENT, center, groupCenter, keyPoints, normAngle, rotVec, snapStep, toLocal, toWorld } from '../geometry';
import { newId, type Obj, type Store } from '../store';
import { fmt, fmtNum, parseLengths } from '../units';
import { Tool } from './Tool';
import { getLang, n_, t } from '../../i18n';

const HEIGHT_STEP = 0.05;

function parseNumber(raw: string): number | null {
  const m = raw.trim().replace('°', '').replace(',', '.').match(/^-?\d+(\.\d+)?$|^-?\.\d+$/);
  return m ? parseFloat(m[0]) : null;
}

function replaceObj(objects: Obj[], o: Obj) {
  return objects.map((x) => (x.id === o.id ? o : x));
}

function replaceMany(objects: Obj[], changed: Obj[]) {
  const map = new Map(changed.map((o) => [o.id, o]));
  return objects.map((x) => map.get(x.id) ?? x);
}

/** Klik je op een object dat bij een selectie van meerdere hoort, dan doet de hele selectie mee. */
function targets(store: Store, obj: Obj): Obj[] {
  if (store.isSelected(obj.id) && store.state.selected.length > 1) return store.selectedObjects();
  return [obj];
}

/** Zet een object met zijn middelpunt op (cx, cz). */
function atCenter(o: Obj, cx: number, cz: number): Obj {
  return { ...o, x: cx - o.w / 2, z: cz - o.d / 2 };
}

// =================================================================== Optrekken

type Face = 'top' | 'px' | 'nx' | 'pz' | 'nz' | 'radial';

const FACE_LABEL: Record<Face, string> = {
  top: n_('Hoogte'),
  px: n_('Breedte'),
  nx: n_('Breedte'),
  pz: n_('Diepte'),
  nz: n_('Diepte'),
  radial: n_('Diameter'),
};

function faceOf(o: Obj, n: THREE.Vector3, point?: THREE.Vector3, opening?: string): Face | null {
  if (o.kind === 'roof' || o.kind === 'furniture' || o.kind === 'model' || opening) return null; // daken en kozijnen: niet optrekken
  if (n.y > 0.9) return point && point.y < o.y + o.h - 0.01 ? null : 'top';
  if (point && o.kind === 'wall' && o.openings?.length) {
    // Binnenkant van een deur- of raamopening is geen zijkant van de muur
    const [lx] = toLocal(o, point.x, point.z);
    if (Math.abs(n.x) > 0.9 && Math.abs(lx) < o.w / 2 - 0.01) return null;
  }
  if (n.y < -0.9 || o.h <= 0) return null; // onderkant kun je niet optrekken
  if (o.shape === 'poly') return null; // zijkanten van een vrije vorm: (nog) niet
  if (o.shape === 'cylinder') return 'radial';
  if (Math.abs(n.x) > 0.9) return n.x > 0 ? 'px' : 'nx';
  if (Math.abs(n.z) > 0.9) return n.z > 0 ? 'pz' : 'nz';
  return null;
}

function sizeOf(o: Obj, f: Face) {
  return f === 'top' ? o.h : f === 'pz' || f === 'nz' ? o.d : o.w;
}

/** Nieuwe maat voor één vlak. De overkant blijft op zijn plek staan. */
function resize(o: Obj, f: Face, size: number): Obj {
  if (f === 'top') return { ...o, h: size };
  const c = center(o);
  if (f === 'radial') {
    const d = Math.max(0.02, o.d + (size - o.w));
    return { ...o, w: size, d, x: c.x - size / 2, z: c.z - d / 2 };
  }
  const alongX = f === 'px' || f === 'nx';
  const sign = f === 'px' || f === 'pz' ? 1 : -1;
  const delta = size - (alongX ? o.w : o.d);
  const [dx, dz] = alongX ? rotVec(o.rot, (sign * delta) / 2, 0) : rotVec(o.rot, 0, (sign * delta) / 2);
  const w = alongX ? size : o.w;
  const d = alongX ? o.d : size;
  const out: Obj = { ...o, w, d, x: c.x + dx - w / 2, z: c.z + dz - d / 2 };
  // Begin van een muur verschuift: deuren en ramen blijven op hun plek staan
  if (f === 'nx' && o.openings?.length) out.openings = o.openings.map((op) => ({ ...op, x: op.x + delta }));
  return out;
}

/** Wereldrichting waarin een zijvlak naar buiten wijst. */
function faceDir(o: Obj, f: Face, at: THREE.Vector3): THREE.Vector3 {
  if (f === 'radial') {
    const c = center(o);
    const v = new THREE.Vector3(at.x - c.x, 0, at.z - c.z);
    return v.lengthSq() > 1e-8 ? v.normalize() : new THREE.Vector3(1, 0, 0);
  }
  const local = { px: [1, 0], nx: [-1, 0], pz: [0, 1], nz: [0, -1], top: [0, 0] }[f];
  const [x, z] = rotVec(o.rot, local[0], local[1]);
  return new THREE.Vector3(x, 0, z);
}

function faceCenter(o: Obj, f: Face): THREE.Vector3 {
  const hw = o.w / 2;
  const hd = o.d / 2;
  const local = { top: [0, 0], px: [hw, 0], nx: [-hw, 0], pz: [0, hd], nz: [0, -hd], radial: [hw, 0] }[f];
  const [x, z] = toWorld(o, local[0], local[1]);
  return new THREE.Vector3(x, f === 'top' ? o.y + o.h : o.y + o.h / 2, z);
}

export class PushPullTool extends Tool {
  private s: { id: string; face: Face; orig: Obj; start: THREE.Vector3; dir: THREE.Vector3 } | null = null;
  private hover: { obj: Obj; face: Face; point: THREE.Vector3 } | null = null;
  private last: { id: string; face: Face } | null = null;

  private hlRect = this.vp.makeFlat('rect', 0.2);
  private hlDisc = this.vp.makeFlat('disc', 0.2);
  private hlPoly = this.vp.makeLine(ACCENT);
  private hlQuad: THREE.Group;
  private hlShell: THREE.Mesh;
  private label = this.vp.makeLabel();

  constructor(vp: ConstructorParameters<typeof Tool>[0]) {
    super(vp);
    // Verticaal vlak (voor zijkanten van een blok)
    const quadGeom = new THREE.PlaneGeometry(1, 1);
    const quadMat = new THREE.MeshBasicMaterial({
      color: ACCENT,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hlQuad = new THREE.Group();
    this.hlQuad.add(
      new THREE.Mesh(quadGeom, quadMat),
      new THREE.LineSegments(new THREE.EdgesGeometry(quadGeom), new THREE.LineBasicMaterial({ color: ACCENT })),
    );
    // Mantel (voor de zijkant van een cilinder)
    this.hlShell = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 64, 1, true), quadMat);
    for (const o of [this.hlQuad, this.hlShell]) {
      o.visible = false;
      vp.scene.add(o);
    }
  }

  hint() {
    if (!this.s)
      return t('Beweeg over een vlak – bovenkant of zijkant – en klik om het op te trekken of te verschuiven.');
    if (this.s.face === 'top')
      return t('Beweeg de muis omhoog of omlaag en klik, of typ de hoogte (bijv. 2,6) en druk op Enter.');
    return t('Beweeg de muis om de zijkant te verschuiven en klik, of typ de nieuwe {size} en druk op Enter.', {
      size: t(FACE_LABEL[this.s.face]).toLowerCase(),
    });
  }

  measureLabel() {
    return t(FACE_LABEL[this.s?.face ?? this.last?.face ?? 'top']);
  }

  onMove() {
    if (!this.s) {
      const hit = this.vp.pickMesh();
      const face = hit ? faceOf(hit.obj, hit.normal, hit.point, hit.opening) : null;
      if (!hit || !face) {
        this.hover = null;
        this.hideHighlight();
        this.vp.setCursor('crosshair');
        return;
      }
      this.hover = { obj: hit.obj, face, point: hit.point };
      this.showHighlight(hit.obj, face);
      this.vp.setCursor('pointer');
      return;
    }

    const s = this.s;
    let size: number;
    let label = '';
    if (s.face === 'top') {
      size = snapStep(Math.max(0, s.orig.h + this.vp.verticalOffset(s.start)), HEIGHT_STEP);
      // Snappen op dezelfde hoogte als een ander object
      for (const o of this.store.state.objects) {
        if (o.id === s.id || o.h <= 0) continue;
        const target = o.y + o.h - s.orig.y;
        if (target > 0 && Math.abs(target - size) < 0.08) {
          size = target;
          label = t('Even hoog als {name}', { name: o.name });
          break;
        }
      }
    } else {
      const along = this.vp.alongLine(s.start, s.dir);
      if (along === null) return;
      const mult = s.face === 'radial' ? 2 : 1;
      size = Math.max(0.02, snapStep(sizeOf(s.orig, s.face) + along * mult, HEIGHT_STEP));
    }
    this.apply(size, label);
  }

  onDown() {
    this.onMove();
    if (this.s) {
      this.finish(true);
      return false;
    }
    const h = this.hover;
    if (!h) return false;
    this.store.begin();
    this.s = { id: h.obj.id, face: h.face, orig: h.obj, start: h.point.clone(), dir: faceDir(h.obj, h.face, h.point) };
    this.hideHighlight();
    this.store.select([h.obj.id]);
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish(true);
  }

  applyMeasure(raw: string) {
    const size = parseLengths(raw)?.[0];
    const face = this.s?.face ?? this.last?.face ?? 'top';
    if (size === undefined || size < 0 || (face !== 'top' && size < 0.01)) {
      this.vp.flash(t('Die maat begrijp ik niet. Typ bijvoorbeeld 2,6 of 260cm.'));
      return;
    }
    if (this.s) {
      this.apply(size);
      this.finish(true);
      return;
    }
    const obj = this.store.find(this.last?.id);
    if (this.last && obj) {
      // Net opgetrokken? Dan pas je met een getypte maat de maat nog aan.
      this.store.commit(replaceObj(this.store.state.objects, resize(obj, this.last.face, size)));
      return;
    }
    this.vp.flash(t('Klik eerst op een vlak om het op te trekken.'));
  }

  cancel() {
    this.hideHighlight();
    if (!this.s) return false;
    this.s = null;
    this.store.end(false);
    this.label.visible = false;
    this.store.set({ measureLive: '' });
    return true;
  }

  private apply(size: number, label = '') {
    const s = this.s!;
    const o = resize(s.orig, s.face, size);
    this.store.preview(replaceObj(this.store.state.objects, o));
    const text = `${t(FACE_LABEL[s.face])} ${fmt(size)}`;
    this.vp.setLabel(this.label, faceCenter(o, s.face), label ? `${text} · ${label}` : text);
    this.store.set({ measureLive: fmtNum(size) });
  }

  private finish(keep: boolean) {
    const s = this.s;
    if (!s) return;
    this.s = null;
    this.store.end(keep);
    if (keep) this.last = { id: s.id, face: s.face };
    this.label.visible = false;
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }

  private hideHighlight() {
    this.hlRect.visible = this.hlDisc.visible = this.hlPoly.visible = this.hlQuad.visible = this.hlShell.visible = false;
  }

  private showHighlight(o: Obj, f: Face) {
    this.hideHighlight();
    const c = center(o);
    const top = o.y + o.h + 0.004;
    if (f === 'top' && o.shape === 'poly' && o.pts) {
      const ring = o.pts.map(([px, pz]) => {
        const [x, z] = toWorld(o, px * o.w, pz * o.d);
        return new THREE.Vector3(x, top, z);
      });
      this.vp.setPath(this.hlPoly, [...ring, ring[0]]);
    } else if (f === 'top') {
      this.vp.setFlat(o.shape === 'cylinder' ? this.hlDisc : this.hlRect, c.x, top, c.z, o.w, o.d, o.rot);
    } else if (f === 'radial') {
      this.hlShell.visible = true;
      this.hlShell.position.set(c.x, o.y + o.h / 2, c.z);
      this.hlShell.scale.set(o.w * 1.01, o.h, o.d * 1.01);
      this.hlShell.rotation.set(0, o.rot, 0);
    } else {
      const p = faceCenter(o, f).addScaledVector(faceDir(o, f, new THREE.Vector3()), 0.004);
      const turn = { px: Math.PI / 2, nx: -Math.PI / 2, pz: 0, nz: Math.PI }[f];
      this.hlQuad.visible = true;
      this.hlQuad.position.copy(p);
      this.hlQuad.rotation.set(0, o.rot + turn, 0);
      this.hlQuad.scale.set(f === 'px' || f === 'nx' ? o.d : o.w, o.h, 1);
    }
  }
}

// =================================================================== Verplaatsen

type MoveMode = 'free' | 'x' | 'z' | 'y';

export class MoveTool extends Tool {
  cursor = 'default';
  private s: { origs: Obj[]; ids: Set<string>; grab: THREE.Vector3; mode: MoveMode; delta: THREE.Vector3 } | null = null;
  private line = this.vp.makeLine(ACCENT, true);
  private label = this.vp.makeLabel();

  hint() {
    return this.s
      ? t('Beweeg en klik om neer te zetten, of typ een afstand. Pijltjes: → langs rood, ← langs groen, ↑ omhoog/omlaag, ↓ vrij.')
      : t('Klik op een object (of een selectie) en verplaats het. Houd Ctrl ingedrukt bij het klikken om een kopie te maken.');
  }

  measureLabel() {
    return t('Afstand');
  }

  onMove() {
    if (!this.s) {
      const hit = this.vp.pickMesh();
      this.vp.setCursor(hit ? 'move' : 'default');
      const kp = hit ? this.vp.nearestKeyPoint(keyPoints(hit.obj)) : null;
      if (kp) this.vp.showSnap(kp.v, kp.label);
      else this.vp.hideSnap();
      return;
    }
    const s = this.s;
    let label = '';
    const delta = new THREE.Vector3();
    if (s.mode === 'y') {
      const minY = Math.min(...s.origs.map((o) => o.y));
      const dy = Math.max(-minY, snapStep(this.vp.verticalOffset(s.grab), HEIGHT_STEP));
      delta.set(0, dy, 0);
      label = t('Omhoog/omlaag');
      this.vp.hideSnap();
    } else {
      const p = this.vp.rayAtY(s.grab.y);
      if (!p) return;
      const sn = this.vp.snap(p, s.grab.y, s.ids, false);
      delta.subVectors(sn.point, s.grab).setY(0);
      label = sn.label;
      if (s.mode === 'x') {
        delta.z = 0;
        label = t('Langs rode as');
      } else if (s.mode === 'z') {
        delta.x = 0;
        label = t('Langs groene as');
      } else if (!sn.label && delta.length() > 0.05) {
        // Bijna recht? Dan maken we het recht: zo schuif je niet per ongeluk scheef.
        const ang = Math.atan2(Math.abs(delta.z), Math.abs(delta.x));
        if (ang < THREE.MathUtils.degToRad(5)) {
          delta.z = 0;
          label = t('Langs rode as');
        } else if (ang > THREE.MathUtils.degToRad(85)) {
          delta.x = 0;
          label = t('Langs groene as');
        }
      }
      if (!sn.label || s.mode !== 'free') {
        delta.x = snapStep(delta.x, HEIGHT_STEP);
        delta.z = snapStep(delta.z, HEIGHT_STEP);
      }
      if (sn.label && s.mode === 'free') this.vp.showSnap(sn.point, sn.label);
      else this.vp.hideSnap();
    }
    this.apply(delta, label);
  }

  onDown(e: PointerEvent) {
    if (this.s) {
      this.onMove();
      this.finish(true);
      return false;
    }
    const hit = this.vp.pickMesh();
    if (!hit) return false;
    const kp = this.vp.nearestKeyPoint(keyPoints(hit.obj));
    const grab = kp ? kp.v.clone() : hit.point.clone();
    this.store.begin();
    let origs = targets(this.store, hit.obj);
    if (e.ctrlKey || e.metaKey) {
      const taken = new Set<string>();
      origs = origs.map((o) => {
        const name = this.store.nextName(o.name, taken);
        taken.add(name);
        return { ...o, id: newId(), name };
      });
      this.store.preview([...this.store.state.objects, ...origs]);
    }
    this.store.select(origs.map((o) => o.id));
    this.s = { origs, ids: new Set(origs.map((o) => o.id)), grab, mode: 'free', delta: new THREE.Vector3() };
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish(true);
  }

  onKey(e: KeyboardEvent) {
    if (!this.s) return false;
    const map: Record<string, MoveMode> = { ArrowRight: 'x', ArrowLeft: 'z', ArrowUp: 'y', ArrowDown: 'free' };
    const mode = map[e.key];
    if (!mode) return false;
    e.preventDefault();
    this.s.mode = this.s.mode === mode ? 'free' : mode;
    this.onMove();
    return true;
  }

  applyMeasure(raw: string) {
    const dist = parseLengths(raw)?.[0];
    if (dist === undefined) {
      this.vp.flash(t('Die afstand begrijp ik niet. Typ bijvoorbeeld 2 of 50cm.'));
      return;
    }
    if (!this.s) {
      this.vp.flash(t('Klik eerst op een object en beweeg in de richting waarin het moet.'));
      return;
    }
    const s = this.s;
    let dir = s.delta.clone();
    if (dir.lengthSq() < 1e-10)
      dir = s.mode === 'y' ? new THREE.Vector3(0, 1, 0) : s.mode === 'z' ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const delta = dir.normalize().multiplyScalar(dist);
    const minY = Math.min(...s.origs.map((o) => o.y));
    if (minY + delta.y < 0) delta.y = -minY;
    this.apply(delta, '');
    this.finish(true);
  }

  cancel() {
    this.vp.hideSnap();
    if (!this.s) return false;
    this.s = null;
    this.store.end(false);
    this.line.visible = this.label.visible = false;
    this.store.set({ measureLive: '' });
    return true;
  }

  private apply(delta: THREE.Vector3, label: string) {
    const s = this.s!;
    s.delta.copy(delta);
    const moved = s.origs.map((o) => ({ ...o, x: o.x + delta.x, y: o.y + delta.y, z: o.z + delta.z }));
    this.store.preview(replaceMany(this.store.state.objects, moved));
    const to = s.grab.clone().add(delta);
    this.vp.setLine(this.line, s.grab, to, this.vp.axisColor(delta));
    const text = fmt(delta.length());
    this.vp.setLabel(this.label, s.grab.clone().lerp(to, 0.5), label ? `${text} · ${label}` : text);
    this.store.set({ measureLive: fmtNum(delta.length()) });
  }

  private finish(keep: boolean) {
    if (!this.s) return;
    this.s = null;
    this.store.end(keep);
    this.line.visible = this.label.visible = false;
    this.vp.hideSnap();
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }
}

// =================================================================== Draaien

export class RotateTool extends Tool {
  cursor = 'default';
  private s: { origs: Obj[]; c: THREE.Vector3; a0: number } | null = null;
  private ring: THREE.Group;
  private baseLine = this.vp.makeLine(0x69707a, true);
  private armLine = this.vp.makeLine(ACCENT);
  private label = this.vp.makeLabel();

  constructor(vp: ConstructorParameters<typeof Tool>[0]) {
    super(vp);
    // Gradenboog: een ring met streepjes om de 15°
    this.ring = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: ACCENT,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    this.ring.add(new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 128).rotateX(-Math.PI / 2), ringMat));
    const pts: THREE.Vector3[] = [];
    for (let deg = 0; deg < 360; deg += 15) {
      const a = THREE.MathUtils.degToRad(deg);
      const inner = deg % 90 === 0 ? 0.8 : 0.9;
      pts.push(new THREE.Vector3(Math.cos(a) * inner, 0, -Math.sin(a) * inner));
      pts.push(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)));
    }
    this.ring.add(
      new THREE.LineSegments(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: ACCENT, depthTest: false }),
      ),
    );
    this.ring.renderOrder = 10;
    this.ring.visible = false;
    vp.scene.add(this.ring);
  }

  hint() {
    return this.s
      ? t('Beweeg de muis rond en klik, of typ het aantal graden (positief = tegen de klok in). Shift = per 1°.')
      : t('Klik op een object (of een selectie) om het om zijn middelpunt te draaien.');
  }

  measureLabel() {
    return t('Graden');
  }

  private angleAt(p: THREE.Vector3) {
    const c = this.s!.c;
    return Math.atan2(-(p.z - c.z), p.x - c.x);
  }

  onMove(e: PointerEvent) {
    if (!this.s) {
      this.vp.setCursor(this.vp.pickObject() ? 'pointer' : 'default');
      return;
    }
    const s = this.s;
    const p = this.vp.rayAtY(s.c.y);
    if (!p) return;
    const step = THREE.MathUtils.degToRad(e.shiftKey ? 1 : 15);
    const delta = snapStep(normAngle(this.angleAt(p) - s.a0), step);
    this.apply(delta);
    const radius = this.ring.scale.x;
    const dir = new THREE.Vector3(Math.cos(s.a0 + delta), 0, -Math.sin(s.a0 + delta));
    this.vp.setLine(this.armLine, s.c, s.c.clone().addScaledVector(dir, radius));
  }

  onDown(e: PointerEvent) {
    if (this.s) {
      this.onMove(e);
      this.finish(true);
      return false;
    }
    const obj = this.vp.pickObject();
    if (!obj) return false;
    const origs = targets(this.store, obj);
    const g = groupCenter(origs);
    const c = new THREE.Vector3(g.x, g.top + 0.01, g.z);
    const radius = Math.max(0.6, g.size * 0.65);
    this.s = { origs, c, a0: 0 };
    const p = this.vp.rayAtY(c.y);
    this.s.a0 = p && p.distanceTo(c) > 0.05 ? this.angleAt(p) : 0;
    this.store.begin();
    this.store.select(origs.map((o) => o.id));

    this.ring.visible = true;
    this.ring.position.copy(c);
    this.ring.scale.setScalar(radius);
    const base = new THREE.Vector3(Math.cos(this.s.a0), 0, -Math.sin(this.s.a0));
    this.vp.setLine(this.baseLine, c, c.clone().addScaledVector(base, radius));
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish(true);
  }

  applyMeasure(raw: string) {
    const deg = parseNumber(raw);
    if (deg === null) {
      this.vp.flash(t('Typ het aantal graden, bijvoorbeeld 45 of -90.'));
      return;
    }
    if (!this.s) {
      this.vp.flash(t('Klik eerst op het object dat je wilt draaien.'));
      return;
    }
    this.apply(THREE.MathUtils.degToRad(deg));
    this.finish(true);
  }

  cancel() {
    if (!this.s) return false;
    this.s = null;
    this.store.end(false);
    this.hide();
    return true;
  }

  private apply(delta: number) {
    const s = this.s!;
    // Elk object draait om zijn eigen as én zijn middelpunt draait mee om het midden van de groep
    const turned = s.origs.map((o) => {
      const m = center(o);
      const [dx, dz] = rotVec(delta, m.x - s.c.x, m.z - s.c.z);
      return { ...atCenter(o, s.c.x + dx, s.c.z + dz), rot: normAngle(o.rot + delta) };
    });
    this.store.preview(replaceMany(this.store.state.objects, turned));
    const deg = Math.round(THREE.MathUtils.radToDeg(delta) * 10) / 10;
    const degText = getLang() === 'en' ? String(deg) : String(deg).replace('.', ',');
    this.vp.setLabel(this.label, s.c, `${deg > 0 ? '+' : ''}${degText}°`);
    this.store.set({ measureLive: degText });
  }

  private hide() {
    this.ring.visible = this.baseLine.visible = this.armLine.visible = this.label.visible = false;
    this.store.set({ measureLive: '' });
  }

  private finish(keep: boolean) {
    if (!this.s) return;
    this.s = null;
    this.store.end(keep);
    this.hide();
    this.vp.refreshHint();
  }
}

// =================================================================== Schalen

export class ScaleTool extends Tool {
  cursor = 'default';
  private s: { origs: Obj[]; g: ReturnType<typeof groupCenter>; anchor: THREE.Vector2; d0: number } | null = null;
  private label = this.vp.makeLabel();

  hint() {
    return this.s
      ? t('Beweeg van het object af om te vergroten, ernaartoe om te verkleinen. Klik, of typ een factor (bijv. 2 of 50%).')
      : t('Klik op een object (of een selectie) om het in zijn geheel groter of kleiner te maken. Eén maat veranderen? Gebruik Optrekken op een zijkant.');
  }

  measureLabel() {
    return t('Factor');
  }

  onMove() {
    if (!this.s) {
      this.vp.setCursor(this.vp.pickObject() ? 'pointer' : 'default');
      return;
    }
    const f = Math.max(0.05, snapStep(this.vp.mousePx.distanceTo(this.s.anchor) / this.s.d0, 0.05));
    this.apply(f);
  }

  onDown() {
    if (this.s) {
      this.onMove();
      this.finish(true);
      return false;
    }
    const obj = this.vp.pickObject();
    if (!obj) return false;
    const origs = targets(this.store, obj);
    const g = groupCenter(origs);
    const anchor = this.vp.toScreen(new THREE.Vector3(g.x, (g.y + g.top) / 2, g.z));
    this.s = { origs, g, anchor, d0: Math.max(30, this.vp.mousePx.distanceTo(anchor)) };
    this.store.begin();
    this.store.select(origs.map((o) => o.id));
    this.vp.setCursor('nwse-resize');
    this.vp.refreshHint();
    return true;
  }

  onUp(moved: boolean) {
    if (moved) this.finish(true);
  }

  applyMeasure(raw: string) {
    const txt = raw.trim();
    const n = parseNumber(txt.replace('%', ''));
    const f = n === null ? null : txt.endsWith('%') ? n / 100 : n;
    if (f === null || f <= 0) {
      this.vp.flash(t('Typ een factor, bijvoorbeeld 2 (twee keer zo groot) of 50%.'));
      return;
    }
    if (!this.s) {
      this.vp.flash(t('Klik eerst op het object dat je wilt schalen.'));
      return;
    }
    this.apply(f);
    this.finish(true);
  }

  cancel() {
    if (!this.s) return false;
    this.s = null;
    this.store.end(false);
    this.label.visible = false;
    this.store.set({ measureLive: '' });
    return true;
  }

  private apply(f: number) {
    const { origs, g } = this.s!;
    // Alles groeit vanuit het midden van de groep; de onderkant blijft op dezelfde hoogte
    const scaled = origs.map((o) => {
      const m = center(o);
      const w = o.w * f;
      const d = o.d * f;
      const cx = g.x + (m.x - g.x) * f;
      const cz = g.z + (m.z - g.z) * f;
      return { ...o, w, d, h: o.h * f, y: g.y + (o.y - g.y) * f, x: cx - w / 2, z: cz - d / 2 };
    });
    this.store.preview(replaceMany(this.store.state.objects, scaled));
    const one = scaled.length === 1 ? scaled[0] : null;
    const sizeText = one ? ` · ${fmtNum(one.w)} × ${fmtNum(one.d)} × ${fmtNum(one.h)} m` : ` · ${t('{n} objecten', { n: scaled.length })}`;
    this.vp.setLabel(
      this.label,
      new THREE.Vector3(g.x, g.y + (g.top - g.y) * f, g.z),
      `×${fmtNum(f)} (${Math.round(f * 100)}%)${sizeText}`,
    );
    this.store.set({ measureLive: fmtNum(f) });
  }

  private finish(keep: boolean) {
    if (!this.s) return;
    this.s = null;
    this.store.end(keep);
    this.label.visible = false;
    this.vp.setCursor('default');
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }
}
