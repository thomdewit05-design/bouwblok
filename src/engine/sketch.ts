// Muren herkennen in een foto of scan van een plattegrond (bijv. met pen op
// papier getekend). Alles gebeurt op de computer zelf, zonder internet:
//  1. inkt vinden (donkerder dan het papier eromheen, ook bij schaduw op de foto);
//  2. bepalen hoe scheef de foto is (zodat we die kunnen rechtzetten);
//  3. lange horizontale en verticale lijnen zoeken;
//  4. twee evenwijdige lijnen dicht bij elkaar = één dikke muur;
//  5. een gat in een muur van 0,6 – 1,3 m = een deur;
//  6. hoeken aan elkaar knopen en losse lijnen (maatlijnen, tekst) weglaten.
// De functies werken op pixels en zijn los te testen.

export interface Ink {
  w: number;
  h: number;
  /** 1 = inkt, 0 = papier. */
  px: Uint8Array;
}

/** Grijswaarden (0 = zwart, 255 = wit) uit RGBA-pixels. */
export function toGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Uint8Array {
  const g = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = (rgba[i * 4] * 0.299 + rgba[i * 4 + 1] * 0.587 + rgba[i * 4 + 2] * 0.114) | 0;
  return g;
}

/**
 * Inkt: een pixel dat duidelijk donkerder is dan het gemiddelde in zijn buurt.
 * Zo werkt het ook als het papier op de foto niet overal even licht is.
 */
export function binarize(gray: Uint8Array, w: number, h: number): Ink {
  const r = Math.max(6, Math.round(Math.min(w, h) / 30));
  // Optelsom-tabel voor snelle gemiddelden
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += gray[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const n = (x1 - x0) * (y1 - y0);
      const mean = (sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0]) / n;
      const v = gray[y * w + x];
      if (v < mean - 18 && v < mean * 0.85) px[y * w + x] = 1;
      else if (v < 70) px[y * w + x] = 1; // heel donker (ingekleurde muren)
    }
  }
  return { w, h, px };
}

/**
 * Hoe scheef de tekening staat (in graden, -15 … 15). We draaien de inktpunten
 * in gedachten en kijken bij welke hoek de rijen en kolommen het 'scherpst' zijn.
 */
export function estimateSkew(ink: Ink, range = 15): number {
  const pts: number[] = [];
  const step = Math.max(1, Math.round(Math.sqrt((ink.w * ink.h) / 400000)));
  for (let y = 0; y < ink.h; y += step) for (let x = 0; x < ink.w; x += step) if (ink.px[y * ink.w + x]) pts.push(x, y);
  if (pts.length < 40) return 0;
  const cx = ink.w / 2, cy = ink.h / 2;
  const size = Math.ceil(Math.hypot(ink.w, ink.h)) + 2;
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const rows = new Float64Array(size), cols = new Float64Array(size);
    for (let i = 0; i < pts.length; i += 2) {
      const dx = pts[i] - cx, dy = pts[i + 1] - cy;
      rows[Math.round(dx * s + dy * c + size / 2)]++;
      cols[Math.round(dx * c - dy * s + size / 2)]++;
    }
    let sc = 0;
    for (let i = 0; i < size; i++) sc += rows[i] * rows[i] + cols[i] * cols[i];
    return sc;
  };
  let best = 0, bestScore = -1;
  for (let d = -range; d <= range; d += 1) {
    const sc = score(d);
    if (sc > bestScore) [best, bestScore] = [d, sc];
  }
  // Fijner rond de beste hoek
  for (let d = best - 1; d <= best + 1; d += 0.1) {
    const sc = score(d);
    if (sc > bestScore) [best, bestScore] = [d, sc];
  }
  return Math.round(best * 10) / 10;
}

/** Een lijn in pixels: horizontaal (pos = y) of verticaal (pos = x), van a tot b. */
interface Stroke {
  dir: 'h' | 'v';
  pos: number;
  a: number;
  b: number;
  thick: number;
}

