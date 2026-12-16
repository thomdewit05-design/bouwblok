// Venster "Meubel van een foto": van een foto van de voorkant (en eventueel
// de zijkant) van een meubel een 3D-model maken. Werkt zonder internet.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { pickFile } from './engine/fileio';
import { photoPixels, type PhotoPixels } from './engine/materials';
import { buildPhotoModel } from './engine/models';
import { cutout, gridSize, maskBox, maskToGrid, textureFromPhoto, visualHull, voxelMesh, type Box, type Mask } from './engine/photoModel';
import { fmtNum, parseLengths } from './engine/units';
import { t } from './i18n';

interface Shot {
  src: string;
  px: PhotoPixels;
}

function loadShot(file: File): Promise<Shot> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ src: img.src, px: photoPixels(img, 700) });
    img.onerror = () => reject(new Error(t('Dit plaatje kan ik niet openen. Probeer een .jpg of .png.')));
    img.src = URL.createObjectURL(file);
  });
}

/** De foto met de weggehaalde achtergrond zichtbaar als ruitjes. */
function overlay(px: PhotoPixels, m: Mask): string {
  const c = document.createElement('canvas');
  c.width = px.w;
  c.height = px.h;
  const g = c.getContext('2d')!;
  const img = g.createImageData(px.w, px.h);
  for (let y = 0; y < px.h; y++)
    for (let x = 0; x < px.w; x++) {
      const i = y * px.w + x;
      const o = i * 4;
      if (m.data[i]) {
        img.data[o] = px.data[o];
        img.data[o + 1] = px.data[o + 1];
        img.data[o + 2] = px.data[o + 2];
      } else {
        const check = ((x >> 3) + (y >> 3)) % 2 ? 236 : 214;
        img.data[o] = px.data[o] * 0.15 + check * 0.85;
        img.data[o + 1] = px.data[o + 1] * 0.15 + check * 0.85;
        img.data[o + 2] = px.data[o + 2] * 0.15 + check * 0.85;
      }
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/jpeg', 0.85);
}

function textureCanvas(px: PhotoPixels, m: Mask, box: Box): HTMLCanvasElement {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  img.data.set(textureFromPhoto(px.data, m, box, S));
  g.putImageData(img, 0, 0);
  return c;
}

/** Eén foto (voor- of zijkant) met de schuif voor het weghalen van de achtergrond. */
function ShotPanel({
  title,
  shot,
  mask,
  sens,
  onSens,
  onPick,
  onClear,
  empty,
  children,
}: {
  title: string;
  shot: Shot | null;
  mask: Mask | null;
  sens: number;
  onSens: (v: number) => void;
  onPick: () => void;
  onClear?: () => void;
  empty: string;
  children?: React.ReactNode;
}) {
  const view = useMemo(() => (shot && mask ? overlay(shot.px, mask) : null), [shot, mask]);
  const found = mask ? maskBox(mask) : null;
  return (
    <div className="material-col">
      <span className="col-title">{title}</span>
      {view ? (
        <img className="shot-view" src={view} alt="" />
      ) : (
        <button className="shot-empty" onClick={onPick}>
          <span className="thumb plus">+</span>
          <span>{empty}</span>
        </button>
      )}
      {shot && (
        <>
          {!found && <p className="empty warn small">{t('Ik zie hier geen meubel. Zet de schuif lager, of maak een foto tegen een effen muur.')}</p>}
          <label className="field">
            <span>{t('Achtergrond weghalen: {how}', { how: sens < 0.3 ? t('voorzichtig') : sens < 0.65 ? t('normaal') : t('flink') })}</span>
            <input type="range" min={0} max={1} step={0.05} value={sens} onChange={(e) => onSens(Number(e.target.value))} />
          </label>
          <div className="shot-actions">
            <button className="link-button" onClick={onPick}>
              {t('Andere foto…')}
            </button>
            {onClear && (
              <button className="link-button" onClick={onClear}>
                {t('Weghalen')}
              </button>
            )}
          </div>
          {children}
        </>
      )}
    </div>
  );
}

/** Klein 3D-voorbeeld dat langzaam ronddraait (slepen = zelf draaien). */
function Preview3D({ model }: { model: THREE.Object3D | null }) {
  const host = useRef<HTMLDivElement>(null);
  const holder = useRef<THREE.Group | null>(null);
  const view = useRef<{ camera: THREE.PerspectiveCamera; target: THREE.Vector3; dist: number } | null>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(280, 280);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eef1f4');
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb0a898, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 4, 3);
    scene.add(sun);
    const grid = new THREE.GridHelper(4, 16, 0xc9ced6, 0xdde1e6);
    scene.add(grid);
    const g = new THREE.Group();
    scene.add(g);
    holder.current = g;
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    view.current = { camera, target: new THREE.Vector3(0, 0.4, 0), dist: 3 };
    let angle = 0.6;
    let dragging = false;
    let lastX = 0;
    let raf = 0;
    const loop = () => {
      if (!dragging) angle += 0.006;
      const v = view.current!;
      camera.position.set(v.target.x + Math.sin(angle) * v.dist, v.target.y + v.dist * 0.45, v.target.z + Math.cos(angle) * v.dist);
      camera.lookAt(v.target);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    };
    loop();
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      renderer.domElement.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      angle -= (e.clientX - lastX) * 0.01;
      lastX = e.clientX;
    };
    const up = () => (dragging = false);
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    const g = holder.current;
    if (!g) return;
    g.clear();
    if (!model) return;
    g.add(model);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const v = view.current!;
    v.target.set(0, size.y / 2, 0);
    v.dist = Math.max(size.x, size.y, size.z) * 2.4 + 0.3;
    return () => {
      g.remove(model);
    };
  }, [model]);

  return <div ref={host} className="preview-3d" title={t('Sleep om rond te draaien')} />;
}

