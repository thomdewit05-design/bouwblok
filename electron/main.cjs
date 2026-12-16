// Bouwblok als desktopprogramma (Windows en Mac).
// Laadt de gebouwde app (dist/) via een eigen adres bouwblok://app, zodat alles
// offline werkt, en levert het koppelprogramma voor de Claude-app mee.
const { app, BrowserWindow, Menu, dialog, ipcMain, net, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');

const SCHEME = 'bouwblok';
const DIST = path.join(__dirname, '..', 'dist');

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

// Maar één Bouwblok tegelijk; een tweede keer openen (bijv. dubbelklik op een
// .bblok-bestand) gaat naar het venster dat al open is.
if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win = null;
let pendingFile = fileFromArgs(process.argv);

function fileFromArgs(argv) {
  return argv.slice(1).find((a) => /\.(bblok|json)$/i.test(a) && fs.existsSync(a)) ?? null;
}

function sendFile(file) {
  if (!file) return;
  if (!win || win.webContents.isLoading()) {
    pendingFile = file;
    return;
  }
  try {
    const text = fs.readFileSync(file, 'utf8');
    win.webContents.send('open-file', { name: path.basename(file).replace(/\.[^.]+$/, ''), text });
  } catch (e) {
    dialog.showErrorBox('Bouwblok', `Dit bestand kan ik niet openen:\n${file}\n\n${e.message}`);
  }
}

// ------------------------------------------------------------------ Claude-app

/** Hoe de Claude-app het koppelprogramma start: met Bouwblok zelf als Node. */
function mcpEntry() {
  const script = app.isPackaged
    ? path.join(process.resourcesPath, 'mcp', 'bouwblok-mcp.mjs')
    : path.join(__dirname, '..', 'build', 'mcp', 'bouwblok-mcp.mjs');
  return { command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: '1' } };
}

function claudeConfigFile() {
  const dir =
    process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Claude')
      : process.platform === 'darwin'
        ? path.join(os.homedir(), 'Library', 'Application Support', 'Claude')
        : path.join(os.homedir(), '.config', 'Claude');
  return path.join(dir, 'claude_desktop_config.json');
}

ipcMain.handle('claude:config', () => ({ entry: mcpEntry(), file: claudeConfigFile() }));

ipcMain.handle('claude:install', () => {
  const file = claudeConfigFile();
  let config = {};
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
    if (raw.trim()) {
      try {
        config = JSON.parse(raw);
      } catch {
        return { ok: false, error: `De instellingen van de Claude-app (${file}) zijn geen geldige JSON. Ik heb niets veranderd.` };
      }
    }
    fs.copyFileSync(file, `${file}.reserve`);
  }
  config.mcpServers = { ...(config.mcpServers || {}), bouwblok: mcpEntry() };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(config, null, 2));
  return { ok: true, file };
});

// ------------------------------------------------------------------ venster

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Bouwblok',
    backgroundColor: '#eef1f4',
    icon: path.join(__dirname, 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // Links naar buiten (bijv. uitleg) openen in de gewone browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${SCHEME}://`)) {
      e.preventDefault();
      if (/^https?:/.test(url)) shell.openExternal(url);
    }
  });
  win.webContents.on('did-finish-load', () => {
    const f = pendingFile;
    pendingFile = null;
    sendFile(f);
  });
  // Groot openen: Bouwblok heeft de ruimte nodig voor zijn werkbalken
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  win.loadURL(`${SCHEME}://app/index.html`);
}

function buildMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null); // Bouwblok heeft zijn eigen menu's
    return;
  }
  // Op de Mac hoort er een menubalk te zijn (Stoppen, Kopiëren/Plakken, …)
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: 'appMenu' },
      { role: 'editMenu' },
      { label: 'Beeld', submenu: [{ role: 'togglefullscreen' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
      { role: 'windowMenu' },
    ]),
  );
}

app.on('second-instance', (_e, argv) => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
  sendFile(fileFromArgs(argv));
});

// Mac: bestand geopend via Finder of op het Dock-icoon gesleept
app.on('open-file', (e, file) => {
  e.preventDefault();
  sendFile(file);
});

app.whenReady().then(() => {
  protocol.handle(SCHEME, (req) => {
    const { pathname } = new URL(req.url);
    const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      return new Response('Niet gevonden', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  buildMenu();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
