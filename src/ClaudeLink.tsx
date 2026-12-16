// Knop "Claude" in de statusbalk: de koppeling met de Claude-app aan- en uitzetten,
// met uitleg hoe je de koppeling in de Claude-app instelt.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { linkStatus, onLinkChange, setLinkEnabled } from './engine/claudeLink';
import type { Viewport } from './engine/Viewport';
import { t } from './i18n';

type Entry = { command: string; args: string[]; env?: Record<string, string> };
const webEntry: Entry = { command: 'node', args: [typeof __MCP_SCRIPT__ === 'string' ? __MCP_SCRIPT__ : 'mcp/bouwblok-mcp.mjs'] };
const configText = (entry: Entry) => JSON.stringify({ mcpServers: { bouwblok: entry } }, null, 2);
const desktop = typeof window !== 'undefined' ? window.bouwblokDesktop : undefined;

export function ClaudeLinkButton({ vp }: { vp: Viewport | null }) {
  const status = useSyncExternalStore(onLinkChange, linkStatus);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [entry, setEntry] = useState<Entry>(webEntry);
  const [installed, setInstalled] = useState<string | null>(null);
  const config = () => configText(entry);

  useEffect(() => {
    if (open && desktop) void desktop.claudeConfig().then((c) => setEntry(c.entry));
  }, [open]);

  const install = async () => {
    if (!desktop) return;
    const r = await desktop.installClaude();
    if (r.ok) setInstalled(t('Gelukt! De koppeling staat in {file}. Sluit de Claude-app helemaal af (Windows: ook het icoon bij de klok; Mac: Claude → Stop) en start hem opnieuw.', { file: r.file }));
    else setInstalled(r.error);
  };

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open]);

  const label = status === 'connected' ? t('Claude gekoppeld') : status === 'waiting' ? t('Claude: wachten…') : t('Claude');
  return (
    <>
      <button className={`claude-btn ${status}`} onClick={() => setOpen(true)} title={t('Claude in Bouwblok laten werken via de Claude-app')}>
        <span className="dot" />
        {label}
      </button>
      {open && (
        <div className="dialog-back" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="dialog claude-dialog">
            <h3>{t('Claude laten meewerken')}</h3>
            <p className="small">
              {t('Met deze koppeling kan Claude in de Claude-app je ontwerp bekijken en dingen voor je tekenen: muren, kamers, ramen, meubels, daken. Je kunt Claude ook een foto van een plattegrond op papier geven; Claude zet die dan om naar een tekening en 3D-model. Alles wat Claude doet, zie je meteen en kun je ongedaan maken.')}
            </p>
            <div className={`claude-state ${status}`}>
              <span className="dot" />
              {status === 'connected'
                ? t('Gekoppeld. Geef Claude in de Claude-app een opdracht.')
                : status === 'waiting'
                  ? t('Wachten op de Claude-app… (is de koppeling daar ingesteld en draait de app?)')
                  : t('De koppeling staat uit.')}
            </div>
            {desktop && (
              <>
                <ol className="small claude-steps">
                  <li>{t('Eenmalig: zet de koppeling in de Claude-app. Dat kan Bouwblok voor je doen:')}</li>
                </ol>
                <div className="dialog-actions" style={{ justifyContent: 'flex-start', marginTop: 4 }}>
                  <button className="primary" onClick={() => void install()}>
                    {t('Automatisch instellen in de Claude-app')}
                  </button>
                </div>
                {installed && <p className="small">{installed}</p>}
                <p className="small muted">{t('Liever zelf? Open in de Claude-app Instellingen → Ontwikkelaar → Config bewerken en voeg dit toe:')}</p>
              </>
            )}
            {!desktop && (
              <ol className="small claude-steps">
                <li>{t('Eenmalig: zet de koppeling in de Claude-app. Open daar Instellingen → Ontwikkelaar → Config bewerken en voeg dit toe (of vraag Claude Code in deze map om het te doen):')}</li>
              </ol>
            )}
            <pre className="claude-config">{config()}</pre>
            <div className="dialog-actions" style={{ justifyContent: 'flex-start', marginTop: 4 }}>
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(config()).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  });
                }}
              >
                {copied ? t('Gekopieerd ✓') : t('Kopiëren')}
              </button>
            </div>
            <ol className="small claude-steps" start={2}>
              <li>{t('Start de Claude-app opnieuw. Bij een nieuw gesprek staat "bouwblok" dan bij de koppelingen.')}</li>
              <li>{t('Zet hieronder de koppeling aan. Bouwblok moet open blijven terwijl Claude werkt.')}</li>
            </ol>
            <div className="dialog-actions">
              <button onClick={() => setOpen(false)}>{t('Sluiten')}</button>
              {status === 'off' ? (
                <button className="primary" disabled={!vp} onClick={() => vp && setLinkEnabled(vp, true)}>
                  {t('Koppeling aanzetten')}
                </button>
              ) : (
                <button className="danger" onClick={() => vp && setLinkEnabled(vp, false)}>
                  {t('Koppeling uitzetten')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
