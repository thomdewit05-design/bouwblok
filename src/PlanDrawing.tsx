// Tekent een plattegrond als SVG: in de editor en bij het exporteren als plaatje.
import type { ReactNode } from 'react';
import { along, same, wallAxes, wallLen, type FloorPlan, type PlanItem, type PlanOpening, type PlanWall, type Pt, type Room } from './engine/plan';
import { fmtNum } from './engine/units';
import { t } from './i18n';

export interface PlanView {
  cx: number; // midden van het beeld (meter)
  cz: number;
  s: number; // pixels per meter
  W: number; // afmeting van het beeld in pixels
  H: number;
}

export type Sel = { kind: 'wall' | 'opening' | 'label'; id: string } | null;

export interface DrawOptions {
  grid?: boolean;
  dims?: boolean;
  underlay?: boolean;
  selected?: Sel;
  hover?: Sel;
  /** Plattegrond van de verdieping eronder, licht getekend. */
  ghost?: FloorPlan;
  extra?: ReactNode; // voorbeeld van wat je aan het tekenen bent, hulplijnen
  /** Meubels, trappen en vormen uit het 3D-model. */
  items?: PlanItem[];
  exporting?: boolean;
}

const WALL = '#34383d';
const ACCENT = '#2563eb';

export function PlanDrawing({ plan, rooms, view, opt }: { plan: FloorPlan; rooms: Room[]; view: PlanView; opt: DrawOptions }) {
  const { s, W, H, cx, cz } = view;
  const px = 1 / s; // één pixel in meters
  const tf = `translate(${W / 2 - cx * s} ${H / 2 - cz * s}) scale(${s})`;
  const center = buildingCenter(plan);

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" style={{ display: 'block' }}>
      <rect width={W} height={H} fill="#ffffff" />
      <g transform={tf}>
        {opt.underlay && plan.underlay && (
          <image
            href={plan.underlay.data}
            x={plan.underlay.x}
            y={plan.underlay.z}
            width={plan.underlay.pw * plan.underlay.mpp}
            height={plan.underlay.ph * plan.underlay.mpp}
            opacity={plan.underlay.opacity}
            preserveAspectRatio="none"
          />
        )}
        {opt.grid && <Grid view={view} />}

        {/* Vloeren van de ruimtes */}
        {rooms.map((r, i) => (
          <polygon key={i} points={r.outline.map((p) => p.join(',')).join(' ')} fill="#f4efe4" fillOpacity={opt.underlay && plan.underlay ? 0.55 : 1} />
        ))}

        {opt.items?.map((it, i) => (
          <g key={'i' + i} fill="none" stroke={it.kind === 'stair' ? '#34383d' : '#7d848d'} strokeWidth={(it.kind === 'stair' ? 1.2 : 1) * px}>
            <polygon points={it.outline.map((p) => p.join(',')).join(' ')} fill={it.kind === 'furniture' ? '#ffffff' : it.kind === 'shape' ? '#eceef1' : '#ffffff'} />
            {it.treads?.map(([a, b], k) => <line key={k} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />)}
            {it.arrow && <polyline points={it.arrow.map((p) => p.join(',')).join(' ')} />}
          </g>
        ))}

        {opt.ghost?.walls.map((w) => (
          <WallShape key={'g' + w.id} w={w} plan={opt.ghost!} fill="#c9ccd1" opacity={0.6} />
        ))}

        {plan.walls.map((w) => {
          const sel = opt.selected?.kind === 'wall' && opt.selected.id === w.id;
          const hov = opt.hover?.kind === 'wall' && opt.hover.id === w.id;
          return <WallShape key={w.id} w={w} plan={plan} fill={sel ? ACCENT : hov ? '#566070' : WALL} />;
        })}

        {plan.openings.map((o) => {
          const w = plan.walls.find((x) => x.id === o.wall);
          if (!w) return null;
          const sel = opt.selected?.kind === 'opening' && opt.selected.id === o.id;
          const hov = opt.hover?.kind === 'opening' && opt.hover.id === o.id;
          return <OpeningShape key={o.id} o={o} w={w} px={px} color={sel ? ACCENT : hov ? '#566070' : WALL} />;
        })}

        {opt.dims && plan.walls.map((w) => <WallDim key={'d' + w.id} w={w} plan={plan} px={px} center={center} />)}
        {opt.dims && <OverallDims plan={plan} px={px} />}

        {rooms.map((r, i) => {
          const sel = r.label && opt.selected?.kind === 'label' && opt.selected.id === r.label.id;
          return (
            <g key={'l' + i} transform={`translate(${r.at[0]} ${r.at[1]}) scale(${px})`}>
              <text textAnchor="middle" y={-2} fontSize={13} fontWeight={600} fill={sel ? ACCENT : '#1f2328'} fontFamily="Segoe UI, system-ui, sans-serif">
                {r.name}
              </text>
              <text textAnchor="middle" y={13} fontSize={11.5} fill="#5b636e" fontFamily="Segoe UI, system-ui, sans-serif">
                {fmtNum(r.area, 1)} m²
              </text>
            </g>
          );
        })}
        {/* Namen die (nog) niet in een dichte ruimte staan */}
        {plan.labels
          .filter((l) => !rooms.some((r) => r.label?.id === l.id))
          .map((l) => {
            const sel = opt.selected?.kind === 'label' && opt.selected.id === l.id;
            return (
              <g key={l.id} transform={`translate(${l.x} ${l.z}) scale(${px})`}>
                <text textAnchor="middle" fontSize={13} fontWeight={600} fill={sel ? ACCENT : '#9a6b00'} fontFamily="Segoe UI, system-ui, sans-serif">
                  {l.name}
                </text>
                {!opt.exporting && (
                  <text textAnchor="middle" y={14} fontSize={10.5} fill="#9a6b00" fontFamily="Segoe UI, system-ui, sans-serif">
                    {t('(ruimte is nog niet dicht)')}
                  </text>
                )}
              </g>
            );
          })}

        {opt.extra}
      </g>
    </svg>
  );
}

