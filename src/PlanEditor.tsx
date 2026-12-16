// Plattegrond-editor: in 2D muren, kamers, deuren, ramen en ruimtenamen tekenen,
// eventueel over een gescande plattegrond heen, en dan in één keer naar 3D sturen.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { exportName, pickFile, saveBlob } from './engine/fileio';
import {
  along,
  emptyPlan,
  findRooms,
  modelItems,
  openingProblem,
  planFromObjects,
  planToObjects,
  project,
  same,
  wallAxes,
  wallLen,
  type FloorPlan,
  type PlanOpening,
  type PlanWall,
  type Pt,
} from './engine/plan';
import { store, newId } from './engine/store';
import { fmtNum, parseLengths } from './engine/units';
import { OpeningShape, PlanDrawing, planBounds, type PlanView, type Sel } from './PlanDrawing';
import { wheelKind } from './engine/navinput';
import { binarize, detectWalls, estimateSkew, rotateGray, toGray } from './engine/sketch';

/** Grijswaarden terug naar een canvas. */
function grayCanvas(g: Uint8Array, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const im = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = g[i];
    im.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
  return c;
}
import { PlanPrintDialog } from './PlanPrint';
import { n_, t, useLang } from './i18n';

type PTool = 'select' | 'wall' | 'room' | 'door' | 'window' | 'label' | 'scale';

const TOOLS: { id: PTool; name: string; key: string; icon: ReactNode; tip: string }[] = [
  { id: 'select', name: n_('Selecteren'), key: 'V', icon: <path d="M5 3l14 8-6 1.5L10 19z" />, tip: n_('Klik om te kiezen, sleep om te verplaatsen') },
  {
    id: 'wall',
    name: n_('Muur'),
    key: 'W',
    icon: <path d="M4 18V6h16" strokeWidth="3.2" />,
    tip: n_('Klik punt voor punt; typ een lengte + Enter'),
  },
  {
    id: 'room',
    name: n_('Kamer'),
    key: 'K',
    icon: <rect x="4" y="5" width="16" height="14" strokeWidth="2.6" />,
    tip: n_('Klik twee hoeken, of typ breedte;diepte'),
  },
  {
    id: 'door',
    name: n_('Deur'),
    key: 'D',
    icon: (
      <>
        <path d="M3 20h4M17 20h4" strokeWidth="3" />
        <path d="M7 20V8" />
        <path d="M7 8a12 12 0 0 1 10 12" strokeDasharray="2 2" />
      </>
    ),
    tip: n_('Klik op een muur'),
  },
  {
    id: 'window',
    name: n_('Raam'),
    key: 'R',
    icon: (
      <>
        <path d="M2 12h4M18 12h4" strokeWidth="3" />
        <rect x="6" y="10" width="12" height="4" />
        <path d="M6 12h12" />
      </>
    ),
    tip: n_('Klik op een muur'),
  },
  {
    id: 'label',
    name: n_('Ruimtenaam'),
    key: 'N',
    icon: <path d="M5 6h14M12 6v13M9 19h6" />,
    tip: n_('Klik in een ruimte om hem een naam te geven'),
  },
];

const ROOM_NAMES = [
  n_('Woonkamer'),
  n_('Keuken'),
  n_('Slaapkamer'),
  n_('Badkamer'),
  n_('Toilet'),
  n_('Hal'),
  n_('Berging'),
  n_('Werkkamer'),
  n_('Overloop'),
  n_('Garage'),
];

const KEY_TO_PTOOL: Record<string, PTool> = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));

interface Snap {
  p: Pt;
  kind: 'end' | 'wall' | 'free';
  guides: [Pt, Pt][];
}

type Drag =
  | { kind: 'pan'; sx: number; sy: number; cx: number; cz: number }
  | { kind: 'end'; wall: string; end: 'a' | 'b'; others: { id: string; end: 'a' | 'b' }[]; base: FloorPlan }
  | { kind: 'wall'; wall: string; start: Pt; base: FloorPlan; links: { id: string; end: 'a' | 'b' }[] }
  | { kind: 'opening'; id: string; base: FloorPlan }
  | { kind: 'label'; id: string; start: Pt; base: FloorPlan }
  | { kind: 'underlay'; start: Pt; base: FloorPlan };

