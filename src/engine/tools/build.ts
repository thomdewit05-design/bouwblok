// Bouwgereedschappen: Muur, Kamer, Deur/raam en Dak.
// Deze maken gewone objecten met een soort (kind): 'wall', 'floor' of 'roof'.
import * as THREE from 'three';
import {
  ACCENT,
  FLOOR_COLOR,
  ROOF_COLOR,
  WALL_COLOR,
  buildObject,
  disposeGroup,
  floorHoles,
  keyPoints,
  openingProblem,
  roofHeight,
  snapStep,
  stairInfo,
  stairLength,
  toLocal,
  toWorld,
  wallBetween,
  type KeyPoint,
} from '../geometry';
import { newId, type Obj, type Opening, type Store } from '../store';
import { fmt, fmtNum, parseLengths } from '../units';
import { RectTool } from './draw';
import { footprintRects } from '../roofplan';
import { Tool } from './Tool';
import { t } from '../../i18n';

const ERROR = 0xd64545;

/**
 * Muren langs een reeks punten op de hartlijn. Bij elke hoek loopt de ene
 * muur een halve dikte door en begint de volgende een halve dikte later,
 * zodat de hoeken precies dicht zijn zonder dat muren overlappen.
 */
function wallsAlong(
  pts: THREE.Vector3[],
  closed: boolean,
  ids: string[],
  thick: number,
  h: number,
  name: (i: number) => string,
): Obj[] {
  const segs: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  if (closed && pts.length > 2) segs.push([pts[pts.length - 1], pts[0]]);
  const out: Obj[] = [];
  segs.forEach(([a, b], i) => {
    const u = b.clone().sub(a).setY(0);
    const len = u.length();
    if (len < 0.01) return;
    u.divideScalar(len);
    const hasPrev = i > 0 || closed;
    const hasNext = i < segs.length - 1 || closed;
    const s = a.clone().addScaledVector(u, hasPrev ? thick / 2 : 0);
    const e = b.clone().addScaledVector(u, hasNext ? thick / 2 : 0);
    while (ids.length <= i) ids.push(newId());
    out.push({
      id: ids[i],
      name: name(i),
      shape: 'box',
      kind: 'wall',
      ...wallBetween(s, e, thick),
      y: a.y,
      h,
      color: WALL_COLOR,
      openings: [],
    });
  });
  return out;
}

/** Unieke namen "Muur 1", "Muur 2", ... voor een aantal nieuwe muren. */
function wallNames(store: Store, n: number): string[] {
  const taken = new Set<string>();
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const name = store.nextName(t('Muur'), taken);
    taken.add(name);
    out.push(name);
  }
  return out;
}

// =================================================================== Muur

/**
 * Muur: klik punt na punt; elk stuk wordt meteen een muur met de ingestelde
 * dikte en hoogte. Klik op het beginpunt om rond te gaan; Enter of Esc = klaar.
 */
export class WallTool extends Tool {
  private pts: THREE.Vector3[] = [];
  private ids: string[] = [];
  private base: Obj[] = [];
  private cur = new THREE.Vector3();
  private hover: THREE.Vector3 | null = null;
  private label = this.vp.makeLabel();
  private rubber = this.vp.makeLine(ACCENT, true);

