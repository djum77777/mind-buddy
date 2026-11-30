import sys, os
d=sys.argv[1]
def patch(p, pairs):
    p=os.path.join(d,p); s=open(p).read()
    for o,n in pairs:
        assert s.count(o)==1,(p,o[:70],s.count(o)); s=s.replace(o,n)
    open(p,'w').write(s)
patch('main.js',[
 ("import { createHabits } from './lib/habits.js';",
  "import { createHabits } from './lib/habits.js';\nimport { openMemory, keepAwake, release as releaseMemory, requestTakeover, takeoverStatus, findGoogleDrive, writePointer, copyMemory, memoryFiles, FOLDER as MEM_FOLDER } from './lib/memory.js';"),
 ("const DATA = app.getPath('userData'); mkdirSync(DATA, { recursive: true }); LOGFILE = path.join(DATA, 'buddy.log'); log('--- Minds Buddy started ---');",
  "const LOCAL = app.getPath('userData'); mkdirSync(LOCAL, { recursive: true }); LOGFILE = path.join(LOCAL, 'buddy.log'); log('--- Minds Buddy started ---');\n"
  "// the buddy's memory: on this PC, or shared in her Google Drive (one PC awake with it at a time; see lib/memory.js)\n"
  "const mem = openMemory({ local: LOCAL, log }), DATA = mem.dir; let memLost = false;"),
 ("const TOKENS = path.join(DATA, 'google.bin');","const TOKENS = path.join(LOCAL, 'google.bin');                 // the Google sign-in is locked to this Windows account: stays on this PC"),
 ("const readJson = (n, d) => { try { return JSON.parse(readFileSync(jsonPath(n), 'utf8')); } catch { return d; } };\nconst writeJson = (n, v) => { try { writeFileSync(jsonPath(n), JSON.stringify(v)); } catch (_) {} };",
  "// window positions and size belong to each PC's screen: kept in local.json on this PC, never in the shared memory\n"
  "const LOCAL_KEYS = ['pos', 'scale', 'researchBounds'];\n"
  "const readJson = (n, d) => { let v; try { v = JSON.parse(readFileSync(jsonPath(n), 'utf8')); } catch { v = d; }\n"
  "  if (n === 'settings' && v && DATA !== LOCAL) try { Object.assign(v, JSON.parse(readFileSync(path.join(LOCAL, 'local.json'), 'utf8'))); } catch (_) {}\n  return v; };\n"
  "const writeJson = (n, v) => { try {\n"
  "  if (n === 'settings' && v && DATA !== LOCAL) { const loc = {}, rest = { ...v }; for (const k of LOCAL_KEYS) if (k in rest) { loc[k] = rest[k]; delete rest[k]; } writeFileSync(path.join(LOCAL, 'local.json'), JSON.stringify(loc)); v = rest; }\n"
  "  writeFileSync(jsonPath(n), JSON.stringify(v)); } catch (_) {} };"),
 ("app.on('before-quit', () => { quitting = true; timers.forEach(clearInterval); });",
  "app.on('before-quit', () => { quitting = true; timers.forEach(clearInterval); if (!memLost) try { releaseMemory(mem); } catch (_) {} });"),
 ("ipcMain.handle('ask', async (e, text) => {\n  text = String(text || '').trim().slice(0, 2000); if (!text) return null;",
  "ipcMain.handle('ask', async (e, text) => {\n  text = String(text || '').trim().slice(0, 2000); if (!text) return null;\n"
  "  if (text === TAKEOVER_YES) { takeOverHere(); return { text: 'On it! Asking your other PC to hand my memory over…', mood: 'happy', done: [] }; }\n"
  "  if (text === TAKEOVER_NO && mem.mode === 'guest') return { text: `Okay! I'm running on a copy for now: anything new here won't be saved until you wake me up here (menu › Settings › Memory).`, mood: 'calm', done: [] };"),
 ("    { label: '🚀 Start with Windows', type: 'checkbox',",
  "    memoryMenu(),\n    { label: '🚀 Start with Windows', type: 'checkbox',"),
 ("grp('⚙️ Settings', [g(/^🗣️ Voice/),","grp('⚙️ Settings', [g(/^☁️ Memory|^💻 Memory/), g(/^🗣️ Voice/),"),
 ("ipcMain.handle('store-get', (e, k) => ['pet'].includes(k) ? readJson(k, null) : null);",
  "ipcMain.handle('store-get', (e, k) => ['pet'].includes(k) ? readJson(k, null) : null);\n"
  "// the arcade's levels and game diary: in the memory files (they used to sit in the browser storage, which can't be synced)\n"
  "ipcMain.on('arcade-store-get', e => { e.returnValue = readJson('arcade', {}); });\n"
  "ipcMain.on('arcade-store-set', (e, { k, v }) => { const a = readJson('arcade', {}); a[String(k)] = String(v); writeJson('arcade', a); });"),
])
# memory: the cloud folder, hand-over between PCs, the menu
p=os.path.join(d,'main.js'); s=open(p).read()
block = r'''
// ---------- memory in Google Drive: one PC awake with it at a time ----------
const TAKEOVER_YES = '☁️ Wake me up here', TAKEOVER_NO = 'Not now';
let stopAwake = () => {};
function startMemory(){
  stopAwake = keepAwake(mem, {
    onTakeover: pc => { log('☁️ your other PC', pc, 'asked for my memory: handing over'); toUI('say', { text: `Moving over to your other PC (${pc})… see you there! 👋`, mood: 'happy', action: 'wave', silent: true }); setTimeout(() => app.quit(), 3500); },
    onLost: pc => { memLost = true; log('☁️ my memory is awake on', pc, 'now: stepping aside'); toUI('say', { text: `I'm awake on your other PC (${pc}) now. See you there! 👋`, mood: 'happy', action: 'wave', silent: true }); setTimeout(() => app.quit(), 5000); } });
  if (mem.mode === 'guest') setTimeout(() => toUI('say', { text: `My memory is awake on your other PC (${mem.owner}). Wake me up here instead? Your other PC saves and hands it over in a few seconds.`, mood: 'curious', action: 'think', proactive: true, choices: [TAKEOVER_YES, TAKEOVER_NO] }), 5000);
  if (mem.unreachable) setTimeout(() => toUI('say', { text: 'I can\'t reach my Google Drive folder right now, so I\'m using this PC\'s copy of my memory. Is Google Drive for desktop running?', mood: 'worried', silent: true }), 6000);
}
let takingOver = false;
function takeOverHere(){
  if (mem.mode !== 'guest' || takingOver) return; takingOver = true;
  requestTakeover(mem); log('☁️ asking', mem.owner, 'to hand my memory over'); const t0 = Date.now(); let told = false;
  const tick = () => { const st = takeoverStatus(mem);
    if (st.ready) { log('☁️ memory handed over: waking up here'); toUI('say', { text: 'Got it! Waking up with my memory… ✨', mood: 'beaming', silent: true }); setTimeout(() => { app.relaunch(); app.quit(); }, 1500); return; }
    if (st.waiting === 'sync' && !told) { told = true; toUI('say', { text: 'Your other PC handed over. Google Drive is bringing my latest memory here…', mood: 'calm', silent: true }); }
    if (Date.now() - t0 > 6 * 60_000) { takingOver = false; log('☁️ hand-over timed out', st); toUI('say', { text: st.waiting === 'sync' ? `Google Drive is still syncing (${st.missing.length} file(s)). Try again in a minute?` : 'Your other PC didn\'t answer. If it\'s off or asleep, I can wake up here in a few minutes: just ask again.', mood: 'worried', silent: true }); return; }
    setTimeout(tick, 3000); };
  setTimeout(tick, 3000);
}
function memoryMenu(){
  const where = mem.mode === 'cloud' ? '☁️ Memory: in Google Drive' : mem.mode === 'guest' ? `☁️ Memory: awake on ${mem.owner}` : '💻 Memory: on this PC';
  return { label: where, submenu: [
    { label: mem.mode === 'cloud' ? `Synced in ${mem.cloud} · this PC is awake with it` : mem.mode === 'guest' ? `Running on a copy: nothing new is saved until you wake me up here` : mem.unreachable ? `Google Drive folder not reachable: using this PC's copy` : 'Kept on this PC only', enabled: false },
    { type: 'separator' },
    ...(mem.mode === 'local' && !mem.unreachable ? [{ label: '☁️ Keep my memory in Google Drive…', click: () => setupDrive() }] : []),
    ...(mem.mode === 'guest' ? [{ label: '☁️ Wake me up here (take over from ' + mem.owner + ')', click: () => takeOverHere() }] : []),
    ...(mem.mode === 'cloud' ? [{ label: '📂 Open the memory folder', click: () => shell.openPath(mem.cloud) },
      { label: '💻 Stop syncing (keep a copy on this PC)', click: () => stopSync() }] : []),
  ] };
}
async function setupDrive(){
  let root = findGoogleDrive();
  if (!root) { const r = await dialog.showMessageBox({ type: 'question', buttons: ['Choose the folder…', 'Cancel'], defaultId: 0, message: 'I couldn\'t find Google Drive on this PC.', detail: 'Install Google Drive for desktop and sign in, or choose your "My Drive" folder yourself.' });
    if (r.response !== 0) return; const p = await dialog.showOpenDialog({ title: 'Choose your Google Drive "My Drive" folder', properties: ['openDirectory'] }); if (p.canceled || !p.filePaths[0]) return; root = p.filePaths[0]; }
  const dir = path.join(root, MEM_FOLDER); let useDrive = false;
  if (memoryFiles(dir).length) { const r = await dialog.showMessageBox({ type: 'question', buttons: ['Use the memory in Google Drive', 'Replace it with this PC\'s memory', 'Cancel'], defaultId: 0, cancelId: 2,
      message: 'Google Drive already has my memory (from your other PC).', detail: 'Choose "Use the memory in Google Drive" if you set me up on your other PC first. Replacing overwrites it with this PC\'s memory.' });
    if (r.response === 2) return; useDrive = r.response === 0; }
  writeJson('settings', settings); writeJson('profile', profile);
  const backup = path.join(LOCAL, 'before-drive-' + new Date().toISOString().slice(0, 10)); try { copyMemory(LOCAL, backup); } catch (e) { log('☁️ backup failed:', e.message); }
  if (!useDrive) { try { copyMemory(LOCAL, dir); } catch (e) { dialog.showErrorBox('Could not copy my memory', e.message); return; } }
  writePointer(LOCAL, { dir, since: Date.now() }); log('☁️ memory now lives in', dir, useDrive ? '(using the copy already there)' : '(copied from this PC)', '| backup:', backup);
  toUI('say', { text: 'Done! My memory now lives in your Google Drive (My Drive › Minds Buddy). Restarting to pick it up…', mood: 'beaming', silent: true });
  setTimeout(() => { app.relaunch(); app.quit(); }, 2500);
}
function stopSync(){
  try { copyMemory(mem.cloud, LOCAL); } catch (e) { dialog.showErrorBox('Could not copy my memory back', e.message); return; }
  writePointer(LOCAL, {}); log('☁️ stopped syncing: memory copied back to this PC');
  toUI('say', { text: 'Okay: my memory is back on this PC only. Restarting…', mood: 'calm', silent: true }); setTimeout(() => { app.relaunch(); app.quit(); }, 2500);
}
'''
o="const timers = [];\napp.on('before-quit'"
assert s.count(o)==1
s=s.replace(o, block+o)
# start it once the window is ready
o="  if (provider() !== 'mock') resolveMind().then(m => { mindName = m.name; toUI('info', info()); log('Mind:', m.name || m.mindId); })"
assert s.count(o)==1
s=s.replace(o,"  startMemory();\n"+o)
open(p,'w').write(s)

