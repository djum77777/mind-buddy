const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('buddyMenu', { model: () => ipcRenderer.invoke('menu-model'), click: id => ipcRenderer.send('menu-click', id), close: () => ipcRenderer.send('menu-close') });