  hint() {
    const b = this.store.state.build;
    if (this.pts.length === 0)
      return t('Klik het beginpunt van de muur (hart van de muur). Dikte {t}, hoogte {h} – rechts aan te passen.', {
        t: fmt(b.wallT),
        h: fmt(b.wallH),
      });
    if (this.pts.length < 3)
      return t('Klik het volgende punt, of typ een lengte en druk op Enter. Backspace = laatste stuk weg, Esc = klaar.');
    return t('Klik op het beginpunt om de muren rond te maken, of druk op Enter of Esc als je klaar bent.');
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
      label: i === 0 && this.pts.length >= 3 ? t('Beginpunt – klik om rond te maken') : t('Hoekpunt'),
    }));
    const sn = this.vp.snap(p, last.y, new Set(this.ids), false, extra);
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
    this.showWalls(true);
  }

  onDown() {
    this.onMove();
    if (this.pts.length === 0) {
      if (!this.hover) {
        this.vp.flash(t('Hier kun je geen muur beginnen. Klik op de grond of bovenop een object.'));
        return false;
      }
      this.store.begin();
      this.base = this.store.state.objects;
      this.pts = [this.hover.clone()];
      this.ids = [];
      this.cur.copy(this.hover);
      this.vp.refreshHint();
      return false;
    }
    this.addPoint(this.cur.clone());
    return false;
  }

  onKey(e: KeyboardEvent) {
    if (this.pts.length === 0) return false;
    if (e.key === 'Enter') {
      e.preventDefault();
      this.finish(false);
      return true;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      this.pts.pop();
      if (this.pts.length === 0) {
        this.store.end(false);
        this.reset();
      } else {
        this.showWalls(true);
        this.vp.refreshHint();
      }
      return true;
    }
    return false;
  }

  applyMeasure(raw: string) {
    const len = parseLengths(raw)?.[0];
    if (!len || len <= 0) {
      this.vp.flash(t('Die lengte begrijp ik niet. Typ bijvoorbeeld 4,5 of 450cm.'));
      return;
    }
    const last = this.pts[this.pts.length - 1];
    if (!last) {
      this.vp.flash(t('Klik eerst het beginpunt, beweeg in de richting van de muur en typ dan de lengte.'));
      return;
    }
    const dir = this.cur.clone().sub(last).setY(0);
    if (dir.lengthSq() < 1e-8) {
      this.vp.flash(t('Beweeg de muis eerst in de richting waarin de muur moet lopen.'));
      return;
    }
    this.addPoint(last.clone().addScaledVector(dir.normalize(), len));
  }

  /** Esc: de muren die al geklikt zijn blijven staan. */
  cancel() {
    if (this.pts.length === 0) return false;
    this.finish(false);
    return true;
  }

  private addPoint(p: THREE.Vector3) {
    const last = this.pts[this.pts.length - 1];
    if (this.pts.length >= 3 && p.distanceTo(this.pts[0]) < 1e-4) {
      this.finish(true);
      return;
    }
    if (p.distanceTo(last) < 0.05) return;
    this.pts.push(p);
    this.showWalls(true);
    this.vp.refreshHint();
  }

  /** Toont de muren tot nu toe (en het stuk naar de muis) als voorbeeld. */
  private showWalls(withRubber: boolean) {
    const b = this.store.state.build;
    const pts = withRubber ? [...this.pts, this.cur.clone()] : this.pts;
    const walls = wallsAlong(pts, false, this.ids, b.wallT, b.wallH, () => t('Muur'));
    this.store.preview([...this.base, ...walls]);
  }

  private finish(closed: boolean) {
    const b = this.store.state.build;
    const pts = this.pts;
    const ids = this.ids;
    const n = closed ? pts.length : pts.length - 1;
    const names = wallNames(this.store, Math.max(0, n));
    const walls = wallsAlong(pts, closed, ids, b.wallT, b.wallH, (i) => names[i]);
    const level = this.store.state.activeLevel;
    this.store.preview([...this.base, ...walls.map((w) => ({ ...w, level }))]);
    this.store.end(walls.length > 0);
    this.reset();
    if (walls.length) {
      this.store.select(walls.map((w) => w.id));
      this.vp.flash(
        walls.length === 1
          ? t('1 muur gemaakt. Met Deur/raam (D) zet je er openingen in, met Dak (A) een dak erop.')
          : t('{n} muren gemaakt. Met Deur/raam (D) zet je er openingen in, met Dak (A) een dak erop.', { n: walls.length }),
      );
    }
  }

  private reset() {
    this.pts = [];
    this.ids = [];
    this.base = [];
    this.rubber.visible = this.label.visible = false;
    this.vp.hideSnap();
    this.store.set({ measureLive: '' });
    this.vp.refreshHint();
  }
}

// =================================================================== Kamer

/** Kamer: trek een rechthoek (binnenmaat); er komen een vloer en vier muren. */
export class RoomTool extends RectTool {
  hint() {
    return this.start
      ? t('Klik de tegenoverliggende hoek, of typ de binnenmaat (bijv. 4;3,5) en druk op Enter. Esc = stoppen.')
      : t('Klik de eerste hoek van de kamer (binnenkant van de muren). De muren komen er vanzelf omheen.');
  }

  measureLabel() {
    return t('Binnenmaat');
  }