patch('arcade-preload.cjs',[
 ("  log: m => ipcRenderer.send('ui-log', '🕹️ ' + m),",
  "  log: m => ipcRenderer.send('ui-log', '🕹️ ' + m),\n  store: { getItem: k => { const v = (ipcRenderer.sendSync('arcade-store-get') || {})[k]; return v == null ? null : v; }, setItem: (k, v) => ipcRenderer.send('arcade-store-set', { k, v }) },   // levels and diary, kept with the buddy's memory"),
])
patch('renderer/arcade.js',[
 ("const A = window.arcade || mockArcade();",
  "const A = window.arcade || mockArcade();\n// levels and the game diary live with the buddy's memory (so they follow her to another PC); moved once from the old browser storage\n"
  "const STORE = (() => { const s = A.store; if (!s) return localStorage; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^arcade\\./.test(k) && s.getItem(k) == null) s.setItem(k, localStorage.getItem(k)); } } catch (_) {} return s; })();"),
 ("const getLv = n => { try { return clamp(Number(localStorage.getItem(lvKey(n))) || 2, 1, 5); } catch { return 2; } };","const getLv = n => { try { return clamp(Number(STORE.getItem(lvKey(n))) || 2, 1, 5); } catch { return 2; } };"),
 ("const setLv = (n, v) => { try { localStorage.setItem(lvKey(n), String(clamp(v, 1, 5))); } catch (_) {} };","const setLv = (n, v) => { try { STORE.setItem(lvKey(n), String(clamp(v, 1, 5))); } catch (_) {} };"),
 ("  const diary = AD.load(localStorage),","  const diary = AD.load(STORE),"),
 ("  AD.save(localStorage, AD.record(AD.load(localStorage),","  AD.save(STORE, AD.record(AD.load(STORE),"),
])
