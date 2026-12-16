// Draaiend 3D-voorbeeld van een eigen materiaal: een blokje met een lamp die
// eromheen beweegt, zodat je het reliëf, de glans en de schaduw in de voegen
// ziet voordat je het materiaal gebruikt.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RELIEF_SCALE } from './engine/materials';
import { t } from './i18n';

function toCanvas(px: Uint8ClampedArray, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const img = g.createImageData(size, size);
  img.data.set(px);
  g.putImageData(img, 0, 0);
  return c;
}

export function MaterialPreview3D({
  pattern,
  normal,
  surface,
  relief,
}: {
  pattern: HTMLCanvasElement;
  normal: Uint8ClampedArray;
  surface: Uint8ClampedArray;
  relief: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mat = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(280, 280);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef1f4');
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9c958a, 0.9));
    // De lamp draait om het blokje, scheerlicht laat het reliëf het best zien
    const lamp = new THREE.DirectionalLight(0xffffff, 2.4);
    scene.add(lamp);
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    mat.current = m;
    const cube = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m);
    cube.rotation.set(0.42, 0.7, 0);
    scene.add(cube);
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 0, 3.1);
    let angle = 0.7;
    let tilt = 0.42;
    let time = 0;
    let dragging = false;
    let last = [0, 0];
    let raf = 0;
    const loop = () => {
      time += 0.016;
      if (!dragging) angle += 0.003;
      cube.rotation.set(tilt, angle, 0);
      lamp.position.set(Math.cos(time * 0.9) * 3, 1.5 + Math.sin(time * 0.6), 2.2 + Math.sin(time * 0.9));
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    const down = (e: PointerEvent) => {
      dragging = true;
      last = [e.clientX, e.clientY];
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      angle += (e.clientX - last[0]) * 0.01;
      tilt = Math.max(-1.2, Math.min(1.2, tilt + (e.clientY - last[1]) * 0.01));
      last = [e.clientX, e.clientY];
    };
    const up = () => (dragging = false);
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(raf);
      for (const tex of [m.map, m.normalMap, m.aoMap]) tex?.dispose();
      m.dispose();
      cube.geometry.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  // Patroon en kaarten: alles als canvas, zodat ze dezelfde kant op liggen
  useEffect(() => {
    const m = mat.current!;
    const size = pattern.width;
    const map = new THREE.CanvasTexture(pattern);
    map.colorSpace = THREE.SRGBColorSpace;
    const nrm = new THREE.CanvasTexture(toCanvas(normal, size));
    const orm = new THREE.CanvasTexture(toCanvas(surface, size));
    for (const tex of [map, nrm, orm]) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 1);
      tex.anisotropy = 8;
    }
    const old = [m.map, m.normalMap, m.aoMap];
    m.map = map;
    m.normalMap = nrm;
    m.aoMap = orm;
    m.roughnessMap = orm;
    m.roughness = 0.85;
    m.needsUpdate = true;
    for (const tex of old) tex?.dispose();
  }, [pattern, normal, surface]);

  useEffect(() => {
    mat.current!.normalScale.setScalar(relief * RELIEF_SCALE);
  }, [relief]);

  return <div ref={host} className="preview-3d material-3d" title={t('Sleep om het blokje te draaien. De lamp beweegt vanzelf.')} />;
}