  /** Een kamer met binnenmaat w × d maken (ook vanuit "Beschrijf"). */
  makeRoom(x: number, z: number, w: number, d: number, y: number) {
    this.create(x, z, w, d, y);
  }

  protected create(x: number, z: number, w: number, d: number, y: number) {
    const b = this.store.state.build;
    const wt = b.wallT;
    let nr = 1;
    const used = new Set(
      this.store.state.objects.map((o) => /^(?:Kamer|Room) (\d+)/.exec(o.name)?.[1]).filter(Boolean).map(Number),
    );
    while (used.has(nr)) nr++;
    const x1 = x + w;
    const z1 = z + d;
    const h2 = wt / 2;
    const corners = [
      new THREE.Vector3(x - h2, y, z - h2),
      new THREE.Vector3(x1 + h2, y, z - h2),
      new THREE.Vector3(x1 + h2, y, z1 + h2),
      new THREE.Vector3(x - h2, y, z1 + h2),
    ];
    const walls = wallsAlong(corners, true, [], wt, b.wallH, (i) => t('Kamer {n} – muur {i}', { n: nr, i: i + 1 }));
    // Begane grond: dunne vloer; hoger: een vloerplaat van 20 cm onder de vloerhoogte
    const slab = y > 0.001 ? Math.min(0.2, y) : 0.05;
    const floor: Obj = {
      id: newId(),
      name: t('Kamer {n} – vloer', { n: nr }),
      shape: 'box',
      kind: 'floor',
      x,
      z,
      w,
      d,
      y: y > 0.001 ? y - slab : y,
      h: slab,
      rot: 0,
      color: FLOOR_COLOR,
    };
    this.store.add(floor, ...walls);
    this.vp.flash(
      t('Kamer {n} gemaakt: vloer en 4 muren, binnenmaat {w} × {d}. Zet er met Deur/raam (D) deuren en ramen in.', {
        n: nr,
        w: fmt(w),
        d: fmt(d),
      }),
    );
  }
}

// =================================================================== Deur/raam

/** Deur/raam: beweeg over een muur en klik; er komt een gat met kozijn in. */
export class OpeningTool extends Tool {
  private preview: THREE.Group;
  private fillMat: THREE.MeshBasicMaterial;
  private edgeMat: THREE.LineBasicMaterial;
  private labelL = this.vp.makeLabel();
  private labelR = this.vp.makeLabel();
  private hover: { wall: Obj; op: Opening; problem: string | null } | null = null;
  private labelY = this.vp.makeLabel();
  /** Een bestaande deur of raam dat je versleept. */
  private drag: { wallId: string; opId: string; grabX: number; grabY: number } | null = null;

