const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('music', {
  youtube: q => ipcRenderer.invoke('music-youtube', q),
  lyrics: meta => ipcRenderer.invoke('music-lyrics', meta),
  radio: q => ipcRenderer.invoke('music-radio', q),
  state: s => ipcRenderer.send('music-state', s),
  close: () => ipcRenderer.send('music-close'),
  log: m => ipcRenderer.send('music-log', m),
  favs: () => ipcRenderer.invoke('music-favs'),
  favAdd: st => ipcRenderer.invoke('music-fav-add', st),
  favRemove: url => ipcRenderer.invoke('music-fav-remove', url),
  countries: () => ipcRenderer.invoke('music-countries'),
  country: (code, tag) => ipcRenderer.invoke('music-country', { code, tag }),
  prefs: () => ipcRenderer.invoke('music-prefs'),
  minimize: () => ipcRenderer.send('music-minimize'),
  compact: on => ipcRenderer.send('music-compact', on),
  onCommand: fn => ipcRenderer.on('music-cmd', (e, c) => fn(c)),
});
