// Geïmporteerde 3D-modellen (.glb) en exporteren naar .glb.
import * as THREE from 'three';
import { t } from '../i18n';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { MeshData } from './photoModel';
import { newId, store, type Obj } from './store';

const loader = new GLTFLoader();
const cache = new Map<string, THREE.Object3D | 'loading' | 'error'>();
const listeners = new Set<(assetId: string) => void>();

export function onModelLoaded(fn: (assetId: string) => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): ArrayBuffer {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

function parse(buf: ArrayBuffer): Promise<THREE.Object3D> {
  return new Promise((resolve, reject) => loader.parse(buf, '', (g) => resolve(g.scene), reject));
}

/** Het model zelf (op 1:1-schaal), of null als het nog geladen wordt. */
export function getModel(assetId: string): THREE.Object3D | null {
  const c = cache.get(assetId);
  if (c instanceof THREE.Object3D) return c;
  if (c) return null;
  const asset = store.state.assets[assetId];
  if (!asset) return null;
  cache.set(assetId, 'loading');
  parse(fromBase64(asset.data))
    .then((scene) => {
      cache.set(assetId, scene);
      listeners.forEach((fn) => fn(assetId));
    })
    .catch(() => cache.set(assetId, 'error'));
  return null;
}

/** Een kopie van het model, geschaald en gecentreerd op maat w × h × d (middelpunt = 0). */
export function modelInstance(o: Obj): THREE.Object3D | null {
  const src = o.asset ? getModel(o.asset) : null;
  if (!src) return null;
  const inst = src.clone(true);
  const box = new THREE.Box3().setFromObject(src);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const wrap = new THREE.Group();
  inst.position.sub(c);
  wrap.add(inst);
  wrap.scale.set(o.w / Math.max(size.x, 1e-6), o.h / Math.max(size.y, 1e-6), o.d / Math.max(size.z, 1e-6));
  wrap.traverse((m) => {
    if (m instanceof THREE.Mesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.id = o.id;
      m.userData.shared = true;
    }
  });
  return wrap;
}

/**
 * Leest een .glb-bestand in en maakt er een object van. Modellen in
 * centimeters of millimeters worden herkend en naar meters omgerekend.
 */
export async function importModel(file: File, at: { x: number; z: number; y: number }): Promise<{ obj: Obj; note: string }> {
  if (!/\.glb$/i.test(file.name))
    throw new Error(t('Kies een .glb-bestand. (Een .gltf met losse bestanden kan nog niet; zet hem eerst om naar .glb.)'));
  if (file.size > 15 * 1024 * 1024) throw new Error(t('Dit bestand is groter dan 15 MB. Kies een eenvoudiger model.'));
  const buf = await file.arrayBuffer();
  let scene: THREE.Object3D;
  try {
    scene = await parse(buf);
  } catch {
    throw new Error(t('Dit bestand kan ik niet lezen. Is het een geldig .glb-model?'));
  }
  const size = new THREE.Box3().setFromObject(scene).getSize(new THREE.Vector3());
  let unit = 1;
  let note = '';
  const biggest = Math.max(size.x, size.y, size.z);
  if (biggest > 300) {
    unit = 0.001;
    note = ' ' + t('Het model leek in millimeters te zijn en is omgerekend naar meters.');
  } else if (biggest > 30) {
    unit = 0.01;
    note = ' ' + t('Het model leek in centimeters te zijn en is omgerekend naar meters.');
  }
  const id = newId();
  store.addAsset(id, { name: file.name, data: toBase64(buf) });
  cache.set(id, scene);
  const w = Math.max(0.01, size.x * unit);
  const d = Math.max(0.01, size.z * unit);
  const h = Math.max(0.01, size.y * unit);
  const name = file.name.replace(/\.glb$/i, '');
  return {
    obj: {
      id: newId(),
      name: store.nextName(name),
      shape: 'box',
      kind: 'model',
      asset: id,
      x: at.x - w / 2,
      z: at.z - d / 2,
      y: at.y,
      w,
      d,
      h,
      rot: 0,
      color: '#c8c2b6',
    },
    note,
  };
}

/** Exporteert alles wat zichtbaar is als één .glb-bestand (voor Blender, SketchUp, 3D-printen, ...). */
export async function exportGLB(root: THREE.Object3D): Promise<Blob> {
  const copy = root.clone(true);
  // Randlijnen niet meenemen: die horen alleen bij het tekenen
  const lines: THREE.Object3D[] = [];
  copy.traverse((c) => {
    if (c instanceof THREE.LineSegments || c instanceof THREE.Line) lines.push(c);
  });
  lines.forEach((l) => l.removeFromParent());
  const result = await new GLTFExporter().parseAsync(copy, { binary: true });
  return new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
}

/** Textuur van een plaatje (canvas), als .jpg bewaard in het .glb-bestand (kleiner dan .png). */
function photoTexture(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.userData.mimeType = 'image/jpeg';
  return t;
}

/**
 * Een 3D-model van een meubel-foto: het oppervlak uit `voxelMesh`, met de
 * voorfoto op voor-, achter-, boven- en onderkant en de zijfoto op de zijkanten.
 */
export function buildPhotoModel(mesh: MeshData, front: HTMLCanvasElement, side: HTMLCanvasElement | null): THREE.Group {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(mesh.uvs, 2));
  geom.setIndex([...mesh.frontIndex, ...mesh.sideIndex]);
  geom.addGroup(0, mesh.frontIndex.length, 0);
  if (mesh.sideIndex.length) geom.addGroup(mesh.frontIndex.length, mesh.sideIndex.length, 1);
  const frontMat = new THREE.MeshStandardMaterial({ map: photoTexture(front), roughness: 0.8 });
  const sideMat = side ? new THREE.MeshStandardMaterial({ map: photoTexture(side), roughness: 0.8 }) : frontMat;
  const m = new THREE.Mesh(geom, [frontMat, sideMat]);
  m.name = 'meubel';
  const g = new THREE.Group();
  g.add(m);
  return g;
}

/** Zet een zelfgemaakt model (bijv. van een foto) als .glb bij de bijlagen en maakt er een object van. */
export async function addGeneratedModel(root: THREE.Object3D, name: string, at: { x: number; z: number; y: number }): Promise<Obj> {
  const buf = (await new GLTFExporter().parseAsync(root, { binary: true })) as ArrayBuffer;
  const id = newId();
  store.addAsset(id, { name: `${name}.glb`, data: toBase64(buf) });
  // Het model ook meteen in de cache, zodat het zonder opnieuw inlezen zichtbaar is
  cache.set(id, await parse(buf));
  const size = new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());
  const w = Math.max(0.01, size.x);
  const d = Math.max(0.01, size.z);
  const h = Math.max(0.01, size.y);
  return {
    id: newId(),
    name: store.nextName(name),
    shape: 'box',
    kind: 'model',
    asset: id,
    x: at.x - w / 2,
    z: at.z - d / 2,
    y: at.y,
    w,
    d,
    h,
    rot: 0,
    color: '#c8c2b6',
  };
}