  constructor(vp: ConstructorParameters<typeof Tool>[0]) {
    super(vp);
    const geom = new THREE.BoxGeometry(1, 1, 1);
    this.fillMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.25, depthWrite: false });
    this.edgeMat = new THREE.LineBasicMaterial({ color: ACCENT, depthTest: false });
    this.preview = new THREE.Group();
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geom), this.edgeMat);
    edges.renderOrder = 10;
    this.preview.add(new THREE.Mesh(geom, this.fillMat), edges);
    this.preview.visible = false;
    vp.scene.add(this.preview);
  }

  private get isDoor() {
    return this.store.state.build.openingType === 'door';
  }

  hint() {
    return this.isDoor
      ? t('Beweeg over een muur en klik om een deur te plaatsen. Een deur of raam dat er al zit, kun je verslepen. Deur of raam en de maten kies je rechts (of typ breedte;hoogte).')
      : t('Beweeg over een muur en klik om een raam te plaatsen; het raam volgt de hoogte van de muis (Shift = standaard borstwering). Een raam dat er al zit, kun je verslepen.');
  }

  /**
   * Hoogte van een raam: volgt de muis, in stappen van 5 cm, en springt naar de
   * standaard borstwering en naar de onder- of bovenkant van andere ramen.
   */
  private windowY(wall: Obj, h: number, mouseY: number, exclude?: string): { y: number; label: string } {
    const b = this.store.state.build;
    const max = Math.max(0, wall.h - h - 0.05);
    let y = Math.min(max, Math.max(0, snapStep(mouseY - h / 2, 0.05)));
    let label = '';
    const targets: { y: number; label: string }[] = [{ y: b.windowSill, label: t('standaard borstwering') }];
    for (const o of this.store.state.objects) {
      if (o.kind !== 'wall' || (o.level ?? 'L0') !== (wall.level ?? 'L0')) continue;
      for (const op of o.openings ?? []) {
        if (op.type !== 'window' || op.id === exclude) continue;
        targets.push({ y: op.y + o.y - wall.y, label: t('gelijk met ander raam (onderkant)') });
        targets.push({ y: op.y + op.h - h + o.y - wall.y, label: t('gelijk met ander raam (bovenkant)') });
      }
    }
    let best = 0.08;
    for (const tg of targets)
      if (Math.abs(tg.y - y) < best && tg.y >= 0 && tg.y <= max + 1e-6) {
        best = Math.abs(tg.y - y);
        y = tg.y;
        label = tg.label;
      }
    return { y, label };
  }

  measureLabel() {
    return this.store.state.build.openingType === 'door' ? t('Breedte; hoogte') : t('Breedte; hoogte; borstwering');
  }

  onMove(e?: PointerEvent) {
    if (this.drag) {
      this.dragMove();
      return;
    }
    const hit = this.vp.pickMesh();
    if (hit?.opening && hit.obj.kind === 'wall') {
      // Over een bestaande deur of raam: die kun je verslepen
      this.clear();
      this.vp.setCursor('grab');
      this.vp.setHint(t('Sleep om deze deur of dit raam te verplaatsen (ook omhoog en omlaag). Loslaten = klaar.'));
      return;
    }
    if (!hit || hit.obj.kind !== 'wall' || hit.obj.h <= 0) {
      this.clear();
      this.vp.setCursor('crosshair');
      return;
    }
    const wall = hit.obj;
    const b = this.store.state.build;
    const door = b.openingType === 'door';
    const w = door ? b.doorW : b.windowW;
    const h = door ? b.doorH : b.windowH;
    let y = 0;
    let yLabel = '';
    if (!door) {
      if (e?.shiftKey) y = Math.min(b.windowSill, Math.max(0, wall.h - h - 0.05));
      else ({ y, label: yLabel } = this.windowY(wall, h, hit.point.y - wall.y));
    }
    const [lx] = toLocal(wall, hit.point.x, hit.point.z);
    let x = snapStep(lx + wall.w / 2 - w / 2, 0.05);
    const mid = (wall.w - w) / 2;
    if (Math.abs(x - mid) < 0.12) x = mid; // precies in het midden
    if (wall.w >= w + 0.2) x = Math.min(Math.max(x, 0.1), wall.w - w - 0.1);
    const op: Opening = { id: newId(), type: b.openingType, x, y, w, h };
    const problem = openingProblem(wall, op);
    this.hover = { wall, op, problem };
    this.show(wall, op, problem, x === mid, yLabel);
    this.vp.setCursor(problem ? 'not-allowed' : 'pointer');
  }

  onDown(e: PointerEvent) {
    const hit = this.vp.pickMesh();
    if (hit?.opening && hit.obj.kind === 'wall') {
      const op = hit.obj.openings?.find((o) => o.id === hit.opening);
      if (op) {
        const [lx] = toLocal(hit.obj, hit.point.x, hit.point.z);
        this.drag = { wallId: hit.obj.id, opId: op.id, grabX: lx + hit.obj.w / 2 - op.x, grabY: hit.point.y - hit.obj.y - op.y };
        this.store.begin();
        this.vp.setCursor('grabbing');
        return true;
      }
    }
    this.onMove(e);
    const hv = this.hover;
    if (!hv) {
      this.vp.flash(
        this.isDoor
          ? t('Klik op een muur om er een deur in te zetten. Nog geen muren? Gebruik Muur (W) of Kamer (K).')
          : t('Klik op een muur om er een raam in te zetten. Nog geen muren? Gebruik Muur (W) of Kamer (K).'),
      );
      return false;
    }
    if (hv.problem) {
      this.vp.flash(hv.problem);
      return false;
    }
    this.store.update(hv.wall.id, { openings: [...(hv.wall.openings ?? []), hv.op] });
    this.vp.flash(
      this.isDoor
        ? t('Deur geplaatst in {wall}. De maten en de plek pas je aan bij Eigenschappen (selecteer de muur).', { wall: hv.wall.name })
        : t('Raam geplaatst in {wall}. De maten en de plek pas je aan bij Eigenschappen (selecteer de muur).', { wall: hv.wall.name }),
    );
    this.clear();
    return false;
  }

  applyMeasure(raw: string) {
    const v = parseLengths(raw);
    if (!v || v.some((x) => x <= 0 && x !== 0) || v[0] <= 0) {
      this.vp.flash(t('Die maat begrijp ik niet. Typ bijvoorbeeld 0,9;2,1 (breedte;hoogte).'));
      return;
    }
    const b = this.store.state.build;
    if (b.openingType === 'door') this.store.setBuild({ doorW: v[0], ...(v[1] ? { doorH: v[1] } : {}) });
    else
      this.store.setBuild({
        windowW: v[0],
        ...(v[1] ? { windowH: v[1] } : {}),
        ...(v[2] !== undefined ? { windowSill: v[2] } : {}),
      });
    this.vp.flash(
      this.isDoor
        ? t('Nieuwe maat voor de deur ingesteld. Klik op een muur om hem te plaatsen.')
        : t('Nieuwe maat voor het raam ingesteld. Klik op een muur om hem te plaatsen.'),
    );
  }

  onUp() {
    if (!this.drag) return;
    const wall = this.store.find(this.drag.wallId);
    const op = wall?.openings?.find((o) => o.id === this.drag!.opId);
    const bad = wall && op ? openingProblem({ ...wall, openings: wall.openings!.filter((o) => o.id !== op.id) }, op) : null;
    this.store.end(!bad);
    if (bad) this.vp.flash(bad);
    this.drag = null;
    this.clear();
  }

  /** Bestaande opening meeslepen: langs de muur, en een raam ook in de hoogte. */
  private dragMove() {
    const d = this.drag!;
    const wall = this.store.find(d.wallId);
    const op = wall?.openings?.find((o) => o.id === d.opId);
    if (!wall || !op) return;
    // Punt op het vlak van de muur onder de muis
    const p = this.vp.rayAtPlane(wall);
    if (!p) return;
    const [lx] = toLocal(wall, p.x, p.z);
    let x = snapStep(lx + wall.w / 2 - d.grabX, 0.05);
    const mid = (wall.w - op.w) / 2;
    if (Math.abs(x - mid) < 0.12) x = mid;
    x = Math.min(Math.max(x, 0), Math.max(0, wall.w - op.w));
    let y = op.y;
    let yLabel = '';
    if (op.type === 'window') ({ y, label: yLabel } = this.windowY(wall, op.h, p.y - wall.y - d.grabY + op.h / 2, op.id));
    const moved = { ...op, x, y };
    const others = { ...wall, openings: wall.openings!.filter((o) => o.id !== op.id) };
    const problem = openingProblem(others, moved);
    this.store.preview(this.store.state.objects.map((o) => (o.id === wall.id ? { ...wall, openings: wall.openings!.map((q) => (q.id === op.id ? moved : q)) } : o)));
    this.show(wall, moved, problem, x === mid, yLabel);
  }

  cancel() {
    if (this.drag) {
      this.store.end(false);
      this.drag = null;
      this.clear();
      return true;
    }
    const had = this.hover !== null;
    this.clear();
    return had;
  }

  private show(wall: Obj, op: Opening, problem: string | null, centered: boolean, yLabel = '') {
    const [cx, cz] = toWorld(wall, -wall.w / 2 + op.x + op.w / 2, 0);
    this.preview.visible = true;
    this.preview.position.set(cx, wall.y + op.y + op.h / 2, cz);
    this.preview.rotation.set(0, wall.rot, 0);
    this.preview.scale.set(op.w, op.h, wall.d + 0.04);
    const color = problem ? ERROR : ACCENT;
    this.fillMat.color.setHex(color);
    this.edgeMat.color.setHex(color);
    // Afstanden tot de uiteinden van de muur
    const ly = wall.y + op.y + Math.min(op.h, 1) / 2;
    const left = op.x;
    const right = wall.w - op.x - op.w;
    const at = (lx: number) => {
      const [x, z] = toWorld(wall, lx, 0);
      return new THREE.Vector3(x, ly, z);
    };
    if (left > 0.05) this.vp.setLabel(this.labelL, at(-wall.w / 2 + left / 2), fmt(left));
    else this.labelL.visible = false;
    if (right > 0.05) this.vp.setLabel(this.labelR, at(wall.w / 2 - right / 2), centered ? `${fmt(right)} · ${t('midden')}` : fmt(right));
    else this.labelR.visible = false;
    // Borstwering (hoogte van de onderkant) naast het raam
    if (op.type === 'window') {
      const [sx, sz] = toWorld(wall, -wall.w / 2 + op.x + op.w, 0);
      this.vp.setLabel(this.labelY, new THREE.Vector3(sx, wall.y + op.y, sz), `${t('borstwering')} ${fmt(op.y)}${yLabel ? ` · ${yLabel}` : ''}`);
    } else this.labelY.visible = false;
    this.store.set({ measureLive: op.type === 'window' ? `${fmtNum(op.w)}; ${fmtNum(op.h)}; ${fmtNum(op.y)}` : `${fmtNum(op.w)}; ${fmtNum(op.h)}` });
  }

  private clear() {
    this.hover = null;
    this.preview.visible = false;
    this.labelL.visible = this.labelR.visible = this.labelY.visible = false;
  }
}

