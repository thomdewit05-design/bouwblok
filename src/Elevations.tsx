// Gevels en doorsnedes: bouwtekeningen die vanzelf uit het 3D-model komen.
// Vier gevels (voor, achter, links, rechts) en een doorsnede waarvan je de
// snijlijn op een klein bovenaanzicht kiest. Op te slaan als plaatje of op schaal af te drukken.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  boundsOf,
  disposeDrawingModel,
  frameFor,
  prepareDrawingModel,
  renderView,
  type Bounds,
  type Cut,
  type DrawStyle,
  type ElevImage,
  type Side,
  type ViewSpec,
} from './engine/elevation';
import { exportName, saveBlob } from './engine/fileio';
import { store, type Level } from './engine/store';
import type { Viewport } from './engine/Viewport';
import { fmtNum } from './engine/units';
import { n_, t, useLang } from './i18n';
import { PrintDialog, type Sheet } from './PlanPrint';

type ViewId = Side | 'section';

const VIEWS: { id: ViewId; name: string }[] = [
  { id: 'front', name: n_('Voorgevel') },
  { id: 'back', name: n_('Achtergevel') },
  { id: 'left', name: n_('Linkergevel') },
  { id: 'right', name: n_('Rechtergevel') },
  { id: 'section', name: n_('Doorsnede') },
];

const FONT = 'Segoe UI, system-ui, sans-serif';
const INK = '#1f2328';
/** Ruimte rond de tekening (px) voor maten en peilen. */
const ROOM = 90;

const specOf = (v: ViewId, cut: Cut): ViewSpec => (v === 'section' ? { kind: 'section', cut } : { kind: 'elevation', side: v });

function viewTitle(v: ViewId) {
  return v === 'section' ? t('Doorsnede A–A') : t(VIEWS.find((x) => x.id === v)!.name);
}

/**
 * Tekent een aanzicht: het plaatje van het model met maaiveld, peilen en maten erbij.
 * Het midden van het model ligt in het midden van het vak W × H (px), met s px per meter.
 */
function ElevDrawing({ img, model, s, W, H, levels, dims, cutGround }: { img: ElevImage; model: Bounds; s: number; W: number; H: number; levels: Level[]; dims: boolean; cutGround: boolean }) {
  const uc = (model.u0 + model.u1) / 2;
  const vc = (model.v0 + model.v1) / 2;
  // Iets naar links, zodat rechts plaats is voor de peilen
  const X = (u: number) => W / 2 - 45 + (u - uc) * s;
  const Y = (v: number) => H / 2 - (v - vc) * s;
  const gy = Y(0);
  const left = X(model.u0);
  const right = X(model.u1);
  const top = model.v1;
  // Peilen: vloerhoogtes binnen het model, plus de bovenkant (nok)
  const peil = levels.filter((l) => l.y >= model.v0 - 0.01 && l.y < top - 0.3);
  const marks = [...peil.map((l) => ({ y: l.y, name: t(l.name) })), { y: top, name: t('bovenkant') }];
  const fmtPeil = (y: number) => (Math.abs(y) < 0.005 ? `± ${fmtNum(0)}` : `${y > 0 ? '+' : '−'} ${fmtNum(Math.abs(y))}`);

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" fontFamily={FONT} style={{ display: 'block' }}>
      <rect width={W} height={H} fill="#fff" />
      <image href={img.url} x={X(img.u0)} y={Y(img.v1)} width={(img.u1 - img.u0) * s} height={(img.v1 - img.v0) * s} preserveAspectRatio="none" />
      {/* maaiveld */}
      {cutGround && <rect x={left - 1.2 * s} y={gy} width={right - left + 2.4 * s} height={Math.max(4, 0.25 * s)} fill="url(#grond)" />}
      <defs>
        <pattern id="grond" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="#fff" />
          <line x1="0" y1="0" x2="0" y2="8" stroke={INK} strokeWidth="0.8" />
        </pattern>
      </defs>
      <line x1={left - 1.2 * s} y1={gy} x2={right + 1.2 * s} y2={gy} stroke={INK} strokeWidth={2.2} />
      {/* peilen rechts */}
      {marks.map((m, i) => {
        const y = Y(m.y);
        const x = right + 0.6 * s + 10;
        return (
          <g key={i} fontSize={11} fill={INK}>
            <line x1={right + 4} y1={y} x2={x + 70} y2={y} stroke={INK} strokeWidth={0.6} strokeDasharray="4 3" />
            <path d={`M${x} ${y} l-5 -8 h10 z`} fill="none" stroke={INK} strokeWidth={0.9} />
            <text x={x + 10} y={y - 4}>
              {fmtPeil(m.y)}
            </text>
            <text x={x + 10} y={y + 11} fontSize={9.5} fill="#5b636e">
              {m.name}
            </text>
          </g>
        );
      })}
      {dims && (
        <g fontSize={11} fill={INK} stroke={INK}>
          {/* totale breedte onder het maaiveld */}
          <Dim x1={left} y1={gy + 34} x2={right} y2={gy + 34} text={`${fmtNum(model.u1 - model.u0)}`} />
          {/* hoogtes links: maaiveld → verdiepingen → bovenkant */}
          {(() => {
            const ys = [...new Set([0, ...peil.map((l) => l.y), top].map((y) => Math.round(y * 1000) / 1000))].sort((a, b) => a - b);
            const out: ReactNode[] = [];
            for (let i = 0; i + 1 < ys.length; i++)
              out.push(<Dim key={i} x1={left - 34} y1={Y(ys[i])} x2={left - 34} y2={Y(ys[i + 1])} text={fmtNum(ys[i + 1] - ys[i])} vertical />);
            if (ys.length > 2) out.push(<Dim key="tot" x1={left - 62} y1={Y(ys[0])} x2={left - 62} y2={Y(ys[ys.length - 1])} text={fmtNum(ys[ys.length - 1] - ys[0])} vertical />);
            return out;
          })()}
        </g>
      )}
    </svg>
  );
}

