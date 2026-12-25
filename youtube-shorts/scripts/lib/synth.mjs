// Eenvoudige klankbouwstenen. Alles wordt berekend, er worden geen opnames gebruikt.
export const SR = 48000;
export const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
export const buf = (sec) => new Float32Array(Math.round(sec * SR));
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Filter (RBJ); f mag een functie van de tijd zijn */
export const filter = (x, type, f, q = 0.8) => {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2;
  for (let i = 0; i < x.length; i++) {
    if (i % 64 === 0 && (i === 0 || typeof f === 'function')) {
      const w = 2 * Math.PI * Math.min(20000, typeof f === 'function' ? f(i / SR) : f) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
      if (type === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (type === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; }
      b0 /= a0; b1 /= a0; b2 /= a0; a1 = -2 * c / a0; a2 = (1 - al) / a0;
    }
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
};
export const noise = (sec, seed) => { const r = rng(seed), b = buf(sec); for (let i = 0; i < b.length; i++) b[i] = r(); return b; };
export const shape = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g(i / SR); return x; };
export const add = (...xs) => { const y = new Float32Array(Math.max(...xs.map((x) => x.length))); xs.forEach((x) => x.forEach((v, i) => { y[i] += v; })); return y; };
export const drive = (x, g) => x.map((v) => Math.tanh(v * g));

/** Motor: ontstekingspulsen door een paar resonanties. speed(t) in slagen/s, rough(t) 0..1 */
export const engine = (sec, speed, rough, seed = 1) => {
  const r = rng(seed), x = buf(sec), n = noise(sec, seed + 5); let ph = 0, amp = 1, j = 1, env = 0;
  for (let i = 0; i < x.length; i++) {
    const t = i / SR, q = rough(t); ph += speed(t) * j / SR;
    if (ph >= 1) { ph -= 1; amp = 1 + r() * (0.12 + q * 0.75); j = 1 + r() * q * 0.35; env = Math.max(0, amp); }
    env *= 1 - (18 + q * 16) / SR * 1.6;
    x[i] = env * (Math.sin(2 * Math.PI * Math.sqrt(ph) * 3) * 0.8 + n[i] * (0.18 + q * 0.5));
  }
  // Veel middentonen: een telefoonluidspreker geeft onder 200 Hz bijna niets weer
  const body = add(filter(x, 'lp', 190, 1).map((v) => v * 0.7), filter(x, 'bp', 340, 1.3).map((v) => v * 1.8), filter(x, 'bp', 950, 1.1).map((v) => v * 1.3));
  return filter(drive(body, 2.4), 'hp', 60, 0.7).map((v) => v * 0.8);
};
/** Metaal op metaal: ruis en scheve boventonen die op het toerental meepompen */
export const scrape = (sec, level, seed = 9) => {
  const n = noise(sec, seed), m = noise(sec, seed + 1), y = add(
    filter(n, 'bp', (t) => 2300 + 500 * Math.sin(t * 9) + 300 * t, 5).map((v) => v * 1.6), filter(m, 'bp', (t) => 3900 + 700 * Math.sin(t * 13 + 1), 9).map((v) => v * 1.7),
    filter(n, 'bp', 620, 2).map((v) => v * 1.1), filter(m, 'hp', 6500).map((v) => v * 0.12));
  return shape(drive(y, 1.8), (t) => level(t) * (0.55 + 0.45 * Math.abs(Math.sin(t * 19 + Math.sin(t * 5)))));
};
export const clang = (sec, partials, decay, seed = 3) => { const r = rng(seed), x = buf(sec), p = partials.map((f) => [f, r() * 3, decay * (0.6 + 500 / (f + 300))]);
  for (let i = 0; i < x.length; i++) { const t = i / SR; for (const [f, a, d] of p) x[i] += Math.sin(2 * Math.PI * f * t + a) * Math.exp(-t / d) / partials.length; } return x; };
/** Losse tikjes (vonken) */
export const crackle = (sec, perSec, seed = 21) => { const r = rng(seed), x = buf(sec); for (let i = 0; i < x.length; i++) if ((r() + 1) / 2 < perSec / SR) { const a = 0.3 + Math.abs(r()), f = 3000 + Math.abs(r()) * 5000; for (let k = 0; k < 420 && i + k < x.length; k++) x[i + k] += a * Math.sin(k * f * 6.283 / SR) * Math.exp(-k / 70); } return x; };
/** Vloeistof: korte belletjes met oplopende toon */
export const bubbles = (sec, rate, lo, hi, seed = 31) => { const r = rng(seed), x = buf(sec); let next = 0;
  for (let i = 0; i < x.length; i++) if (i >= next) { const t = i / SR, f = lo + Math.abs(r()) * (hi - lo), a = 0.2 + Math.abs(r()) * 0.8, len = Math.round(SR * 30 / f * 0.6); let ph = 0;
    for (let k = 0; k < len && i + k < x.length; k++) { ph += 6.283 * f * (1 + 0.6 * k / len) / SR; x[i + k] += a * Math.sin(ph) * Math.sin(Math.PI * k / len) * Math.exp(-3 * k / len); }
    next = i + SR / Math.max(0.5, rate(t)) * (0.4 + Math.abs(r()) * 1.2); } return x; };
