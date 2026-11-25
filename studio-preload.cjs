const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('studio', {
  state: () => ipcRenderer.invoke('studio-state'),
  op: op => ipcRenderer.send('studio', { op }),
  on: fn => ipcRenderer.on('studio', (e, s) => fn(s)),
});
