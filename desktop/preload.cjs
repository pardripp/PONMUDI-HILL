// The only things the game page may ask the program for
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'), setFullscreen: (on) => ipcRenderer.send('set-fullscreen', !!on), isFullscreen: () => ipcRenderer.invoke('is-fullscreen'),
  onFullscreen: (fn) => ipcRenderer.on('fullscreen', (_, on) => fn(on)),
});
