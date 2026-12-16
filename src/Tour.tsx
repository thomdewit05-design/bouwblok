// Rondleiding voor nieuwe gebruikers: een paar korte stappen die steeds één
// deel van het scherm uitlichten. Start vanzelf de eerste keer, en via de ?-knop.
import { useEffect, useLayoutEffect, useState } from 'react';
import { n_, t, useLang } from './i18n';

interface Step {
  /** Wat er uitgelicht wordt (null = midden van het scherm). */
  target: (() => Element | null) | null;
  title: string;
  text: string;
}

const byText = (sel: string, nl: string) => () =>
  [...document.querySelectorAll(sel)].find((el) => el.textContent?.trim() === t(nl) || el.textContent?.trim() === nl) ?? null;

const STEPS: Step[] = [
  {
    target: null,
    title: n_('Welkom bij Bouwblok!'),
    text: n_('In een paar stappen laten we zien hoe je een gebouw ontwerpt. Je kunt deze uitleg altijd weer openen met de ?-knop.'),
  },
  {
    target: () => document.querySelector('.app > .toolbar'),
    title: n_('Gereedschappen'),
    text: n_('Kies hier wat je wilt doen: tekenen, muren en kamers bouwen, deuren en ramen plaatsen, meubels neerzetten of verven. De letter rechtsboven is de sneltoets.'),
  },
  {
    target: () => document.querySelector('.app > .viewport'),
    title: n_('Rondkijken'),
    text: n_('Muis: sleep met de rechtermuisknop om rond te draaien, scroll om te zoomen en sleep met het wiel ingedrukt om te schuiven. Touchpad: veeg met twee vingers om te draaien en knijp om te zoomen. Rechtsonder kies je Muis of Touchpad.'),
  },
  {
    target: () => document.querySelector('.app > .statusbar .measure'),
    title: n_('Precies op maat'),
    text: n_('Tijdens het tekenen kun je gewoon een maat typen, bijvoorbeeld 4;3 voor een kamer van 4 bij 3 meter, en op Enter drukken.'),
  },
  {
    target: byText('.topbar button', n_('Plattegrond')),
    title: n_('Plattegrond'),
    text: n_('Liever eerst in 2D? Teken hier een plattegrond, of trek een scan van een bestaand gebouw over. Met één klik wordt het een 3D-model.'),
  },
  {
    target: byText('.topbar button', n_('Render')),
    title: n_('Mooie plaatjes'),
    text: n_('Klaar met ontwerpen? In de render-studio maak je een realistisch plaatje met zon, schaduw en sfeer.'),
  },
  {
    target: () => document.querySelector('.app > .sidepanel'),
    title: n_('Alles op een rij'),
    text: n_('Hier zie je de verdiepingen, alle onderdelen van je ontwerp en de maten van wat je geselecteerd hebt. Maten kun je hier ook aanpassen.'),
  },
  {
    target: byText('.topbar button', n_('Opslaan')),
    title: n_('Opslaan'),
    text: n_('Je werk wordt tussendoor vanzelf bewaard in deze computer. Met Opslaan (Ctrl+S) maak je een bestand dat je kunt meenemen of inleveren. Veel plezier!'),
  },
];

const KEY = 'bouwblok-tour-v1';

export function tourDone() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

export function Tour({ onClose }: { onClose: () => void }) {
  useLang();
  const [i, setI] = useState(0);
  const [box, setBox] = useState<DOMRect | null>(null);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const close = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* niet erg */
    }
    onClose();
  };

  useLayoutEffect(() => {
    const measure = () => setBox(step.target?.()?.getBoundingClientRect() ?? null);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight' || e.key === 'Enter') last ? close() : setI(i + 1);
      else if (e.key === 'ArrowLeft' && i > 0) setI(i - 1);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  // Ballon naast het uitgelichte deel, binnen het scherm
  const W = 320;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let pos: React.CSSProperties;
  if (!box) pos = { left: vw / 2 - W / 2, top: vh / 2 - 110 };
  else {
    const right = box.right + 14 + W < vw;
    const left = box.left - 14 - W > 0;
    const below = box.bottom + 14 + 180 < vh;
    if (box.width < vw * 0.5 && right) pos = { left: box.right + 14, top: clamp(box.top, 10, vh - 230) };
    else if (box.width < vw * 0.5 && left) pos = { left: box.left - 14 - W, top: clamp(box.top, 10, vh - 230) };
    else if (below) pos = { left: clamp(box.left + box.width / 2 - W / 2, 10, vw - W - 10), top: box.bottom + 14 };
    else pos = { left: clamp(box.left + box.width / 2 - W / 2, 10, vw - W - 10), top: Math.max(10, box.top + 20) };
  }

  return (
    <div className="tour" role="dialog" aria-label={t(step.title)}>
      {box ? (
        <div className="tour-hole" style={{ left: box.left - 6, top: box.top - 6, width: box.width + 12, height: box.height + 12 }} />
      ) : (
        <div className="tour-dim" />
      )}
      <div className="tour-bubble" style={{ ...pos, width: W }}>
        <div className="tour-count">
          {i + 1} / {STEPS.length}
        </div>
        <h3>{t(step.title)}</h3>
        <p>{t(step.text)}</p>
        <div className="tour-actions">
          <button className="link" onClick={close}>
            {t('Overslaan')}
          </button>
          <div className="grow" />
          {i > 0 && <button onClick={() => setI(i - 1)}>{t('Vorige')}</button>}
          <button className="primary" onClick={() => (last ? close() : setI(i + 1))} autoFocus>
            {last ? t('Aan de slag') : t('Volgende')}
          </button>
        </div>
      </div>
    </div>
  );
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
