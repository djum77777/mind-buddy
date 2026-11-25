const { contextBridge, ipcRenderer } = require('electron');
const on = ch => fn => ipcRenderer.on(ch, (e, d) => fn(d));
contextBridge.exposeInMainWorld('cele', {
  open: () => ipcRenderer.send('cele-open'),     // she clicked the big box
  later: () => ipcRenderer.send('cele-later'),   // keep it for later (the little box stays by the buddy)
  done: () => ipcRenderer.send('cele-done'),
  on: { reveal: on('cele-reveal'), opening: on('cele-opening') },
});
