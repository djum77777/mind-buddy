const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('fixit', {
  load: () => ipcRenderer.invoke('fixit-load'),
  save: d => ipcRenderer.invoke('fixit-save', d),
  redraw: d => ipcRenderer.invoke('fixit-redraw', d),
  close: () => ipcRenderer.send('fixit-close'),
});