function disposeModel(o: THREE.Object3D) {
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.geometry.dispose();
      for (const m of Array.isArray(c.material) ? c.material : [c.material]) {
        (m as THREE.MeshStandardMaterial).map?.dispose();
        m.dispose();
      }
    }
  });
}

export function FurniturePhotoDialog({ onClose, onPlace }: { onClose: () => void; onPlace: (model: THREE.Object3D, name: string) => Promise<void> }) {
  const [front, setFront] = useState<Shot | null>(null);
  const [side, setSide] = useState<Shot | null>(null);
  const [frontSens, setFrontSens] = useState(0.5);
  const [sideSens, setSideSens] = useState(0.5);
  const [frontOnLeft, setFrontOnLeft] = useState(true);
  const [noShadow, setNoShadow] = useState(true);
  const [name, setName] = useState('');
  const [height, setHeight] = useState('0,8');
  const [width, setWidth] = useState('');
  const [depth, setDepth] = useState('');
  const [widthTouched, setWidthTouched] = useState(false);
  const [depthTouched, setDepthTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (which: 'front' | 'side') => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      const shot = await loadShot(file);
      if (which === 'front') {
        setFront(shot);
        if (!name) setName(file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
      } else setSide(shot);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    void pick('front');
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (!(e.target instanceof HTMLInputElement)) e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const frontMask = useMemo(() => (front ? cutout(front.px.data, front.px.w, front.px.h, frontSens, noShadow) : null), [front, frontSens, noShadow]);
  const sideMask = useMemo(() => (side ? cutout(side.px.data, side.px.w, side.px.h, sideSens, noShadow) : null), [side, sideSens, noShadow]);
  const frontBox = frontMask ? maskBox(frontMask) : null;
  const sideBox = sideMask ? maskBox(sideMask) : null;

  // Maten: de hoogte typ je, breedte en diepte volgen uit de verhoudingen op de foto's
  const H = parseLengths(height)?.[0];
  const hOk = H !== undefined && H > 0.05 && H < 6;
  const autoW = hOk && frontBox ? (H! * (frontBox.x1 - frontBox.x0)) / (frontBox.y1 - frontBox.y0) : null;
  const autoD = hOk && autoW ? (sideBox ? (H! * (sideBox.x1 - sideBox.x0)) / (sideBox.y1 - sideBox.y0) : Math.min(0.6, Math.max(0.3, autoW * 0.6))) : null;
  useEffect(() => {
    if (autoW && !widthTouched) setWidth(fmtNum(Math.round(autoW * 100) / 100));
  }, [autoW, widthTouched]);
  useEffect(() => {
    if (autoD && !depthTouched) setDepth(fmtNum(Math.round(autoD * 100) / 100));
  }, [autoD, depthTouched]);
  const W = parseLengths(width)?.[0];
  const D = parseLengths(depth)?.[0];
  const sizeOk = hOk && W !== undefined && W > 0.05 && W < 10 && D !== undefined && D > 0.02 && D < 10;

  const model = useMemo(() => {
    if (!front || !frontMask || !frontBox || !sizeOk) return null;
    const { nx, ny, nz } = gridSize(W!, H!, D!, 96);
    const fg = maskToGrid(frontMask, frontBox, nx, ny);
    const sg = side && sideMask && sideBox ? maskToGrid(sideMask, sideBox, nz, ny) : null;
    const vox = visualHull(fg, nx, ny, sg, nz, frontOnLeft);
    const mesh = voxelMesh(vox, W!, H!, D!, { sidePhoto: !!sg, frontOnLeft });
    if (!mesh.positions.length) return null;
    const fc = textureCanvas(front.px, frontMask, frontBox);
    const sc = sg && side && sideMask && sideBox ? textureCanvas(side.px, sideMask, sideBox) : null;
    return buildPhotoModel(mesh, fc, sc);
  }, [front, frontMask, frontBox?.x0, frontBox?.x1, frontBox?.y0, frontBox?.y1, side, sideMask, sideBox?.x0, sideBox?.x1, sideBox?.y0, sideBox?.y1, frontOnLeft, W, H, D, sizeOk]); // eslint-disable-line react-hooks/exhaustive-deps

  // Oude modellen opruimen (het geplaatste model is dan al als .glb bewaard)
  useEffect(() => () => {
    if (model) disposeModel(model);
  }, [model]);

  const place = async () => {
    if (!model || busy) return;
    setBusy(true);
    try {
      await onPlace(model, name.trim() || t('Meubel'));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const num = (v: string, set: (s: string) => void, touch?: () => void) => (
    <input
      value={v}
      onChange={(e) => {
        set(e.target.value);
        touch?.();
      }}
      onKeyDown={(e) => e.key === 'Enter' && void place()}
    />
  );

  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog material-photo furniture-photo">
        <h3>{t('Meubel van een foto')}</h3>
        <p className="muted small">
          {t('Fotografeer het meubel recht van voren, het liefst tegen een effen muur. Een tweede foto van opzij maakt het model veel beter: dan weet Bouwblok ook hoe diep elk deel is (zo krijgt een stoel 4 poten).')}
        </p>
        {error && <p className="empty warn">{error}</p>}
        <div className="material-photo-body">
          <ShotPanel
            title={t('1. Voorkant')}
            shot={front}
            mask={frontMask}
            sens={frontSens}
            onSens={setFrontSens}
            onPick={() => void pick('front')}
            empty={t('Foto van de voorkant…')}
          >
            <label className="check">
              <input type="checkbox" checked={noShadow} onChange={(e) => setNoShadow(e.target.checked)} />
              {t('Schaduw op de vloer weghalen')}
            </label>
          </ShotPanel>
          <div className="material-col">
            <ShotPanel
              title={t('2. Zijkant (mag ook niet)')}
              shot={side}
              mask={sideMask}
              sens={sideSens}
              onSens={setSideSens}
              onPick={() => void pick('side')}
              onClear={() => setSide(null)}
              empty={t('Foto van opzij…')}
            />
            {side && (
              <div className="field">
                <span>{t('Waar staat de voorkant van het meubel op deze foto?')}</span>
                <div className="seg small-seg">
                  <button className={frontOnLeft ? 'sel' : ''} onClick={() => setFrontOnLeft(true)}>
                    {t('Links')}
                  </button>
                  <button className={!frontOnLeft ? 'sel' : ''} onClick={() => setFrontOnLeft(false)}>
                    {t('Rechts')}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="material-fields">
            <span className="col-title">{t('3. Maten en resultaat')}</span>
            <Preview3D model={model} />
            <label className="field">
              <span>{t('Naam')}</span>
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <div className="size-row">
              <label className="field">
                <span>{t('Hoogte (m)')}</span>
                {num(height, setHeight)}
              </label>
              <label className="field">
                <span>{t('Breedte (m)')}</span>
                {num(width, setWidth, () => setWidthTouched(true))}
              </label>
              <label className="field">
                <span>{t('Diepte (m)')}</span>
                {num(depth, setDepth, () => setDepthTouched(true))}
              </label>
            </div>
            <p className="muted small">
              {side
                ? t('Typ de echte hoogte; breedte en diepte rekent Bouwblok uit de foto\'s uit. Klopt iets niet? Typ het zelf.')
                : t('Typ de echte hoogte; de breedte rekent Bouwblok uit de foto uit. Zonder zijfoto is de diepte een schatting en is het meubel overal even diep.')}
            </p>
            {!sizeOk && front && <p className="empty warn small">{t('Typ de maten in meter, bijvoorbeeld 0,8 of 80 cm.')}</p>}
          </div>
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Annuleren')}</button>
          <button className="primary" disabled={!model || busy} onClick={() => void place()}>
            {busy ? t('Bezig…') : t('Meubel plaatsen')}
          </button>
        </div>
      </div>
    </div>
  );
}
