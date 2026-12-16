// Tekeningen afdrukken op schaal (1:50, 1:100, …) op A4 of A3, met een titelblok:
// plattegronden, gevels en doorsnedes. Afdrukken gaat via het afdrukvenster van de
// computer; daar kies je ook "Opslaan als PDF".
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { findRooms, modelItems, type FloorPlan, type PlanItem } from './engine/plan';
import { store, type Level } from './engine/store';
import { fmtNum } from './engine/units';
import { getLang, t } from './i18n';
import { PlanDrawing, planBounds, type PlanView } from './PlanDrawing';

type Paper = 'A4' | 'A3';
type Orient = 'auto' | 'landscape' | 'portrait';

const PAPER: Record<Paper, [number, number]> = { A4: [297, 210], A3: [420, 297] }; // liggend, in mm
const SCALES = [20, 50, 100, 200, 500, 1000];
const PX_PER_MM = 96 / 25.4; // CSS-pixels per millimeter
const MARGIN = 10; // mm rand
const STRIP = 24; // mm hoogte van de titelbalk
const DIM_ROOM = 70; // px ruimte rond de tekening voor maatlijnen
const FONT = 'Segoe UI, system-ui, sans-serif';

/** Eén tekening om af te drukken (een plattegrond, gevel of doorsnede). */
export interface Sheet {
  key: string;
  /** Regel onder de titel, bijv. "Plattegrond – Begane grond". */
  subtitle: string;
  /** Extra regel, bijv. de totale oppervlakte. */
  info?: string;
  /** Afmeting van de tekening zelf in meters. */
  w: number;
  h: number;
  /** Ruimte rond de tekening (px) voor maatlijnen en teksten. */
  room: number;
  /** Tekent het midden van de tekening in het midden van een vak van W × H px, met s px per meter. */
  draw: (s: number, W: number, H: number) => ReactNode;
}

interface Page {
  sheet: Sheet;
  /** Afmeting van het papier in mm (b × h). */
  wmm: number;
  hmm: number;
  scale: number;
  fits: boolean;
}

/** Past de tekening op dit papier bij deze schaal? */
function fitsAt(sh: Sheet, wmm: number, hmm: number, scale: number) {
  const s = (1000 / scale) * PX_PER_MM; // px per meter
  const availW = (wmm - 2 * MARGIN) * PX_PER_MM - 2 * sh.room;
  const availH = (hmm - 2 * MARGIN - STRIP) * PX_PER_MM - 2 * sh.room;
  return sh.w * s <= availW && sh.h * s <= availH;
}

function layout(sh: Sheet, paper: Paper, orient: Orient, scale: number | 'auto') {
  const [L, S] = PAPER[paper];
  const options: [number, number][] = orient === 'portrait' ? [[S, L]] : orient === 'landscape' ? [[L, S]] : [[L, S], [S, L]];
  let best: { wmm: number; hmm: number; scale: number; fits: boolean } | null = null;
  for (const [wmm, hmm] of options) {
    if (scale !== 'auto') {
      const fits = fitsAt(sh, wmm, hmm, scale);
      if (!best || (fits && !best.fits)) best = { wmm, hmm, scale, fits };
      continue;
    }
    // Vanzelf hooguit 1:50; 1:20 is voor details en kies je zelf
    const sc = SCALES.find((s) => s >= 50 && fitsAt(sh, wmm, hmm, s)) ?? SCALES[SCALES.length - 1];
    const fits = fitsAt(sh, wmm, hmm, sc);
    if (!best || sc < best.scale) best = { wmm, hmm, scale: sc, fits };
  }
  return best!;
}

function niceBar(s: number) {
  for (const m of [1, 2, 5, 10, 20, 50]) if (m * s >= 90) return { m, px: m * s };
  return { m: 100, px: 100 * s };
}