// =================================================================== Dak

/** Dak: beweeg over muren; het dak past zich aan de muren eromheen aan. */
export class RoofTool extends Tool {
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private hover: Obj[] | null = null;
  private turned = false;

  hint() {
    return t('Beweeg over een muur (of een blok) en klik: het dak past zich aan de muren eromheen aan, ook bij een L-, T- of U-vormig huis. Tab = nok een kwartslag draaien. Soort en helling kies je rechts.');
  }

  onMove() {
    const hit = this.vp.pickMesh();
    if (!hit || hit.obj.kind === 'roof' || hit.obj.h <= 0) {
      this.clear();
      this.vp.setCursor('crosshair');
      return;
    }
    const roofs = this.roofsFor(hit.obj);
    this.hover = roofs;
    this.showGhost(roofs);
    this.vp.setCursor('pointer');
  }

  onDown() {
    this.onMove();
    if (!this.hover) {
      this.vp.flash(t('Klik op een muur of een blok om er een dak op te zetten.'));
      return false;
    }
    const taken = new Set<string>();
    const roofs = this.hover.map((r) => {
      const name = this.store.nextName(t('Dak'), taken);
      taken.add(name);
      return { ...r, id: newId(), name };
    });
    this.clear();
    this.store.add(...roofs);
    this.vp.flash(
      roofs.length === 1
        ? t('Dak geplaatst. Soort, helling en overstek kun je bij Eigenschappen nog veranderen.')
        : t('Dit huis is niet rechthoekig: er zijn {n} daken geplaatst die in elkaar overlopen. Elk dak kun je bij Eigenschappen nog aanpassen.', { n: roofs.length }),
    );
    return false;
  }

