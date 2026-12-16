// Het kleine stukje dat de app (in het venster) met het desktopprogramma laat praten.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bouwblokDesktop', {
  platform: process.platform,
  /** Hoe de Claude-app het koppelprogramma moet starten, en waar zijn instellingen staan. */
  claudeConfig: () => ipcRenderer.invoke('claude:config'),
  /** De koppeling in de instellingen van de Claude-app zetten. */
  installClaude: () => ipcRenderer.invoke('claude:install'),
  /** Wordt aangeroepen als iemand een .bblok-bestand met Bouwblok opent. */
  onOpenFile: (fn) => {
    const listener = (_e, file) => fn(file);
    ipcRenderer.on('open-file', listener);
    return () => ipcRenderer.removeListener('open-file', listener);
  },
});