function PageSvg({ page, title, author }: { page: Page; title: string; author: string }) {
  const { sheet, wmm, hmm, scale } = page;
  const W = wmm * PX_PER_MM;
  const H = hmm * PX_PER_MM;
  const m = MARGIN * PX_PER_MM;
  const strip = STRIP * PX_PER_MM;
  const s = (1000 / scale) * PX_PER_MM;
  const areaW = W - 2 * m;
  const areaH = H - 2 * m - strip;
  const bar = niceBar(s);
  const date = new Date().toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'nl-NL', { day: 'numeric', month: 'long', year: 'numeric' });
  const sy = H - m - strip; // bovenkant titelbalk
  const col = areaW / 3;

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={`${wmm}mm`} height={`${hmm}mm`} viewBox={`0 0 ${W} ${H}`} fontFamily={FONT}>
      <rect width={W} height={H} fill="#fff" />
      <g transform={`translate(${m} ${m})`}>
        {sheet.draw(s, areaW, areaH)}
      </g>
      {/* kader */}
      <rect x={m} y={m} width={areaW} height={H - 2 * m} fill="none" stroke="#1f2328" strokeWidth={1.2} />
      <line x1={m} y1={sy} x2={W - m} y2={sy} stroke="#1f2328" strokeWidth={1.2} />
      <line x1={m + col} y1={sy} x2={m + col} y2={H - m} stroke="#1f2328" strokeWidth={0.8} />
      <line x1={m + 2 * col} y1={sy} x2={m + 2 * col} y2={H - m} stroke="#1f2328" strokeWidth={0.8} />
      {/* links: schaal en schaalbalk */}
      <g transform={`translate(${m + 14} ${sy + 24})`} fontSize={13} fill="#1f2328">
        <text fontWeight={700}>{t('Schaal 1:{n}', { n: scale })}</text>
        <text y={17} fontSize={10.5} fill="#5b636e">
          {t('Op {paper} afdrukken op ware grootte (100%)', { paper: wmm > 300 || hmm > 300 ? 'A3' : 'A4' })}
        </text>
        <g transform="translate(0 38)">
          <rect width={bar.px / 2} height={6} fill="#1f2328" />
          <rect x={bar.px / 2} width={bar.px / 2} height={6} fill="#fff" stroke="#1f2328" strokeWidth={0.8} />
          <text x={bar.px + 6} y={7} fontSize={10.5}>
            {bar.m} m
          </text>
        </g>
      </g>
      {/* midden: titel en verdieping */}
      <g transform={`translate(${m + col + 14} ${sy + 28})`} fill="#1f2328">
        <text fontSize={17} fontWeight={700}>
          {title}
        </text>
        <text y={22} fontSize={13}>
          {sheet.subtitle}
        </text>
        <text y={40} fontSize={11} fill="#5b636e">
          {sheet.info ?? ''}
        </text>
      </g>
      {/* rechts: naam en datum */}
      <g transform={`translate(${m + 2 * col + 14} ${sy + 24})`} fontSize={12} fill="#1f2328">
        <text fill="#5b636e" fontSize={10.5}>
          {t('Getekend door')}
        </text>
        <text y={16} fontWeight={600}>
          {author || '—'}
        </text>
        <text y={36} fill="#5b636e" fontSize={10.5}>
          {t('Datum')}
        </text>
        <text y={52}>{date}</text>
      </g>
    </svg>
  );
}