  onKey(e: KeyboardEvent) {
    if (e.key !== 'Tab') return false;
    e.preventDefault();
    this.turned = !this.turned;
    this.onMove();
    return true;
  }

  cancel() {
    const had = this.hover !== null;
    this.clear();
    return had;
  }

  /** Daken (met id en naam) boven een muur en alle muren die eraan vastzitten. */
  roofsOver(target: Obj): Obj[] {
    const taken = new Set<string>();
    return this.roofsFor(target).map((r) => {
      const name = this.store.nextName(t('Dak'), taken);
      taken.add(name);
      return { ...r, id: newId(), name };
    });
  }

  /**
   * Daken boven een object, of boven alle muren die aan elkaar vastzitten. Een
   * L-, T- of U-vormig huis krijgt een dak per vleugel; die daken lopen in elkaar over.
   */
  private roofsFor(target: Obj): Obj[] {
    if (target.kind === 'wall') {
      const walls = this.connectedWalls(target);
      const rects = footprintRects(walls);
      if (rects && rects.length > 1) {
        const b = this.store.state.build;
        const thick = Math.max(...walls.map((w) => w.d));
        const top = Math.max(...walls.map((w) => w.y + w.h));
        const grow = thick / 2 + b.roofOverhang;
        return rects.map((r) => this.roofOver(r.x0 - grow, r.x1 + grow, r.z0 - grow, r.z1 + grow, top, target.level));
      }
    }
    return [this.roofFor(target)];
  }

