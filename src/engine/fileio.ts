// Opslaan en openen van .bblok-bestanden.
// In Chrome/Edge gebruiken we de echte bestandsdialoog (en kan Ctrl+S naar
// hetzelfde bestand schrijven). Elders valt het terug op downloaden/uploaden.
// In de latere desktopversie (Tauri) komt hier de native dialoog.
import { t } from '../i18n';
import { normalizePlans } from './plan';
import { normalizeAssets, normalizeGuides, normalizeLevels, normalizeList, normalizeViews, store } from './store';

const fileTypes = () => [{ description: t('Bouwblok-ontwerp'), accept: { 'application/json': ['.bblok'] } }];

// De File System Access API staat nog niet in de standaard TypeScript-types.
interface FileHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{ write(data: string | Blob): Promise<void>; close(): Promise<void> }>;
}
interface PickerWindow {
  showSaveFilePicker?: (opts: object) => Promise<FileHandle>;
  showOpenFilePicker?: (opts: object) => Promise<FileHandle[]>;
}
const win = window as unknown as PickerWindow;

let handle: FileHandle | null = null;

const stripExt = (name: string) => name.replace(/\.(bblok|json)$/i, '');
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';

export function serialize(): string {
  return JSON.stringify({ app: 'Bouwblok', version: 3, objects: store.state.objects, guides: store.state.guides, levels: store.state.levels, assets: store.usedAssets(), views: store.state.views, plans: store.state.plans }, null, 1);
}

export async function saveModel(saveAs = false): Promise<boolean> {
  const text = serialize();
  const suggested = `${store.state.fileName ?? t('Mijn ontwerp')}.bblok`;
  if (win.showSaveFilePicker) {
    try {
      if (!handle || saveAs) handle = await win.showSaveFilePicker({ suggestedName: suggested, types: fileTypes() });
      const w = await handle.createWritable();
      await w.write(text);
      await w.close();
      store.markSaved(stripExt(handle.name));
      return true;
    } catch (e) {
      if (isAbort(e)) return false;
      throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = suggested;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  store.markSaved(stripExt(suggested));
  return true;
}

export async function openModel(): Promise<boolean> {
  let file: File | null = null;
  let newHandle: FileHandle | null = null;
  if (win.showOpenFilePicker) {
    try {
      [newHandle] = await win.showOpenFilePicker({ types: fileTypes(), multiple: false });
      file = await newHandle.getFile();
    } catch (e) {
      if (isAbort(e)) return false;
      throw e;
    }
  } else {
    file = await pickFile();
  }
  if (!file) return false;

  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error(t('Dit bestand kan ik niet lezen. Is het wel een Bouwblok-bestand (.bblok)?'));
  }
  loadData(data, stripExt(file.name));
  handle = newHandle;
  return true;
}

/** Zet ingelezen ontwerpdata in de store (bestand of reservekopie). */
export function loadData(data: unknown, fileName: string | null) {
  const objects = (data as { objects?: unknown })?.objects;
  if (!Array.isArray(objects)) throw new Error(t('Dit is geen Bouwblok-bestand.'));
  const extra = data as { guides?: unknown; levels?: unknown; assets?: unknown; views?: unknown; plans?: unknown };
  store.load(
    normalizeList(objects),
    normalizeGuides(extra.guides),
    fileName,
    normalizeLevels(extra.levels),
    normalizeAssets(extra.assets),
    normalizeViews(extra.views),
    normalizePlans(extra.plans),
  );
}

/** Een voorbeeldproject openen (als nieuw, nog niet opgeslagen ontwerp). */
export function loadExample(data: { objects: unknown[]; levels: unknown; plans: unknown }, name: string) {
  handle = null;
  loadData(data, name);
}

export function newModel() {
  handle = null;
  store.load([], [], null);
}

/** Slaat iets anders dan een ontwerp op (export), met de echte dialoog waar dat kan. */
export async function saveBlob(blob: Blob, name: string, description: string, ext: string): Promise<boolean> {
  if (win.showSaveFilePicker) {
    try {
      const h = await win.showSaveFilePicker({
        suggestedName: name,
        types: [{ description, accept: { [blob.type || 'application/octet-stream']: [ext] } }],
      });
      const w = await h.createWritable();
      await w.write(blob);
      await w.close();
      return true;
    } catch (e) {
      if (isAbort(e)) return false;
      throw e;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return true;
}

/** Naam voor een export, gebaseerd op het ontwerp. */
export function exportName(ext: string) {
  return `${store.state.fileName ?? t('Mijn ontwerp')}${ext}`;
}

export function pickFile(accept = '.bblok,.json'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });
}
