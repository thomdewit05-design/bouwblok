// Venster "Eigen materiaal": van een foto (bijv. van een tegel, plank of steen)
// een herhalend patroon maken dat je net als de vaste materialen kunt gebruiken.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { pickFile } from './engine/fileio';
import { DEFAULT_RELIEF, RELIEF_SCALE, heightToNormal, photoToPattern, reliefScale, shadeWithRelief } from './engine/materials';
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

export function MaterialPhotoDialog({ onClose, onMade }: { onClose: () => void; onMade: (id: string, name: string) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState('');
  const [size, setSize] = useState('1');
  const [seamless, setSeamless] = useState(true);
  const [relief, setRelief] = useState(DEFAULT_RELIEF);
  const [invert, setInvert] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    try {
      setImg(await loadImage(file));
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

  const canvas = useMemo(() => (img ? photoToPattern(img, seamless) : null), [img, seamless]);
  const pattern = useMemo(() => canvas?.toDataURL('image/jpeg', 0.88) ?? null, [canvas]);
  // Reliëfkaart uit de foto, en een voorbeeld met licht van linksboven
  const pixels = useMemo(() => (canvas ? canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height) : null), [canvas]);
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
          {t('Maak recht van voren een foto van bijvoorbeeld een tegel, een plank of een stuk muur. Bouwblok maakt er een patroon van dat zich herhaalt over het vlak.')}
        </p>
        {error && <p className="empty warn">{error}</p>}
        {pattern ? (
          <div className="material-photo-body">
            <div className="material-preview" style={{ backgroundImage: `url(${shaded ?? pattern})` }} title={t('Zo ziet het eruit als het herhaald wordt, met licht van linksboven')} />
            <div className="material-fields">
              <label className="field">
                <span>{t('Naam')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">
                <span>{t('Hoe groot is de foto in het echt? (breedte in meter)')}</span>
                <input value={size} onChange={(e) => setSize(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && make()} />
              </label>
              {!sizeOk && <p className="empty warn small">{t('Typ een maat in meter, bijvoorbeeld 0,6 of 60 cm.')}</p>}
              {sizeOk && (
                <p className="muted small">{t('Eén keer de foto is {m} × {m} m. Een muur van 5 m breed laat hem {n} keer naast elkaar zien.', { m: fmtNum(meters!), n: fmtNum(5 / meters!, 1) })}</p>
              )}
              <label className="check">
                <input type="checkbox" checked={seamless} onChange={(e) => setSeamless(e.target.checked)} />
                {t('Naadloos maken (randen laten overlopen)')}
              </label>
              <ReliefFields relief={relief} invert={invert} onRelief={setRelief} onInvert={setInvert} />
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
export function ReliefFields({ relief, invert, onRelief, onInvert }: { relief: number; invert: boolean; onRelief: (v: number) => void; onInvert: (v: boolean) => void }) {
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
