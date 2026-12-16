// Maten tonen en inlezen: in het Nederlands met een komma, in het Engels met een punt.
import { getLang } from '../i18n';

/** 3.2 -> "3,20" (Engels: "3.20") */
export function fmtNum(m: number, decimals = 2): string {
  const s = m.toFixed(decimals);
  return getLang() === 'en' ? s : s.replace('.', ',');
}

/** 3.2 -> "3,20 m" */
export function fmt(m: number): string {
  return `${fmtNum(m)} m`;
}

/**
 * Leest een of meer lengtes. Komma of punt = decimaal; meerdere maten
 * scheiden met ; x * of een spatie. Eenheden: m (standaard), cm, mm.
 * "3;4" -> [3, 4]   "350cm x 2,5" -> [3.5, 2.5]   "1200mm" -> [1.2]
 */
export function parseLengths(text: string): number[] | null {
  const parts = text
    .trim()
    .toLowerCase()
    .split(/\s*[;x*]\s*|\s+(?=[\d-])/)
    .filter(Boolean);
  if (parts.length === 0) return null;
  const out: number[] = [];
  for (const part of parts) {
    const m = part.match(/^(-?\d+(?:[.,]\d+)?|-?[.,]\d+)\s*(mm|cm|m)?$/);
    if (!m) return null;
    const value = parseFloat(m[1].replace(',', '.'));
    const factor = m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : 1;
    out.push(value * factor);
  }
  return out;
}