export function PrintDialog({
  sheets,
  docName,
  emptyText,
  extra,
  onClose,
}: {
  sheets: Sheet[];
  /** Naam van het PDF-bestand achter de ontwerpnaam, bijv. "plattegrond". */
  docName: string;
  emptyText: string;
  /** Extra keuzes (bijv. alle verdiepingen) onder de standaardkeuzes. */
  extra?: ReactNode;
  onClose: () => void;
}) {
  const [paper, setPaper] = useState<Paper>('A4');
  const [orient, setOrient] = useState<Orient>('auto');
  const [scale, setScale] = useState<number | 'auto'>('auto');
  const [author, setAuthor] = useState(() => localStorage.getItem('bouwblok-author') ?? '');
  const title = store.state.fileName ?? t('Mijn ontwerp');

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const pages: Page[] = useMemo(() => {
    if (!sheets.length) return [];
    // Eén afdruk = één papiermaat en liefst één schaal: neem de stand van de eerste
    // pagina en de kleinste schaal die voor alle tekeningen past.
    const first = layout(sheets[0], paper, orient, scale);
    const o: Orient = first.wmm > first.hmm ? 'landscape' : 'portrait';
    const sc = scale === 'auto' ? Math.max(...sheets.map((sh) => layout(sh, paper, o, 'auto').scale)) : scale;
    return sheets.map((sheet) => ({ sheet, ...layout(sheet, paper, o, sc) }));
  }, [sheets, paper, orient, scale]);

  const bad = pages.filter((p) => !p.fits);

  const print = () => {
    localStorage.setItem('bouwblok-author', author);
    const body = pages
      .map((p) => `<div class="page">${renderToStaticMarkup(<PageSvg page={p} title={title} author={author} />)}</div>`)
      .join('');
    const first = pages[0];
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(`${title} - ${docName}`)}</title><style>
      @page { size: ${first.wmm}mm ${first.hmm}mm; margin: 0; }
      html, body { margin: 0; padding: 0; }
      .page { width: ${first.wmm}mm; height: ${first.hmm}mm; overflow: hidden; page-break-after: always; break-after: page; }
      .page:last-child { page-break-after: auto; break-after: auto; }
      svg { display: block; }
    </style></head><body>${body}</body></html>`;
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(frame);
    frame.onload = () => {
      const w = frame.contentWindow!;
      w.focus();
      w.print();
      setTimeout(() => frame.remove(), 1000);
    };
    frame.srcdoc = html;
  };

  // Alle pagina's moeten dezelfde papiermaat hebben (één afdruk), dus bij "auto" kiezen we de stand van de eerste.
  const preview = pages[0];

  return (
    <div className="dialog-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog print-dialog" role="dialog" aria-label={t('Afdrukken op schaal')}>
        <h3>{t('Afdrukken op schaal')}</h3>
        <div className="print-body">
          <div className="print-preview">
            {preview ? (
              <div className="print-sheet" style={{ aspectRatio: `${preview.wmm} / ${preview.hmm}` }}>
                <PageSvg page={preview} title={title} author={author} />
              </div>
            ) : (
              <p className="empty small">{emptyText}</p>
            )}
            {pages.length > 1 && <p className="muted small">{t('{n} pagina\'s', { n: pages.length })}</p>}
          </div>
          <div className="print-opts">
            <label>
              {t('Papier')}
              <div className="seg">
                {(['A4', 'A3'] as Paper[]).map((p) => (
                  <button key={p} className={paper === p ? 'sel' : ''} onClick={() => setPaper(p)}>
                    {p}
                  </button>
                ))}
              </div>
            </label>
            <label>
              {t('Stand')}
              <div className="seg">
                {(
                  [
                    ['auto', t('Vanzelf')],
                    ['landscape', t('Liggend')],
                    ['portrait', t('Staand')],
                  ] as [Orient, string][]
                ).map(([o, name]) => (
                  <button key={o} className={orient === o ? 'sel' : ''} onClick={() => setOrient(o)}>
                    {name}
                  </button>
                ))}
              </div>
            </label>
            <label>
              {t('Schaal')}
              <select value={String(scale)} onChange={(e) => setScale(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}>
                <option value="auto">{t('Zo groot mogelijk ({s})', { s: preview ? `1:${preview.scale}` : '–' })}</option>
                {SCALES.map((s) => (
                  <option key={s} value={s}>
                    1:{s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Getekend door')}
              <input value={author} placeholder={t('Je naam')} onChange={(e) => setAuthor(e.target.value)} />
            </label>
            {extra}
            {bad.length > 0 && (
              <p className="print-warn">{t('Past niet op het papier bij deze schaal. Kies een kleinere schaal (bijv. 1:200) of groter papier.')}</p>
            )}
            <p className="muted small">
              {t('Kies in het afdrukvenster je printer, of "Opslaan als PDF" / "Microsoft Print to PDF". Zet de schaal daar op 100% (niet "passend maken"), anders klopt de schaal niet.')}
            </p>
          </div>
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Annuleren')}</button>
          <button className="primary" disabled={!pages.length} onClick={print}>
            {t('Afdrukken / PDF…')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Afdrukken vanuit de plattegrond-editor: de huidige verdieping of alle verdiepingen. */
export function PlanPrintDialog({ current, showModel = true, onClose }: { current: { levelId: string; plan: FloorPlan }; showModel?: boolean; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const [items, setItems] = useState(showModel);
  const [underlay, setUnderlay] = useState(false);
  const st = store.state;
  const plans = useMemo(() => ({ ...st.plans, [current.levelId]: current.plan }), [st.plans, current]);
  const withWalls = st.levels.filter((l) => plans[l.id]?.walls.length);
  const levels = all ? withWalls : st.levels.filter((l) => l.id === current.levelId);
  const sheets = useMemo(() => levels.map((l) => planSheet(l, plans[l.id], underlay, items ? modelItems(st.objects, l.id) : [])), [levels.map((l) => l.id).join(), plans, underlay, items]); // eslint-disable-line react-hooks/exhaustive-deps
  const hasUnderlay = levels.some((l) => plans[l.id]?.underlay);
  return (
    <PrintDialog
      sheets={sheets}
      docName={t('plattegrond')}
      emptyText={t('Er is nog geen plattegrond om af te drukken.')}
      onClose={onClose}
      extra={
        <>
          {withWalls.length > 1 && (
            <label className="check">
              <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
              {t('Alle verdiepingen (een pagina per verdieping)')}
            </label>
          )}
          <label className="check">
            <input type="checkbox" checked={items} onChange={(e) => setItems(e.target.checked)} />
            {t('Meubels en trappen uit 3D')}
          </label>
          {hasUnderlay && (
            <label className="check">
              <input type="checkbox" checked={underlay} onChange={(e) => setUnderlay(e.target.checked)} />
              {t('Onderlegger meeprinten')}
            </label>
          )}
        </>
      }
    />
  );
}

function planSheet(level: Level, plan: FloorPlan, underlay: boolean, items: PlanItem[] = []): Sheet {
  const b = planBounds(plan);
  const rooms = findRooms(plan);
  const total = rooms.reduce((a, r) => a + r.area, 0);
  return {
    key: level.id,
    subtitle: `${t('Plattegrond')} – ${t(level.name)}`,
    info: rooms.length ? t('Totaal {area} m² binnen de muren', { area: fmtNum(total, 1) }) : '',
    w: b ? b.x1 - b.x0 : 0,
    h: b ? b.z1 - b.z0 : 0,
    room: DIM_ROOM,
    draw: (s, W, H) => {
      const view: PlanView = { s, W, H, cx: b ? (b.x0 + b.x1) / 2 : 0, cz: b ? (b.z0 + b.z1) / 2 : 0 };
      return <PlanDrawing plan={plan} rooms={rooms} view={view} opt={{ dims: true, exporting: true, underlay, items }} />;
    },
  };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