function Grid({ view }: { view: PlanView }) {
  const { s, W, H, cx, cz } = view;
  const step = s > 60 ? 0.5 : s > 12 ? 1 : 5;
  const x0 = cx - W / 2 / s, x1 = cx + W / 2 / s, z0 = cz - H / 2 / s, z1 = cz + H / 2 / s;
  const lines: ReactNode[] = [];
  const major = step * (step === 0.5 ? 2 : 5);
  for (let x = Math.floor(x0 / step) * step; x <= x1; x += step) {
    const m = Math.abs(x / major - Math.round(x / major)) < 1e-6;
    lines.push(<line key={'x' + x} x1={x} y1={z0} x2={x} y2={z1} stroke={m ? '#dfe3e8' : '#eef0f3'} strokeWidth={1 / s} />);
  }
  for (let z = Math.floor(z0 / step) * step; z <= z1; z += step) {
    const m = Math.abs(z / major - Math.round(z / major)) < 1e-6;
    lines.push(<line key={'z' + z} x1={x0} y1={z} x2={x1} y2={z} stroke={m ? '#dfe3e8' : '#eef0f3'} strokeWidth={1 / s} />);
  }
  return <g>{lines}</g>;
}

/** Muur als rechthoek(en), onderbroken bij deuren en ramen; doorgetrokken op hoeken. */
function WallShape({ w, plan, fill, opacity = 1 }: { w: PlanWall; plan: FloorPlan; fill: string; opacity?: number }) {
  const len = wallLen(w);
  if (len < 0.001) return null;
  const joined = (p: Pt) => plan.walls.some((o) => o.id !== w.id && (same(o.a, p) || same(o.b, p)));
  const ea = joined(w.a) ? w.t / 2 : 0;
  const eb = joined(w.b) ? w.t / 2 : 0;
  const gaps = plan.openings
    .filter((o) => o.wall === w.id)
    .map((o) => [o.pos - o.w / 2, o.pos + o.w / 2] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const parts: [number, number][] = [];
  let cur = -ea;
  for (const [g0, g1] of gaps) {
    if (g0 > cur) parts.push([cur, g0]);
    cur = Math.max(cur, g1);
  }
  if (len + eb > cur) parts.push([cur, len + eb]);
  return (
    <g opacity={opacity}>
      {parts.map(([s0, s1], i) => (
        <polygon key={i} points={band(w, s0, s1, -w.t / 2, w.t / 2)} fill={fill} />
      ))}
    </g>
  );
}

/** Rechthoek langs de muur: van s0 tot s1 langs, van n0 tot n1 dwars. */
function band(w: PlanWall, s0: number, s1: number, n0: number, n1: number) {
  const { ux, uz, nx, nz } = wallAxes(w);
  const p = (s: number, n: number) => `${w.a[0] + ux * s + nx * n},${w.a[1] + uz * s + nz * n}`;
  return [p(s0, n0), p(s1, n0), p(s1, n1), p(s0, n1)].join(' ');
}

export function OpeningShape({ o, w, px, color, problem }: { o: PlanOpening; w: PlanWall; px: number; color: string; problem?: boolean }) {
  const { ux, uz, nx, nz } = wallAxes(w);
  const t = w.t;
  const c = problem ? '#d63b3b' : color;
  const sw = 1.3 * px;
  if (o.type === 'window') {
    const pt = (s: number, n: number) => [w.a[0] + ux * s + nx * n, w.a[1] + uz * s + nz * n];
    const s0 = o.pos - o.w / 2, s1 = o.pos + o.w / 2;
    const [a1, a2] = [pt(s0, 0), pt(s1, 0)];
    return (
      <g>
        <polygon points={band(w, s0, s1, -t / 2, t / 2)} fill="#ffffff" stroke={c} strokeWidth={sw} />
        <line x1={a1[0]} y1={a1[1]} x2={a2[0]} y2={a2[1]} stroke={c} strokeWidth={sw} />
        <polygon points={band(w, s0, s1, -t * 0.12, t * 0.12)} fill="none" stroke={c} strokeWidth={sw * 0.7} />
      </g>
    );
  }
  // Deur: blad en draaicirkel aan de kant waar hij opendraait
  const side = o.flip ? -1 : 1;
  const hingeS = o.hinge ? o.pos + o.w / 2 : o.pos - o.w / 2;
  const freeS = o.hinge ? o.pos - o.w / 2 : o.pos + o.w / 2;
  const face = (side * t) / 2;
  const h: Pt = [w.a[0] + ux * hingeS + nx * face, w.a[1] + uz * hingeS + nz * face];
  const f: Pt = [w.a[0] + ux * freeS + nx * face, w.a[1] + uz * freeS + nz * face];
  const leaf: Pt = [h[0] + nx * side * o.w, h[1] + nz * side * o.w];
  const arc: string[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * (Math.PI / 2);
    const vx = f[0] - h[0], vz = f[1] - h[1];
    const lx = leaf[0] - h[0], lz = leaf[1] - h[1];
    arc.push(`${h[0] + vx * Math.cos(a) + lx * Math.sin(a)},${h[1] + vz * Math.cos(a) + lz * Math.sin(a)}`);
  }
  const s0 = o.pos - o.w / 2, s1 = o.pos + o.w / 2;
  return (
    <g>
      <polygon points={band(w, s0, s1, -t / 2, t / 2)} fill="#ffffff" />
      <polyline points={arc.join(' ')} fill="none" stroke={c} strokeWidth={sw * 0.8} strokeDasharray={`${4 * px} ${3 * px}`} />
      <line x1={h[0]} y1={h[1]} x2={leaf[0]} y2={leaf[1]} stroke={c} strokeWidth={sw * 2} />
    </g>
  );
}

function buildingCenter(plan: FloorPlan): Pt {
  if (!plan.walls.length) return [0, 0];
  let x = 0, z = 0;
  for (const w of plan.walls) {
    x += w.a[0] + w.b[0];
    z += w.a[1] + w.b[1];
  }
  return [x / (plan.walls.length * 2), z / (plan.walls.length * 2)];
}

/** Lengte van een muur, aan de buitenkant (weg van het midden van het gebouw). */
function WallDim({ w, plan, px, center }: { w: PlanWall; plan: FloorPlan; px: number; center: Pt }) {
  const len = wallLen(w);
  if (len < 0.3) return null;
  const { ux, uz, nx, nz } = wallAxes(w);
  const mid = along(w, len / 2);
  const out = (mid[0] - center[0]) * nx + (mid[1] - center[1]) * nz >= 0 ? 1 : -1;
  const off = w.t / 2 + 9 * px;
  const p: Pt = [mid[0] + nx * out * off, mid[1] + nz * out * off];
  let ang = (Math.atan2(uz, ux) * 180) / Math.PI;
  if (ang > 90) ang -= 180;
  if (ang <= -90) ang += 180;
  // Bij openingen in de muur ook de deelmaten tonen zou te druk worden: alleen de totale lengte
  void plan;
  return (
    <g transform={`translate(${p[0]} ${p[1]}) rotate(${ang}) scale(${px})`}>
      <text textAnchor="middle" dominantBaseline="middle" fontSize={10.5} fill="#5b636e" fontFamily="Segoe UI, system-ui, sans-serif" paintOrder="stroke" stroke="#ffffff" strokeWidth={3}>
        {fmtNum(len)}
      </text>
    </g>
  );
}

/** Maatlijnen voor de totale breedte en diepte (buitenkant van de muren). */
function OverallDims({ plan, px }: { plan: FloorPlan; px: number }) {
  if (plan.walls.length < 2) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const w of plan.walls)
    for (const p of [w.a, w.b]) {
      x0 = Math.min(x0, p[0] - w.t / 2);
      z0 = Math.min(z0, p[1] - w.t / 2);
      x1 = Math.max(x1, p[0] + w.t / 2);
      z1 = Math.max(z1, p[1] + w.t / 2);
    }
  if (x1 - x0 < 0.5 || z1 - z0 < 0.5) return null;
  const gap = 34 * px;
  const tick = 5 * px;
  const sw = px;
  const c = '#5b636e';
  const label = (x: number, z: number, text: string, rot = 0) => (
    <g transform={`translate(${x} ${z}) rotate(${rot}) scale(${px})`}>
      <text textAnchor="middle" y={-4} fontSize={11.5} fill={c} fontFamily="Segoe UI, system-ui, sans-serif">
        {text}
      </text>
    </g>
  );
  const zt = z0 - gap;
  const xl = x0 - gap;
  return (
    <g stroke={c} strokeWidth={sw}>
      <line x1={x0} y1={zt} x2={x1} y2={zt} />
      <line x1={x0} y1={zt - tick} x2={x0} y2={zt + tick} />
      <line x1={x1} y1={zt - tick} x2={x1} y2={zt + tick} />
      <line x1={xl} y1={z0} x2={xl} y2={z1} />
      <line x1={xl - tick} y1={z0} x2={xl + tick} y2={z0} />
      <line x1={xl - tick} y1={z1} x2={xl + tick} y2={z1} />
      <g stroke="none">
        {label((x0 + x1) / 2, zt, `${fmtNum(x1 - x0)} m`)}
        {label(xl, (z0 + z1) / 2, `${fmtNum(z1 - z0)} m`, -90)}
      </g>
    </g>
  );
}

/** Omhullende van alles in het plan (voor 'alles in beeld' en exporteren). */
export function planBounds(plan: FloorPlan): { x0: number; z0: number; x1: number; z1: number } | null {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  const add = (x: number, z: number) => {
    x0 = Math.min(x0, x);
    z0 = Math.min(z0, z);
    x1 = Math.max(x1, x);
    z1 = Math.max(z1, z);
  };
  for (const w of plan.walls) {
    add(w.a[0], w.a[1]);
    add(w.b[0], w.b[1]);
  }
  for (const l of plan.labels) add(l.x, l.z);
  if (x0 === Infinity && plan.underlay) {
    const u = plan.underlay;
    add(u.x, u.z);
    add(u.x + u.pw * u.mpp, u.z + u.ph * u.mpp);
  }
  return x0 === Infinity ? null : { x0, z0, x1, z1 };
}
