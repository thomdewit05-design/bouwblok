// Venster "Eerdere versies": de automatische reservekopieën bekijken en terugzetten.
import { useEffect, useState } from 'react';
import { backupNow, getBackup, listBackups, type BackupInfo } from './engine/backups';
import { loadData } from './engine/fileio';
import { getLang, t } from './i18n';

function when(time: number) {
  const d = new Date(time);
  const loc = getLang() === 'en' ? 'en-GB' : 'nl-NL';
  const today = new Date().toDateString() === d.toDateString();
  const clock = d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  if (today) return t('vandaag {time}', { time: clock });
  return `${d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })} ${clock}`;
}

export function VersionsDialog({ onClose, onRestored }: { onClose: () => void; onRestored: (msg: string) => void }) {
  const [list, setList] = useState<BackupInfo[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void listBackups().then(setList);
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const restore = async (b: BackupInfo) => {
    if (!confirm(t('Het ontwerp van {time} terugzetten? Wat je nu hebt, wordt eerst als reservekopie bewaard.', { time: when(b.time) }))) return;
    setBusy(true);
    try {
      await backupNow();
      const full = await getBackup(b.id);
      if (!full) throw new Error(t('Deze versie is niet meer te vinden.'));
      loadData(JSON.parse(full.data), full.name);
      onRestored(t('Versie van {time} teruggezet.', { time: when(b.time) }));
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <div className="dialog-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-label={t('Eerdere versies')}>
        <h3>{t('Eerdere versies')}</h3>
        <p className="muted small">
          {t('Bouwblok bewaart elke paar minuten vanzelf een kopie van je ontwerp op deze computer (de laatste 30). Zet er een terug als je iets kwijt bent.')}
        </p>
        <div className="versions">
          {list === null ? (
            <p className="empty small">{t('Laden…')}</p>
          ) : list.length === 0 ? (
            <p className="empty small">{t('Nog geen reservekopieën. De eerste komt zodra je iets tekent.')}</p>
          ) : (
            list.map((b) => (
              <div className="version" key={b.id}>
                <div>
                  <b>{when(b.time)}</b>
                  <div className="muted small">
                    {b.name ?? t('Naamloos')} · {b.objects === 1 ? t('1 object') : t('{n} objecten', { n: b.objects })}
                  </div>
                </div>
                <button disabled={busy} onClick={() => void restore(b)}>
                  {t('Terugzetten')}
                </button>
              </div>
            ))
          )}
        </div>
        <div className="dialog-actions">
          <button onClick={onClose}>{t('Sluiten')}</button>
        </div>
      </div>
    </div>
  );
}
