import * as THREE from 'three';
import { onMaterialImage, syncCustomMaterials } from './materials';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { ACCENT, AXIS_X, AXIS_Y, AXIS_Z, buildObject, center, disposeGroup, floorHoles, keyPoints, snapStep, type KeyPoint } from './geometry';
import type { Guide, Obj, Store, ToolId } from './store';
import type { Tool } from './tools/Tool';
import { CircleTool, LineTool, RectTool } from './tools/draw';
import { MoveTool, PushPullTool, RotateTool, ScaleTool } from './tools/modify';
import { MeasureTool, PaintTool, SelectTool } from './tools/misc';
import { OpeningTool, RoofTool, RoomTool, StairTool, WallTool } from './tools/build';
import { roofValleys } from './roofplan';
import { PlaceTool } from './tools/place';
import { exportGLB, onModelLoaded } from './models';
import { t } from '../i18n';
import { wheelKind } from './navinput';

const GRID_STEP = 0.1; // punten op de grond snappen op 10 cm
const SNAP_PX = 14; // hoe dichtbij (in pixels) je bij een punt moet zijn om te snappen
const DRAG_PX = 6; // meer bewegen dan dit tussen indrukken en loslaten = slepen

export type ViewKind = 'top' | 'front' | 'side' | 'iso' | 'fit';

export interface MeshHit {
  obj: Obj;
  point: THREE.Vector3;
  /** Normaal van het geraakte vlak in de eigen (niet gedraaide) ruimte van het object. */
  normal: THREE.Vector3;
  /** Id van de deur of het raam als je op een kozijn/glas klikt. */
  opening?: string;
  /** Een los onderdeel (bijv. de trapleuning), geen vlak van het object zelf. */
  part?: string;
}

export interface TopHit {
  obj: Obj | null; // null = de grond
  point: THREE.Vector3;
  y: number;
}

export interface SnapResult {
  point: THREE.Vector3;
  label: string;
}

/**
 * De 3D-weergave. Regelt camera, licht, het tekenen van het model en de
 * muis. Wat een klik doet, bepaalt het actieve gereedschap (zie tools/).
 */
export class Viewport {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly raycaster = new THREE.Raycaster();
  readonly mousePx = new THREE.Vector2();
  downPx = new THREE.Vector2();
  size = { w: 1, h: 1 };

  private renderer: THREE.WebGLRenderer;
  private labelRenderer: CSS2DRenderer;
  private controls: OrbitControls;
  private objectsGroup = new THREE.Group();
  private built = new Map<string, { group: THREE.Group; key: string }>();
  private mouse = new THREE.Vector2();
  private snapMark: CSS2DObject;
  private dragTool: Tool | null = null;
  private tools: Record<ToolId, Tool>;

  private raf = 0;
  private cleanup: (() => void)[] = [];
  private lastObjects: Obj[] | null = null;
  private lastSelected: string[] | null = null;
  private lastGuides: Guide[] | null = null;
  private guidesGroup = new THREE.Group();
  private lastTool: ToolId | null = null;
  private lastHidden: string[] | null = null;
  private lastActive: string | null = null;
  private grid!: THREE.GridHelper;
  /** Raster en assen: niet op een geëxporteerd plaatje. */
  private helpers: THREE.Object3D[] = [];
  private flashTimer = 0;

