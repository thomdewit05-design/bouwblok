// Venster "Eigen materiaal": van een foto (bijv. van een tegel, plank of steen)
// een herhalend patroon maken dat je net als de vaste materialen kunt gebruiken.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pickFile } from './engine/fileio';
import {
  COURSE_HEIGHT,
  DEFAULT_RELIEF,
  RELIEF_SCALE,
  defaultCorners,
  guessCourses,
  guessInvert,
  heightToNormal,
  photoPixels,
  photoToPattern,
  reliefScale,
  reliefSurface,
  shadeWithRelief,
  type PhotoPixels,
  type Pt,
} from './engine/materials';
import { MaterialPreview3D } from './MaterialPreview3D';
import { newId, store } from './engine/store';
import { fmtNum, parseLengths } from './engine/units';
import { t } from './i18n';

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(t('Dit plaatje kan ik niet openen. Probeer een .jpg of .png.')));
    img.src = URL.createObjectURL(file);
  });
}

const BOX = 280; // px: ruimte voor de foto met hoekpunten
const PAD = 10; // px rand rondom, zodat hoekpunten op de rand van de foto helemaal te pakken zijn

/**
 * De foto met 4 versleepbare hoekpunten. Sleep ze naar de hoeken van het stuk
 * dat je wilt gebruiken; als de foto schuin is genomen, wordt het rechtgetrokken.
 */
function CornerEditor({ src, photo, corners, onChange }: { src: string; photo: PhotoPixels; corners: Pt[]; onChange: (c: Pt[]) => void }) {
  const k = Math.min((BOX - 2 * PAD) / photo.w, (BOX - 2 * PAD) / photo.h);
  const w = photo.w * k;
  const h = photo.h * k;
  const [live, setLive] = useState<Pt[] | null>(null);
  const drag = useRef<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const pts = live ?? corners;

  const toPhoto = (e: React.PointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    const x = Math.min(w, Math.max(0, e.clientX - r.left - PAD));
    const y = Math.min(h, Math.max(0, e.clientY - r.top - PAD));
    return [x / k, y / k];
  };
  const move = (e: React.PointerEvent) => {
    if (drag.current === null) return;
    const next = pts.map((p, i) => (i === drag.current ? toPhoto(e) : p));
    setLive(next);
  };
  const end = () => {
    if (drag.current === null) return;
    drag.current = null;
    if (live) onChange(live);
    setLive(null);
  };

  return (
    <div className="corner-editor" style={{ width: w + 2 * PAD, height: h + 2 * PAD }}>
      <img src={src} alt="" width={w} height={h} draggable={false} style={{ left: PAD, top: PAD }} />
      <svg ref={svg} width={w + 2 * PAD} height={h + 2 * PAD} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <g transform={`translate(${PAD} ${PAD})`}>
        <path
          className="corner-shade"
          fillRule="evenodd"
          d={`M0 0H${w}V${h}H0Z M${pts.map(([x, y]) => `${x * k} ${y * k}`).join(' L')}Z`}
        />
        <polygon className="corner-outline" points={pts.map(([x, y]) => `${x * k},${y * k}`).join(' ')} />
        {pts.map(([x, y], i) => (
          <circle
            key={i}
            className="corner-handle"
            cx={x * k}
            cy={y * k}
            r={8}
            onPointerDown={(e) => {
              e.preventDefault();
              drag.current = i;
              (e.target as Element).setPointerCapture?.(e.pointerId);
              svg.current?.setPointerCapture?.(e.pointerId);
            }}
          >
            <title>{t('Sleep naar een hoek van het vlak')}</title>
          </circle>
        ))}
        </g>
      </svg>
    </div>
  );
}