  /** Een dak over een rechthoek; de nok over de lange kant (Tab = andersom). */
  private roofOver(minX: number, maxX: number, minZ: number, maxZ: number, top: number, level?: string): Obj {
    const b = this.store.state.build;
    const W = maxX - minX;
    const D = maxZ - minZ;
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const alongX = W >= D !== this.turned;
    const w = alongX ? W : D;
    const d = alongX ? D : W;
    return {
      id: 'dak-voorbeeld',
      name: t('Dak'),
      shape: 'box',
      kind: 'roof',
      roof: b.roofType,
      x: cx - w / 2,
      z: cz - d / 2,
      w,
      d,
      y: top,
      h: roofHeight(b.roofType, d, b.roofPitch),
      rot: alongX ? 0 : Math.PI / 2,
      color: ROOF_COLOR,
      level,
    };
  }

  /** Het dak boven een object, of boven de omhullende van alle muren die aan elkaar vastzitten. */
  private roofFor(target: Obj): Obj {
    const parts = target.kind === 'wall' ? this.connectedWalls(target) : [target];
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, top = -Infinity;
    for (const o of parts) {
      for (const k of keyPoints(o)) {
        minX = Math.min(minX, k.v.x);
        maxX = Math.max(maxX, k.v.x);
        minZ = Math.min(minZ, k.v.z);
        maxZ = Math.max(maxZ, k.v.z);
      }
      top = Math.max(top, o.y + o.h);
    }
    const ov = this.store.state.build.roofOverhang;
    return this.roofOver(minX - ov, maxX + ov, minZ - ov, maxZ + ov, top, target.level);
  }

  /** Alle muren op dezelfde verdieping die (via andere muren) aan deze muur vastzitten. */
  private connectedWalls(start: Obj): Obj[] {
    const walls = this.vp.visibleObjects().filter((o) => o.kind === 'wall' && o.level === start.level);
    const box = new Map(
      walls.map((o) => {
        const ks = keyPoints(o);
        return [
          o.id,
          {
            minX: Math.min(...ks.map((k) => k.v.x)) - 0.05,
            maxX: Math.max(...ks.map((k) => k.v.x)) + 0.05,
            minZ: Math.min(...ks.map((k) => k.v.z)) - 0.05,
            maxZ: Math.max(...ks.map((k) => k.v.z)) + 0.05,
          },
        ];
      }),
    );
    const found = new Set([start.id]);
    const queue = [start];
    while (queue.length) {
      const a = box.get(queue.pop()!.id)!;
      for (const o of walls) {
        if (found.has(o.id)) continue;
        const b = box.get(o.id)!;
        if (a.minX <= b.maxX && b.minX <= a.maxX && a.minZ <= b.maxZ && b.minZ <= a.maxZ) {
          found.add(o.id);
          queue.push(o);
        }
      }
    }
    return walls.filter((o) => found.has(o.id));
  }

  private showGhost(roofs: Obj[]) {
    const key = JSON.stringify(roofs);
    if (key === this.ghostKey && this.ghost) {
      this.ghost.visible = true;
      return;
    }
    this.removeGhost();
    const g = new THREE.Group();
    for (const r of roofs) g.add(buildObject(r, true));
    g.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        const m = c.material as THREE.MeshStandardMaterial;
        m.transparent = true;
        m.opacity = 0.55;
        m.depthWrite = false;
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
  }
}

// =================================================================== Trap

export const STAIR_COLOR = '#c9a27a';

/**
 * Trap: klik waar de trap begint (onderste trede), beweeg de muis in de richting
 * waarin hij omhoog moet lopen en klik nog een keer. De hoogte is vanzelf tot de
 * volgende verdieping; in de vloer daarboven komt vanzelf een trapgat.
 */
export class StairTool extends Tool {
  private foot: THREE.Vector3 | null = null;
  private hover: THREE.Vector3 | null = null;
  private angle = 0;
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private label = this.vp.makeLabel();

  hint() {
    return this.foot
      ? t('Beweeg de muis in de richting waarin de trap omhoog loopt en klik. Esc = opnieuw.')
      : t('Klik waar de trap begint (de onderste trede). Breedte en aantrede kies je rechts.');
  }