function Dim({ x1, y1, x2, y2, text, vertical }: { x1: number; y1: number; x2: number; y2: number; text: string; vertical?: boolean }) {
  const t5 = 5;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={0.8} />
      {vertical ? (
        <>
          <line x1={x1 - t5} y1={y1 + t5} x2={x1 + t5} y2={y1 - t5} strokeWidth={1.1} />
          <line x1={x2 - t5} y1={y2 + t5} x2={x2 + t5} y2={y2 - t5} strokeWidth={1.1} />
          <text x={mx - 5} y={my} transform={`rotate(-90 ${mx - 5} ${my})`} textAnchor="middle" stroke="none">
            {text}
          </text>
        </>
      ) : (
        <>
          <line x1={x1 - t5} y1={y1 + t5} x2={x1 + t5} y2={y1 - t5} strokeWidth={1.1} />
          <line x1={x2 - t5} y1={y2 + t5} x2={x2 + t5} y2={y2 - t5} strokeWidth={1.1} />
          <text x={mx} y={my - 5} textAnchor="middle" stroke="none">
            {text}
          </text>
        </>
      )}
    </g>
  );
}

export function ElevationScreen({ vp, onClose }: { vp: Viewport; onClose: () => void }) {
  useLang();
  const [view, setView] = useState<ViewId>('front');
  const [style, setStyle] = useState<DrawStyle>('lines');
  const [dims, setDims] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [flash, setFlash] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });

  // Het model één keer ophalen bij het openen
  const source = useMemo(() => vp.renderModel(), [vp]);
  const drawing = useMemo(() => prepareDrawingModel(source, style), [source, style]);
  useEffect(() => () => disposeDrawingModel(drawing), [drawing]);
  useEffect(() => () => disposeDrawingModel(source), [source]);

  const top = useMemo(() => boundsOf(source, frameFor({ kind: 'top', cutY: 0 })), [source]);
  const levels = store.state.levels;
  const groundY = Math.min(...levels.map((l) => l.y));
  const [cut, setCut] = useState<Cut>(() => ({ axis: 'z', at: top ? -(top.v0 + top.v1) / 2 : 0, flip: false }));

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (printing) return;
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, printing]);

  const show = (msg: string) => {
    setFlash(msg);
    window.setTimeout(() => setFlash((f) => (f === msg ? '' : f)), 3500);
  };

  const spec = specOf(view, cut);
  const model = useMemo(() => boundsOf(source, frameFor(spec)), [source, view, cut.flip, cut.axis]); // eslint-disable-line react-hooks/exhaustive-deps

  // Schaal op het scherm: zo groot mogelijk binnen het vak
  const s = model ? Math.max(4, Math.min((size.w - 2 * ROOM - 130) / (model.u1 - model.u0), (size.h - 2 * ROOM) / (model.v1 - model.v0), 120)) : 40;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const img = useMemo(() => (model ? renderView(drawing, spec, s * dpr, style) : null), [drawing, model, s, dpr, cut.at]); // eslint-disable-line react-hooks/exhaustive-deps

  // Klein bovenaanzicht (op 1,5 m boven de onderste vloer doorgesneden) om de snijlijn te kiezen
  const MAP_W = 262;
  const mapS = top ? Math.min(MAP_W / (top.u1 - top.u0 + 1), 220 / (top.v1 - top.v0 + 1)) : 10;
  const mapImg = useMemo(() => (top ? renderView(drawing, { kind: 'top', cutY: groundY + 1.5 }, mapS * dpr, 'lines', 0.5) : null), [drawing, top, mapS, dpr, groundY]);

  const sheetFor = (v: ViewId, c: Cut): Sheet | null => {
    const sp = specOf(v, c);
    const b = boundsOf(source, frameFor(sp));
    if (!b) return null;
    const cache = new Map<number, ElevImage | null>();
    return {
      key: v,
      subtitle: viewTitle(v),
      w: b.u1 - b.u0,
      h: b.v1 - b.v0,
      room: ROOM,
      draw: (ps, W, H) => {
        // Voor papier twee keer zo scherp renderen
        const k = Math.round(ps * 2 * 100) / 100;
        if (!cache.has(k)) cache.set(k, renderView(drawing, sp, k, style));
        const im = cache.get(k);
        return im ? <ElevDrawing img={im} model={b} s={ps} W={W} H={H} levels={levels} dims={dims} cutGround={v === 'section'} /> : null;
      },
    };
  };

  const exportPng = async () => {
    if (!model) return;
    const ps = 60;
    const W = Math.round((model.u1 - model.u0) * ps + 2 * ROOM + 60);
    const H = Math.round((model.v1 - model.v0) * ps + 2 * ROOM + 50);
    const im = renderView(drawing, spec, ps, style);
    if (!im) return;
    const svg = renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H + 50} viewBox={`0 0 ${W} ${H + 50}`} fontFamily={FONT}>
        <rect width={W} height={H + 50} fill="#fff" />
        <text x={24} y={34} fontSize={22} fontWeight={700} fill={INK}>
          {store.state.fileName ?? t('Mijn ontwerp')} – {viewTitle(view)}
        </text>
        <g transform="translate(0 50)">
          <ElevDrawing img={im} model={model} s={ps} W={W} H={H} levels={levels} dims={dims} cutGround={view === 'section'} />
        </g>
      </svg>,
    );
    const blob = await svgToPng(svg, W, H + 50);
    if (blob && (await saveBlob(blob, exportName(` - ${viewTitle(view)}.png`), t('Afbeelding'), '.png'))) show(t('Opgeslagen als plaatje.'));
  };

  // ---------------------------------------------------------------- snijlijn kiezen
  const mapRef = useRef<SVGSVGElement>(null);
  const [mapDrag, setMapDrag] = useState(false);
  const mapPoint = (e: React.PointerEvent) => {
    if (!top || !mapImg) return;
    const r = mapRef.current!.getBoundingClientRect();
    const u = mapImg.u0 + (e.clientX - r.left) / mapS;
    const v = mapImg.v1 - (e.clientY - r.top) / mapS;
    // top: u = x, v = -z
    const at = cut.axis === 'z' ? -v : u;
    setCut({ ...cut, at: Math.round(at * 20) / 20 });
  };

  const sectionMap = mapImg && top && (
    <svg
      ref={mapRef}
      width={(mapImg.u1 - mapImg.u0) * mapS}
      height={(mapImg.v1 - mapImg.v0) * mapS}
      className="cut-map"
      onPointerDown={(e) => {
        (e.target as Element).setPointerCapture?.(e.pointerId);
        setMapDrag(true);
        mapPoint(e);
      }}
      onPointerMove={(e) => mapDrag && mapPoint(e)}
      onPointerUp={() => setMapDrag(false)}
    >
      <image href={mapImg.url} width={(mapImg.u1 - mapImg.u0) * mapS} height={(mapImg.v1 - mapImg.v0) * mapS} />
      {(() => {
        const W = (mapImg.u1 - mapImg.u0) * mapS;
        const H = (mapImg.v1 - mapImg.v0) * mapS;
        const X = (x: number) => (x - mapImg.u0) * mapS;
        const Y = (z: number) => (mapImg.v1 + z) * mapS;
        const horiz = cut.axis === 'z';
        const p = horiz ? Y(cut.at) : X(cut.at);
        // Pijlen wijzen de kijkrichting aan (van de camera af)
        const d = cut.flip ? 1 : -1;
        const arrow = (ax: number, ay: number) =>
          horiz ? `M${ax} ${ay} l0 ${d * 12} m-4 ${-d * 5} l4 ${d * 5} l4 ${-d * 5}` : `M${ax} ${ay} l${d * 12} 0 m${-d * 5} -4 l${d * 5} 4 l${-d * 5} 4`;
        return (
          <g stroke="#d6336c" strokeWidth={2} fill="none">
            {horiz ? <line x1={0} y1={p} x2={W} y2={p} strokeDasharray="10 4 2 4" /> : <line x1={p} y1={0} x2={p} y2={H} strokeDasharray="10 4 2 4" />}
            <path d={horiz ? arrow(10, p) : arrow(p, 10)} />
            <path d={horiz ? arrow(W - 10, p) : arrow(p, H - 10)} />
            <text x={horiz ? 4 : p + 5} y={horiz ? p - 5 : 14} fill="#d6336c" stroke="none" fontSize={12} fontWeight={700} fontFamily={FONT}>
              A
            </text>
          </g>
        );
      })()}
    </svg>
  );

  return (
    <div className="planner elevations">
      <header className="studio-bar">
        <div className="brand">
          <span className="logo" />
          {t('Gevels en doorsnede')}
        </div>
        <div className="seg levels-seg">
          {VIEWS.map((v) => (
            <button key={v.id} className={view === v.id ? 'sel' : ''} onClick={() => setView(v.id)}>
              {t(v.name)}
            </button>
          ))}
        </div>
        <div className="grow" />
        <button onClick={() => void exportPng()} disabled={!model}>
          {t('Plaatje opslaan')}
        </button>
        <button onClick={() => setPrinting(true)} disabled={!model} title={t('Op schaal afdrukken (1:50, 1:100) op A4 of A3, of als PDF opslaan')}>
          {t('Afdrukken')}
        </button>
        <button onClick={onClose}>{t('Sluiten')}</button>
      </header>
      <div className="planner-main">
        <div className="planner-canvas elev-canvas" ref={hostRef}>
          {model && img ? (
            <ElevDrawing img={img} model={model} s={s} W={size.w} H={size.h} levels={levels} dims={dims} cutGround={view === 'section'} />
          ) : (
            <div className="planner-empty">
              <p>{t('Er is nog niets getekend. Teken eerst iets in 3D of maak een plattegrond.')}</p>
            </div>
          )}
          {flash && <div className="planner-flash">{flash}</div>}
        </div>
        <aside className="sidepanel">
          <section>
            <h2>{t('Weergave')}</h2>
            <div className="seg">
              <button className={style === 'lines' ? 'sel' : ''} onClick={() => setStyle('lines')}>
                {t('Lijntekening')}
              </button>
              <button className={style === 'color' ? 'sel' : ''} onClick={() => setStyle('color')}>
                {t('In kleur')}
              </button>
            </div>
            <label className="check">
              <input type="checkbox" checked={dims} onChange={(e) => setDims(e.target.checked)} />
              {t('Maten tonen')}
            </label>
          </section>
          {view === 'section' ? (
            <section>
              <h2>{t('Snijlijn')}</h2>
              <p className="empty small">{t('Klik of sleep in het bovenaanzicht om te kiezen waar het gebouw doorgesneden wordt. De pijlen wijzen de kijkrichting aan.')}</p>
              <div className="cut-map-wrap">{sectionMap}</div>
              <div className="seg">
                <button className={cut.axis === 'z' ? 'sel' : ''} onClick={() => setCut({ ...cut, axis: 'z', at: top ? -(top.v0 + top.v1) / 2 : 0 })}>
                  {t('Overdwars')} ―
                </button>
                <button className={cut.axis === 'x' ? 'sel' : ''} onClick={() => setCut({ ...cut, axis: 'x', at: top ? (top.u0 + top.u1) / 2 : 0 })}>
                  {t('In de lengte')} |
                </button>
              </div>
              <button className="wide-btn" onClick={() => setCut({ ...cut, flip: !cut.flip })}>
                ⇄ {t('Andere kant op kijken')}
              </button>
            </section>
          ) : (
            <section>
              <p className="empty small">{t('Gevels komen rechtstreeks uit je 3D-model. Verander je het ontwerp, dan zijn de gevels de volgende keer vanzelf bijgewerkt.')}</p>
            </section>
          )}
        </aside>
      </div>
      {printing && (
        <ElevPrint
          current={view}
          sheetFor={(v) => sheetFor(v, cut)}
          onClose={() => setPrinting(false)}
        />
      )}
    </div>
  );
}

function ElevPrint({ current, sheetFor, onClose }: { current: ViewId; sheetFor: (v: ViewId) => Sheet | null; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const sheets = useMemo(() => {
    const ids: ViewId[] = all ? ['front', 'back', 'left', 'right', ...(current === 'section' ? (['section'] as ViewId[]) : [])] : [current];
    return ids.map(sheetFor).filter((x): x is Sheet => !!x);
  }, [all, current]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <PrintDialog
      sheets={sheets}
      docName={t('gevels')}
      emptyText={t('Er is nog niets getekend.')}
      onClose={onClose}
      extra={
        <label className="check">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          {current === 'section' ? t('Alle gevels en de doorsnede (een pagina per tekening)') : t('Alle vier de gevels (een pagina per gevel)')}
        </label>
      }
    />
  );
}

async function svgToPng(svg: string, W: number, H: number): Promise<Blob | null> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error(t('Afbeelding kon niet geladen worden.')));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    c.getContext('2d')!.drawImage(img, 0, 0);
    return await new Promise((r) => c.toBlob(r, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

