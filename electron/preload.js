// Puente seguro entre el juego y Electron (actualizador y enlaces externos).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('d2native', {
    platform: 'electron',
    write: (rel, buf) => ipcRenderer.invoke('live-write', rel, buf),
    commit: (version, manifestBuf) => ipcRenderer.invoke('live-commit', version, manifestBuf),
    openExternal: (url) => ipcRenderer.invoke('open-external', url)
});
