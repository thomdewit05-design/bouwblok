// Venster "Beschrijven": typ wat je wilt en Bouwblok maakt het (zonder internet).
import { useEffect, useMemo, useRef, useState } from 'react';
import { DESCRIBE_EXAMPLES, objectsFor, parseDescription, type Description } from './engine/describe';
import { findFurniture } from './engine/library';
import { store } from './engine/store';
import { fmt, fmtNum } from './engine/units';
import type { Viewport } from './engine/Viewport';
import { n_, t } from './i18n';

const SHAPE_NAMES = {
  box: n_('Blok'),
  cylinder: n_('Cilinder'),
  wall: n_('Muur'),
  floor: n_('Vloer'),
  room: n_('Kamer'),
};

/** In gewone woorden wat er gemaakt gaat worden. */
function summary(d: Description, vp: Viewport): string {
  if (d.shape === 'room') {
    const w = d.w ?? 4;
    const dd = d.d ?? d.w ?? 3;
    return t('Een kamer met binnenmaat {w} × {d}: vloer en 4 muren.', { w: fmt(w), d: fmt(dd) });
  }
  const st = store.state;
  const lv = store.activeLevelObj();
  const objs = objectsFor(d, { objects: st.objects, level: lv, wallT: st.build.wallT, at: vp.viewCenter(), nextName: (p, tk) => store.nextName(p, tk) });
  const o = objs[0];
  if (!o) return '';
  const def = findFurniture(d.item);
  const name = def ? t(def.name) : t(SHAPE_NAMES[d.shape ?? 'box']);
  const size = `${fmtNum(o.w)} × ${fmtNum(o.d)} × ${fmtNum(o.h)} m`;
  return objs.length > 1
    ? t('{n} × {name}, elk {size}, naast elkaar.', { n: objs.length, name, size })
    : t('{name} van {size}.', { name, size });
}

export function DescribeDialog({ vp, onClose }: { vp: Viewport; onClose: () => void }) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const desc = useMemo(() => (text.trim() ? parseDescription(text) : null), [text]);

  useEffect(() => {
    input.current?.focus();
    // Sneltoetsen van de app uitzetten zolang dit venster open is (behalve in het invulveld zelf)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.target !== input.current) e.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const make = () => {
    if (!desc) return;
    if (desc.shape === 'room') {
      vp.makeRoom(desc.w ?? 4, desc.d ?? desc.w ?? 3);
      onClose();
      return;
    }
    const st = store.state;
    const objs = objectsFor(desc, {
      objects: st.objects,
      level: store.activeLevelObj(),
      wallT: st.build.wallT,
      at: vp.viewCenter(),
      nextName: (p, tk) => store.nextName(p, tk),
    });
    if (!objs.length) return;
    store.add(...objs);
    store.set({ tool: 'select' });
    onClose();
    vp.flash(
      objs.length > 1
        ? t('{n} objecten gemaakt en geselecteerd. Sleep ze met Verplaatsen (M) naar de goede plek.', { n: objs.length })
        : t('{name} gemaakt en geselecteerd. Sleep het met Verplaatsen (M) naar de goede plek; de maten pas je aan bij Eigenschappen.', {
            name: objs[0].name,
          }),
    );
  };

  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog describe">
        <h3>{t('Beschrijf wat je wilt maken')}</h3>
        <p className="muted small">
          {t('Typ in gewone woorden wat je wilt, met maten als je die weet. Bouwblok herkent meubels, muren, kamers, blokken en zuilen, plus kleuren en aantallen. Werkt zonder internet.')}
        </p>
        <input
          ref={input}
          className="describe-input"
          value={text}
          placeholder={t('bijv. tafel 2 x 1')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') make();
          }}
        />
        <div className={desc ? 'describe-result' : text.trim() ? 'describe-result warn' : 'describe-result muted'}>
          {desc
            ? `${t('Ik maak:')} ${summary(desc, vp)}`
            : text.trim()
              ? t('Dat herken ik (nog) niet. Probeer een woord als tafel, bank, kast, bed, stoel, muur, kamer, blok of zuil.')
              : t('Wat je typt, zie je hier terug.')}
        </div>
        <div className="describe-examples">
          <span className="muted small">{t('Voorbeelden:')}</span>
          {DESCRIBE_EXAMPLES.map((ex) => (
            <button key={ex} className="chip" onClick={() => setText(t(ex))}>
              {t(ex)}
            </button>
          ))}
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Annuleren')}</button>
          <button className="primary" disabled={!desc} onClick={make}>
            {t('Maken')}
          </button>
        </div>
      </div>
    </div>
  );
}
