// Eenvoudig uitklapmenu voor de bovenbalk.
import { useEffect, useRef, useState, type ReactNode } from 'react';

export interface MenuItem {
  label: string;
  onClick: () => void;
  hint?: string;
  title?: string;
  disabled?: boolean;
}

export function Menu({ label, items, title }: { label: ReactNode; items: (MenuItem | '-')[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button className={open ? 'menu-btn open' : 'menu-btn'} onClick={() => setOpen(!open)} title={title} aria-haspopup="menu" aria-expanded={open}>
        {label} <span className="caret">▾</span>
      </button>
      {open && (
        <div className="menu-list" role="menu">
          {items.map((it, i) =>
            it === '-' ? (
              <div className="menu-sep" key={i} />
            ) : (
              <button
                key={i}
                role="menuitem"
                disabled={it.disabled}
                title={it.title}
                onClick={() => {
                  setOpen(false);
                  it.onClick();
                }}
              >
                <span>{it.label}</span>
                {it.hint && <span className="menu-hint">{it.hint}</span>}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