/** Lange lijnen in één richting zoeken (horizontaal; voor verticaal draaien we de tekening). */
function strokes(ink: Ink, dir: 'h' | 'v', minLen: number, gap: number, maxThick: number): Stroke[] {
  const W = dir === 'h' ? ink.w : ink.h;
  const H = dir === 'h' ? ink.h : ink.w;
  const at = dir === 'h' ? (x: number, y: number) => ink.px[y * ink.w + x] : (x: number, y: number) => ink.px[x * ink.w + y];
  interface Open { y0: number; y1: number; a: number[]; b: number[]; last: [number, number] }
  const open: Open[] = [];
  const done: Open[] = [];
  for (let y = 0; y < H; y++) {
    // Stukken inkt in deze rij, kleine onderbrekingen overslaan
    const runs: [number, number][] = [];
    let start = -1, lastInk = -1e9;
    for (let x = 0; x <= W; x++) {
      const on = x < W && at(x, y) === 1;
      if (on) {
        if (start < 0 || x - lastInk > gap + 1) {
          if (start >= 0 && lastInk - start + 1 >= minLen) runs.push([start, lastInk]);
          start = x;
        }
        lastInk = x;
      }
    }
    if (start >= 0 && lastInk - start + 1 >= minLen) runs.push([start, lastInk]);
    // Aan een lijn uit de vorige rijen plakken als ze grotendeels overlappen
    const used = new Set<Open>();
    for (const [a, b] of runs) {
      const hit = open.find((o) => !used.has(o) && o.y1 >= y - 2 && Math.min(b, o.last[1]) - Math.max(a, o.last[0]) > 0.6 * Math.min(b - a, o.last[1] - o.last[0]));
      if (hit) {
        hit.y1 = y;
        hit.a.push(a);
        hit.b.push(b);
        hit.last = [a, b];
        used.add(hit);
      } else {
        const o: Open = { y0: y, y1: y, a: [a], b: [b], last: [a, b] };
        open.push(o);
        used.add(o);
      }
    }
    for (let i = open.length - 1; i >= 0; i--)
      if (open[i].y1 < y - 2) {
        done.push(open[i]);
        open.splice(i, 1);
      }
  }
  done.push(...open);
  const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)];
  return done
    .filter((o) => o.y1 - o.y0 + 1 <= maxThick)
    .map((o) => {
      // Uiteinden: de buitenste waarden die vaker voorkomen (enkele uitschieters negeren)
      const as = [...o.a].sort((p, q) => p - q), bs = [...o.b].sort((p, q) => q - p);
      const k = Math.min(as.length - 1, Math.floor(as.length * 0.1));
      return { dir, pos: (o.y0 + o.y1) / 2, a: Math.min(as[k], med(o.a)), b: Math.max(bs[k], med(o.b)), thick: o.y1 - o.y0 + 1 };
    })
    .filter((s) => s.b - s.a + 1 >= minLen);
}

export interface SketchWall {
  a: [number, number];
  b: [number, number];
  t: number;
}

export interface SketchDoor {
  wall: number;
  /** Afstand van a tot het midden van de deur (m). */
  pos: number;
  w: number;
}

export interface SketchResult {
  walls: SketchWall[];
  doors: SketchDoor[];
}

interface Line {
  dir: 'h' | 'v';
  pos: number;
  a: number;
  b: number;
  t: number;
  doors: { at: number; w: number }[];
}

/**
 * Muren uit de inkt halen. mpp = meter per pixel; defaultT = dikte voor een muur
 * die als één dunne lijn getekend is. Uitkomst in meters, (0, 0) = linksboven.
 */
export function detectWalls(ink: Ink, mpp: number, defaultT = 0.2): SketchResult {
  const minSide = Math.min(ink.w, ink.h);
  const minLen = Math.max(Math.round(minSide * 0.04), Math.round(0.45 / mpp));
  const gap = Math.max(2, Math.round(minSide * 0.004));
  const maxThick = Math.max(4, Math.round(0.5 / mpp));
  const all = [...strokes(ink, 'h', minLen, gap, maxThick), ...strokes(ink, 'v', minLen, gap, maxThick)];

  // Naar meters
  let lines: Line[] = all.map((s) => ({ dir: s.dir, pos: s.pos * mpp, a: s.a * mpp, b: s.b * mpp, t: s.thick * mpp, doors: [] }));

  // 1. Lijnen op (bijna) dezelfde plek samenvoegen
  lines = mergeCollinear(lines, 0.06, 0.25);

  // 2. Twee evenwijdige lijnen dicht bij elkaar = één muur (de dikte is de afstand)
  const out: Line[] = [];
  const taken = new Set<Line>();
  const sorted = [...lines].sort((p, q) => p.b - p.a - (q.b - q.a)).reverse();
  for (const l of sorted) {
    if (taken.has(l)) continue;
    const mate = sorted.find(
      (m) =>
        m !== l && !taken.has(m) && m.dir === l.dir && Math.abs(m.pos - l.pos) >= 0.05 && Math.abs(m.pos - l.pos) <= 0.5 &&
        Math.min(l.b, m.b) - Math.max(l.a, m.a) > 0.6 * Math.min(l.b - l.a, m.b - m.a),
    );
    taken.add(l);
    if (mate) {
      taken.add(mate);
      out.push({ dir: l.dir, pos: (l.pos + mate.pos) / 2, a: Math.min(l.a, mate.a), b: Math.max(l.b, mate.b), t: Math.abs(l.pos - mate.pos) + (l.t + mate.t) / 2, doors: [] });
    } else out.push({ ...l, t: l.t >= 0.08 ? l.t : defaultT });
  }

  // 3. Muren op één lijn met een gat: klein gat dichten, gat van een deurbreedte = deur
  lines = joinWithDoors(out);

  // 4. Hoeken: uiteinden naar de hartlijn van een dwarse muur in de buurt trekken
  const tol = (l: Line, m: Line) => Math.max(l.t, m.t) / 2 + 0.25;
  const touched = new Set<Line>();
  for (const l of lines)
    for (const end of ['a', 'b'] as const)
      for (const m of lines) {
        if (m.dir === l.dir) continue;
        const e = l[end];
        if (Math.abs(e - m.pos) <= tol(l, m) && l.pos >= m.a - tol(l, m) && l.pos <= m.b + tol(l, m)) {
          l[end] = m.pos;
          // en de dwarse muur zo nodig tot hier verlengen
          if (l.pos < m.a) m.a = l.pos;
          if (l.pos > m.b) m.b = l.pos;
          touched.add(l).add(m);
        }
      }
  // Ook een uiteinde dat midden op een andere muur uitkomt (T-aansluiting) telt als verbonden
  for (const l of lines)
    for (const m of lines)
      if (m.dir !== l.dir && l.pos > m.a - 0.05 && l.pos < m.b + 0.05 && m.pos > l.a - 0.05 && m.pos < l.b + 0.05) touched.add(l).add(m);

  // 5. Losse lijnen (maatlijnen, onderstrepingen) en piepkleine stukjes weglaten
  lines = lines.filter((l) => touched.has(l) && l.b - l.a >= 0.3);

  // 6. Netjes afronden op 5 cm
  const r5 = (v: number) => Math.round(v * 20) / 20;
  const walls: SketchWall[] = [];
  const doors: SketchDoor[] = [];
  for (const l of lines) {
    const p = r5(l.pos), a = r5(l.a), b = r5(l.b);
    const t = Math.min(0.5, Math.max(0.08, Math.round(l.t * 50) / 50));
    walls.push(l.dir === 'h' ? { a: [a, p], b: [b, p], t } : { a: [p, a], b: [p, b], t });
    for (const d of l.doors) doors.push({ wall: walls.length - 1, pos: r5(d.at - a), w: Math.min(1.2, Math.max(0.7, Math.round(d.w * 10) / 10)) });
  }
  return { walls, doors };
}

