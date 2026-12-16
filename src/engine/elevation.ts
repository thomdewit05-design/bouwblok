// Gevels, doorsnedes en een "snij-bovenaanzicht", gemaakt uit het 3D-model.
// We kijken recht (orthografisch) naar het model en tekenen het als een
// bouwtekening: witte vlakken met zwarte lijnen. Bij een doorsnede snijdt een
// vlak het model door; wat doorgesneden is, wordt donker gevuld.
import * as THREE from 'three';
import { disposeGroup, edgesOf } from './geometry';

export type Side = 'front' | 'back' | 'left' | 'right';

/** Snijlijn: axis 'z' = vlak z = at (lijn loopt van links naar rechts), axis 'x' = vlak x = at. */
export interface Cut {
  axis: 'x' | 'z';
  at: number;
  /** Andere kant op kijken. */
  flip: boolean;
}

export type ViewSpec = { kind: 'elevation'; side: Side } | { kind: 'section'; cut: Cut } | { kind: 'top'; cutY: number };

export type DrawStyle = 'lines' | 'color';

/** Hoe het beeld op het model ligt: u loopt naar rechts, v omhoog (in meters). */
export interface Frame {
  /** Richting van het model naar de camera. */
  dir: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
}

export interface Bounds {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export interface ElevImage extends Bounds {
  url: string;
  /** Pixels per meter van het plaatje. */
  s: number;
}

export function frameFor(spec: ViewSpec): Frame {
  const up = new THREE.Vector3(0, 1, 0);
  let dir: THREE.Vector3;
  if (spec.kind === 'top') {
    dir = new THREE.Vector3(0, 1, 0);
    up.set(0, 0, -1);
  } else if (spec.kind === 'elevation') {
    dir = { front: new THREE.Vector3(0, 0, 1), back: new THREE.Vector3(0, 0, -1), left: new THREE.Vector3(-1, 0, 0), right: new THREE.Vector3(1, 0, 0) }[spec.side];
  } else {
    const sgn = spec.cut.flip ? -1 : 1;
    dir = spec.cut.axis === 'z' ? new THREE.Vector3(0, 0, sgn) : new THREE.Vector3(sgn, 0, 0);
  }
  const right = up.clone().cross(dir).normalize();
  return { dir, up, right };
}

/** Het snijvlak: alles tussen de camera en het vlak wordt weggesneden. */
export function clipPlane(spec: ViewSpec): THREE.Plane | null {
  if (spec.kind === 'top') return new THREE.Plane(new THREE.Vector3(0, -1, 0), spec.cutY);
  if (spec.kind !== 'section') return null;
  const { dir } = frameFor(spec);
  const p = dir.clone().negate(); // houdt punten met dir·p <= at
  return new THREE.Plane(p, spec.cut.at * (spec.cut.axis === 'z' ? dir.z : dir.x));
}

/** De omvang van het model in beeldcoördinaten. */
export function boundsOf(model: THREE.Object3D, frame: Frame): Bounds | null {
  const box = new THREE.Box3().setFromObject(model);
  if (box.isEmpty()) return null;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
    const u = p.dot(frame.right);
    const v = p.dot(frame.up);
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  return { u0, u1, v0, v1 };
}

const LINE = 0x23272b;
const CUT = '#3a3f45';
const MAX_PX = 4096;

let renderer: THREE.WebGLRenderer | null = null;
function getRenderer() {
  // Met stencilbuffer: daarmee tellen we welke pixels binnen een doorgesneden vorm liggen
  renderer ??= new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false, stencil: true });
  renderer.setPixelRatio(1);
  renderer.localClippingEnabled = true;
  return renderer;
}

/**
 * Een tekening-versie van het model: witte (of gekleurde) vlakken met lijnen langs
 * de randen, en een donkere binnenkant voor doorgesneden delen.
 */
export function prepareDrawingModel(source: THREE.Group, style: DrawStyle): THREE.Group {
  const g = source.clone(true);
  const remove: THREE.Object3D[] = [];
  const meshes: THREE.Mesh[] = [];
  g.traverse((o) => {
    if (o instanceof THREE.LineSegments && !o.userData.keep) remove.push(o);
    else if (o instanceof THREE.Mesh) meshes.push(o);
  });
  remove.forEach((o) => o.removeFromParent());
  const lineMat = new THREE.LineBasicMaterial({ color: LINE });
  // Stencil tellen: achterkanten +1, voorkanten −1. Achter het snijvlak blijft dan
  // alleen iets over waar het vlak binnen een (gesloten) vorm ligt. Werkt ook als
  // muren elkaar in de hoeken overlappen.
  const stencil = (side: THREE.Side, op: THREE.StencilOp) =>
    new THREE.MeshBasicMaterial({
      side,
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
      stencilWrite: true,
      stencilFunc: THREE.AlwaysStencilFunc,
      stencilFail: op,
      stencilZFail: op,
      stencilZPass: op,
    });
  const backMat = stencil(THREE.BackSide, THREE.IncrementWrapStencilOp);
  const frontMat = stencil(THREE.FrontSide, THREE.DecrementWrapStencilOp);
  for (const m of meshes) {
    const old = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
    const glass = !!old.transparent && (old.opacity ?? 1) < 0.9;
    if (style === 'lines') {
      m.material = new THREE.MeshLambertMaterial({
        color: glass ? '#e4edf5' : '#ffffff',
        side: old.side,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      });
    } else {
      // Ook bij verven per vlak (een lijst materialen) elk vlak zijn eigen kleur
      const copy = (src: THREE.Material) => {
        const mat = src.clone();
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 1;
        return mat;
      };
      m.material = Array.isArray(m.material) ? m.material.map(copy) : copy(m.material);
    }
    m.add(new THREE.LineSegments(edgesOf(m.geometry, 25), lineMat));
    if (!glass && old.side !== THREE.DoubleSide) {
      for (const mat of [backMat, frontMat]) {
        const sm = new THREE.Mesh(m.geometry, mat);
        sm.renderOrder = 1;
        sm.userData.stencil = true;
        m.add(sm);
      }
    }
  }
  g.userData.drawing = true;
  return g;
}

