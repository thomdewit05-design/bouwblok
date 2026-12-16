// Muis of touchpad? Een muiswiel zoomt, maar op een touchpad wil je met twee
// vingers vegen om te draaien/schuiven en knijpen om te zoomen. We herkennen
// een touchpad vanzelf aan de scroll-gebeurtenissen, en je kunt het ook zelf kiezen.
import { useSyncExternalStore } from 'react';

export type NavMode = 'mouse' | 'touchpad';

const KEY = 'bouwblok-nav';
let mode: NavMode = (() => {
  try {
    return localStorage.getItem(KEY) === 'touchpad' ? 'touchpad' : 'mouse';
  } catch {
    return 'mouse';
  }
})();
let chosen = (() => {
  try {
    return localStorage.getItem(KEY + '-chosen') === '1';
  } catch {
    return false;
  }
})();
const listeners = new Set<() => void>();
/** Wordt aangeroepen als we vanzelf een touchpad herkennen (voor een melding). */
export const onDetect = new Set<() => void>();

export function getNavMode() {
  return mode;
}

export function setNavMode(m: NavMode, byUser = true) {
  mode = m;
  if (byUser) chosen = true;
  try {
    localStorage.setItem(KEY, m);
    if (byUser) localStorage.setItem(KEY + '-chosen', '1');
  } catch {
    /* niet erg */
  }
  listeners.forEach((fn) => fn());
}

export function useNavMode() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => mode,
  );
}

let hints = 0;
/**
 * Wat betekent deze scroll-gebeurtenis?
 * - 'zoom': muiswiel, of knijpen op het touchpad (dat komt binnen met Ctrl).
 * - 'pan': vegen met twee vingers op een touchpad.
 */
export function wheelKind(e: WheelEvent | React.WheelEvent): 'zoom' | 'pan' {
  if (e.ctrlKey) return 'zoom';
  if (mode === 'mouse' && !chosen) {
    // Touchpads geven zijwaartse beweging en kleine, ongelijke stapjes;
    // een muiswiel geeft hele stappen (meestal 100 of 120) recht omhoog/omlaag.
    const sideways = e.deltaX !== 0 && !e.shiftKey;
    const fine = e.deltaMode === 0 && Math.abs(e.deltaY) > 0 && Math.abs(e.deltaY) < 40 && !Number.isInteger(e.deltaY);
    if (sideways || fine) hints++;
    if (hints >= 3) {
      setNavMode('touchpad', false);
      onDetect.forEach((fn) => fn());
    }
  }
  return mode === 'touchpad' ? 'pan' : 'zoom';
}