/** Lijnen in dezelfde richting op (bijna) dezelfde plek en met overlap of klein gat → één lijn. */
function mergeCollinear(lines: Line[], posTol: number, gapTol: number): Line[] {
  const res: Line[] = [];
  for (const dir of ['h', 'v'] as const) {
    const ls = lines.filter((l) => l.dir === dir).sort((p, q) => p.pos - q.pos || p.a - q.a);
    const groups: Line[][] = [];
    for (const l of ls) {
      const g = groups.find((gr) => gr.some((m) => Math.abs(m.pos - l.pos) <= posTol + (m.t + l.t) / 2 && l.a <= m.b + gapTol && l.b >= m.a - gapTol));
      if (g) g.push(l);
      else groups.push([l]);
    }
    for (const g of groups) {
      const len = (l: Line) => l.b - l.a;
      const total = g.reduce((s, l) => s + len(l), 0);
      res.push({
        dir,
        pos: g.reduce((s, l) => s + l.pos * len(l), 0) / total,
        a: Math.min(...g.map((l) => l.a)),
        b: Math.max(...g.map((l) => l.b)),
        t: Math.max(...g.map((l) => l.t)),
        doors: [],
      });
    }
  }
  return res;
}

/** Stukken muur op één lijn: gat tot 0,4 m dichten, gat van 0,6 – 1,3 m wordt een deur. */
function joinWithDoors(lines: Line[]): Line[] {
  const res: Line[] = [];
  const left = new Set(lines);
  for (const l of lines) {
    if (!left.has(l)) continue;
    left.delete(l);
    const cur: Line = { ...l, doors: [] };
    let grew = true;
    while (grew) {
      grew = false;
      for (const m of [...left]) {
        if (m.dir !== cur.dir || Math.abs(m.pos - cur.pos) > Math.max(cur.t, m.t) / 2 + 0.06) continue;
        const gap = m.a > cur.b ? m.a - cur.b : cur.a > m.b ? cur.a - m.b : 0;
        if (gap > 1.35) continue;
        if (gap >= 0.55) cur.doors.push({ at: m.a > cur.b ? (cur.b + m.a) / 2 : (m.b + cur.a) / 2, w: gap });
        else if (gap > 0.45) continue; // twijfelgeval: liever twee losse muren
        cur.a = Math.min(cur.a, m.a);
        cur.b = Math.max(cur.b, m.b);
        cur.t = Math.max(cur.t, m.t);
        left.delete(m);
        grew = true;
      }
    }
    res.push(cur);
  }
  return res;
}

/** Een tekening rechtzetten: een nieuwe pixelrij die `deg` graden teruggedraaid is (wit opgevuld). */
export function rotateGray(gray: Uint8Array, w: number, h: number, deg: number): Uint8Array {
  if (Math.abs(deg) < 0.05) return gray;
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const out = new Uint8Array(w * h).fill(255);
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const sx = Math.round(cx + dx * c - dy * s), sy = Math.round(cy + dx * s + dy * c);
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) out[y * w + x] = gray[sy * w + sx];
    }
  return out;
}
