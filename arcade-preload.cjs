const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('arcade', {
  info: () => ipcRenderer.invoke('info'),
  ask: text => ipcRenderer.invoke('ask', text),            // your Mind: trash talk only
  result: r => ipcRenderer.send('arcade-result', r),
  event: e => ipcRenderer.send('arcade-event', e),
  close: () => ipcRenderer.send('arcade-close'),
  weekly: () => ipcRenderer.invoke('arcade-weekly'),
  tts: (text, mood) => ipcRenderer.invoke('tts', { text, mood }),
  log: m => ipcRenderer.send('ui-log', '🕹️ ' + m),
  store: { load: () => ipcRenderer.invoke('arcade-store-load'), set: (k, v) => ipcRenderer.send('arcade-store-set', { k, v }) },   // levels and diary, kept with the buddy's memory (never a blocking call)   // the buddy's voice for short trash talk
  onGame: fn => ipcRenderer.on('arcade-game', (e, name) => fn(name)),
});
