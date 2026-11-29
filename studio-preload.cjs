const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('studio', {
  state: () => ipcRenderer.invoke('studio-state'),
  op: (op, want) => ipcRenderer.send('studio', { op, want }),
  on: fn => ipcRenderer.on('studio', (e, s) => fn(s)),
});
