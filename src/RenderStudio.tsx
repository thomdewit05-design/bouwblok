// Render-studio: een eigen scherm om een mooi plaatje van het ontwerp te maken.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { exportName, saveBlob } from './engine/fileio';
import { store, newId } from './engine/store';
import { PRESETS, RenderStudio, type PresetId, type StudioStatus, type StudioView } from './engine/studio';
import type { Viewport } from './engine/Viewport';
import { n_, t, useLang } from './i18n';

const QUALITY = [
  { id: 64, name: n_('Snel'), hint: n_('Een paar seconden. Om het standpunt te kiezen.') },
  { id: 256, name: n_('Goed'), hint: n_('Mooi genoeg voor de meeste plaatjes.') },
  { id: 1024, name: n_('Mooi'), hint: n_('Duurt langer, maar heel zacht en zonder ruis.') },
];

const FORMATS = [
  { id: 'hd', name: n_('Breed 1280 × 720'), w: 1280, h: 720 },
  { id: 'fhd', name: n_('Breed 1920 × 1080'), w: 1920, h: 1080 },
  { id: '43', name: n_('4:3 · 1600 × 1200'), w: 1600, h: 1200 },
  { id: 'sq', name: n_('Vierkant 1200 × 1200'), w: 1200, h: 1200 },
  { id: 'staand', name: n_('Staand 1080 × 1350'), w: 1080, h: 1350 },
];

