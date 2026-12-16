// Automatische reservekopieën in de browserdatabase (IndexedDB), los van het
// tussentijds bewaren. Zo kun je terug naar een eerdere versie, ook als je
// per ongeluk iets weggooit of een ander bestand opent.
import { serialize } from './fileio';
import { store } from './store';

export interface Backup {
  id: number;
  time: number;
  name: string | null;
  objects: number;
  data: string;
}
export type BackupInfo = Omit<Backup, 'data'>;

const DB = 'bouwblok-backups';
const STORE = 'versions';
const MAX = 30;
const EVERY_MS = 3 * 60 * 1000;

let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function done<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode: IDBTransactionMode) {
  return (await db()).transaction(STORE, mode).objectStore(STORE);
}

let last: string | null = null;

/** De gegevens van de nieuwste reservekopie (om dubbele te voorkomen). */
async function newest(): Promise<string> {
  const os = await tx('readonly');
  return new Promise((resolve, reject) => {
    const req = os.openCursor(null, 'prev');
    req.onsuccess = () => resolve((req.result?.value as Backup | undefined)?.data ?? '');
    req.onerror = () => reject(req.error);
  });
}

/** Maakt een reservekopie als er iets is veranderd sinds de vorige. */
export async function backupNow(): Promise<boolean> {
  if (store.state.objects.length === 0) return false;
  const data = serialize();
  try {
    last ??= await newest();
    if (data === last) return false;
    const os = await tx('readwrite');
    await done(os.add({ time: Date.now(), name: store.state.fileName, objects: store.state.objects.length, data }));
    last = data;
    // Oudste weggooien
    const keys = (await done(os.getAllKeys())) as number[];
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) os.delete(k);
    return true;
  } catch {
    return false; // geen IndexedDB (bijv. privévenster): dan maar zonder
  }
}

export async function listBackups(): Promise<BackupInfo[]> {
  try {
    const all = (await done((await tx('readonly')).getAll())) as Backup[];
    return all.map(({ data: _d, ...info }) => info).sort((a, b) => b.time - a.time);
  } catch {
    return [];
  }
}

export async function getBackup(id: number): Promise<Backup | undefined> {
  return (await done((await tx('readonly')).get(id))) as Backup | undefined;
}

let timer = 0;
/** Start het automatisch maken van reservekopieën (elke paar minuten). */
export function startBackups() {
  if (timer) return;
  // De eerste meteen, zodat de toestand bij het opstarten er ook bij zit
  void backupNow();
  timer = window.setInterval(() => void backupNow(), EVERY_MS);
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void backupNow();
  });
}