/** Rendert een aanzicht als plaatje met `s` pixels per meter (eventueel kleiner als het te groot wordt). */
export function renderView(model: THREE.Group, spec: ViewSpec, s: number, style: DrawStyle, pad = 0.3): ElevImage | null {
  const frame = frameFor(spec);
  const b = boundsOf(model, frame);
  if (!b) return null;
  const u0 = b.u0 - pad;
  const u1 = b.u1 + pad;
  const v0 = b.v0 - pad;
  const v1 = b.v1 + pad;
  const scale = Math.min(s, MAX_PX / (u1 - u0), MAX_PX / (v1 - v0));
  const w = Math.max(1, Math.round((u1 - u0) * scale));
  const h = Math.max(1, Math.round((v1 - v0) * scale));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#ffffff');
  scene.add(model);
  scene.add(new THREE.AmbientLight('#ffffff', style === 'lines' ? 2.1 : 1.6));
  const sun = new THREE.DirectionalLight('#ffffff', style === 'lines' ? 0.9 : 1.6);
  // Licht van linksboven, een beetje van voren: geeft wat schaduwkleur aan schuine vlakken
  sun.position.copy(frame.dir).multiplyScalar(4).addScaledVector(frame.up, 6).addScaledVector(frame.right, -3);
  scene.add(sun);

  const uc = (u0 + u1) / 2;
  const vc = (v0 + v1) / 2;
  const cam = new THREE.OrthographicCamera(-(u1 - u0) / 2, (u1 - u0) / 2, (v1 - v0) / 2, -(v1 - v0) / 2, 0.01, 4000);
  const far = 1000;
  cam.up.copy(frame.up);
  cam.position.copy(frame.right).multiplyScalar(uc).addScaledVector(frame.up, vc).addScaledVector(frame.dir, far);
  // Het middelpunt in de diepte doet er niet toe (orthografisch); kijk recht langs -dir
  cam.lookAt(cam.position.clone().sub(frame.dir));
  cam.updateProjectionMatrix();

  const r = getRenderer();
  r.setSize(w, h, false);
  const plane = clipPlane(spec);
  setClipping(model, plane);
  let cap: THREE.Mesh | null = null;
  if (plane) {
    // Donker vlak precies op het snijvlak, alleen waar de stencil "binnen" zegt
    cap = new THREE.Mesh(
      new THREE.PlaneGeometry(4000, 4000),
      new THREE.MeshBasicMaterial({
        color: CUT,
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 0,
        stencilFunc: THREE.NotEqualStencilFunc,
        stencilFail: THREE.ReplaceStencilOp,
        stencilZFail: THREE.ReplaceStencilOp,
        stencilZPass: THREE.ReplaceStencilOp,
      }),
    );
    const p0 = plane.normal.clone().multiplyScalar(-plane.constant);
    cap.position.copy(p0);
    cap.lookAt(p0.clone().sub(plane.normal));
    cap.renderOrder = 2;
    scene.add(cap);
  }
  r.render(scene, cam);
  if (cap) {
    scene.remove(cap);
    cap.geometry.dispose();
    (cap.material as THREE.Material).dispose();
  }
  const url = r.domElement.toDataURL('image/png');
  scene.remove(model);
  return { url, s: scale, u0, u1, v0, v1 };
}

/** Snijvlak op alle materialen van het model zetten (of weghalen). */
function setClipping(model: THREE.Object3D, plane: THREE.Plane | null) {
  const planes = plane ? [plane] : null;
  model.traverse((o) => {
    if (o.userData.stencil) o.visible = !!plane;
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    for (const m of Array.isArray(mats) ? mats : [mats]) {
      if ((m.clippingPlanes?.length ?? 0) !== (planes?.length ?? 0)) m.needsUpdate = true;
      m.clippingPlanes = planes;
    }
  });
}

export function disposeDrawingModel(g: THREE.Group) {
  disposeGroup(g);
}