export function RenderStudioScreen({ vp, onClose }: { vp: Viewport; onClose: () => void }) {
  useLang();
  const views = useSyncExternalStore(store.subscribe, store.getState).views;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const studioRef = useRef<RenderStudio | null>(null);
  const [status, setStatus] = useState<StudioStatus>({ phase: 'preparing', samples: 0, maxSamples: 256, prepare: 0 });
  const [preset, setPreset] = useState<PresetId>('zon');
  const [sun, setSun] = useState({ azimuth: 35, elevation: 45 });
  const [quality, setQuality] = useState(256);
  const [format, setFormat] = useState(FORMATS[0]);
  const [error, setError] = useState<string | null>(null);
  const [fov, setFov] = useState(45);

  // Studio opstarten met een verse kopie van het ontwerp
  useEffect(() => {
    let studio: RenderStudio;
    try {
      const view = vp.cameraView();
      studio = new RenderStudio(canvasRef.current!, vp.renderModel(), view);
      setFov(Math.round(view.fov));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    studioRef.current = studio;
    if (import.meta.env.DEV) (window as unknown as { __studio?: RenderStudio }).__studio = studio;
    studio.onStatus = setStatus;
    studio.setSize(format.w, format.h);
    studio.start().catch((e) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      studio.dispose();
      studioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Het canvas zo groot mogelijk tonen, met de juiste verhouding
  useEffect(() => {
    const area = areaRef.current!;
    const fit = () => {
      const aw = area.clientWidth - 32;
      const ah = area.clientHeight - 32;
      const s = Math.min(aw / format.w, ah / format.h);
      const c = canvasRef.current!;
      c.style.width = `${Math.floor(format.w * s)}px`;
      c.style.height = `${Math.floor(format.h * s)}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(area);
    return () => ro.disconnect();
  }, [format]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const studio = () => studioRef.current;

  const choosePreset = (id: PresetId) => {
    setPreset(id);
    studio()?.setPreset(id);
    const s = studio()?.sunAngles;
    if (s) setSun(s);
  };
  const changeSun = (patch: Partial<typeof sun>) => {
    const next = { ...sun, ...patch };
    setSun(next);
    studio()?.setSun(next.azimuth, next.elevation);
  };
  const chooseFormat = (id: string) => {
    const f = FORMATS.find((x) => x.id === id)!;
    setFormat(f);
    studio()?.setSize(f.w, f.h);
  };
  const saveView = () => {
    const v = studio()?.getView();
    if (!v) return;
    let n = views.length + 1;
    while (views.some((x) => x.name === t('Standpunt {n}', { n }))) n++;
    store.setViews([...views, { id: newId(), name: t('Standpunt {n}', { n }), ...v }]);
  };
  const useView = (v: StudioView) => {
    studio()?.setView(v);
    setFov(Math.round(v.fov));
  };
  const save = async () => {
    const s = studio();
    if (!s) return;
    try {
      await saveBlob(await s.toBlob(), exportName(' - render.png'), t('Afbeelding'), '.png');
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  };

  const pct =
    status.phase === 'preparing'
      ? Math.round(status.prepare * 100)
      : Math.round((Math.min(status.samples, status.maxSamples) / status.maxSamples) * 100);
  const sunOn = PRESETS.find((p) => p.id === preset)!.sunIntensity > 0;

  return (
    <div className="studio">
      <header className="studio-bar">
        <div className="brand">
          <span className="logo" />
          {t('Render-studio')}
        </div>
        <div className="studio-progress">
          <div className="bar">
            <div style={{ width: `${pct}%` }} />
          </div>
          <span>
            {error
              ? t('Er ging iets mis')
              : status.phase === 'preparing'
                ? t('Ontwerp klaarzetten… {pct}%', { pct })
                : status.samples === 0
                  ? t('Opstarten… de allereerste keer kan dit een halve minuut duren')
                  : status.phase === 'done'
                  ? t('Klaar ({n} rondes)', { n: status.maxSamples })
                  : t('Bezig: ronde {i} van {n}', { i: status.samples, n: status.maxSamples })}
          </span>
        </div>
        <button className="primary" onClick={save} disabled={!!error || status.phase === 'preparing'}>
          {t('Plaatje opslaan')}
        </button>
        <button onClick={onClose} title="Esc">
          {t('Terug naar ontwerp')}
        </button>
      </header>

      <div className="studio-main">
        <div className="studio-canvas" ref={areaRef}>
          <canvas ref={canvasRef} />
          {error && (
            <div className="studio-error">
              <strong>{t('De render-studio kon niet starten.')}</strong>
              <p>{error}</p>
              <p>{t('Dit gebeurt soms op computers met een oude of eenvoudige videokaart.')}</p>
            </div>
          )}
          <p className="studio-tip">{t('Slepen = draaien · wiel = zoomen · rechts slepen = schuiven')}</p>
        </div>

        <aside className="sidepanel studio-panel">
          <section>
            <h2>{t('Sfeer')}</h2>
            <div className="presets">
              {PRESETS.map((p) => (
                <button key={p.id} className={p.id === preset ? 'preset sel' : 'preset'} onClick={() => choosePreset(p.id)}>
                  <span className="sky" style={{ background: `linear-gradient(${p.zenith}, ${p.horizon} 70%, ${p.ground} 70%)` }} />
                  <strong>{t(p.name)}</strong>
                  <small>{t(p.description)}</small>
                </button>
              ))}
            </div>
          </section>

          {sunOn && (
            <section>
              <h2>{t('Zon')}</h2>
              <label className="slider">
                <span>{t('Richting')}</span>
                <input type="range" min={0} max={359} value={sun.azimuth} onChange={(e) => changeSun({ azimuth: +e.target.value })} />
                <em>{sun.azimuth}°</em>
              </label>
              <label className="slider">
                <span>{t('Hoogte')}</span>
                <input type="range" min={2} max={85} value={sun.elevation} onChange={(e) => changeSun({ elevation: +e.target.value })} />
                <em>{sun.elevation}°</em>
              </label>
            </section>
          )}

          <section>
            <h2>{t('Standpunt')}</h2>
            <div className="props-actions">
              <button onClick={() => useView(vp.cameraView())}>{t('Beeld uit ontwerp')}</button>
              <button onClick={() => studio()?.eyeLevel(store.activeLevelObj().y)}>{t('Ooghoogte')}</button>
            </div>
            <label className="slider">
              <span>{t('Lens')}</span>
              <input
                type="range"
                min={20}
                max={90}
                value={fov}
                onChange={(e) => {
                  setFov(+e.target.value);
                  studio()?.setFov(+e.target.value);
                }}
              />
              <em>{fov < 35 ? t('tele') : fov > 60 ? t('groothoek') : t('normaal')}</em>
            </label>
            {views.length > 0 && (
              <ul className="objlist views">
                {views.map((v) => (
                  <li key={v.id} onClick={() => useView(v)}>
                    <span className="objname">{v.name}</span>
                    <button
                      className="link danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        store.setViews(views.filter((x) => x.id !== v.id));
                      }}
                    >
                      {t('Weg')}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button className="wide" onClick={saveView}>
              {t('+ Dit standpunt bewaren')}
            </button>
          </section>

          <section>
            <h2>{t('Kwaliteit')}</h2>
            <div className="seg">
              {QUALITY.map((q) => (
                <button
                  key={q.id}
                  className={q.id === quality ? 'sel' : ''}
                  onClick={() => {
                    setQuality(q.id);
                    studio()?.setQuality(q.id);
                  }}
                >
                  {t(q.name)}
                </button>
              ))}
            </div>
            <p className="empty small">{t(QUALITY.find((q) => q.id === quality)!.hint)}</p>
            <label className="field">
              <span>{t('Formaat')}</span>
              <select value={format.id} onChange={(e) => chooseFormat(e.target.value)}>
                {FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {t(f.name)}
                  </option>
                ))}
              </select>
            </label>
          </section>
        </aside>
      </div>
    </div>
  );
}
