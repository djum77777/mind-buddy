const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('showoff', { state: () => ipcRenderer.invoke('showoff-state'), op: o => ipcRenderer.send('showoff', o), on: fn => ipcRenderer.on('showoff', (e, d) => fn(d)) });
