// Venster "Eigen materiaal": van een foto (bijv. van een tegel, plank of steen)
// een herhalend patroon maken dat je net als de vaste materialen kunt gebruiken.
import { useEffect, useMemo, useState } from 'react';
import { pickFile } from './engine/fileio';
import { photoToPattern } from './engine/materials';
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

  const pattern = useMemo(() => (img ? photoToPattern(img, seamless).toDataURL('image/jpeg', 0.88) : null), [img, seamless]);
  const meters = parseLengths(size)?.[0];
  const sizeOk = meters !== undefined && meters > 0.01 && meters < 50;

  const make = () => {
    if (!pattern || !sizeOk) return;
    const id = `eigen-${newId()}`;
    const nm = name.trim() || t('Eigen materiaal');
    store.addMaterialAsset(id, { name: nm, data: pattern, size: meters, roughness: 0.85 });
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
            <div className="material-preview" style={{ backgroundImage: `url(${pattern})` }} title={t('Zo ziet het eruit als het herhaald wordt')} />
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