export function PlanEditor({ onClose, onSent, startPrint = false, startFrom3D = false, startPhoto = false }: { onClose: () => void; onSent: (msg: string) => void; startPrint?: boolean; startFrom3D?: boolean; startPhoto?: boolean }) {
  useLang();
  const [printing, setPrinting] = useState(startPrint);
  const st = useSyncExternalStore(store.subscribe, store.getState);
  const levelId = st.activeLevel;
  const level = st.levels.find((l) => l.id === levelId) ?? st.levels[0];
  const levelIdx = st.levels.findIndex((l) => l.id === level.id);
  const ghost = levelIdx > 0 ? st.plans[st.levels[levelIdx - 1].id] : undefined;
  const plan = st.plans[level.id] ?? emptyPlan();

  const hostRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState({ W: 800, H: 600 });
  const [view, setView] = useState<{ cx: number; cz: number; s: number }>(() => fitView(plan, 800, 600));
  const [tool, setTool] = useState<PTool>('wall');
  const [sel, setSel] = useState<Sel>(null);
  const [hover, setHover] = useState<Sel>(null);
  const [mouse, setMouse] = useState<Pt | null>(null);
  const [snap, setSnap] = useState<Snap | null>(null);
  const [chain, setChain] = useState<Pt[]>([]); // muur: geplaatste punten; kamer: eerste hoek
  const [scalePts, setScalePts] = useState<Pt[]>([]);
  const [measure, setMeasure] = useState('');
  const [wallT, setWallT] = useState(st.build.wallT);
  const [dims, setDims] = useState(true);
  const [showModel, setShowModel] = useState(true);
  const items = useMemo(() => (showModel ? modelItems(st.objects, level.id) : []), [showModel, st.objects, level.id]);
  const [message, setMessage] = useState<string | null>(null);
  const [space, setSpace] = useState(false);
  const drag = useRef<Drag | null>(null);
  // Knijpen op het touchpad (Ctrl + wiel) mag niet de hele pagina inzoomen
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, []);
  const past = useRef<FloorPlan[]>([]);
  const future = useRef<FloorPlan[]>([]);

  const rooms = useMemo(() => findRooms(plan), [plan]);
  const pv: PlanView = { ...view, ...size };

  // ------------------------------------------------------------ plan wijzigen

  const commit = (next: FloorPlan, base: FloorPlan = plan) => {
    past.current.push(base);
    if (past.current.length > 200) past.current.shift();
    future.current = [];
    store.setPlan(level.id, next);
  };
  const live = (next: FloorPlan) => store.setPlan(level.id, next);
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(plan);
    store.setPlan(level.id, prev);
    setSel(null);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(plan);
    store.setPlan(level.id, next);
  };

  // Bij een andere verdieping: eigen geschiedenis en beeld
  useEffect(() => {
    past.current = [];
    future.current = [];
    setSel(null);
    setChain([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level.id]);

  // Afmeting van het tekenvlak
  useEffect(() => {
    const el = hostRef.current!;
    const ro = new ResizeObserver(() => setSize({ W: el.clientWidth, H: el.clientHeight }));
    ro.observe(el);
    setSize({ W: el.clientWidth, H: el.clientHeight });
    setView(fitView(plan, el.clientWidth, el.clientHeight));
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flash = (m: string) => {
    setMessage(m);
    window.clearTimeout((flash as unknown as { t?: number }).t);
    (flash as unknown as { t?: number }).t = window.setTimeout(() => setMessage(null), 5000);
  };

  // ------------------------------------------------------------ coördinaten & snappen

  const toWorld = (e: { clientX: number; clientY: number }): Pt => {
    const r = hostRef.current!.getBoundingClientRect();
    return [view.cx + (e.clientX - r.left - size.W / 2) / view.s, view.cz + (e.clientY - r.top - size.H / 2) / view.s];
  };

  const endpoints = (): Pt[] => plan.walls.flatMap((w) => [w.a, w.b]);

  const doSnap = (p: Pt, from?: Pt, extra: Pt[] = []): Snap => {
    const tolEnd = 12 / view.s;
    const tolWall = 8 / view.s;
    let best: Pt | null = null;
    let bd = tolEnd;
    for (const q of [...endpoints(), ...extra]) {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d < bd) {
        bd = d;
        best = q;
      }
    }
    if (best) return { p: [best[0], best[1]], kind: 'end', guides: [] };

    let q: Pt = p;
    let axis: 'h' | 'v' | 'd' | null = null;
    if (from) {
      const dx = p[0] - from[0];
      const dz = p[1] - from[1];
      const len = Math.hypot(dx, dz);
      let ang = Math.atan2(dz, dx);
      const step = Math.PI / 4;
      const sn = Math.round(ang / step) * step;
      if (Math.abs(sn - ang) < (7 * Math.PI) / 180) {
        ang = sn;
        axis = Math.abs(Math.sin(sn)) < 0.1 ? 'h' : Math.abs(Math.cos(sn)) < 0.1 ? 'v' : 'd';
      }
      const L = Math.round(len / 0.05) * 0.05;
      q = [from[0] + Math.cos(ang) * L, from[1] + Math.sin(ang) * L];
    } else {
      q = [Math.round(p[0] / 0.05) * 0.05, Math.round(p[1] / 0.05) * 0.05];
    }

    // Op een bestaande muur (voor T-aansluitingen)
    for (const w of plan.walls) {
      const pr = project(w, p);
      if (pr.dist < tolWall && pr.s > 0.01 && pr.s < wallLen(w) - 0.01) {
        if (from && axis && axis !== 'd') {
          // Snijpunt van de vastgezette richting met de muur, als dat dichtbij is
          const { ux, uz } = wallAxes(w);
          const dir: Pt = axis === 'h' ? [Math.sign(p[0] - from[0]) || 1, 0] : [0, Math.sign(p[1] - from[1]) || 1];
          const cross = dir[0] * uz - dir[1] * ux;
          if (Math.abs(cross) > 0.2) {
            const t = ((w.a[0] - from[0]) * uz - (w.a[1] - from[1]) * ux) / cross;
            const X: Pt = [from[0] + dir[0] * t, from[1] + dir[1] * t];
            if (Math.hypot(X[0] - p[0], X[1] - p[1]) < tolWall * 2) return { p: X, kind: 'wall', guides: [] };
          }
        }
        return { p: pr.q, kind: 'wall', guides: [] };
      }
    }

    // Uitlijnen op andere eindpunten
    const guides: [Pt, Pt][] = [];
    for (const e of [...endpoints(), ...extra]) {
      if (axis !== 'v' && axis !== 'd' && Math.abs(e[0] - q[0]) < tolWall && Math.abs(e[0] - q[0]) > 1e-6 && axis !== 'h') {
        q = [e[0], q[1]];
        guides.push([e, q]);
        break;
      }
      if (axis === 'h' && Math.abs(e[0] - q[0]) < tolWall) {
        q = [e[0], q[1]];
        guides.push([e, q]);
        break;
      }
    }
    for (const e of [...endpoints(), ...extra]) {
      if ((axis === null || axis === 'v') && Math.abs(e[1] - q[1]) < tolWall) {
        q = [q[0], e[1]];
        guides.push([e, q]);
        break;
      }
    }
    return { p: q, kind: 'free', guides };
  };

  // ------------------------------------------------------------ muren toevoegen

  /** Voegt muren toe; stukken die al door een bestaande muur bedekt zijn, worden overgeslagen. */
  const withWalls = (base: FloorPlan, segs: [Pt, Pt][], t: number): FloorPlan => {
    const walls = [...base.walls];
    for (const [a, b] of segs) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 0.02) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      // Bedekte stukken (s-intervallen) door evenwijdige muren op dezelfde lijn
      const cov: [number, number][] = [];
      for (const w of walls) {
        const A = wallAxes(w);
        if (Math.abs(A.ux * uz - A.uz * ux) > 1e-3) continue;
        const off = Math.abs((w.a[0] - a[0]) * uz - (w.a[1] - a[1]) * ux);
        if (off > 0.01) continue;
        const s0 = (w.a[0] - a[0]) * ux + (w.a[1] - a[1]) * uz;
        const s1 = (w.b[0] - a[0]) * ux + (w.b[1] - a[1]) * uz;
        cov.push([Math.min(s0, s1), Math.max(s0, s1)]);
      }
      cov.sort((p, q) => p[0] - q[0]);
      let cur = 0;
      const free: [number, number][] = [];
      for (const [c0, c1] of cov) {
        if (c1 <= cur) continue;
        if (c0 > cur + 0.01) free.push([cur, Math.min(c0, L)]);
        cur = Math.max(cur, c1);
        if (cur >= L) break;
      }
      if (cur < L - 0.01) free.push([cur, L]);
      for (const [s0, s1] of free)
        if (s1 - s0 > 0.02)
          walls.push({ id: newId(), a: [a[0] + ux * s0, a[1] + uz * s0], b: [a[0] + ux * s1, a[1] + uz * s1], t });
    }
    return { ...base, walls };
  };

  const addSegment = (a: Pt, b: Pt) => commit(withWalls(plan, [[a, b]], wallT));

  const addRoom = (p: Pt, q: Pt) => {
    if (Math.abs(q[0] - p[0]) < 0.3 || Math.abs(q[1] - p[1]) < 0.3) {
      flash(t('Die kamer is te klein.'));
      return;
    }
    const c: Pt[] = [p, [q[0], p[1]], q, [p[0], q[1]]];
    commit(withWalls(plan, [[c[0], c[1]], [c[1], c[2]], [c[2], c[3]], [c[3], c[0]]], wallT));
  };

  // ------------------------------------------------------------ openingen

  const openingAt = (p: Pt, type: 'door' | 'window'): { o: PlanOpening; w: PlanWall } | null => {
    let best: PlanWall | null = null;
    let bd = Infinity;
    for (const w of plan.walls) {
      const d = project(w, p).dist;
      if (d < w.t / 2 + 12 / view.s && d < bd) {
        bd = d;
        best = w;
      }
    }
    if (!best) return null;
    const b = st.build;
    const ow = type === 'door' ? b.doorW : b.windowW;
    const len = wallLen(best);
    const pr = project(best, p);
    let pos = Math.round(pr.s / 0.05) * 0.05;
    if (Math.abs(pr.s - len / 2) < 12 / view.s) pos = len / 2;
    pos = Math.max(ow / 2 + 0.05, Math.min(len - ow / 2 - 0.05, pos));
    const { nx, nz } = wallAxes(best);
    const flip = (p[0] - pr.q[0]) * nx + (p[1] - pr.q[1]) * nz < 0;
    return {
      w: best,
      o: {
        id: newId(),
        wall: best.id,
        type,
        pos,
        w: ow,
        h: type === 'door' ? b.doorH : b.windowH,
        sill: type === 'door' ? 0 : b.windowSill,
        ...(flip ? { flip: true } : {}),
      },
    };
  };

  // ------------------------------------------------------------ kiezen

  const pick = (p: Pt): Sel => {
    const tol = 8 / view.s;
    for (const o of plan.openings) {
      const w = plan.walls.find((x) => x.id === o.wall);
      if (!w) continue;
      const pr = project(w, p);
      if (pr.dist < w.t / 2 + tol && Math.abs(pr.s - o.pos) < o.w / 2) return { kind: 'opening', id: o.id };
    }
    for (const l of plan.labels) if (Math.abs(l.x - p[0]) < 45 / view.s && Math.abs(l.z - p[1]) < 14 / view.s) return { kind: 'label', id: l.id };
    let best: Sel = null;
    let bd = Infinity;
    for (const w of plan.walls) {
      const d = project(w, p).dist;
      if (d < w.t / 2 + tol && d < bd) {
        bd = d;
        best = { kind: 'wall', id: w.id };
      }
    }
    return best;
  };

  /** Andere muureinden op hetzelfde punt (die bewegen mee). */
  const linkedEnds = (p: Pt, except: string) =>
    plan.walls.flatMap((w) =>
      w.id === except ? [] : (['a', 'b'] as const).filter((e) => same(w[e], p)).map((e) => ({ id: w.id, end: e })),
    );

  // ------------------------------------------------------------ muis

  const onPointerDown = (e: React.PointerEvent) => {
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* niet erg */
    }
    const p = toWorld(e);
    if (e.button === 1 || e.button === 2 || space) {
      drag.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, cx: view.cx, cz: view.cz };
      return;
    }
    if (e.button !== 0) return;
    const sp = snap?.p ?? p;

    if (tool === 'wall') {
      if (chain.length === 0) setChain([sp]);
      else {
        const last = chain[chain.length - 1];
        if (same(sp, last)) return;
        addSegment(last, sp);
        if (chain.length > 1 && same(sp, chain[0])) setChain([]);
        else if (snap?.kind === 'end' && chain.length > 0 && endpoints().some((q) => same(q, sp)) && !same(sp, last)) {
          // Op een bestaand muureinde aangesloten: doorgaan mag, maar meestal ben je klaar
          setChain([...chain, sp]);
        } else setChain([...chain, sp]);
      }
    } else if (tool === 'room') {
      if (chain.length === 0) setChain([sp]);
      else {
        addRoom(chain[0], sp);
        setChain([]);
      }
    } else if (tool === 'door' || tool === 'window') {
      const r = openingAt(p, tool);
      if (!r) {
        flash(tool === 'door' ? t('Klik op een muur om er een deur in te zetten.') : t('Klik op een muur om er een raam in te zetten.'));
        return;
      }
      const prob = openingProblem({ ...plan, openings: [...plan.openings, r.o] }, r.o);
      if (prob) {
        flash(prob);
        return;
      }
      commit({ ...plan, openings: [...plan.openings, r.o] });
      setSel({ kind: 'opening', id: r.o.id });
    } else if (tool === 'label') {
      const room = rooms.find((r) => !r.label && insideOutline(p, r.outline));
      const used = new Set([...plan.labels.map((l) => l.name)]);
      const name = ROOM_NAMES.map((n) => t(n)).find((n) => !used.has(n)) ?? t('Ruimte');
      const l = { id: newId(), x: p[0], z: p[1], name };
      commit({ ...plan, labels: [...plan.labels, l] });
      setSel({ kind: 'label', id: l.id });
      if (!room && rooms.every((r) => !insideOutline(p, r.outline)))
        flash(t('Deze ruimte is nog niet helemaal dicht; de oppervlakte verschijnt zodra de muren rondom sluiten.'));
    } else if (tool === 'scale') {
      const pts = [...scalePts, sp];
      if (pts.length === 2) {
        setScalePts(pts);
        flash(t('Typ nu de echte afstand tussen die twee punten (bijv. 7,2) en druk op Enter.'));
        setTimeout(() => measureRef.current?.focus(), 0);
      } else setScalePts(pts.slice(-1));
    } else if (tool === 'select') {
      const hit = pick(p);
      // Eindpunt van de geselecteerde muur slepen
      if (sel?.kind === 'wall') {
        const w = plan.walls.find((x) => x.id === sel.id);
        if (w) {
          for (const end of ['a', 'b'] as const) {
            if (Math.hypot(w[end][0] - p[0], w[end][1] - p[1]) < 9 / view.s) {
              drag.current = { kind: 'end', wall: w.id, end, others: linkedEnds(w[end], w.id), base: plan };
              return;
            }
          }
        }
      }
      setSel(hit);
      if (hit?.kind === 'wall') {
        const w = plan.walls.find((x) => x.id === hit.id)!;
        drag.current = { kind: 'wall', wall: w.id, start: p, base: plan, links: [...linkedEnds(w.a, w.id), ...linkedEnds(w.b, w.id)] };
      } else if (hit?.kind === 'opening') drag.current = { kind: 'opening', id: hit.id, base: plan };
      else if (hit?.kind === 'label') drag.current = { kind: 'label', id: hit.id, start: p, base: plan };
      else if (plan.underlay && underlayFree) drag.current = { kind: 'underlay', start: p, base: plan };
    }
  };

  const [underlayFree, setUnderlayFree] = useState(false);

  const onPointerMove = (e: React.PointerEvent) => {
    const p = toWorld(e);
    setMouse(p);
    const d = drag.current;
    if (d?.kind === 'pan') {
      setView({ ...view, cx: d.cx - (e.clientX - d.sx) / view.s, cz: d.cz - (e.clientY - d.sy) / view.s });
      return;
    }
    if (d?.kind === 'end') {
      const w0 = d.base.walls.find((x) => x.id === d.wall)!;
      const other = d.end === 'a' ? w0.b : w0.a;
      const sn = doSnapExcept(p, other, d.wall);
      setSnap(sn);
      const moved = new Map(d.others.map((o) => [o.id + o.end, true]));
      live({
        ...d.base,
        walls: d.base.walls.map((w) => {
          if (w.id === d.wall) return { ...w, [d.end]: sn.p };
          let n = w;
          if (moved.has(w.id + 'a')) n = { ...n, a: sn.p };
          if (moved.has(w.id + 'b')) n = { ...n, b: sn.p };
          return n;
        }),
      });
      return;
    }
    if (d?.kind === 'wall') {
      // Muur evenwijdig verschuiven; aangesloten muren rekken mee
      const w0 = d.base.walls.find((x) => x.id === d.wall)!;
      const { nx, nz } = wallAxes(w0);
      let off = (p[0] - d.start[0]) * nx + (p[1] - d.start[1]) * nz;
      off = Math.round(off / 0.05) * 0.05;
      const mv = (q: Pt): Pt => [q[0] + nx * off, q[1] + nz * off];
      const links = new Set(d.links.map((l) => l.id + l.end));
      live({
        ...d.base,
        walls: d.base.walls.map((w) => {
          if (w.id === d.wall) return { ...w, a: mv(w.a), b: mv(w.b) };
          let n = w;
          if (links.has(w.id + 'a')) n = { ...n, a: mv(w.a) };
          if (links.has(w.id + 'b')) n = { ...n, b: mv(w.b) };
          return n;
        }),
      });
      return;
    }
    if (d?.kind === 'opening') {
      const o = d.base.openings.find((x) => x.id === d.id)!;
      const w = d.base.walls.find((x) => x.id === o.wall)!;
      const len = wallLen(w);
      let pos = Math.round(project(w, p).s / 0.05) * 0.05;
      if (Math.abs(pos - len / 2) < 10 / view.s) pos = len / 2;
      pos = Math.max(o.w / 2 + 0.05, Math.min(len - o.w / 2 - 0.05, pos));
      live({ ...d.base, openings: d.base.openings.map((x) => (x.id === o.id ? { ...x, pos } : x)) });
      return;
    }
    if (d?.kind === 'label') {
      live({ ...d.base, labels: d.base.labels.map((l) => (l.id === d.id ? { ...l, x: l.x + p[0] - d.start[0], z: l.z + p[1] - d.start[1] } : l)) });
      return;
    }
    if (d?.kind === 'underlay' && d.base.underlay) {
      live({ ...d.base, underlay: { ...d.base.underlay, x: d.base.underlay.x + p[0] - d.start[0], z: d.base.underlay.z + p[1] - d.start[1] } });
      return;
    }

    if (tool === 'wall') setSnap(doSnap(p, chain[chain.length - 1], chain.slice(0, 1)));
    else if (tool === 'room') setSnap(doSnap(p, undefined));
    else if (tool === 'scale') setSnap({ p, kind: 'free', guides: [] });
    else setSnap(null);
    if (tool === 'select') setHover(pick(p));
    else setHover(null);
  };

  const doSnapExcept = (p: Pt, from: Pt, wallId: string): Snap => {
    // Bij het slepen van een eindpunt niet op het eigen eindpunt snappen
    const saved = plan.walls;
    const tmp = { ...plan, walls: saved.filter((w) => w.id !== wallId) };
    const tolEnd = 12 / view.s;
    for (const w of tmp.walls)
      for (const q of [w.a, w.b])
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) < tolEnd && !same(q, p, 1e-9)) return { p: q, kind: 'end', guides: [] };
    return doSnap(p, from);
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.kind === 'pan') return;
    if (d.base !== plan) {
      // Opening die na het verschuiven niet meer past: terugdraaien
      if (d.kind === 'end' || d.kind === 'wall') {
        const bad = plan.openings.find((o) => openingProblem(plan, o));
        if (bad) {
          flash(t('Zo past een deur of raam niet meer in de muur; de wijziging is teruggedraaid.'));
          live(d.base);
          return;
        }
        // Muur met lengte 0 weghalen
        const zero = plan.walls.filter((w) => wallLen(w) < 0.02).map((w) => w.id);
        if (zero.length) {
          commit({ ...plan, walls: plan.walls.filter((w) => !zero.includes(w.id)), openings: plan.openings.filter((o) => !zero.includes(o.wall)) }, d.base);
          return;
        }
      }
      commit(plan, d.base);
    }
  };

  const onWheel = (e: React.WheelEvent) => {
    // Touchpad: twee vingers vegen = schuiven, knijpen (komt binnen met Ctrl) = zoomen
    if (wheelKind(e) === 'pan') {
      setView({ ...view, cx: view.cx + e.deltaX / view.s, cz: view.cz + e.deltaY / view.s });
      return;
    }
    const p = toWorld(e);
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    const s = Math.min(800, Math.max(3, view.s * f));
    // Punt onder de muis blijft staan
    setView({ s, cx: p[0] - (p[0] - view.cx) * (view.s / s), cz: p[1] - (p[1] - view.cz) * (view.s / s) });
  };

  // ------------------------------------------------------------ toetsen & maatvak

  const cancel = () => {
    if (chain.length || scalePts.length) {
      setChain([]);
      setScalePts([]);
      return true;
    }
    return false;
  };

  const removeSel = () => {
    if (!sel) return;
    if (sel.kind === 'wall')
      commit({ ...plan, walls: plan.walls.filter((w) => w.id !== sel.id), openings: plan.openings.filter((o) => o.wall !== sel.id) });
    if (sel.kind === 'opening') commit({ ...plan, openings: plan.openings.filter((o) => o.id !== sel.id) });
    if (sel.kind === 'label') commit({ ...plan, labels: plan.labels.filter((l) => l.id !== sel.id) });
    setSel(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
      const k = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && k === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (ctrl && k === 'y' && !typing) {
        e.preventDefault();
        redo();
        return;
      }
      if (typing) return;
      if (k === 'escape') {
        if (!cancel()) {
          if (sel) setSel(null);
          else onClose();
        }
      } else if (k === 'enter') {
        setChain([]);
      } else if (k === 'delete' || k === 'backspace') {
        if (tool === 'wall' && chain.length > 1) {
          // laatste stuk muur terugnemen
          undo();
          setChain(chain.slice(0, -1));
        } else removeSel();
      } else if (k === ' ') {
        e.preventDefault();
        setSpace(true);
      } else if (!ctrl && !e.altKey && KEY_TO_PTOOL[k]) {
        chooseTool(KEY_TO_PTOOL[k]);
      } else if (k === 's' && !ctrl && plan.underlay) {
        chooseTool('scale');
      } else if (/^[0-9.,;]$/.test(e.key) && (tool === 'wall' || tool === 'room' || tool === 'scale')) {
        measureRef.current?.focus();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpace(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
    };
  });

  const chooseTool = (t: PTool) => {
    setTool(t);
    setChain([]);
    setScalePts([]);
    setSnap(null);
    if (t !== 'select') setSel(null);
  };

  const submitMeasure = () => {
    const vals = parseLengths(measure);
    setMeasure('');
    measureRef.current?.blur();
    if (!vals?.length) return;
    if (tool === 'wall' && chain.length) {
      const last = chain[chain.length - 1];
      const target = snap?.p ?? mouse;
      if (!target) return;
      const dx = target[0] - last[0];
      const dz = target[1] - last[1];
      const L = Math.hypot(dx, dz);
      if (L < 1e-6) {
        flash(t('Beweeg de muis eerst in de richting van de muur.'));
        return;
      }
      const q: Pt = [last[0] + (dx / L) * vals[0], last[1] + (dz / L) * vals[0]];
      addSegment(last, q);
      setChain([...chain, q]);
    } else if (tool === 'room' && chain.length) {
      const target = snap?.p ?? mouse ?? [chain[0][0] + 1, chain[0][1] + 1];
      const sx = target[0] >= chain[0][0] ? 1 : -1;
      const sz = target[1] >= chain[0][1] ? 1 : -1;
      const w = vals[0];
      const d = vals[1] ?? vals[0];
      addRoom(chain[0], [chain[0][0] + sx * w, chain[0][1] + sz * d]);
      setChain([]);
    } else if (tool === 'scale' && scalePts.length === 2 && plan.underlay) {
      const [a, b] = scalePts;
      const cur = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (cur < 1e-6) return;
      const f = vals[0] / cur;
      const u = plan.underlay;
      commit({ ...plan, underlay: { ...u, mpp: u.mpp * f, x: a[0] + (u.x - a[0]) * f, z: a[1] + (u.z - a[1]) * f, scaled: true } });
      setScalePts([]);
      setTool('wall');
      setView((v) => ({ ...v, s: v.s / f, cx: a[0] + (v.cx - a[0]) * f, cz: a[1] + (v.cz - a[1]) * f }));
      flash(t('Schaal ingesteld. Klik op "Muren herkennen" (rechts) of teken de muren zelf over de tekening heen.'));
    } else if (tool === 'room' || tool === 'wall') {
      flash(t('Klik eerst een beginpunt; typ daarna de maat.'));
    }
  };

  // ------------------------------------------------------------ knoppen bovenin

  const loadUnderlay = async () => {
    const file = await pickFile('image/png,image/jpeg,image/webp,image/gif,image/bmp');
    if (!file) return;
    try {
      const img = await loadImage(file);
      const max = 2400;
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      const g = c.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const data = c.toDataURL('image/jpeg', 0.85);
      // Eerste gok: het plaatje is 20 meter breed; daarna stel je de echte schaal in
      const mpp = 20 / c.width;
      const u = { data, pw: c.width, ph: c.height, mpp, x: view.cx - (c.width * mpp) / 2, z: view.cz - (c.height * mpp) / 2, opacity: 0.55 };
      commit({ ...plan, underlay: u });
      setView((v) => ({ ...v, s: Math.min(size.W / (c.width * mpp), size.H / (c.height * mpp)) * 0.9 }));
      setTool('scale');
      setScalePts([]);
      flash(t('Klik nu twee punten op de tekening waarvan je de echte afstand weet (bijv. de buitenkant van een gevel) en typ die afstand. Daarna kun je rechts op "Muren herkennen" klikken.'));
    } catch {
      flash(t('Dit plaatje kon niet geopend worden. Een PDF? Maak er eerst een schermafbeelding van (Windows-toets + Shift + S).'));
    }
  };

  // Muren herkennen in de onderlegger (foto of scan van een getekende plattegrond)
  const [busy, setBusy] = useState(false);
  const recognize = async () => {
    const u = plan.underlay;
    if (!u) return;
    if (!u.scaled && !confirm(t('De schaal is nog niet ingesteld, dus de maten kloppen waarschijnlijk niet. Toch muren herkennen? (Kies Annuleren en dan "Schaal instellen" om eerst de schaal goed te zetten.)'))) return;
    if (plan.walls.length && !confirm(t('De muren die je al getekend hebt op deze verdieping worden vervangen door de herkende muren. Doorgaan?'))) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30)); // eerst "bezig" laten zien
    try {
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = u.data;
      });
      // Hele tekening in grijs
      const full = document.createElement('canvas');
      full.width = u.pw;
      full.height = u.ph;
      const fg = full.getContext('2d', { willReadFrequently: true })!;
      fg.drawImage(img, 0, 0, u.pw, u.ph);
      let gray = toGray(fg.getImageData(0, 0, u.pw, u.ph).data, u.pw, u.ph);
      // Scheef gefotografeerd? Dan eerst rechtzetten (ook de onderlegger zelf)
      const small = (g: Uint8Array) => {
        const k = Math.min(1, 1400 / Math.max(u.pw, u.ph));
        const w = Math.round(u.pw * k), h = Math.round(u.ph * k);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const cg = c.getContext('2d', { willReadFrequently: true })!;
        cg.drawImage(grayCanvas(g, u.pw, u.ph), 0, 0, w, h);
        return { gray: toGray(cg.getImageData(0, 0, w, h).data, w, h), w, h, k };
      };
      let work = small(gray);
      const skew = estimateSkew(binarize(work.gray, work.w, work.h));
      let under = u;
      if (Math.abs(skew) >= 0.3) {
        gray = rotateGray(gray, u.pw, u.ph, -skew);
        under = { ...u, data: grayCanvas(gray, u.pw, u.ph).toDataURL('image/jpeg', 0.85) };
        work = small(gray);
      }
      const res = detectWalls(binarize(work.gray, work.w, work.h), u.mpp / work.k, wallT);
      if (!res.walls.length) {
        flash(t('Ik vond geen muren in de tekening. Werkt het beter met een scherpere foto, recht van boven, met donkere lijnen? Je kunt de muren ook zelf overtrekken.'));
        return;
      }
      const ids = res.walls.map(() => newId());
      const walls: PlanWall[] = res.walls.map((w, i) => ({ id: ids[i], a: [u.x + w.a[0], u.z + w.a[1]], b: [u.x + w.b[0], u.z + w.b[1]], t: w.t }));
      const openings: PlanOpening[] = res.doors.map((d) => ({ id: newId(), wall: ids[d.wall], type: 'door', pos: d.pos, w: d.w, h: 2.1, sill: 0 }));
      const next = { ...plan, walls, openings, underlay: under };
      commit(next);
      setView(fitView(next, size.W, size.H));
      setTool('select');
      flash(
        t('{nw} muren en {nd} deuren herkend{skew}. Controleer ze: klik op een muur om hem aan te passen of te verwijderen. Ramen zet je er met Raam (R) in. Klaar? Klik op Naar 3D.', {
          nw: walls.length,
          nd: openings.length,
          skew: Math.abs(skew) >= 0.3 ? t(' (de foto is {deg}° rechtgezet)', { deg: fmtNum(Math.abs(skew), 1) }) : '',
        }),
      );
    } catch {
      flash(t('Het herkennen is niet gelukt. Probeer een andere foto.'));
    } finally {
      setBusy(false);
    }
  };

  const fromModel = () => {
    const p = planFromObjects(st.objects, level.id);
    if (!p.walls.length) {
      flash(t('Op {level} staan nog geen muren in het 3D-ontwerp.', { level: t(level.name) }));
      return;
    }
    if (plan.walls.length && !confirm(t('De plattegrond van deze verdieping wordt vervangen door de muren uit het 3D-ontwerp. Doorgaan?'))) return;
    commit({ ...p, labels: plan.labels, ...(plan.underlay ? { underlay: plan.underlay } : {}) });
    setView(fitView(p, size.W, size.H));
    flash(t('{n} muren overgenomen uit het 3D-ontwerp.', { n: p.walls.length }));
  };

  // Geopend via "Plattegrond uit 3D-model": meteen de muren overnemen
  const started = useRef(false);
  useEffect(() => {
    if ((!startFrom3D && !startPhoto) || started.current) return;
    started.current = true;
    const id = window.setTimeout(startPhoto ? () => void loadUnderlay() : fromModel, 60);
    return () => window.clearTimeout(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const sendTo3D = () => {
    if (!plan.walls.length) {
      flash(t('Teken eerst een paar muren.'));
      return;
    }
    const old = st.objects.filter((o) => o.fromPlan === level.id);
    if (old.length && !confirm(t('De {n} muren en vloeren die eerder vanuit deze plattegrond zijn gemaakt, worden vervangen. Doorgaan?', { n: old.length }))) return;
    const taken = new Set(st.objects.filter((o) => o.fromPlan !== level.id).map((o) => o.name));
    const names: string[] = [];
    const wallName = (i: number) => {
      if (names[i]) return names[i];
      let n = 1;
      while (taken.has(t('Muur {n}', { n }))) n++;
      taken.add(t('Muur {n}', { n }));
      return (names[i] = t('Muur {n}', { n }));
    };
    const objs = planToObjects(plan, level, { wall: wallName });
    store.replaceFromPlan(level.id, objs);
    const nw = objs.filter((o) => o.kind === 'wall').length;
    const nf = objs.length - nw;
    const no = plan.openings.length;
    const vars = { nw, no, nf, level: t(level.name) };
    onSent(
      nf === 1
        ? t('Plattegrond omgezet naar 3D: {nw} muren, {no} deuren/ramen en {nf} vloer op {level}. Met Dak (A) zet je er een dak op.', vars)
        : t('Plattegrond omgezet naar 3D: {nw} muren, {no} deuren/ramen en {nf} vloeren op {level}. Met Dak (A) zet je er een dak op.', vars),
    );
  };

  const exportPng = async () => {
    const b = planBounds(plan);
    if (!b || !plan.walls.length) {
      flash(t('Er is nog niets om te exporteren.'));
      return;
    }
    const margin = 1.6;
    const wM = b.x1 - b.x0 + margin * 2;
    const hM = b.z1 - b.z0 + margin * 2;
    const s = Math.min(60, 3600 / Math.max(wM, hM));
    const W = Math.round(wM * s);
    const top = 56;
    const H = Math.round(hM * s) + top + 40;
    const v: PlanView = { s, W, H: H - top - 40, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2 };
    const total = rooms.reduce((a, r) => a + r.area, 0);
    const bar = niceBar(s);
    const svg = renderToStaticMarkup(
      <svg xmlns="http://www.w3.org/2000/svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <rect width={W} height={H} fill="#fff" />
        <text x={24} y={34} fontSize={22} fontWeight={700} fill="#1f2328" fontFamily="Segoe UI, system-ui, sans-serif">
          {(st.fileName ?? t('Plattegrond')).replace(/\.bblok$/i, '')} – {t(level.name)}
        </text>
        <text x={W - 24} y={34} fontSize={14} textAnchor="end" fill="#5b636e" fontFamily="Segoe UI, system-ui, sans-serif">
          {rooms.length ? t('Totaal {area} m² binnen de muren', { area: fmtNum(total, 1) }) : ''}
        </text>
        <g transform={`translate(0 ${top})`}>
          <PlanDrawing plan={plan} rooms={rooms} view={v} opt={{ dims, exporting: true, items }} />
        </g>
        <g transform={`translate(24 ${H - 22})`} fontFamily="Segoe UI, system-ui, sans-serif" fontSize={12} fill="#1f2328">
          <rect width={bar.px / 2} height={6} fill="#1f2328" />
          <rect x={bar.px / 2} width={bar.px / 2} height={6} fill="#fff" stroke="#1f2328" />
          <text x={0} y={-5}>
            0
          </text>
          <text x={bar.px} y={-5} textAnchor="middle">
            {bar.m} m
          </text>
        </g>
      </svg>,
    );
    const img = await loadImage(new Blob([svg], { type: 'image/svg+xml' }));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    c.getContext('2d')!.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    if (blob && (await saveBlob(blob, exportName(t(' - plattegrond {level}.png', { level: t(level.name) })), t('Afbeelding'), '.png'))) flash(t('Plattegrond opgeslagen als plaatje.'));
  };

  // ------------------------------------------------------------ wat er getekend wordt

  const px = 1 / view.s;
  const extra: ReactNode[] = [];
  const sp = snap?.p;
  if (snap?.guides.length)
    snap.guides.forEach(([a, b], i) =>
      extra.push(<line key={'gd' + i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#e0457b" strokeWidth={px} strokeDasharray={`${4 * px} ${4 * px}`} />),
    );
  if (tool === 'wall' && chain.length && sp) {
    const last = chain[chain.length - 1];
    const L = Math.hypot(sp[0] - last[0], sp[1] - last[1]);
    const fake: PlanWall = { id: 'pv', a: last, b: sp, t: wallT };
    if (L > 0.01) {
      extra.push(<polygon key="pv" points={bandPts(fake)} fill="#2563eb" fillOpacity={0.35} stroke="#2563eb" strokeWidth={px} />);
      const mid = along(fake, L / 2);
      extra.push(<Tag key="pvl" at={[mid[0], mid[1] - 14 * px]} px={px} text={`${fmtNum(L)} m`} />);
    }
    if (chain.length > 1)
      extra.push(<circle key="start" cx={chain[0][0]} cy={chain[0][1]} r={5 * px} fill="none" stroke="#2563eb" strokeWidth={1.5 * px} />);
  }
  if (tool === 'room' && chain.length && sp) {
    const [a, b] = [chain[0], sp];
    const x0 = Math.min(a[0], b[0]), z0 = Math.min(a[1], b[1]);
    const w = Math.abs(b[0] - a[0]), d = Math.abs(b[1] - a[1]);
    extra.push(<rect key="rm" x={x0} y={z0} width={w} height={d} fill="#2563eb" fillOpacity={0.08} stroke="#2563eb" strokeWidth={wallT} strokeOpacity={0.4} />);
    extra.push(
      <Tag
        key="rml"
        at={[x0 + w / 2, z0 + d / 2]}
        px={px}
        text={t('{w} × {d} m · binnen {iw} × {id}', {
          w: fmtNum(w),
          d: fmtNum(d),
          iw: fmtNum(Math.max(0, w - wallT)),
          id: fmtNum(Math.max(0, d - wallT)),
        })}
      />,
    );
  }
  if ((tool === 'door' || tool === 'window') && mouse) {
    const r = openingAt(mouse, tool);
    if (r) {
      const prob = openingProblem({ ...plan, openings: [...plan.openings, r.o] }, r.o);
      extra.push(<OpeningShape key="op" o={r.o} w={r.w} px={px} color="#2563eb" problem={!!prob} />);
      const len = wallLen(r.w);
      const left = r.o.pos - r.o.w / 2;
      const right = len - (r.o.pos + r.o.w / 2);
      const { nx, nz } = wallAxes(r.w);
      const off = r.w.t / 2 + 22 * px;
      const pL = along(r.w, left / 2);
      const pR = along(r.w, len - right / 2);
      extra.push(<Tag key="ol" at={[pL[0] + nx * off, pL[1] + nz * off]} px={px} text={fmtNum(left)} />);
      extra.push(<Tag key="or" at={[pR[0] + nx * off, pR[1] + nz * off]} px={px} text={fmtNum(right)} />);
    }
  }
  if (tool === 'scale') {
    const pts = scalePts.length === 1 && sp ? [scalePts[0], sp] : scalePts;
    pts.forEach((p, i) => extra.push(<circle key={'sc' + i} cx={p[0]} cy={p[1]} r={5 * px} fill="#e0457b" />));
    if (pts.length === 2)
      extra.push(<line key="scl" x1={pts[0][0]} y1={pts[0][1]} x2={pts[1][0]} y2={pts[1][1]} stroke="#e0457b" strokeWidth={2 * px} />);
  }
  if (sel?.kind === 'wall') {
    const w = plan.walls.find((x) => x.id === sel.id);
    if (w)
      for (const p of [w.a, w.b])
        extra.push(<rect key={'h' + p.join()} x={p[0] - 5 * px} y={p[1] - 5 * px} width={10 * px} height={10 * px} fill="#fff" stroke="#2563eb" strokeWidth={1.5 * px} />);
  }
  if (sp && (tool === 'wall' || tool === 'room') && snap?.kind !== 'free')
    extra.push(
      <circle key="snap" cx={sp[0]} cy={sp[1]} r={5 * px} fill={snap?.kind === 'end' ? '#2f9e57' : '#00a3bf'} stroke="#fff" strokeWidth={1.5 * px} />,
    );
  else if (sp && (tool === 'wall' || tool === 'room'))
    extra.push(<circle key="cur" cx={sp[0]} cy={sp[1]} r={3 * px} fill="#2563eb" />);

  const hint = hintFor(tool, chain.length, scalePts.length, !!plan.underlay);
  const selWall = sel?.kind === 'wall' ? plan.walls.find((w) => w.id === sel.id) : undefined;
  const selOpening = sel?.kind === 'opening' ? plan.openings.find((o) => o.id === sel.id) : undefined;
  const selLabel = sel?.kind === 'label' ? plan.labels.find((l) => l.id === sel.id) : undefined;
  const totalArea = rooms.reduce((a, r) => a + r.area, 0);
  const cursor = drag.current?.kind === 'pan' || space ? 'grabbing' : tool === 'select' ? (hover ? 'pointer' : 'default') : 'crosshair';

  const patchWall = (id: string, patch: Partial<PlanWall>) => commit({ ...plan, walls: plan.walls.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
  const patchOpening = (id: string, patch: Partial<PlanOpening>) => {
    const next = { ...plan, openings: plan.openings.map((o) => (o.id === id ? { ...o, ...patch } : o)) };
    const o = next.openings.find((x) => x.id === id)!;
    const prob = openingProblem(next, o);
    if (prob) flash(prob);
    else commit(next);
  };

  return (
    <div className="planner">
      <header className="studio-bar">
        <div className="brand">
          <span className="logo" />
          {t('Plattegrond')}
        </div>
        <div className="seg levels-seg">
          {st.levels.map((l) => (
            <button key={l.id} className={l.id === level.id ? 'sel' : ''} onClick={() => store.setActiveLevel(l.id)}>
              {t(l.name)}
            </button>
          ))}
        </div>
        <div className="grow" />
        <button onClick={loadUnderlay} title={t('Een foto of scan van een plattegrond (ook met pen op papier getekend) om over te trekken of de muren te laten herkennen')}>
          {t('Onderlegger…')}
        </button>
        <button onClick={fromModel} title={t('De muren die al in het 3D-ontwerp staan als plattegrond overnemen')}>
          {t('Uit 3D halen')}
        </button>
        <button onClick={exportPng} title={t('De plattegrond met maten als plaatje (.png)')}>
          {t('Plaatje opslaan')}
        </button>
        <button onClick={() => setPrinting(true)} title={t('Op schaal afdrukken (1:50, 1:100) op A4 of A3, of als PDF opslaan')}>
          {t('Afdrukken')}
        </button>
        <button className="primary" onClick={sendTo3D} title={t('Maak 3D-muren, -deuren, -ramen en -vloeren van deze plattegrond')}>
          {t('Naar 3D')} ▸
        </button>
        <button onClick={onClose} title="Esc">
          {t('Sluiten')}
        </button>
      </header>

      <div className="planner-main">
        <nav className="toolbar">
          {TOOLS.map((tl) => (
            <button
              key={tl.id}
              className={tool === tl.id ? 'tool active' : 'tool'}
              onClick={() => chooseTool(tl.id)}
              title={`${t(tl.name)} (${tl.key}) – ${t(tl.tip)}`}
            >
              <svg viewBox="0 0 24 24">{tl.icon}</svg>
              <span>{t(tl.name)}</span>
              <kbd>{tl.key}</kbd>
            </button>
          ))}
        </nav>

        <div
          className="planner-canvas"
          ref={hostRef}
          style={{ cursor }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => {
            setMouse(null);
            setSnap(null);
          }}
          onWheel={onWheel}
          onContextMenu={(e) => {
            e.preventDefault();
            if (tool === 'wall' && chain.length) setChain([]);
          }}
          onDoubleClick={() => tool === 'wall' && setChain([])}
        >
          <PlanDrawing
            plan={plan}
            rooms={rooms}
            view={pv}
            opt={{ grid: true, dims, underlay: true, selected: sel, hover, ghost, items, extra: <>{extra}</> }}
          />
          {message && <div className="planner-flash">{message}</div>}
          {plan.walls.length === 0 && !plan.underlay && chain.length === 0 && (
            <div className="planner-empty">
              <strong>{t('Teken je plattegrond')}</strong>
              <p>
                {t('Kies')} <b>{t('Kamer')}</b> {t('(K) en klik twee hoeken, of typ bijvoorbeeld')} <code>4;3</code>.{' '}
                {t('Kamers naast elkaar delen vanzelf hun muur.')}
              </p>
              <p>
                {t('Of kies')} <b>{t('Muur')}</b> {t('(W) en klik punt voor punt. Heb je een tekening van een bestaand gebouw? Laad die als')}{' '}
                <b>{t('Onderlegger')}</b> {t('en trek hem over.')}
              </p>
              <p>
                {t('Klaar? Klik op')} <b>{t('Naar 3D')}</b>.
              </p>
            </div>
          )}
          <div className="planner-zoom" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <button title={t('Alles in beeld')} onClick={() => setView(fitView(plan, size.W, size.H))}>
              ⤢
            </button>
            <button title={t('Inzoomen')} onClick={() => setView({ ...view, s: Math.min(800, view.s * 1.3) })}>
              +
            </button>
            <button title={t('Uitzoomen')} onClick={() => setView({ ...view, s: Math.max(3, view.s / 1.3) })}>
              −
            </button>
          </div>
        </div>

        <aside className="sidepanel">
          {(tool === 'wall' || tool === 'room') && (
            <section>
              <h2>{tool === 'wall' ? t('Muur') : t('Kamer')}</h2>
              <NumBox label={t('Muurdikte')} value={wallT} onCommit={(v) => v >= 0.02 && v <= 1 && setWallT(v)} />
              <p className="empty small">
                {t('Binnenmuren zijn vaak 0,10 m, buitenmuren 0,30 m. De hoogte komt van de verdieping ({h} m).', { h: fmtNum(level.h) })}
              </p>
            </section>
          )}
          {(tool === 'door' || tool === 'window') && (
            <section>
              <h2>{tool === 'door' ? t('Deur') : t('Raam')}</h2>
              <div className="props-grid two">
                <NumBox
                  label={t('Breedte')}
                  value={tool === 'door' ? st.build.doorW : st.build.windowW}
                  onCommit={(v) => v > 0.2 && store.setBuild(tool === 'door' ? { doorW: v } : { windowW: v })}
                />
                <NumBox
                  label={t('Hoogte')}
                  value={tool === 'door' ? st.build.doorH : st.build.windowH}
                  onCommit={(v) => v > 0.2 && store.setBuild(tool === 'door' ? { doorH: v } : { windowH: v })}
                />
                {tool === 'window' && <NumBox label={t('Borstwering')} value={st.build.windowSill} onCommit={(v) => v >= 0 && store.setBuild({ windowSill: v })} />}
              </div>
              <p className="empty small">
                {tool === 'door'
                  ? t('De deur draait open naar de kant waar je muis staat.')
                  : t('De borstwering is de hoogte van de vloer tot de onderkant van het raam.')}
              </p>
            </section>
          )}

          {plan.underlay && (
            <section>
              <h2>{t('Onderlegger')}</h2>
              <label className="slider">
                <span>{t('Zichtbaar')}</span>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={plan.underlay.opacity}
                  onChange={(e) => live({ ...plan, underlay: { ...plan.underlay!, opacity: +e.target.value } })}
                />
                <em>{Math.round(plan.underlay.opacity * 100)}%</em>
              </label>
              <button className="primary wide" disabled={busy} onClick={() => void recognize()} title={t('Zoekt de getekende muren en deuren in de foto en zet ze in de plattegrond')}>
                {busy ? t('Bezig met herkennen…') : t('Muren herkennen')}
              </button>
              {!plan.underlay.scaled && <p className="empty warn small">{t('Stel eerst de schaal in, dan kloppen de maten.')}</p>}
              <div className="props-actions">
                <button onClick={() => chooseTool('scale')} title="S">
                  {t('Schaal instellen')}
                </button>
                <button className={underlayFree ? 'sel' : ''} onClick={() => setUnderlayFree(!underlayFree)} title={t('Met Selecteren de tekening verschuiven')}>
                  {underlayFree ? t('Vastzetten') : t('Verschuiven')}
                </button>
              </div>
              <button
                className="link danger"
                onClick={() => {
                  const { underlay: _drop, ...rest } = plan;
                  void _drop;
                  commit(rest);
                }}
              >
                {t('Onderlegger weghalen')}
              </button>
            </section>
          )}

          <section>
            <h2>{t('Eigenschappen')}</h2>
            {selWall ? (
              <>
                <div className="props-grid two">
                  <NumBox
                    label={t('Lengte')}
                    value={wallLen(selWall)}
                    onCommit={(v) => {
                      if (v < 0.1) return;
                      const { ux, uz } = wallAxes(selWall);
                      const b: Pt = [selWall.a[0] + ux * v, selWall.a[1] + uz * v];
                      const links = new Set(linkedEnds(selWall.b, selWall.id).map((l) => l.id + l.end));
                      const next = {
                        ...plan,
                        walls: plan.walls.map((w) => {
                          if (w.id === selWall.id) return { ...w, b };
                          let n = w;
                          if (links.has(w.id + 'a')) n = { ...n, a: b };
                          if (links.has(w.id + 'b')) n = { ...n, b };
                          return n;
                        }),
                      };
                      if (next.openings.some((o) => openingProblem(next, o))) flash(t('Dan passen de deuren of ramen niet meer in de muur.'));
                      else commit(next);
                    }}
                  />
                  <NumBox label={t('Dikte')} value={selWall.t} onCommit={(v) => v >= 0.02 && v <= 1 && patchWall(selWall.id, { t: v })} />
                </div>
                <p className="empty small">
                  {t('Sleep de muur om hem te verschuiven (aangesloten muren rekken mee), of sleep een blokje aan het eind.')}
                </p>
                <button className="link danger" onClick={removeSel}>
                  {t('Muur weghalen')}
                </button>
              </>
            ) : selOpening ? (
              <>
                <Seg
                  value={selOpening.type}
                  options={[
                    { id: 'door', name: t('Deur') },
                    { id: 'window', name: t('Raam') },
                  ]}
                  onChange={(t) => patchOpening(selOpening.id, { type: t, sill: t === 'door' ? 0 : st.build.windowSill })}
                />
                <div className="props-grid two">
                  <NumBox label={t('Breedte')} value={selOpening.w} onCommit={(v) => v > 0.2 && patchOpening(selOpening.id, { w: v })} />
                  <NumBox label={t('Hoogte')} value={selOpening.h} onCommit={(v) => v > 0.2 && patchOpening(selOpening.id, { h: v })} />
                  <NumBox
                    label={t('Vanaf begin')}
                    value={selOpening.pos - selOpening.w / 2}
                    onCommit={(v) => v >= 0 && patchOpening(selOpening.id, { pos: v + selOpening.w / 2 })}
                  />
                  {selOpening.type === 'window' && (
                    <NumBox label={t('Borstwering')} value={selOpening.sill} onCommit={(v) => v >= 0 && patchOpening(selOpening.id, { sill: v })} />
                  )}
                </div>
                {selOpening.type === 'door' && (
                  <div className="props-actions">
                    <button onClick={() => patchOpening(selOpening.id, { flip: !selOpening.flip })}>{t('Andere kant op')}</button>
                    <button onClick={() => patchOpening(selOpening.id, { hinge: !selOpening.hinge })}>{t('Scharnier wisselen')}</button>
                  </div>
                )}
                <button className="link danger" onClick={removeSel}>
                  {t('Weghalen')}
                </button>
              </>
            ) : selLabel ? (
              <>
                <TextBox
                  label={t('Naam')}
                  value={selLabel.name}
                  onCommit={(v) => v.trim() && commit({ ...plan, labels: plan.labels.map((l) => (l.id === selLabel.id ? { ...l, name: v.trim() } : l)) })}
                />
                <div className="chips">
                  {ROOM_NAMES.map((n) => (
                    <button key={n} onClick={() => commit({ ...plan, labels: plan.labels.map((l) => (l.id === selLabel.id ? { ...l, name: t(n) } : l)) })}>
                      {t(n)}
                    </button>
                  ))}
                </div>
                <button className="link danger" onClick={removeSel}>
                  {t('Naam weghalen')}
                </button>
              </>
            ) : (
              <p className="empty">{t('Klik met Selecteren (V) op een muur, deur, raam of ruimtenaam.')}</p>
            )}
          </section>

          <section>
            <h2>{t('Ruimtes')}</h2>
            {rooms.length === 0 ? (
              <p className="empty">{t('Zodra muren een ruimte helemaal omsluiten, zie je hier de oppervlakte.')}</p>
            ) : (
              <>
                <ul className="objlist">
                  {rooms.map((r, i) => (
                    <li
                      key={i}
                      className={r.label && sel?.kind === 'label' && sel.id === r.label.id ? 'sel' : ''}
                      onClick={() => {
                        if (r.label) setSel({ kind: 'label', id: r.label.id });
                        else {
                          const l = { id: newId(), x: r.at[0], z: r.at[1], name: r.name };
                          commit({ ...plan, labels: [...plan.labels, l] });
                          setSel({ kind: 'label', id: l.id });
                        }
                        setTool('select');
                      }}
                    >
                      <span className="objname">{r.name}</span>
                      <span className="objsize">{fmtNum(r.area, 1)} m²</span>
                    </li>
                  ))}
                </ul>
                <p className="empty small">{t('Totaal {area} m² binnen de muren.', { area: fmtNum(totalArea, 1) })}</p>
              </>
            )}
            <label className="check">
              <input type="checkbox" checked={dims} onChange={(e) => setDims(e.target.checked)} /> {t('Maten tonen')}
            </label>
            <label className="check" title={t('Meubels, trappen en losse vormen uit het 3D-ontwerp grijs in de plattegrond tekenen')}>
              <input type="checkbox" checked={showModel} onChange={(e) => setShowModel(e.target.checked)} /> {t('Meubels en trappen uit 3D')}
            </label>
          </section>
        </aside>
      </div>

      <footer className="statusbar">
        <div className="hint">{hint}</div>
        <label className="measure">
          <span>{tool === 'room' ? t('Breedte;diepte') : tool === 'scale' ? t('Echte afstand') : t('Lengte')}</span>
          <input
            ref={measureRef}
            value={measure}
            placeholder={
              tool === 'wall' && chain.length && sp
                ? fmtNum(Math.hypot(sp[0] - chain[chain.length - 1][0], sp[1] - chain[chain.length - 1][1]))
                : tool === 'scale' && scalePts.length === 2
                  ? fmtNum(Math.hypot(scalePts[1][0] - scalePts[0][0], scalePts[1][1] - scalePts[0][1]))
                  : ''
            }
            onChange={(e) => setMeasure(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitMeasure();
              if (e.key === 'Escape') {
                setMeasure('');
                e.currentTarget.blur();
              }
              e.stopPropagation();
            }}
          />
        </label>
      </footer>
      {printing && <PlanPrintDialog current={{ levelId: level.id, plan }} showModel={showModel} onClose={() => setPrinting(false)} />}
    </div>
  );
}

// ------------------------------------------------------------------ hulpjes

function hintFor(tool: PTool, n: number, scaleN: number, hasUnderlay: boolean) {
  switch (tool) {
    case 'select':
      return t('Klik op een muur, deur, raam of naam. Sleep om te verschuiven. Delete = weghalen. Slepen met rechts of spatie = beeld verschuiven.');
    case 'wall':
      return n === 0
        ? t('Klik het beginpunt van de muur.') + (hasUnderlay ? t(' Trek de muren van de tekening over.') : '')
        : t('Klik het volgende punt, of typ een lengte + Enter. Esc/dubbelklik = klaar, Backspace = laatste stuk terug.');
    case 'room':
      return n === 0 ? t('Klik de eerste hoek van de kamer (midden van de muren).') : t('Klik de andere hoek, of typ breedte;diepte (bijv. 4;3) + Enter.');
    case 'door':
      return t('Klik op een muur om een deur te plaatsen. Hij draait open naar de kant van de muis.');
    case 'window':
      return t('Klik op een muur om een raam te plaatsen.');
    case 'label':
      return t('Klik in een ruimte om hem een naam te geven. De oppervlakte wordt vanzelf uitgerekend.');
    case 'scale':
      return scaleN < 2
        ? t('Schaal instellen: klik twee punten op de tekening waarvan je de echte afstand weet.')
        : t('Typ de echte afstand tussen de twee punten en druk op Enter.');
  }
}

function fitView(plan: FloorPlan, W: number, H: number) {
  const b = planBounds(plan);
  if (!b) return { cx: 3, cz: 2, s: 50 };
  const w = Math.max(2, b.x1 - b.x0) + 3;
  const h = Math.max(2, b.z1 - b.z0) + 3;
  return { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, s: Math.max(3, Math.min(200, Math.min(W / w, H / h))) };
}

function bandPts(w: PlanWall) {
  const { ux, uz, nx, nz, len } = wallAxes(w);
  const t = w.t / 2;
  const p = (s: number, n: number) => `${w.a[0] + ux * s + nx * n},${w.a[1] + uz * s + nz * n}`;
  return [p(0, -t), p(len, -t), p(len, t), p(0, t)].join(' ');
}

function Tag({ at, px, text }: { at: Pt; px: number; text: string }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]}) scale(${px})`}>
      <text
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={12}
        fontWeight={600}
        fill="#2563eb"
        stroke="#fff"
        strokeWidth={3.5}
        paintOrder="stroke"
        fontFamily="Segoe UI, system-ui, sans-serif"
      >
        {text}
      </text>
    </g>
  );
}

function insideOutline(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > p[1] !== zj > p[1] && p[0] < ((xj - xi) * (p[1] - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function niceBar(s: number) {
  for (const m of [0.5, 1, 2, 5, 10, 20, 50]) if (m * s >= 80) return { m, px: m * s };
  return { m: 100, px: 100 * s };
}

function loadImage(src: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(src);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(t('Afbeelding kon niet geladen worden.')));
    };
    img.src = url;
  });
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { id: T; name: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.id} className={o.id === value ? 'sel' : ''} onClick={() => onChange(o.id)}>
          {o.name}
        </button>
      ))}
    </div>
  );
}

function NumBox({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(fmtNum(value));
  useEffect(() => setText(fmtNum(value)), [value]);
  const done = () => {
    const v = parseLengths(text)?.[0];
    if (v !== undefined && Math.abs(v - value) > 1e-6) onCommit(v);
    else setText(fmtNum(value));
  };
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={done}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
    </label>
  );
}

function TextBox({ label, value, onCommit }: { label: string; value: string; onCommit: (v: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => text !== value && onCommit(text)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          e.stopPropagation();
        }}
      />
    </label>
  );
}