  constructor(private host: HTMLElement, readonly store: Store) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);

    this.labelRenderer = new CSS2DRenderer();
    const ld = this.labelRenderer.domElement;
    ld.style.position = 'absolute';
    ld.style.inset = '0';
    ld.style.pointerEvents = 'none';
    host.appendChild(ld);

    // Camera en navigatie: rechts = draaien, midden = schuiven, wiel = zoomen.
    // De linkermuisknop is vrij voor de gereedschappen.
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
    this.camera.position.set(9, 7, 12);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.mouseButtons = {
      LEFT: null as unknown as THREE.MOUSE,
      MIDDLE: THREE.MOUSE.PAN,
      RIGHT: THREE.MOUSE.ROTATE,
    };
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.15;
    this.controls.zoomToCursor = true;
    this.controls.maxPolarAngle = Math.PI / 2; // niet onder de grond kijken

    this.buildEnvironment();
    this.scene.add(this.objectsGroup, this.guidesGroup);
    this.helpers.push(this.guidesGroup);
    this.snapMark = this.makeLabel('snap-mark');

    this.tools = {
      select: new SelectTool(this),
      line: new LineTool(this),
      rect: new RectTool(this),
      circle: new CircleTool(this),
      pushpull: new PushPullTool(this),
      move: new MoveTool(this),
      rotate: new RotateTool(this),
      scale: new ScaleTool(this),
      measure: new MeasureTool(this),
      paint: new PaintTool(this),
      wall: new WallTool(this),
      room: new RoomTool(this),
      opening: new OpeningTool(this),
      roof: new RoofTool(this),
      stair: new StairTool(this),
      place: new PlaceTool(this),
    };

    const el = this.renderer.domElement;
    this.listen(el, 'pointermove', (e) => this.onMove(e as PointerEvent));
    this.listen(el, 'pointerdown', (e) => this.onDown(e as PointerEvent));
    this.listen(el, 'pointerup', (e) => this.onUp(e as PointerEvent));
    this.listen(el, 'pointerleave', () => this.hideSnap());
    this.listen(el, 'contextmenu', (e) => e.preventDefault());
    // Touchpad: twee vingers vegen = draaien (met Shift: schuiven), knijpen = zoomen.
    // Dit luistert vóór OrbitControls (capture op de ouder), zodat we het wiel kunnen overnemen.
    const onWheel = (e: WheelEvent) => {
      if (wheelKind(e) !== 'pan') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) this.panBy(e.deltaX || 0, e.deltaY || 0);
      else this.orbitBy(e.deltaX * 0.004, e.deltaY * 0.004);
    };
    host.addEventListener('wheel', onWheel, { capture: true, passive: false });
    this.cleanup.push(() => host.removeEventListener('wheel', onWheel, { capture: true }));

    const ro = new ResizeObserver(() => this.resize());
    ro.observe(host);
    this.cleanup.push(() => ro.disconnect());
    this.resize();

    syncCustomMaterials(store.state.assets);
    // Foto van een eigen materiaal geladen: de lijstjes met plaatjes opnieuw tekenen
    onMaterialImage(() => store.set({}));
    this.cleanup.push(store.subscribe(() => this.onStore()));
    // Een geïmporteerd model is klaar met laden: die objecten opnieuw opbouwen
    this.cleanup.push(
      onModelLoaded((assetId) => {
        for (const o of this.store.state.objects) if (o.asset === assetId) this.removeBuilt(o.id);
        this.syncObjects();
      }),
    );
    this.onStore();
    if (store.state.objects.length > 0) this.setView('iso');

    const loop = () => {
      this.raf = requestAnimationFrame(loop);
      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this.labelRenderer.render(this.scene, this.camera);
    };
    loop();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.flashTimer);
    this.cleanup.forEach((fn) => fn());
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelRenderer.domElement.remove();
  }

  get tool(): Tool {
    return this.tools[this.store.state.tool];
  }

  // ---------------------------------------------------------------- publiek (voor de interface)

  /** Breekt een lopende actie af (Esc). Geeft true als er iets af te breken was. */
  cancel(): boolean {
    const did = this.tool.cancel();
    this.refreshHint();
    return did;
  }

  applyMeasure(text: string) {
    this.tool.applyMeasure(text);
  }

  /** Toetsen die het gereedschap zelf wil gebruiken (bijv. pijltjes bij verplaatsen). */
  handleKey(e: KeyboardEvent): boolean {
    return this.tool.onKey(e);
  }

  setView(kind: ViewKind) {
    const box = new THREE.Box3().setFromObject(this.objectsGroup);
    const center = new THREE.Vector3();
    let size = 8;
    if (!box.isEmpty()) {
      box.getCenter(center);
      size = Math.max(box.getSize(new THREE.Vector3()).length(), 2);
    }
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const dist = (size / 2 / Math.tan(fov / 2)) * 1.25 + 1;
    const dir = {
      top: new THREE.Vector3(0, 1, 0.0001),
      front: new THREE.Vector3(0, 0.0001, 1),
      side: new THREE.Vector3(1, 0.0001, 0),
      iso: new THREE.Vector3(1, 0.85, 1.25),
      fit: this.camera.position.clone().sub(this.controls.target),
    }[kind].normalize();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(dir, dist);
    this.controls.update();
  }

  /** Middelpunt van het beeld op de vloer van de actieve verdieping. */
  viewCenter(): { x: number; z: number; y: number } {
    const t = this.controls.target;
    return { x: snapStep(t.x, 0.1), z: snapStep(t.z, 0.1), y: this.groundY };
  }

  /** Een nieuwe kopie van alles wat zichtbaar is, zonder selectie (voor de render-studio). */
  renderModel(): THREE.Group {
    const g = new THREE.Group();
    const all = this.store.state.objects;
    for (const o of this.visibleObjects()) g.add(buildObject(o, false, floorHoles(o, all)));
    const valleys = valleyLines(this.visibleObjects());
    if (valleys) g.add(valleys);
    return g;
  }

  /** Huidig camerastandpunt. */
  cameraView(): { pos: [number, number, number]; target: [number, number, number]; fov: number } {
    const p = this.camera.position;
    const t = this.controls.target;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z], fov: this.camera.fov };
  }

  /** Het hele (zichtbare) model als .glb. */
  exportModel(): Promise<Blob> {
    return exportGLB(this.objectsGroup);
  }

  /** Plaatje van het huidige beeld, zonder raster en assen; `scale` = hoeveel keer scherper. */
  exportImage(scale = 2): Promise<Blob> {
    const hidden = this.helpers.filter((h) => h.visible);
    hidden.forEach((h) => (h.visible = false));
    const snapWas = this.snapMark.visible;
    this.snapMark.visible = false;
    const ratio = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(ratio * scale);
    this.renderer.setSize(this.size.w, this.size.h);
    this.renderer.render(this.scene, this.camera);
    const canvas = this.renderer.domElement;
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => {
        this.renderer.setPixelRatio(ratio);
        this.renderer.setSize(this.size.w, this.size.h);
        hidden.forEach((h) => (h.visible = true));
        this.snapMark.visible = snapWas;
        if (b) resolve(b);
        else reject(new Error(t('Het plaatje kon niet gemaakt worden.')));
      }, 'image/png');
    });
  }

  // ---------------------------------------------------------------- hulp voor gereedschappen

  /** Vloerhoogte van de actieve verdieping: hier wordt op getekend. */
  get groundY(): number {
    return this.store.activeLevelObj().y;
  }

  isVisible(o: Obj) {
    return !this.store.state.hiddenLevels.includes(o.level ?? '');
  }

  visibleObjects(): Obj[] {
    return this.store.state.objects.filter((o) => this.isVisible(o));
  }

  refreshHint() {
    clearTimeout(this.flashTimer);
    this.store.set({ hint: this.tool.hint(), measureLabel: this.tool.measureLabel() });
  }

  /** Toont even een melding in de hulpregel, daarna weer de normale hint. */
  flash(msg: string) {
    this.flashUntil = performance.now() + 4500;
    this.store.set({ hint: msg });
    clearTimeout(this.flashTimer);
    this.flashTimer = window.setTimeout(() => this.refreshHint(), 4500);
  }

  private flashUntil = 0;

  /** Hulpregel aanpassen terwijl je beweegt (maar een melding blijft even staan). */
  setHint(msg: string) {
    if (performance.now() < this.flashUntil || this.store.state.hint === msg) return;
    this.store.set({ hint: msg });
  }

  setCursor(c: string) {
    this.renderer.domElement.style.cursor = c;
  }

  makeLabel(className = 'dim-label'): CSS2DObject {
    const div = document.createElement('div');
    div.className = className;
    const obj = new CSS2DObject(div);
    obj.visible = false;
    this.scene.add(obj);
    return obj;
  }

  setLabel(label: CSS2DObject, at: THREE.Vector3, text: string) {
    label.visible = true;
    label.position.copy(at);
    label.element.textContent = text;
  }

  makeLine(color: number = ACCENT, dashed = false): THREE.Line {
    const geom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const mat = dashed
      ? new THREE.LineDashedMaterial({ color, dashSize: 0.12, gapSize: 0.08, depthTest: false })
      : new THREE.LineBasicMaterial({ color, depthTest: false });
    const line = new THREE.Line(geom, mat);
    line.renderOrder = 10;
    line.visible = false;
    this.scene.add(line);
    return line;
  }

  setLine(line: THREE.Line, a: THREE.Vector3, b: THREE.Vector3, color?: number) {
    const pos = line.geometry.getAttribute('position') as THREE.BufferAttribute;
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
    line.geometry.computeBoundingSphere();
    line.computeLineDistances();
    if (color !== undefined) (line.material as THREE.LineBasicMaterial).color.setHex(color);
    line.visible = true;
  }

  /** Zet een lijn door meerdere punten. */
  setPath(line: THREE.Line, pts: THREE.Vector3[]) {
    line.geometry.dispose();
    line.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    line.computeLineDistances();
    line.visible = pts.length > 1;
  }

  /** Plat hulpvlak van 1×1 m (rechthoek of cirkel) met rand, voor voorbeelden en markering. */
  makeFlat(kind: 'rect' | 'disc', opacity = 0.22): THREE.Group {
    const geom =
      kind === 'rect'
        ? new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
        : new THREE.CircleGeometry(0.5, 64).rotateX(-Math.PI / 2);
    const fill = new THREE.Mesh(
      geom,
      new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
    );
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geom), new THREE.LineBasicMaterial({ color: ACCENT }));
    const g = new THREE.Group();
    g.add(fill, edge);
    g.visible = false;
    this.scene.add(g);
    return g;
  }

  setFlat(g: THREE.Object3D, x: number, y: number, z: number, w: number, d: number, rot = 0) {
    g.visible = true;
    g.position.set(x, y, z);
    g.scale.set(Math.max(w, 1e-4), 1, Math.max(d, 1e-4));
    g.rotation.set(0, rot, 0);
  }

  toScreen(v: THREE.Vector3) {
    const n = v.clone().project(this.camera);
    return new THREE.Vector2(((n.x + 1) / 2) * this.size.w, ((1 - n.y) / 2) * this.size.h);
  }

  axisColor(d: THREE.Vector3): number {
    const ax = Math.abs(d.x);
    const ay = Math.abs(d.y);
    const az = Math.abs(d.z);
    const len = d.length();
    if (len < 1e-6) return ACCENT;
    if (ax / len > 0.999) return AXIS_X;
    if (ay / len > 0.999) return AXIS_Y;
    if (az / len > 0.999) return AXIS_Z;
    return 0x1f2328;
  }

  // ---------------------------------------------------------------- kiezen

  private meshes() {
    const list: THREE.Object3D[] = [];
    this.objectsGroup.traverse((c) => {
      if (c instanceof THREE.Mesh) list.push(c);
    });
    return list;
  }

  pickMesh(excludeId?: string): MeshHit | null {
    for (const h of this.raycaster.intersectObjects(this.meshes(), false)) {
      const obj = this.store.find(h.object.userData.id);
      if (!obj || obj.id === excludeId) continue;
      return {
        obj,
        point: h.point.clone(),
        normal: h.face?.normal.clone() ?? new THREE.Vector3(0, 1, 0),
        opening: h.object.userData.opening,
        part: h.object.userData.part,
      };
    }
    return null;
  }

  pickObject(): Obj | undefined {
    return this.pickMesh()?.obj;
  }

  /**
   * Zoekt de bovenkant onder de muis. Raakt de muis eerst de zijkant van
   * een object, dan is er geen bovenkant (en ook geen grond erachter).
   */
  pickTop(allowGround: boolean): TopHit | null {
    const hit = this.pickMesh();
    if (hit) {
      const y = hit.obj.y + hit.obj.h;
      // Zijkant, kozijn of bijv. de onderkant van een raamopening: geen bovenkant
      if (hit.normal.y < 0.9 || hit.opening || hit.point.y < y - 0.01) return null;
      return { obj: hit.obj, point: new THREE.Vector3(hit.point.x, y, hit.point.z), y };
    }
    if (!allowGround) return null;
    const gy = this.groundY;
    const p = this.rayAtY(gy);
    return p ? { obj: null, point: p, y: gy } : null;
  }

  rayAtY(y: number): THREE.Vector3 | null {
    const ray = this.raycaster.ray;
    if (Math.abs(ray.direction.y) < 1e-6) return null;
    const t = (y - ray.origin.y) / ray.direction.y;
    if (t <= 0 || t > 1500) return null;
    return ray.at(t, new THREE.Vector3());
  }

  /** Daken boven de muren van een verdieping (zoals klikken met Dak op een muur). */
  roofsForLevel(levelId: string): Obj[] {
    const walls = this.store.state.objects.filter((o) => o.kind === 'wall' && (o.level ?? 'L0') === levelId);
    const out: Obj[] = [];
    const covered = new Set<string>();
    const tool = this.tools.roof as RoofTool;
    for (const w of walls) {
      if (covered.has(w.id)) continue;
      const roofs = tool.roofsOver(w);
      // Muren onder deze daken niet nog eens doen
      for (const r of roofs)
        for (const o of walls) {
          const c = center(o);
          const rc = center(r);
          const hw = (Math.abs(Math.cos(r.rot)) * r.w + Math.abs(Math.sin(r.rot)) * r.d) / 2;
          const hd = (Math.abs(Math.sin(r.rot)) * r.w + Math.abs(Math.cos(r.rot)) * r.d) / 2;
          if (Math.abs(c.x - rc.x) <= hw && Math.abs(c.z - rc.z) <= hd) covered.add(o.id);
        }
      covered.add(w.id);
      out.push(...roofs);
    }
    return out;
  }

  /** Het huidige beeld als PNG (base64, zonder 'data:'-begin). */
  async snapshotBase64(scale = 1): Promise<string> {
    const blob = await this.exportImage(scale);
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  /** Kamer met binnenmaat w × d, met het midden in het beeld. */
  makeRoom(w: number, d: number, at?: { x: number; z: number }) {
    const lv = this.store.activeLevelObj();
    const c = this.viewCenter();
    const x = at ? at.x : Math.round((c.x - w / 2) * 20) / 20;
    const z = at ? at.z : Math.round((c.z - d / 2) * 20) / 20;
    (this.tools.room as RoomTool).makeRoom(x, z, w, d, lv.y);
  }

  /** Punt onder de muis op het (verticale) hart-vlak van een muur. */
  rayAtPlane(wall: Obj): THREE.Vector3 | null {
    const m = center(wall);
    const n = new THREE.Vector3(Math.sin(wall.rot), 0, Math.cos(wall.rot));
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, new THREE.Vector3(m.x, 0, m.z));
    return this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
  }

  /**
   * Hoe ver de muis omhoog/omlaag is bewogen vanaf punt `from`, in meters.
   * Gebruikt een verticaal vlak dat naar de camera kijkt.
   */
  verticalOffset(from: THREE.Vector3): number {
    const dir = this.camera.getWorldDirection(new THREE.Vector3());
    dir.y = 0;
    if (dir.length() < 0.15) {
      // Recht van boven: gebruik gewoon de muisbeweging op het scherm
      return (this.downPx.y - this.mousePx.y) * this.worldPerPx(from);
    }
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(dir.normalize(), from);
    const hit = this.raycaster.ray.intersectPlane(plane, new THREE.Vector3());
    return hit ? hit.y - from.y : 0;
  }

  /** Afstand langs een lijn (p0 + t·dir) tot het punt dat het dichtst bij de muisstraal ligt. */
  alongLine(p0: THREE.Vector3, dir: THREE.Vector3): number | null {
    const r = this.raycaster.ray;
    const w0 = p0.clone().sub(r.origin);
    const b = dir.dot(r.direction);
    const denom = 1 - b * b;
    if (denom < 1e-4) return null;
    return (b * r.direction.dot(w0) - dir.dot(w0)) / denom;
  }

  worldPerPx(at: THREE.Vector3) {
    const dist = this.camera.position.distanceTo(at);
    return (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2)) / this.size.h;
  }

  // ---------------------------------------------------------------- snappen

  private nearest(cands: KeyPoint[]): KeyPoint | null {
    let best: KeyPoint | null = null;
    let bestD = SNAP_PX;
    for (const c of cands) {
      const d = this.toScreen(c.v).distanceTo(this.mousePx);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return best;
  }

  /** Dichtstbijzijnde snappunt uit een lijst, of null als de muis er niet dichtbij is. */
  nearestKeyPoint(cands: KeyPoint[]): KeyPoint | null {
    return this.nearest(cands);
  }

  /** Snapt een punt op hoogte y naar hoekpunten/randmiddens op die hoogte, anders het raster. */
  snap(p: THREE.Vector3, y: number, exclude?: Set<string>, grid = true, extra: KeyPoint[] = []): SnapResult {
    const cands: KeyPoint[] = [...extra];
    if (Math.abs(y) < 1e-4) cands.push({ v: new THREE.Vector3(0, 0, 0), label: t('Oorsprong') });
    for (const o of this.visibleObjects()) {
      if (exclude?.has(o.id)) continue;
      for (const k of keyPoints(o)) if (Math.abs(k.v.y - y) < 1e-4) cands.push(k);
    }
    cands.push(...this.guidePoints(y));
    const best = this.nearest(cands);
    if (best) return { point: best.v.clone(), label: best.label };
    const onGuide = this.nearest(this.guideLinePoints(p, y));
    if (onGuide) return { point: onGuide.v.clone(), label: onGuide.label };
    if (!grid) return { point: p.clone(), label: '' };
    return { point: new THREE.Vector3(snapStep(p.x, GRID_STEP), y, snapStep(p.z, GRID_STEP)), label: '' };
  }

  /** Snapt in 3D: naar alle hoekpunten, anders naar een vlak, anders naar de grond. */
  snap3D(exclude?: Set<string>): SnapResult | null {
    const cands: KeyPoint[] = [{ v: new THREE.Vector3(0, 0, 0), label: t('Oorsprong') }];
    for (const o of this.visibleObjects()) if (!exclude?.has(o.id)) cands.push(...keyPoints(o));
    cands.push(...this.guidePoints());
    const best = this.nearest(cands);
    if (best) return { point: best.v.clone(), label: best.label };
    const lineCands: KeyPoint[] = [];
    for (const y of new Set(this.store.state.guides.map((g) => g.y))) {
      const p = this.rayAtY(y);
      if (p) lineCands.push(...this.guideLinePoints(p, y));
    }
    const onGuide = this.nearest(lineCands);
    if (onGuide) return { point: onGuide.v.clone(), label: onGuide.label };
    const hit = this.pickMesh();
    if (hit) return { point: hit.point, label: t('Op vlak') };
    const gy = this.groundY;
    const g = this.rayAtY(gy);
    if (!g) return null;
    return { point: new THREE.Vector3(snapStep(g.x, GRID_STEP), gy, snapStep(g.z, GRID_STEP)), label: '' };
  }

  /** Hulppunten en kruisingen van hulplijnen (op hoogte y, of allemaal). */
  private guidePoints(y?: number): KeyPoint[] {
    const gs = this.store.state.guides.filter((g) => y === undefined || Math.abs(g.y - y) < 1e-4);
    const out: KeyPoint[] = gs.map((g) => ({ v: new THREE.Vector3(g.x, g.y, g.z), label: t('Hulppunt') }));
    for (const a of gs)
      for (const b of gs)
        if (a !== b && Math.abs(a.y - b.y) < 1e-4)
          out.push({ v: new THREE.Vector3(a.x, a.y, b.z), label: t('Kruising hulplijnen') });
    return out;
  }

  /** Het punt op elke hulplijn (op hoogte y) dat het dichtst bij p ligt. */
  private guideLinePoints(p: THREE.Vector3, y: number): KeyPoint[] {
    const out: KeyPoint[] = [];
    for (const g of this.store.state.guides) {
      if (Math.abs(g.y - y) > 1e-4) continue;
      out.push({ v: new THREE.Vector3(snapStep(p.x, 0.05), y, g.z), label: t('Op hulplijn') });
      out.push({ v: new THREE.Vector3(g.x, y, snapStep(p.z, 0.05)), label: t('Op hulplijn') });
    }
    return out;
  }

  showSnap(p: THREE.Vector3, label: string) {
    this.snapMark.visible = true;
    this.snapMark.position.copy(p);
    this.snapMark.element.dataset.label = label;
    this.snapMark.element.classList.toggle('strong', label !== '');
  }

  hideSnap() {
    this.snapMark.visible = false;
  }

  // ---------------------------------------------------------------- omgeving

  private buildEnvironment() {
    this.scene.background = new THREE.Color('#e8edf2');

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xaab4be, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(12, 22, 9);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -30;
    sc.right = sc.top = 30;
    sc.near = 1;
    sc.far = 80;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.16 }),
    );
    ground.receiveShadow = true;
    this.scene.add(ground);

    this.grid = new THREE.GridHelper(60, 60, 0xb6c0ca, 0xd2d9df);
    (this.grid.material as THREE.Material).depthWrite = false;
    this.grid.renderOrder = -1;
    this.scene.add(this.grid);
    this.helpers.push(this.grid);

    // Assen: rood = breedte (x), groen = diepte (z), blauw = hoogte (y)
    const axis = (to: THREE.Vector3, color: number, from = to.clone().negate()) => {
      const g = new THREE.BufferGeometry().setFromPoints([from, to]);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color }));
      line.position.y = 0.001;
      this.scene.add(line);
      this.helpers.push(line);
    };
    axis(new THREE.Vector3(30, 0, 0), AXIS_X);
    axis(new THREE.Vector3(0, 0, 30), AXIS_Z);
    axis(new THREE.Vector3(0, 12, 0), AXIS_Y, new THREE.Vector3(0, 0, 0));
  }

  // ---------------------------------------------------------------- model -> 3D

  private onStore() {
    const s = this.store.state;
    syncCustomMaterials(s.assets);
    if (s.objects !== this.lastObjects || s.selected !== this.lastSelected || s.hiddenLevels !== this.lastHidden) {
      this.lastObjects = s.objects;
      this.lastSelected = s.selected;
      this.lastHidden = s.hiddenLevels;
      this.syncObjects();
    }
    if (s.activeLevel !== this.lastActive) {
      this.lastActive = s.activeLevel;
      this.grid.position.y = this.groundY + 0.001;
      if (this.lastTool) this.tools[this.lastTool].cancel();
    }
    if (s.guides !== this.lastGuides) {
      this.lastGuides = s.guides;
      this.syncGuides();
    }
    if (s.tool !== this.lastTool) {
      if (this.lastTool) this.tools[this.lastTool].cancel();
      this.lastTool = s.tool;
      this.dragTool = null;
      this.hideSnap();
      this.setCursor(this.tool.cursor);
      this.store.set({ measureLive: '' });
      this.refreshHint();
    }
  }

  private syncObjects() {
    const { objects } = this.store.state;
    const selected = new Set(this.store.state.selected);
    const alive = new Set<string>();
    for (const o of objects) {
      if (!this.isVisible(o)) continue;
      alive.add(o.id);
      const isSel = selected.has(o.id);
      // Vloeren krijgen trapgaten van de trappen die erdoorheen komen
      const holes = floorHoles(o, objects);
      const key = JSON.stringify(o) + (isSel ? '*' : '') + (holes.length ? JSON.stringify(holes) : '');
      const existing = this.built.get(o.id);
      if (existing?.key === key) continue;
      if (existing) this.removeBuilt(o.id);
      const group = buildObject(o, isSel, holes);
      this.objectsGroup.add(group);
      this.built.set(o.id, { group, key });
    }
    for (const id of [...this.built.keys()]) if (!alive.has(id)) this.removeBuilt(id);
    // Kiellijnen waar daken in elkaar overlopen
    const visible = objects.filter((o) => alive.has(o.id));
    const vkey = JSON.stringify(visible.filter((o) => o.kind === 'roof'));
    if (vkey !== this.valleyKey) {
      this.valleyKey = vkey;
      if (this.valleys) {
        this.objectsGroup.remove(this.valleys);
        disposeGroup(this.valleys);
      }
      this.valleys = valleyLines(visible);
      if (this.valleys) this.objectsGroup.add(this.valleys);
    }
  }

  private valleys: THREE.Object3D | null = null;
  private valleyKey = '';

  /** Hulplijnen: gestippelde lijnen langs de rode en groene as door elk hulppunt. */
  private syncGuides() {
    disposeGroup(this.guidesGroup);
    this.guidesGroup.clear();
    const L = 40;
    for (const g of this.store.state.guides) {
      for (const [dir, color] of [[new THREE.Vector3(1, 0, 0), 0xd98a8a], [new THREE.Vector3(0, 0, 1), 0x7fbf95]] as const) {
        const p = new THREE.Vector3(g.x, g.y + 0.003, g.z);
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([p.clone().addScaledVector(dir, -L), p.clone().addScaledVector(dir, L)]),
          new THREE.LineDashedMaterial({ color, dashSize: 0.15, gapSize: 0.1 }),
        );
        line.computeLineDistances();
        this.guidesGroup.add(line);
      }
      const dot = new THREE.Points(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(g.x, g.y + 0.003, g.z)]),
        new THREE.PointsMaterial({ color: 0x1f2328, size: 6, sizeAttenuation: false }),
      );
      this.guidesGroup.add(dot);
    }
  }

  /** Een HTML-laagje boven de 3D-weergave (bijv. het selectiekader). */
  makeOverlay(className: string): HTMLDivElement {
    const div = document.createElement('div');
    div.className = className;
    div.style.display = 'none';
    this.host.appendChild(div);
    return div;
  }

  private removeBuilt(id: string) {
    const b = this.built.get(id);
    if (!b) return;
    this.objectsGroup.remove(b.group);
    disposeGroup(b.group);
    this.built.delete(id);
  }

  // ---------------------------------------------------------------- muis

  private onMove(e: PointerEvent) {
    if (this.altDrag) {
      const dx = e.clientX - this.altDrag.x;
      const dy = e.clientY - this.altDrag.y;
      this.altDrag.x = e.clientX;
      this.altDrag.y = e.clientY;
      if (this.altDrag.pan) this.panBy(-dx, -dy);
      else this.orbitBy(dx * 0.008, dy * 0.008);
      return;
    }
    this.updatePointer(e);
    this.tool.onMove(e);
  }

  private onDown(e: PointerEvent) {
    if (e.button !== 0) return;
    // Alt + slepen = draaien, Alt + Shift + slepen = schuiven (handig zonder rechtermuisknop)
    if (e.altKey) {
      e.preventDefault();
      this.altDrag = { x: e.clientX, y: e.clientY, pan: e.shiftKey };
      (e.target as Element).setPointerCapture?.(e.pointerId);
      return;
    }
    this.updatePointer(e);
    this.downPx.copy(this.mousePx);
    this.dragTool = this.tool.onDown(e) ? this.tool : null;
  }

  /** Slepen en loslaten werkt ook: dan is de actie meteen klaar. */
  private onUp(e: PointerEvent) {
    if (this.altDrag) {
      this.altDrag = null;
      return;
    }
    if (e.button !== 0 || !this.dragTool) return;
    this.updatePointer(e);
    const tool = this.dragTool;
    this.dragTool = null;
    if (tool === this.tool) tool.onUp(this.downPx.distanceTo(this.mousePx) > DRAG_PX);
  }

  private altDrag: { x: number; y: number; pan: boolean } | null = null;

  /** Om het middelpunt draaien (in radialen, links/rechts en omhoog/omlaag). */
  orbitBy(dTheta: number, dPhi: number) {
    const target = this.controls.target;
    const offset = this.camera.position.clone().sub(target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta -= dTheta;
    sph.phi = Math.min(this.controls.maxPolarAngle, Math.max(0.05, sph.phi - dPhi));
    offset.setFromSpherical(sph);
    this.camera.position.copy(target).add(offset);
    this.camera.lookAt(target);
    this.controls.update();
  }

  /** Het beeld verschuiven met een aantal schermpixels. */
  panBy(dx: number, dy: number) {
    const dist = this.camera.position.distanceTo(this.controls.target);
    const perPx = (2 * dist * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.host.clientHeight);
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1);
    const move = right.multiplyScalar(dx * perPx).add(up.multiplyScalar(-dy * perPx));
    this.camera.position.add(move);
    this.controls.target.add(move);
    this.controls.update();
  }

  private updatePointer(e: PointerEvent) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.mousePx.set(e.clientX - r.left, e.clientY - r.top);
    this.mouse.set((this.mousePx.x / r.width) * 2 - 1, -(this.mousePx.y / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.mouse, this.camera);
  }

  private resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.size = { w, h };
    this.renderer.setSize(w, h);
    this.labelRenderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private listen(el: EventTarget, type: string, fn: (e: Event) => void) {
    el.addEventListener(type, fn);
    this.cleanup.push(() => el.removeEventListener(type, fn));
  }
}

/** Lijnen waar daken elkaar snijden (kielen), als één lijnstuk-object. */
function valleyLines(objects: Obj[]): THREE.LineSegments | null {
  const pts = roofValleys(objects);
  if (!pts.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2b2f33 }));
  lines.userData.keep = true;
  return lines;
}
