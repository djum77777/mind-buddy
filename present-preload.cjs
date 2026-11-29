const { contextBridge, ipcRenderer } = require('electron');
const on = ch => fn => ipcRenderer.on(ch, (e, d) => fn(d));
contextBridge.exposeInMainWorld('present', {
  ctl: op => ipcRenderer.send('present-ctl', op),
  on: { init: on('present-init'), slide: on('present-slide'), reveal: on('present-reveal'), caption: on('present-caption'), hot: on('present-hot'),
    wear: on('present-wear'), radio: on('present-radio'), paused: on('present-paused'), end: on('present-end') },
});
