// Koppeling met de Claude-app: het koppelprogramma (mcp/bouwblok-mcp.mjs) dat de
// Claude-app start, luistert op deze computer op een vaste poort. Bouwblok maakt
// daar verbinding mee als je de koppeling aanzet, voert Claude's opdrachten uit en
// stuurt het antwoord terug. Er gaat niets over internet: alleen 127.0.0.1.
import { CmdError, runCommand } from './claudeCommands';
import { t } from '../i18n';
import type { Viewport } from './Viewport';

export const LINK_PORT = 47321;
const KEY = 'bouwblok-claude-link';

export type LinkStatus = 'off' | 'waiting' | 'connected';

let status: LinkStatus = 'off';
let ws: WebSocket | null = null;
let timer = 0;
let vpRef: Viewport | null = null;
const listeners = new Set<() => void>();
let lastAction = '';
let delay = 3000; // groeit tot 10 s zolang de Claude-app er niet is

export const linkStatus = () => status;
export const linkLastAction = () => lastAction;
export function onLinkChange(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
function setStatus(s: LinkStatus) {
  status = s;
  listeners.forEach((fn) => fn());
}

/** Aan of uit; de keuze wordt onthouden. */
export function setLinkEnabled(vp: Viewport, on: boolean) {
  localStorage.setItem(KEY, on ? '1' : '0');
  vpRef = vp;
  if (on) connect();
  else {
    clearTimeout(timer);
    ws?.close();
    ws = null;
    setStatus('off');
  }
}

/** Bij het opstarten: weer verbinden als de koppeling de vorige keer aan stond. */
export function restoreLink(vp: Viewport) {
  vpRef = vp;
  if (localStorage.getItem(KEY) === '1') connect();
}

function connect() {
  clearTimeout(timer);
  if (ws && ws.readyState <= 1) return;
  if (status !== 'connected') setStatus('waiting');
  let sock: WebSocket;
  try {
    sock = new WebSocket(`ws://127.0.0.1:${LINK_PORT}`);
  } catch {
    retry();
    return;
  }
  ws = sock;
  sock.onopen = () => {
    delay = 3000;
    sock.send(JSON.stringify({ hello: 'bouwblok' }));
    setStatus('connected');
    vpRef?.flash(t('Claude is gekoppeld. Geef in de Claude-app een opdracht, bijv. "teken een huis van 8 bij 6 met twee slaapkamers".'));
  };
  sock.onclose = () => {
    if (ws === sock) ws = null;
    if (localStorage.getItem(KEY) === '1') {
      setStatus('waiting');
      retry();
    }
  };
  sock.onerror = () => sock.close();
  sock.onmessage = (e) => void handle(sock, e.data);
}

function retry() {
  clearTimeout(timer);
  timer = window.setTimeout(connect, delay);
  delay = Math.min(10000, delay + 1000);
}

async function handle(sock: WebSocket, raw: unknown) {
  let msg: { id?: unknown; cmd?: unknown; args?: unknown };
  try {
    msg = JSON.parse(String(raw));
  } catch {
    return;
  }
  if (typeof msg.cmd !== 'string') return;
  const reply = (body: object) => sock.readyState === 1 && sock.send(JSON.stringify({ id: msg.id, ...body }));
  if (!vpRef) return reply({ ok: false, error: 'Bouwblok is nog niet klaar met opstarten.' });
  try {
    const res = await runCommand(vpRef, msg.cmd, (msg.args ?? {}) as Record<string, unknown>);
    lastAction = msg.cmd;
    listeners.forEach((fn) => fn());
    if (msg.cmd !== 'ontwerp_bekijken' && msg.cmd !== 'bibliotheek' && msg.cmd !== 'schermafbeelding') vpRef.flash(`Claude: ${res.text}`);
    reply({ ok: true, ...res });
  } catch (e) {
    const known = e instanceof CmdError;
    reply({ ok: false, error: known ? e.message : `Er ging iets mis in Bouwblok: ${(e as Error).message}` });
  }
}