export function MaterialPhotoDialog({ onClose, onMade }: { onClose: () => void; onMade: (id: string, name: string) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState('');
  const [size, setSize] = useState('1');
  const [sizeTouched, setSizeTouched] = useState(false);
  const [seamless, setSeamless] = useState(true);
  const [evenLight, setEvenLight] = useState(true);
  const [corners, setCorners] = useState<Pt[] | null>(null);
  const [relief, setRelief] = useState(DEFAULT_RELIEF);
  const [invert, setInvert] = useState(false);
  const [invertTouched, setInvertTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      const im = await loadImage(file);
      setImg(im);
      setCorners(null);
      setInvertTouched(false);
      setSizeTouched(false);
      setName(file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' '));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  useEffect(() => {
    void choose();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (!(e.target instanceof HTMLInputElement)) e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const photo = useMemo(() => (img ? photoPixels(img) : null), [img]);
  const canvas = useMemo(() => (photo ? photoToPattern(photo, { corners, seamless, evenLight }) : null), [photo, corners, seamless, evenLight]);
  const pattern = useMemo(() => canvas?.toDataURL('image/jpeg', 0.88) ?? null, [canvas]);
  const pixels = useMemo(() => (canvas ? canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height) : null), [canvas]);
  // Voor het herkennen: de rechtgetrokken foto zónder naadloos maken (overvloeien maakt dubbele voegen)
  const plain = useMemo(() => {
    if (!photo) return null;
    const c = seamless ? photoToPattern(photo, { corners, seamless: false, evenLight }) : canvas!;
    return c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  }, [photo, corners, evenLight, seamless, canvas]);

  // Zelf herkennen of de voegen licht of donker zijn (tot je het vinkje zelf zet)
  const guessed = useMemo(() => (plain ? guessInvert(plain.data, plain.width) : false), [plain]);
  useEffect(() => {
    if (!invertTouched) setInvert(guessed);
  }, [guessed, invertTouched]);

  // Metselwerk? Dan de maat voorstellen uit het aantal lagen
  const courses = useMemo(() => (plain ? guessCourses(plain.data, plain.width, invert) : null), [plain, invert]);
  const suggested = courses ? Math.round(courses * COURSE_HEIGHT * 100) / 100 : null;
  useEffect(() => {
    if (suggested && !sizeTouched) setSize(fmtNum(suggested));
  }, [suggested, sizeTouched]);

  // Reliëfkaart uit de foto, en een voorbeeld met licht van linksboven
  const normal = useMemo(() => (pixels ? heightToNormal(pixels.data, pixels.width, invert) : null), [pixels, invert]);
  const shaded = useMemo(() => {
    if (!pixels || !normal) return null;
    const c = document.createElement('canvas');
    c.width = pixels.width;
    c.height = pixels.height;
    const g = c.getContext('2d')!;
    const out = g.createImageData(c.width, c.height);
    out.data.set(shadeWithRelief(pixels.data, normal, relief));
    g.putImageData(out, 0, 0);
    return c.toDataURL('image/jpeg', 0.85);
  }, [pixels, normal, relief]);
  // Glans en schaduw per plek, voor het 3D-voorbeeld
  const surface = useMemo(() => (pixels ? reliefSurface(pixels.data, pixels.width, invert, relief) : null), [pixels, invert, relief]);
  const [view3d, setView3d] = useState(true);
  const meters = parseLengths(size)?.[0];
  const sizeOk = meters !== undefined && meters > 0.01 && meters < 50;

  const make = () => {
    if (!pattern || !sizeOk) return;
    const id = `eigen-${newId()}`;
    const nm = name.trim() || t('Eigen materiaal');
    store.addMaterialAsset(id, { name: nm, data: pattern, size: meters, roughness: 0.85, relief, ...(invert ? { reliefInvert: true } : {}) });
    onMade(id, nm);
  };

  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog material-photo">
        <h3>{t('Eigen materiaal van een foto')}</h3>
        <p className="muted small">
          {t('Maak een foto van bijvoorbeeld een tegel, een plank of een stuk muur. Bouwblok maakt er een patroon van dat zich herhaalt over het vlak.')}
        </p>
        {error && <p className="empty warn">{error}</p>}
        {pattern && photo && img ? (
          <div className="material-photo-body">
            <div className="material-col">
              <span className="col-title">{t('1. Kies het stuk')}</span>
              <CornerEditor src={img.src} photo={photo} corners={corners ?? defaultCorners(photo.w, photo.h)} onChange={setCorners} />
              <p className="muted small">{t('Sleep de 4 hoeken naar de hoeken van het vlak. Schuin gefotografeerd? Dan wordt het rechtgetrokken.')}</p>
              {corners && (
                <button className="link-button" onClick={() => setCorners(null)}>
                  {t('Hoeken terugzetten')}
                </button>
              )}
            </div>
            <div className="material-col">
              <span className="col-title">{t('2. Zo wordt het')}</span>
              {view3d && canvas && normal && surface ? (
                <MaterialPreview3D pattern={canvas} normal={normal} surface={surface} relief={relief} />
              ) : (
                <div className="material-preview" style={{ backgroundImage: `url(${shaded ?? pattern})` }} title={t('Zo ziet het eruit als het herhaald wordt, met licht van linksboven')} />
              )}
              <div className="seg small-seg">
                <button className={view3d ? 'sel' : ''} onClick={() => setView3d(true)}>
                  {t('Blokje in 3D')}
                </button>
                <button className={!view3d ? 'sel' : ''} onClick={() => setView3d(false)}>
                  {t('Plat herhaald')}
                </button>
              </div>
              <label className="check">
                <input type="checkbox" checked={seamless} onChange={(e) => setSeamless(e.target.checked)} />
                {t('Naadloos maken (randen laten overlopen)')}
              </label>
              <label className="check">
                <input type="checkbox" checked={evenLight} onChange={(e) => setEvenLight(e.target.checked)} />
                {t('Belichting gelijkmaken (vlekken en schaduw van de foto weghalen)')}
              </label>
            </div>
            <div className="material-fields">
              <label className="field">
                <span>{t('Naam')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">
                <span>{t('Hoe groot is dit stuk in het echt? (breedte in meter)')}</span>
                <input
                  value={size}
                  onChange={(e) => {
                    setSize(e.target.value);
                    setSizeTouched(true);
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && make()}
                />
              </label>
              {suggested && (
                <p className="muted small suggest">
                  {t('Dit lijkt metselwerk met ± {n} lagen (6,25 cm per laag), dus ongeveer {m} m breed.', { n: fmtNum(courses!, 0), m: fmtNum(suggested) })}{' '}
                  {sizeTouched && meters !== suggested && (
                    <button
                      className="link-button"
                      onClick={() => {
                        setSize(fmtNum(suggested));
                        setSizeTouched(false);
                      }}
                    >
                      {t('Gebruik {m} m', { m: fmtNum(suggested) })}
                    </button>
                  )}
                </p>
              )}
              {!sizeOk && <p className="empty warn small">{t('Typ een maat in meter, bijvoorbeeld 0,6 of 60 cm.')}</p>}
              {sizeOk && (
                <p className="muted small">{t('Eén keer de foto is {m} × {m} m. Een muur van 5 m breed laat hem {n} keer naast elkaar zien.', { m: fmtNum(meters!), n: fmtNum(5 / meters!, 1) })}</p>
              )}
              <ReliefFields
                relief={relief}
                invert={invert}
                onRelief={setRelief}
                onInvert={(v) => {
                  setInvert(v);
                  setInvertTouched(true);
                }}
                note={!invertTouched && guessed ? t('Zelf herkend: de voegen zijn lichter dan de rest, dus hoog en laag staat al omgedraaid.') : undefined}
              />
              <button className="link-button" onClick={() => void choose()}>
                {t('Andere foto kiezen…')}
              </button>
            </div>
          </div>
        ) : (
          <div className="dialog-actions" style={{ justifyContent: 'flex-start' }}>
            <button onClick={() => void choose()}>{t('Foto kiezen…')}</button>
          </div>
        )}
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Annuleren')}</button>
          <button className="primary" disabled={!pattern || !sizeOk} onClick={make}>
            {t('Materiaal maken')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Schuif voor de diepte van het reliëf en een vinkje om hoog en laag om te draaien. */
export function ReliefFields({ relief, invert, onRelief, onInvert, note }: { relief: number; invert: boolean; onRelief: (v: number) => void; onInvert: (v: boolean) => void; note?: string }) {
  const word = relief === 0 ? t('plat') : relief < 0.35 ? t('licht') : relief < 0.7 ? t('middel') : t('diep');
  return (
    <>
      <label className="field">
        <span>{t('Reliëf (3D-diepte): {word}', { word })}</span>
        <input type="range" min={0} max={1} step={0.05} value={relief} onChange={(e) => onRelief(Number(e.target.value))} />
      </label>
      <p className="muted small">{t('Bouwblok maakt uit de foto op wat hoog en laag is, zodat voegen, nerven en kieren schaduw krijgen in het 3D-beeld.')}</p>
      <label className="check">
        <input type="checkbox" checked={invert} onChange={(e) => onInvert(e.target.checked)} />
        {t('Hoog en laag omdraaien (als de voegen naar voren lijken te komen)')}
      </label>
      {note && <p className="muted small">{note}</p>}
    </>
  );
}

/**
 * Reliëf van een bestaand eigen materiaal aanpassen (in het Verf-paneel).
 * Schuiven is meteen zichtbaar in 3D; bewaren gebeurt pas als je even stopt.
 */
export function OwnMaterialRelief({ id }: { id: string }) {
  const asset = useSyncExternalStore(store.subscribe, () => store.getState().assets[id]);
  const [relief, setRelief] = useState(asset?.relief ?? 0);
  const [invert, setInvert] = useState(!!asset?.reliefInvert);
  const pending = useRef<{ timer: number; run: () => void } | null>(null);

  const flush = () => {
    if (!pending.current) return;
    window.clearTimeout(pending.current.timer);
    const run = pending.current.run;
    pending.current = null;
    run();
  };

  useEffect(() => {
    setRelief(asset?.relief ?? 0);
    setInvert(!!asset?.reliefInvert);
    return flush;
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!asset) return null;
  return (
    <div className="own-relief">
      <h3>{t('Reliëf van "{name}"', { name: asset.name })}</h3>
      <ReliefFields
        relief={relief}
        invert={invert}
        onRelief={(v) => {
          setRelief(v);
          reliefScale(id).setScalar(v * RELIEF_SCALE);
          if (pending.current) window.clearTimeout(pending.current.timer);
          const run = () => store.setMaterialRelief(id, v, invert);
          pending.current = { run, timer: window.setTimeout(() => flush(), 400) };
        }}
        onInvert={(v) => {
          flush();
          setInvert(v);
          store.setMaterialRelief(id, relief, v);
        }}
      />
    </div>
  );
}
