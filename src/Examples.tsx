// Venster "Voorbeeldprojecten": een kant-en-klaar ontwerp openen.
import { useEffect } from 'react';
import { EXAMPLES, type ExampleProject } from './engine/examples';
import { t } from './i18n';

/** Kleine schets van het voorbeeld (bovenaanzicht van de muren). */
function Thumb({ ex }: { ex: ExampleProject }) {
  const data = ex.build();
  const plan = data.plans[data.levels[0].id];
  const pts = plan.walls.flatMap((w) => [w.a, w.b]);
  const x0 = Math.min(...pts.map((p) => p[0])) - 0.6;
  const x1 = Math.max(...pts.map((p) => p[0])) + 0.6;
  const z0 = Math.min(...pts.map((p) => p[1])) - 0.6;
  const z1 = Math.max(...pts.map((p) => p[1])) + 0.6;
  const items = data.objects.filter((o) => o.kind === 'furniture' && (o.level ?? 'L0') === data.levels[0].id && o.x > x0 && o.x + o.w < x1 && o.z > z0 && o.z + o.d < z1);
  return (
    <svg viewBox={`${x0} ${z0} ${x1 - x0} ${z1 - z0}`} className="example-thumb" aria-hidden>
      {items.map((o) => (
        <rect
          key={o.id}
          x={o.x}
          y={o.z}
          width={o.w}
          height={o.d}
          transform={`rotate(${(-o.rot * 180) / Math.PI} ${o.x + o.w / 2} ${o.z + o.d / 2})`}
          fill="#e8e3d8"
          stroke="#a09887"
          strokeWidth={0.04}
        />
      ))}
      {plan.walls.map((w) => (
        <line key={w.id} x1={w.a[0]} y1={w.a[1]} x2={w.b[0]} y2={w.b[1]} stroke="#34383d" strokeWidth={w.t} strokeLinecap="square" />
      ))}
    </svg>
  );
}

export function ExamplesDialog({ onPick, onClose }: { onPick: (ex: ExampleProject) => void; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  return (
    <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog examples">
        <h3>{t('Voorbeeldprojecten')}</h3>
        <p className="muted small">
          {t('Open een kant-en-klaar ontwerp om te zien hoe het gemaakt is, of om zelf verder te bouwen. Je huidige ontwerp wordt eerst als reservekopie bewaard.')}
        </p>
        <div className="example-list">
          {EXAMPLES.map((ex) => (
            <button key={ex.id} className="example-card" onClick={() => onPick(ex)}>
              <Thumb ex={ex} />
              <strong>{t(ex.name)}</strong>
              <span className="muted small">{t(ex.description)}</span>
            </button>
          ))}
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Annuleren')}</button>
        </div>
      </div>
    </div>
  );
}
