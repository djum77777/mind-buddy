const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('research', {
  state: () => ipcRenderer.invoke('research-state'),
  op: (op, data) => ipcRenderer.send('research-op', { op, ...(data || {}) }),
  on: fn => ipcRenderer.on('research', (e, s) => fn(s)),
});
