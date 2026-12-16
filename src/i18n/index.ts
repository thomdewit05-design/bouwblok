// Vertalingen. De Nederlandse tekst is de sleutel: t('Opslaan') geeft in het
// Engels 'Save'. Variabelen tussen accolades: t('{n} muren', { n: 3 }).
//
// Regels:
// - Roep t() pas aan op het moment dat de tekst getoond wordt (render, melding),
//   nooit bovenaan in een bestand: dan verandert hij niet mee met de taal.
// - Teksten in tabellen bovenaan een bestand markeer je met n_('...'), zodat het
//   controlescript (npm run i18n) ze vindt; vertaal ze bij het tonen met t(x).
import { useSyncExternalStore } from 'react';
import app from './en-app';
import engine from './en-engine';
import panels from './en-panels';
import data from './en-data';
import tour from './en-tour';

export type Lang = 'nl' | 'en';

const EN: Record<string, string> = { ...app, ...engine, ...panels, ...data, ...tour };

const KEY = 'bouwblok-lang';
function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'nl' || saved === 'en') return saved;
  } catch {
    /* geen opslag */
  }
  return typeof navigator !== 'undefined' && !navigator.language.toLowerCase().startsWith('nl') ? 'en' : 'nl';
}

let lang: Lang = initial();
const listeners = new Set<() => void>();
const missing = new Set<string>();

export function getLang(): Lang {
  return lang;
}

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* niet erg */
  }
  document.documentElement.lang = l;
  listeners.forEach((fn) => fn());
}

export function subscribeLang(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React: opnieuw tekenen als de taal verandert. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribeLang, getLang);
}

/** Vertaal een Nederlandse tekst naar de gekozen taal. */
export function t(nl: string, vars?: Record<string, string | number>): string {
  let s = nl;
  if (lang === 'en') {
    const en = EN[nl];
    if (en !== undefined) s = en;
    else if (import.meta.env.DEV && !missing.has(nl)) {
      missing.add(nl);
      console.warn('[i18n] geen Engelse vertaling voor:', JSON.stringify(nl));
    }
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Markeert een tekst voor vertaling zonder hem nu al te vertalen (voor tabellen bovenaan een bestand). */
export function n_(nl: string): string {
  return nl;
}