  /** Hoogte van deze vloer tot de volgende verdieping. */
  private riseFrom(y: number) {
    const s = this.store.state;
    const above = s.levels.filter((l) => l.y > y + 0.3).map((l) => l.y);
    if (above.length) return Math.min(...above) - y;
    return s.levels.find((l) => l.id === s.activeLevel)?.h ?? 2.8;
  }

  private stairAt(foot: THREE.Vector3, angle: number): Obj {
    const b = this.store.state.build;
    const h = this.riseFrom(foot.y);
    const w = stairLength(h, b.stairGoing);
    const d = b.stairW;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    const cx = foot.x + (ux * w) / 2;
    const cz = foot.z + (uz * w) / 2;
    return {
      id: 'trap-voorbeeld',
      name: t('Trap'),
      shape: 'box',
      kind: 'stair',
      x: cx - w / 2,
      z: cz - d / 2,
      w,
      d,
      y: foot.y,
      h,
      rot: Math.atan2(-uz, ux),
      color: STAIR_COLOR,
      rail: b.stairRail,
    };
  }

  onMove() {
    if (!this.foot) {
      const hit = this.vp.pickTop(true);
      if (!hit) {
        this.hover = null;
        this.vp.hideSnap();
        this.removeGhost();
        return;
      }
      const sn = this.vp.snap(hit.point, hit.y);
      this.hover = sn.point;
      this.vp.showSnap(sn.point, sn.label);
      this.showGhost(this.stairAt(sn.point, this.angle));
      return;
    }
    const p = this.vp.rayAtY(this.foot.y);
    if (!p) return;
    const dx = p.x - this.foot.x;
    const dz = p.z - this.foot.z;
    if (Math.hypot(dx, dz) > 0.05) {
      // In stappen van 15°, zodat recht langs de assen makkelijk is
      const step = Math.PI / 12;
      this.angle = Math.round(Math.atan2(dz, dx) / step) * step;
    }
    const st = this.stairAt(this.foot, this.angle);
    this.showGhost(st);
    const info = stairInfo(st);
    this.vp.setLabel(
      this.label,
      this.foot.clone().add(new THREE.Vector3(Math.cos(this.angle), 0, Math.sin(this.angle)).multiplyScalar(st.w / 2)).setY(this.foot.y + st.h / 2),
      t('{n} treden · lengte {w}', { n: info.n, w: fmt(st.w) }),
    );
  }

  onDown() {
    this.onMove();
    if (!this.foot) {
      if (!this.hover) {
        this.vp.flash(t('Klik op de grond of op een vloer om de trap te beginnen.'));
        return false;
      }
      this.foot = this.hover.clone();
      this.vp.hideSnap();
      this.vp.refreshHint();
      return false;
    }
    const st: Obj = { ...this.stairAt(this.foot, this.angle), id: newId(), name: this.store.nextName(t('Trap')) };
    this.reset();
    this.store.add(st);
    const info = stairInfo(st);
    const holed = this.store.state.objects.some((o) => floorHoles(o, [st]).length > 0);
    this.vp.flash(
      t('Trap geplaatst: {n} treden van {r} hoog en {g} diep.', { n: info.n, r: fmt(info.rise), g: fmt(info.going) }) +
        ' ' +
        (holed
          ? t('In de vloer erboven is vanzelf een trapgat gemaakt.')
          : t('Er ligt nog geen vloer boven de trap; komt er een, dan krijgt die vanzelf een trapgat.')),
    );
    return false;
  }

  cancel() {
    if (!this.foot && !this.ghost) return false;
    const had = !!this.foot;
    this.reset();
    return had;
  }

  private reset() {
    this.foot = null;
    this.hover = null;
    this.label.visible = false;
    this.removeGhost();
    this.vp.hideSnap();
    this.vp.refreshHint();
  }

  private showGhost(o: Obj) {
    const key = JSON.stringify(o);
    if (key === this.ghostKey && this.ghost) return;
    this.removeGhost();
    const g = buildObject(o, true);
    g.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        const m = c.material as THREE.MeshStandardMaterial;
        m.transparent = true;
        m.opacity = 0.55;
        m.depthWrite = false;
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
}
