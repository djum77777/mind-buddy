import sys, os
d=sys.argv[1]
def patch(p, pairs):
    p=os.path.join(d,p); s=open(p).read()
    for o,n in pairs:
        assert s.count(o)==1,(p,o[:70],s.count(o)); s=s.replace(o,n)
    open(p,'w').write(s)
patch('arcade-preload.cjs',[
 ("  store: { getItem: k => { const v = (ipcRenderer.sendSync('arcade-store-get') || {})[k]; return v == null ? null : v; }, setItem: (k, v) => ipcRenderer.send('arcade-store-set', { k, v }) },   // levels and diary, kept with the buddy's memory",
  "  store: { load: () => ipcRenderer.invoke('arcade-store-load'), set: (k, v) => ipcRenderer.send('arcade-store-set', { k, v }) },   // levels and diary, kept with the buddy's memory (never a blocking call)"),
])
patch('main.js',[
 ("ipcMain.on('arcade-store-get', e => { e.returnValue = readJson('arcade', {}); });",
  "ipcMain.handle('arcade-store-load', () => readJson('arcade', {}));"),
])
patch('renderer/arcade.js',[
 ("const STORE = (() => { const s = A.store; if (!s) return localStorage; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^arcade\\./.test(k) && s.getItem(k) == null) s.setItem(k, localStorage.getItem(k)); } } catch (_) {} return s; })();",
  "// loaded without blocking: if the buddy doesn't answer within 1.5 s, the old browser storage is used and the game still opens\n"
  "let STORE = localStorage;\n"
  "const STORE_READY = (async () => { if (!A.store?.load) return; try { const data = await Promise.race([A.store.load(), new Promise((_, no) => setTimeout(() => no(new Error('no answer')), 1500))]) || {};\n"
  "    const mem = { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); A.store.set(k, String(v)); } };\n"
  "    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^arcade\\./.test(k) && !(k in data)) mem.setItem(k, localStorage.getItem(k)); } } catch (_) {}\n"
  "    STORE = mem; } catch (e) { A.log?.('levels from the browser storage this time (' + e.message + ')'); } })();"),
 ("async function startGame(name){\n","async function startGame(name){\n  await STORE_READY;\n"),
])
