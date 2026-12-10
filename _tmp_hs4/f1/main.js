// Minds Buddy — a fun talking-head desk buddy for Windows, powered by your Mind.
import { app, BrowserWindow, ipcMain, globalShortcut, powerMonitor, screen, clipboard, Menu, shell, session, safeStorage, dialog, Tray, nativeImage } from 'electron';
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, statSync, renameSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askMind, mockReply, provider, resolveMind, onLateReply, askDrawingMind, askNamedMind } from './lib/minds.js';
import { execFile } from 'node:child_process';
import { FEATURES, readmeCandidates, dropRepeats, slidesPrompt, parseSlides, commitCandidates, slideArtMessage, autoImage, imageFile, editable, cleanEdit, applyEdits, revisePrompt, parseRevision, combinePrompt, scenePrompt, parseScene, layoutOf, iconKey, iconMessage, SYNC_INSTRUCTION } from './lib/showoff.js';
import { createBrain, fmtTime, parseTags } from './lib/brain.js';
import { createGoogle } from './lib/google.js';
import { createWinWatch } from './lib/winwatch.js';
import { createTimeline, createReminders } from './lib/store.js';
import { createInitiative, LEVELS } from './lib/initiative.js';
import { createMusic } from './lib/music.js';
import { relayStream } from './lib/streamproxy.js';
import { createHabits } from './lib/habits.js';
import { browseIntent, BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT, ALLOW, DENY, CONFIRM_YES, CONFIRM_NO, HANDOVER_DONE, STOP as BROWSE_STOP, STOP_RE as BROWSE_STOP_RE, SNAPSHOT_JS, stepPrompt, parseStep, guard, hostOf, baseSite, siteIn } from './lib/browse.js';
import { openMemory, keepAwake, release as releaseMemory, requestTakeover, takeoverStatus, findGoogleDrive, writePointer, copyMemory, memoryFiles, FOLDER as MEM_FOLDER } from './lib/memory.js';
import { parseDream, dreamPrompt, dreamFormatPart } from './lib/dreamspec.js';
import { promisedReminder, aboutMeetings, scheduleQuestion, parseSchedule, meetingReminders, splitRemind, setNote } from './lib/remindkit.js';
import { createFocus } from './lib/focus.js';
import { researchIntent, pageAsk, researchPrompt, parseResearch, spokenSummary, RESEARCH_YES, RESEARCH_NO } from './lib/research.js';
import { kindOf, WX, cityIn, geocode, current as wxCurrent, cityQuestion, parseCity } from './lib/weather.js';
import { presentationScript, wantsPresentation, PRESENT_END } from './lib/presentation.js';
import { createEvolution, evolutionPrompt, parseEvolution, ideasMarkdown, GAMES as EVO_GAMES, blindboxPrompt, parseBlindbox, localBlindbox, RARITY, costumeBriefPrompt, parseCostumeBrief, costumeImagePrompt, costumeDrawMessage } from './lib/evolution.js';
await import('./renderer/arcade-design.js');                      // the arcade's twists, so weekly quests only use real ones
const TWISTS = globalThis.ArcadeDesign.TWISTS;
import http from 'node:http';

const DIR = path.dirname(fileURLToPath(import.meta.url));
// ---------- settings (.env next to the app) ----------
function loadEnv(file){
  if (!existsSync(file)) return false;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)){
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/); if (!m) continue;
    let v = m[2].trim(); if (/^["']/.test(v)) v = v.slice(1, v.lastIndexOf(v[0]) > 0 ? v.lastIndexOf(v[0]) : undefined); else v = v.replace(/\s+#.*$/, '').trim();
    if (process.env[m[1]] && process.env[m[1]] !== v && v) console.log(`[buddy] note: ${m[1]} is also set in Windows; using the one from .env`);
    if (v || !(m[1] in process.env)) process.env[m[1]] = v;   // .env wins over old Windows variables
  }
  return true;
}
const hadEnv = loadEnv(path.join(DIR, '.env'));
const E = process.env;
const IDLE_MIN = Number(E.IDLE_MINUTES || 5), DOZE_MIN = Number(E.DOZE_MINUTES ?? 5), ALERT_MIN = Number(E.MEETING_ALERT_MINUTES || 10);
let LOGFILE = null;
const log = (...a) => { const line = `${new Date().toLocaleString()} [buddy] ${a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')}`; console.log(line);
  if (LOGFILE) try { if (existsSync(LOGFILE) && statSync(LOGFILE).size > 1_000_000) renameSync(LOGFILE, LOGFILE + '.old'); appendFileSync(LOGFILE, line + '\n'); } catch (_) {} };

if (!app.requestSingleInstanceLock()) app.quit();
app.setAppUserModelId('ai.minds.buddy');
const LOCAL = app.getPath('userData'); mkdirSync(LOCAL, { recursive: true }); LOGFILE = path.join(LOCAL, 'buddy.log'); log('--- Minds Buddy started ---');
// the buddy's memory: on this PC, or shared in her Google Drive (one PC awake with it at a time; see lib/memory.js)
const mem = openMemory({ local: LOCAL, log }), DATA = mem.dir; let memLost = false;

// ---------- parts ----------
const timeline = createTimeline(DATA, { days: Number(E.TIMELINE_DAYS || 3), ignoreApps: E.IGNORE_APPS, ignoreTitles: E.IGNORE_TITLES });
const reminders = createReminders(DATA);
const winwatch = createWinWatch({ log });
const TOKENS = path.join(LOCAL, 'google.bin');                 // the Google sign-in is locked to this Windows account: stays on this PC
const google = createGoogle({
  clientId: E.GOOGLE_CLIENT_ID, clientSecret: E.GOOGLE_CLIENT_SECRET, log,
  saveTokens: t => { if (!t) { try { writeFileSync(TOKENS, ''); } catch (_) {} return; }
    const s = JSON.stringify(t); writeFileSync(TOKENS, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(s) : Buffer.from(s)); },
  loadTokens: () => { if (!existsSync(TOKENS)) return null; const b = readFileSync(TOKENS); if (!b.length) return null;
    return JSON.parse(safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(b) : b.toString()); },
});
let mindName = null, current = null, quiet = false, handsfree = (E.HANDS_FREE || '').toLowerCase() === 'on';
// small JSON stores in %APPDATA%\minds-buddy: settings (size, position, sounds), pet (needs, level, wardrobe), profile (facts it remembers)
const jsonPath = n => path.join(DATA, n + '.json');
// window positions and size belong to each PC's screen: kept in local.json on this PC, never in the shared memory
const LOCAL_KEYS = ['pos', 'scale', 'researchBounds'];
const readJson = (n, d) => { let v; try { v = JSON.parse(readFileSync(jsonPath(n), 'utf8')); } catch { v = d; }
  if (n === 'settings' && v && DATA !== LOCAL) try { Object.assign(v, JSON.parse(readFileSync(path.join(LOCAL, 'local.json'), 'utf8'))); } catch (_) {}
  return v; };
const writeJson = (n, v) => { try {
  if (n === 'settings' && v && DATA !== LOCAL) { const loc = {}, rest = { ...v }; for (const k of LOCAL_KEYS) if (k in rest) { loc[k] = rest[k]; delete rest[k]; } writeFileSync(path.join(LOCAL, 'local.json'), JSON.stringify(loc)); v = rest; }
  writeFileSync(jsonPath(n), JSON.stringify(v)); } catch (_) {} };
const settings = readJson('settings', { scale: 1, sounds: true });
const profile = readJson('profile', { facts: [] });
const habits = createHabits({ read: () => readJson('habits', null), write: v => writeJson('habits', v) });
const evo = createEvolution({ read: () => readJson('evolution', null), write: v => writeJson('evolution', v) });
let petNote = '';
// what you told me you love: your Mind can bring it up, and the dreams are about it
if (!settings.likesSeeded) { const f = 'Loves travelling, adventures, walking her white Maltese, sitting in cafés and hiking mountains';
  if (!profile.facts.includes(f)) { profile.facts.push(f); writeJson('profile', profile); } settings.likesSeeded = true; writeJson('settings', settings); }
// friendly app names for the note to your Mind ("WINWORD" → "Word")
const APP_NAMES = { winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', olk: 'Outlook', chrome: 'Chrome', msedge: 'Edge', firefox: 'Firefox', code: 'VS Code', cursor: 'Cursor',
  teams: 'Teams', 'ms-teams': 'Teams', zoom: 'Zoom', spotify: 'Spotify', notepad: 'Notepad', explorer: 'File Explorer', slack: 'Slack', discord: 'Discord', whatsapp: 'WhatsApp', telegram: 'Telegram', acrobat: 'Acrobat', notion: 'Notion', figma: 'Figma' };
const appName = a => APP_NAMES[String(a || '').toLowerCase()] || String(a || '');
const ask = (alias, text) => provider() === 'mock' ? mockReply(text) : askMind('minds-buddy-' + alias, text);
const brain = createBrain({ ask, google, reminders, log, name: () => mindName,
  activity: () => current && !timeline.paused() ? (/^(on|1|true|yes)$/i.test(E.SHARE_TITLES || '') ? `${current.app} — "${current.title.slice(0, 80)}"` : appName(current.app)) : '',
  extra: () => [petNote, hereNote(), profile.facts.length ? 'Things you remember about the user: ' + profile.facts.slice(-25).join('; ') + '.' : ''].filter(Boolean).join(' '),
  remember: f => { f = f.trim(); if (f && !profile.facts.some(x => x.toLowerCase() === f.toLowerCase())) { profile.facts.push(f); profile.facts = profile.facts.slice(-40); writeJson('profile', profile); log('remembered:', f); } },
  confirm: q => confirmAsk(q) });

// ---------- window ----------
let win;
const W = 280, H = 360;
const SIZES = { Small: .7, Medium: 1, Large: 1.35, 'Extra large': 1.75 };
let scale = Math.min(2, Math.max(.55, Number(settings.scale) || 1));
function createWindow(){
  const wa = screen.getPrimaryDisplay().workArea, w = Math.round(W * scale), h = Math.round(H * scale);
  const saved = settings.pos && screen.getAllDisplays().some(d => { const a = d.workArea; return settings.pos.x > a.x - w / 2 && settings.pos.x < a.x + a.width - w / 2 && settings.pos.y > a.y - h && settings.pos.y < a.y + a.height - h / 3; });
  win = new BrowserWindow({ width: w, height: h, x: saved ? settings.pos.x : wa.x + wa.width - w - 16, y: saved ? settings.pos.y : wa.y + wa.height - h - 8,
    transparent: true, frame: false, resizable: false, skipTaskbar: true, hasShadow: false, alwaysOnTop: true, focusable: true, show: false,
    webPreferences: { preload: path.join(DIR, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.setAlwaysOnTop(true, 'floating');
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(DIR, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.showInactive());
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(scale));
  win.on('resize', () => { const b = win.getBounds(), w = Math.round(W * scale), h = Math.round(H * scale); if (b.width !== w || b.height !== h) win.setBounds({ x: b.x, y: b.y, width: w, height: h }); });
  let posT = null; win.on('move', () => { clearTimeout(posT); posT = setTimeout(() => { if (!flinging && !walking) { const [x, y] = win.getPosition(); settings.pos = { x, y }; writeJson('settings', settings); } }, 600); });
}
// Move without letting Windows grow the window: at 125%/150% display scaling, setPosition() adds a pixel each move,
// so the bubble kept getting wider while dragging. setBounds with the size locked fixes that.
function moveTo(x, y){ if (!alive()) return; win.setBounds({ x: Math.round(x), y: Math.round(y), width: Math.round(W * scale), height: Math.round(H * scale) }); }
function setScale(k){
  k = Math.min(2, Math.max(.55, Math.round(k * 100) / 100)); if (k === scale) return;
  const b = win.getBounds(), w = Math.round(W * k), h = Math.round(H * k), wa = workAreaFor(b);
  // keep the buddy's feet where they were (anchor bottom-centre), but always inside the screen
  const x = Math.max(wa.x - w * .15, Math.min(wa.x + wa.width - w * .85, Math.round(b.x + b.width / 2 - w / 2)));
  const y = Math.max(wa.y - h * .3, Math.min(wa.y + wa.height - h + 8, b.y + b.height - h));
  scale = k;                                    // set first, so the size guard doesn't snap it back
  win.setResizable(true); win.setBounds({ x, y, width: w, height: h }); win.setResizable(false);
  win.webContents.setZoomFactor(k); settings.scale = k; settings.pos = { x, y }; writeJson('settings', settings);
  setTimeout(() => { if (!win.isVisible()) win.showInactive(); win.webContents.invalidate(); toUI('scale', k); }, 60);
}
ipcMain.on('scale-by', (e, d) => setScale(scale * (d > 0 ? 1.08 : 1 / 1.08)));

// ---------- flick physics: throw it and it bounces off the screen edges ----------
let flinging = false, walking = false;
function workAreaFor(b){ return screen.getDisplayMatching(b).workArea; }
ipcMain.on('fling', (e, { vx, vy }) => {
  if (flinging) return; flinging = true;
  let [x, y] = win.getPosition(); const b0 = win.getBounds(), wa = workAreaFor(b0), w = b0.width, h = b0.height;
  const top = wa.y - Math.round(130 * scale), floor = wa.y + wa.height - h + Math.round(8 * scale);   // head can touch the top edge; feet stand on the taskbar
  vx = Math.max(-60, Math.min(60, vx)); vy = Math.max(-60, Math.min(60, vy));
  let frames = 0, bumps = 0;
  const t = setInterval(() => {
    frames++; vy += 1.1; x += vx; y += vy; let hit = null;
    if (x < wa.x - w * .18) { x = wa.x - w * .18; vx = -vx * .65; hit = 'left'; }
    if (x > wa.x + wa.width - w * .82) { x = wa.x + wa.width - w * .82; vx = -vx * .65; hit = 'right'; }
    if (y < top) { y = top; vy = -vy * .6; hit = 'top'; }
    if (y > floor) { y = floor; vy = Math.abs(vy) > 4 ? -vy * .5 : 0; vx *= .82; if (Math.abs(vy) > 4) hit = 'floor'; }
    if (hit && bumps++ < 12) toUI('bump', { side: hit, speed: Math.hypot(vx, vy) });
    moveTo(x, y);
    if ((y >= floor && Math.abs(vx) < .6 && vy === 0) || frames > 420){ clearInterval(t); flinging = false; toUI('landed', { bumps });
      settings.pos = { x: Math.round(x), y: Math.round(y) }; writeJson('settings', settings); }
  }, 16);
});
// ---------- strolls: walk along the taskbar (and peek in from the edge) ----------
ipcMain.on('walk', (e, { dx, peek }) => {
  if (flinging || walking) return; walking = true;
  const b = win.getBounds(), wa = workAreaFor(b), home = { x: b.x, y: b.y };
  let target = peek ? (b.x + b.width / 2 > wa.x + wa.width / 2 ? wa.x + wa.width - b.width * .45 : wa.x - b.width * .55) : Math.max(wa.x, Math.min(wa.x + wa.width - b.width, b.x + dx));
  const steps = Math.max(20, Math.round(Math.abs(target - b.x) / 3)); let i = 0, back = false;
  toUI('walking', { dir: Math.sign(target - b.x) || 1, peek });
  const t = setInterval(() => {
    i++; const from = back ? target : home.x, to = back ? home.x : target, p = Math.min(1, i / steps);
    moveTo(from + (to - from) * p, home.y);
    if (p >= 1){
      if (!back) { back = true; i = 0; const [tx] = win.getPosition(); target = tx; clearInterval(t);
        setTimeout(() => { toUI('walking', { dir: Math.sign(home.x - target) || -1, back: true, peek }); const t2 = setInterval(() => { i++; const q = Math.min(1, i / steps);
          moveTo(target + (home.x - target) * q, home.y); if (q >= 1) { clearInterval(t2); walking = false; toUI('walked'); } }, 16); }, peek ? 2600 : 1800); }
    }
  }, 16);
});
let lastHeard = 0;
const recentReplies = [];                                          // replies already delivered (so a late copy isn't spoken twice)
const replyKey = t => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 120);
// a command (like "present yourself") supersedes answers still in progress: they are dropped, not shown on top of the presentation
let askEpoch = 0;
onLateReply((alias, text) => {
  if (!/minds-buddy-buddy$/.test(alias)) return;
  if (pres) { log('late answer dropped: the presentation is on'); return; }
  const p = parseTags(text);
  if (recentReplies.some(r => r.k === replyKey(p.text) && Date.now() - r.t < 15 * 60000)) { log('late answer already delivered, not repeating it'); return; }
  recentReplies.push({ k: replyKey(p.text), t: Date.now() }); log('late answer:', p.text.slice(0, 100));
  toUI('late-answer', { text: p.text, mood: p.mood || 'excited', action: p.action || 'jump', scene: p.scene, show: p.show, fx: p.fx });
});
let lastSaid = Date.now();
const toUI = (ch, data) => { if (ch === 'say' || ch === 'alert') lastSaid = Date.now(); return toUIraw(ch, data); };
const alive = () => !!win && !win.isDestroyed() && !quitting;
let quitting = false;
const toUIraw = (ch, data) => alive() && win.webContents.send(ch, data);

app.whenReady().then(async () => {
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media'));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => perm === 'media');
  createWindow();
  registerHotkeys();
  timers.push(setInterval(() => alive() && tick().catch(e => log('tick failed:', e.message)), 5000));
  if (false) { settings.announceAsked = true; writeJson('settings', settings);   // first time: let her choose the announcement voice
    setTimeout(() => { if (!alive()) return; toUI('say', { text: 'New trick! I now make free announcements with a Windows voice. Pick the one you like!', mood: 'excited', action: 'jump', silent: true }); openVoicePicker(); }, 12000); }
  timers.push(setInterval(() => alive() && designCostume().catch(() => {}), 6 * 3600_000)); setTimeout(() => alive() && designCostume().catch(() => {}), 180_000);   // weekly costume, only when the collection runs low
  timers.push(setInterval(() => alive() && weatherTick(), 30 * 60_000)); setTimeout(() => alive() && sendWx(true), 6000); setTimeout(() => alive() && weatherTick(), 25_000);
  timers.push(setInterval(() => alive() && meetingCheck(), 60_000)); setTimeout(() => alive() && meetingCheck(), 8000);
  timers.push(setInterval(() => alive() && eyes(), 90));
  startMemory();
  setTimeout(() => alive() && drawFoodArt(), 90_000); timers.push(setInterval(() => alive() && drawFoodArt(), 6 * 3600_000));
  if (provider() !== 'mock') resolveMind().then(m => { mindName = m.name; toUI('info', info()); log('Mind:', m.name || m.mindId); })
    .catch(e => { log('Mind not ready:', e.message); toUI('say', { text: friendlyError(e), mood: 'confused', silent: true }); });
});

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
// ---------- FOOD ART: painter.buddy draws each treat once (glossy 3D, like the buddy); until then the dish is an emoji ----------
const FOOD_ART = { apple: 'one shiny red apple with a small green leaf on its stem', cookie: 'one big round chocolate-chip cookie, golden brown',
  noodles: 'one bowl of steaming ramen noodles with a soft-boiled egg half and chopsticks resting on the bowl', boba: 'one cup of brown-sugar boba milk tea with a wide straw and dark tapioca pearls at the bottom' };
const FOOD_DIR = path.join(DIR, 'renderer', 'food'); mkdirSync(FOOD_DIR, { recursive: true });
const foodMessage = what => `[drawing job, not a chat] FOOD ICON: ${what}.
Our glossy 3D toy style with soft studio light (like the attached buddy picture), cute and appetising, seen from slightly above the front.
ONE item only, centred, filling about 70% of the square. No plate, no table, no hands, no face on the food, no text, no sparkles, no shadow on the background.
The item must have no magenta or hot pink in it.
Output: flat magenta #FF00FF background edge to edge, one square 1024 PNG attached.`;
let foodBusy = false;
async function drawFoodArt(){
  if (minimized || foodBusy || !E.DRAW_MIND_ID || labBusy || remakeBusy) return; const fa = settings.foodArt ||= {};
  const todo = Object.keys(FOOD_ART).find(id => !existsSync(path.join(FOOD_DIR, id + '.png')) && (fa[id]?.tries || 0) < 3 && Date.now() - (fa[id]?.at || 0) > 6 * 3600_000);
  if (!todo) return; foodBusy = true; fa[todo] = { tries: (fa[todo]?.tries || 0) + 1, at: Date.now() }; writeJson('settings', settings);
  try { log('🍎 asking painter.buddy to draw the', todo);
    const buf = await drawWithMind(foodMessage(FOOD_ART[todo]), 'buddy-food-artist', { refFile: 'reference.png' });
    const w = await labWindow(), u = await w.webContents.executeJavaScript(`cutFood(${JSON.stringify('data:image/png;base64,' + buf.toString('base64'))})`, true);
    writeFileSync(path.join(FOOD_DIR, todo + '.png'), Buffer.from(u.split(',')[1], 'base64')); log('🍎 food picture ready:', todo); toUI('food-art', { id: todo });
  } catch (e) { log('🍎 food picture failed:', todo, e.message); } finally { foodBusy = false; }
  setTimeout(() => drawFoodArt(), 5 * 60_000);                    // the next one in a few minutes (one at a time, never during a costume job)
}
// ---------- BROWSER MODE: browse.buddy drives a separate browser (its own logins, not her Chrome), one step at a time ----------
// she allows the task and every new website; anything final (pay, submit, send, delete…) asks again; passwords and card numbers she types herself
const BROWSE_MIND = () => (E.BROWSE_MIND_ID || '').trim();
let browseWin = null, bTask = null, pendingBrowse = null;
const bSleep = ms => new Promise(r => setTimeout(r, ms));
const bSay = (text, choices) => toUI('say', { text, mood: 'curious', action: 'think', silent: true, ...(choices ? { proactive: true, choices } : {}) });
const waitFor = kind => new Promise(res => { if (bTask) bTask.waiting = { kind, res }; else res(BROWSE_STOP); });
function stopBrowse(why){ if (!bTask) return; bTask.stopped = true; const w = bTask.waiting; bTask.waiting = null; w?.res(BROWSE_STOP); log('🌐 browser task stopped:', why); }
function browserWindow(){
  if (browseWin && !browseWin.isDestroyed()) return browseWin;
  browseWin = new BrowserWindow({ width: 1150, height: 820, title: 'browse.buddy', autoHideMenuBar: true, show: true,
    webPreferences: { partition: 'persist:buddy-browser', contextIsolation: true, nodeIntegration: false, sandbox: true } });   // a separate browser: her own logins stay in her Chrome
  browseWin.webContents.setWindowOpenHandler(({ url }) => { browseWin.loadURL(url); return { action: 'deny' }; });          // pop-ups open in the same window
  browseWin.on('page-title-updated', e => e.preventDefault());
  browseWin.on('closed', () => { browseWin = null; if (bTask) stopBrowse('she closed the browser window'); });
  return browseWin;
}
async function bAct(w, kind, step){
  const js = `(() => { const el = document.querySelector('[data-bb="${Number(step.el)}"]'); if (!el) return 'missing';
    el.scrollIntoView({ block: 'center' }); el.style.outline = '3px solid #ff7a2f'; el.style.outlineOffset = '2px'; setTimeout(() => { el.style.outline = ''; }, 1500);
    ${kind === 'click' ? `el.click(); return 'ok';` : kind === 'type' ? `el.focus(); const v = ${JSON.stringify(String(step.text ?? ''))};
      if (el.isContentEditable) { el.textContent = v; } else { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); }
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return 'ok';`
    : `const want = ${JSON.stringify(String(step.option ?? '').toLowerCase())}, o = [...el.options].find(o => o.text.trim().toLowerCase() === want) || [...el.options].find(o => o.text.toLowerCase().includes(want));
      if (!o) return 'no such option'; el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); return 'ok';`} })()`;
  await bSleep(350); let r = 'failed'; try { r = await w.webContents.executeJavaScript(js, true); } catch (e) { r = e.message; }
  await bSleep(kind === 'click' ? 1500 : 400); return r;
}
async function startBrowseTask(task){
  if (bTask) { bSay('I\'m already busy with a browser task. Say "stop browsing" first.'); return; }
  bTask = { id: Date.now().toString(36), task, allowed: [], history: [], stopped: false, waiting: null };
  const site = siteIn(task);
  bSay(`🌐 Can I use the browser to: “${task.slice(0, 140)}”${site ? ` on ${site}` : ''}?`, [ALLOW, DENY]);
  if (await waitFor('allow') !== ALLOW) { log('🌐 she did not allow the browser task'); bTask = null;
    toUI('say', { text: pickLine(['Okay, no browser this time. 👌 Just say "use the browser to…" whenever you need me.', 'Got it, I won\'t touch the browser. Nothing was opened. 🙂', 'No problem! Browser stays closed. Ask me again anytime.']), mood: 'calm', action: 'nod', silent: true }); return; }
  if (site) bTask.allowed.push(baseSite(hostOf('https://' + site)) || site);
  log('🌐 browser task allowed:', task.slice(0, 120), '| sites:', bTask.allowed.join(', ') || '(none yet)');
  try { await browseLoop(); }
  catch (e) { log('🌐 browser task failed:', e.message); toUI('say', { text: '🌐 The browser task stopped: ' + e.message, mood: 'worried', silent: true }); }
  finally { bTask = null; }
}
async function browseLoop(){
  const w = browserWindow(), note = s => bTask.history.push(s); let answer = null, retries = 0;
  if (bTask.allowed[0]) { try { await w.loadURL('https://' + bTask.allowed[0]); } catch (_) {} note('opened https://' + bTask.allowed[0]); }
  for (let k = 0; k < 30; k++){
    if (bTask.stopped) return; await bSleep(700);
    let page = null; try { if (w.webContents.getURL()) page = await w.webContents.executeJavaScript(SNAPSHOT_JS, true); } catch (_) {}
    const raw = await askNamedMind(BROWSE_MIND(), stepPrompt({ task: bTask.task, allowed: bTask.allowed, page, history: bTask.history, answer }), { alias: 'buddy-browse-' + bTask.id, timeoutMs: Number(E.BROWSE_TIMEOUT_MS || 180000) });
    if (bTask.stopped) return; answer = null;
    if (!raw) throw new Error('browse.buddy did not answer in time');
    const step = guard(parseStep(raw), page, bTask.allowed);
    log('🌐 step', k + 1 + ':', step.do, step.el ?? step.url ?? '', '|', (step.why || step.reason || step.what || '').slice(0, 120));
    if (step.say) { try { w.setTitle('browse.buddy · ' + step.say + '   (say "stop browsing" or close this window to stop)'); } catch (_) {} toUI('say', { text: '🌐 ' + step.say, mood: 'happy', silent: true }); }
    switch (step.do){
      case 'retry': note(`that did not work: ${step.reason}`); if (++retries > 3) throw new Error(step.reason); break;
      case 'open': try { await w.loadURL(step.url); note('opened ' + step.url); } catch (e) { note('could not open ' + step.url + ': ' + e.message); } break;
      case 'click': note(`clicked [${step.el}]: ${await bAct(w, 'click', step)}`); break;
      case 'type': note(`typed into [${step.el}]: ${await bAct(w, 'type', step)}`); break;
      case 'select': note(`chose "${step.option}" in [${step.el}]: ${await bAct(w, 'select', step)}`); break;
      case 'scroll': try { await w.webContents.executeJavaScript(`scrollBy(0, ${step.dir === 'up' ? -1 : 1} * innerHeight * .8)`); } catch (_) {} note('scrolled ' + (step.dir || 'down')); break;
      case 'back': try { w.webContents.navigationHistory?.goBack ? w.webContents.navigationHistory.goBack() : w.webContents.goBack(); } catch (_) {} await bSleep(1200); note('went back'); break;
      case 'wait': await bSleep(Math.min(5, Number(step.secs) || 2) * 1000); note('waited'); break;
      case 'ask': bSay('🌐 ' + (step.question || 'Quick question?'), Array.isArray(step.choices) && step.choices.length ? step.choices.slice(0, 3).map(String) : null);
        answer = await waitFor('ask'); if (answer === BROWSE_STOP) return; note(`asked her: ${step.question} → ${answer}`); break;
      case 'confirm': { w.show(); bSay(`🌐 Ready to ${step.what || 'do the final step'}. Go ahead?`, [CONFIRM_YES, CONFIRM_NO]);
        const a = await waitFor('confirm'); if (a !== CONFIRM_YES) { note('she said no to: ' + step.what); toUI('say', { text: '🌐 Okay, I stopped before that. Nothing was sent.', mood: 'calm', silent: true }); return; }
        note(`she confirmed; pressed [${step.el}]: ${step.el != null ? await bAct(w, 'click', step) : 'nothing to press'}`); break; }
      case 'handover': { w.show(); w.focus(); bSay(`🌐 Your turn: ${step.what || 'type it in the browser window'} 🔒 I won't look. Tell me when you're done.`, [HANDOVER_DONE, BROWSE_STOP]);
        if (await waitFor('handover') !== HANDOVER_DONE) { toUI('say', { text: '🌐 Okay, I stopped there. Nothing was sent. 👌', mood: 'calm', silent: true }); return; } note('she did it herself: ' + (step.what || '')); break; }
      case 'site': { const h = baseSite(hostOf(step.url)) || hostOf(step.url); bSay(`🌐 Can I also use ${h}? ${step.why ? '(' + step.why + ')' : ''}`, [ALLOW, DENY]);
        if (await waitFor('allow') === ALLOW) { bTask.allowed.push(h); note('she allowed ' + h); } else { note(`she did NOT allow ${h}: find another way, or fail`); toUI('say', { text: `🌐 Okay, I won't use ${h}. I'll try another way.`, mood: 'calm', silent: true }); } break; }
      case 'done': log('🌐 done:', String(step.result || '').slice(0, 200)); toUI('say', { text: '🌐 Done! ' + (step.result || ''), mood: 'beaming', action: 'cheer' }); return;
      case 'fail': log('🌐 could not finish:', step.reason); toUI('say', { text: '🌐 I couldn\'t finish: ' + (step.reason || 'something went wrong'), mood: 'worried' }); return;
    }
  }
  toUI('say', { text: '🌐 That took too many steps, so I stopped. The browser window is still open for you.', mood: 'worried', silent: true });
}
const timers = [];
app.on('before-quit', () => { quitting = true; timers.forEach(clearInterval); if (!memLost) try { releaseMemory(mem); } catch (_) {} });
app.on('will-quit', () => { globalShortcut.unregisterAll(); winwatch.stop(); });
app.on('second-instance', () => win?.showInactive());

// SILENT MODE: speech and sound effects off, everything still shows in bubbles (meetings and reminders too); her sound-effects choice comes back after
function setSilent(on){ if (!!settings.voiceOff === on) return;
  settings.voiceOff = on; if (on) { settings.soundsBefore = settings.sounds !== false; settings.sounds = false; } else { settings.sounds = settings.soundsBefore !== false; delete settings.soundsBefore; }
  writeJson('settings', settings); log(on ? '🔇 silent mode on' : '🔊 silent mode off'); toUI('info', info()); }
function info(){
  return { name: mindName || 'Buddy', provider: provider(), voice: VOICE() || null, ears: !!VOICE(), google: google.connected(), googleReady: google.configured(),
    quiet, handsfree, scale, voiceOff: !!settings.voiceOff, announce: settings.announce || null, sounds: settings.sounds !== false, dreams: settings.dreams !== false, dogName: E.DOG_NAME || settings.dogName || '', offRecord: timeline.paused(), dimAfterMin: Number(E.DIM_AFTER_MINUTES ?? 2), dimOpacity: Number(E.DIM_OPACITY ?? .35), idleMin: IDLE_MIN, hadEnv, windows: winwatch.available };
}

// ---------- mouse: click-through except on the buddy ----------
ipcMain.on('hover', (e, over) => alive() && win.setIgnoreMouseEvents(!over, { forward: true }));
// dragging: while the mouse is held, the window follows the real cursor position (smooth even when the buddy is busy drawing)
let dragT = null, dragOff = null, dragBeatAt = 0;
function dragStop(){ clearInterval(dragT); dragT = null; dragOff = null; }
ipcMain.on('drag-beat', () => { if (!alive() || flinging || walking) return; dragBeatAt = Date.now(); if (dragT) return;
  const c = screen.getCursorScreenPoint(), [x, y] = win.getPosition(); dragOff = { x: c.x - x, y: c.y - y }; let lx = x, ly = y;
  dragT = setInterval(() => { if (!alive() || Date.now() - dragBeatAt > 1500) return dragStop(); const p = screen.getCursorScreenPoint(), nx = p.x - dragOff.x, ny = p.y - dragOff.y; if (nx !== lx || ny !== ly) { lx = nx; ly = ny; moveTo(nx, ny); } }, 8); });
ipcMain.on('drag-end', () => dragStop());
ipcMain.on('drag', (e, { dx, dy }) => { if (!alive() || flinging || walking) return; const [x, y] = win.getPosition(); moveTo(x + dx, y + dy); });
let lastCursor = '';
function eyes(){
  if (!alive() || sleeping) return;
  const c = screen.getCursorScreenPoint(), b = win.getBounds(), k = `${c.x},${c.y}`;
  if (k === lastCursor) return; lastCursor = k;
  toUI('cursor', { x: c.x - (b.x + b.width / 2), y: c.y - (b.y + b.height * 0.45) });
}

// ---------- talking ----------
ipcMain.handle('info', () => info());
ipcMain.handle('store-get', (e, k) => ['pet'].includes(k) ? readJson(k, null) : null);
// the arcade's levels and game diary: in the memory files (they used to sit in the browser storage, which can't be synced)
ipcMain.handle('arcade-store-load', () => readJson('arcade', {}));
ipcMain.on('arcade-store-set', (e, { k, v }) => { const a = readJson('arcade', {}); a[String(k)] = String(v); writeJson('arcade', a); });
ipcMain.on('store-set', (e, { k, v }) => { if (['pet'].includes(k)) writeJson(k, v); });
ipcMain.on('pet-note', (e, note) => { petNote = String(note || '').slice(0, 600); });
ipcMain.handle('facts', () => profile.facts.slice(-40));
let andThenOut = null;
ipcMain.handle('ask', async (e, text) => { andThenOut = null; const r = await askHandler(e, text); if (andThenOut && r && typeof r === 'object') r.andThen = andThenOut; return r; });
async function askHandler(e, text){
  text = String(text || '').trim().slice(0, 2000); if (!text) return null;
  if (/^\s*(silent mode( on)?|go silent|be silent|stay silent|mute( yourself)?|no (more )?(voice|talking|speaking))\b/i.test(text)) { setSilent(true); return { text: 'Silent mode on 🤫 I\'ll only use bubbles. Say "silent mode off" to hear me again.', mood: 'calm', done: [] }; }
  if (/^\s*(silent mode off|unmute|you can (talk|speak)( again)?|speak again|voice on)\b/i.test(text)) { setSilent(false); return { text: 'Yay, I can talk again! 🎙️', mood: 'happy', done: [] }; }
  // light talk + a command at the end: keep only the command, so PuppetMind isn't asked about the light talk
  // light talk + a command anywhere in it: keep only the command (PuppetMind isn't asked about the light talk); a real question in the same breath is answered after
  { const parts = !/^\[/.test(text) ? text.split(/(?<=[.!?])\s+|,\s+(?:and\s+)?(?=(?:then|now|so|anyway|just|please|pls|can you|could you|let'?s|play|open|start|feed|present|turn|put|show|stop|pause|next|skip|lalu|terus|tolong|ayo)\b)|\s+(?:and then|then|lalu|terus)\s+/i).map(s => s.trim()).filter(Boolean) : [];
    const isQ = p => /\?\s*$|^(what|which|where|when|why|how|who|can you|could you|do you|is it|are you|apa|kenapa|bagaimana|berapa)\b/i.test(p);
    const isCmd = l => (BROWSE_MIND() && browseIntent(l) === 'yes') || wantsPresentation(l) === 'yes' || !!inferGame(l) || !!pageAsk(l, pages())?.page || (RESEARCH_MIND() && researchIntent(l) === 'yes') || !!cityIn(l) || /^\s*(silent mode|go silent|mute|unmute|you can talk)/i.test(l);
    if (parts.length > 1) { const k = parts.findIndex(p => !/\?\s*$/.test(p) && isCmd(p.replace(/[.!,]+$/, '')));
      if (k >= 0) { const c = parts[k].replace(/[.!,]+$/, ''), rest = parts.filter((_, j) => j !== k).filter(isQ); andThenOut = rest.length ? rest.join(' ') : null;
        log('🎯 command found, light talk skipped:', c.slice(0, 80), andThenOut ? '| then answering: ' + andThenOut.slice(0, 60) : ''); text = c; } } }
  if (bTask) { const w = bTask.waiting;
    if (text === BROWSE_STOP || BROWSE_STOP_RE.test(text)) { stopBrowse('she said stop'); return { text: 'Stopped the browser task ✋', mood: 'calm', done: [] }; }
    if (w && [ALLOW, DENY, CONFIRM_YES, CONFIRM_NO, HANDOVER_DONE].includes(text)) { bTask.waiting = null; w.res(text); return { text: '', mood: 'happy', done: [] }; }
    if (w?.kind === 'ask' && !/^\[/.test(text)) { bTask.waiting = null; w.res(text); return { text: 'Got it, carrying on 🌐', mood: 'happy', done: [] }; } }
  if (pendingBrowse && Date.now() - pendingBrowse.t < 5 * 60000 && [BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT].includes(text)) { const first = pendingBrowse.text; pendingBrowse = null;
    if (text === BROWSE_YES) { startBrowseTask(first); return { text: '', mood: 'happy', done: [] }; }
    if (text === BROWSE_RESEARCH) { runResearch(first); return { text: 'Research mode, go! Results coming on screen.', mood: 'excited', action: 'think', done: [] }; }
    text = first; chatChosen = Date.now(); }
  if (text === TAKEOVER_YES) { takeOverHere(); return { text: 'On it! Asking your other PC to hand my memory over…', mood: 'happy', done: [] }; }
  if (text === TAKEOVER_NO && mem.mode === 'guest') return { text: `Okay! I'm running on a copy for now: anything new here won't be saved until you wake me up here (menu › Settings › Memory).`, mood: 'calm', done: [] };
  uiStatus.touched = Date.now(); if (!/^\[game helper/.test(text)) initiative.feedback('yes');
  log('you:', text.slice(0, 100)); habits.talk(text, Date.now() - lastHeard < 5000); const t0 = Date.now(); log('🧠 Mind is thinking… (not listening, no voice until the reply is here)');
  if (pres && !pres.qa) return { text: '', mood: 'happy', done: [] };
  { const c = !/^\[/.test(text) && cityIn(text); if (c) { log('📍 she set her location:', c); setCity(c, false); } }   // the weather follows quietly; her Mind still hears the news and answers          // presenting: no commands, no chat (keyboard / menu only)
  if (pres && PRESENT_END.test(text)) { endPresentation(); return { text: '', mood: 'happy', done: [] }; }
  if (!pres && !/^\[/.test(text)) { const w = wantsPresentation(text);
    if (w === 'yes') { askEpoch++; log('🎤 she asked for the presentation (anything still being answered is dropped)'); setTimeout(startPresentation, 2200);
      return { text: 'Ooh, showtime! Let me warm up my projector.', mood: 'excited', action: 'jump', done: [] }; }
    if (w === 'maybe') { log('🎤 not sure she wants the presentation: asking'); setTimeout(() => toUI('say', { text: 'Want me to present now?', mood: 'curious', action: 'think', proactive: true, choices: ['Yes, present!', 'Not now'] }), 100);
      return { text: '', mood: 'curious', done: [] }; } }
  // her answer to "research it or just chat?": go on with what she first asked
  if (pendingResearch && Date.now() - pendingResearch.t < 5 * 60000 && (text === RESEARCH_YES || text === RESEARCH_NO)) {
    const first = pendingResearch.text; pendingResearch = null;
    if (text === RESEARCH_YES) { log('🔎 she chose research for:', first.slice(0, 100)); runResearch(first);
      return { text: pickLine(['On it! Scouting the web now.', 'Research mode, go! Results coming on screen.']), mood: 'excited', action: 'think', done: [] }; }
    log('💬 she chose chat for:', first.slice(0, 100)); text = first; chatChosen = Date.now(); }
  // "open my FX tracker", "refresh the flight page": one of her saved live pages
  if (pendingPages && Date.now() - pendingPages.t < 5 * 60000 && pendingPages.map[text]) { const pg = pages().find(x => x.id === pendingPages.map[text]), rf = pendingPages.refresh; pendingPages = null;
    if (pg) { log('📄 she picked a saved page:', pg.title); openPage(pg.id); if (rf) runResearch('', { refresh: true }); return { text: rf ? 'Opening it and fetching the latest!' : 'Here it is!', mood: 'happy', action: 'wave', done: [] }; } }
  { const pa = !pres && !/^\[/.test(text) ? pageAsk(text, pages()) : null, short = p => String(p.title || '').split('·')[0].trim();
    if (pa?.page) { log('📄 she asked for a saved page:', pa.page.title, pa.refresh ? '(and the latest prices)' : ''); openPage(pa.page.id); if (pa.refresh) runResearch('', { refresh: true });
      return { text: pa.refresh ? `Opening your ${short(pa.page)} and fetching the latest!` : pickLine([`Here's your ${short(pa.page)}!`, `${short(pa.page)}, coming right up!`]), mood: 'happy', action: 'wave', done: [] }; }
    if (pa?.choices) { pendingPages = { t: Date.now(), refresh: pa.refresh, map: Object.fromEntries(pa.choices.map(p => ['📄 ' + short(p).slice(0, 34), p.id])) };
      log('📄 which saved page? asking:', Object.keys(pendingPages.map).join(' | '));
      setTimeout(() => toUI('say', { text: 'Which page should I open?', mood: 'curious', action: 'think', proactive: true, choices: Object.keys(pendingPages.map) }), 100); return { text: '', mood: 'curious', done: [] }; } }
  { const bi = !pres && !/^\[/.test(text) && BROWSE_MIND() ? browseIntent(text) : 'no';
    if (bi === 'yes') { log('🌐 a browser task:', text.slice(0, 100)); startBrowseTask(text); return { text: '', mood: 'curious', done: [] }; }
    if (bi === 'maybe' && Date.now() - chatChosen > 10 * 60000) { pendingBrowse = { text, t: Date.now() }; log('🌐 not sure it is a browser task, asking:', text.slice(0, 100));
      setTimeout(() => toUI('say', { text: 'Want me to do that in the browser, just research it, or chat about it?', mood: 'curious', action: 'think', proactive: true, choices: [BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT] }), 100); return { text: '', mood: 'curious', done: [] }; } }
  const intent = !pres && !/^\[/.test(text) && RESEARCH_MIND() ? researchIntent(text) : 'no';
  if (intent === 'maybe' && Date.now() - chatChosen > 10 * 60000) { pendingResearch = { text, t: Date.now() };   // she just said "just chat": don't ask again for a while (and never loop on the same sentence) log('🔎 not sure it is research, asking:', text.slice(0, 100));
    setTimeout(() => toUI('say', { text: 'Want me to research that on the web, or just chat about it?', mood: 'curious', action: 'think', proactive: true, choices: [RESEARCH_YES, RESEARCH_NO] }), 100);
    return { text: '', mood: 'curious', done: [] }; }
  if (intent === 'yes') {        // a look-up job: the research Mind searches, the buddy projects the results
    runResearch(text); return { text: pickLine(['On it! Scouting the web for you, give me a minute.', 'Ooh, a mission! Scouting now, results coming on screen.', 'Leave it to me. Searching the web, hang tight!']), mood: 'excited', action: 'think', done: [] }; }
  const quick = inferGame(text); if (quick) { log('🕹️ opening the arcade (she asked):', quick); lastGameName = quick; openArcade(quick); }
  try {
    const GN = { bubbles: 'Bubble Pop Battle', space: 'Space Duel', brawl: 'Desk Brawl' };
    const said = quick ? `${text}\n\n[app note, not from her: the app has ALREADY opened ${GN[quick]} on her screen for you two. Don't say you can't open or press it; just get hyped and trash-talk a little.]` : text;
    const kz = !/^\[/.test(text) && kissWanted(text);                             // a kiss asked in any wording (or with her name misheard): do it right away
    if (kz) { log('💋 she asked for a', kz, 'kiss'); toUI('kiss', kz); }
    const myEpoch = askEpoch;
    const r = await brain.talk(!kz ? said : `${said}\n\n[app note, not from her: you have ALREADY ${kz === 'big' ? 'smooshed a giant loud kiss on her whole screen' : 'blown her a shy little kiss'}, with sound. Don't kiss again; just react in one short cheeky line.]`, { onThinking: (t, mood) => toUI('say', { text: t, mood, interim: true }) });
    if (myEpoch !== askEpoch || pres) { log('answer dropped: a newer command took over (' + String(r?.text || '').slice(0, 50) + ')'); return { text: '', mood: 'happy', done: [] }; }
    const gm = !quick && inferGame(text, r.text);
    if (gm) { log('🕹️ opening the arcade (the Mind agreed to play):', gm.game || 'menu'); if (gm.game) lastGameName = gm.game; openArcade(gm.game); }
    const CANT = /\b(can'?t|cannot|unable to|not able to|no way (for me )?to)\b[^.!?]{0,60}\b(open|press|switch|turn|start|launch|click|buttons?)\b|tidak bisa (membuka|buka)|nggak bisa (buka|nyalain)/i;
    if ((quick || gm) && CANT.test(r.text || '')) { const g = { bubbles: 'Bubble Pop Battle', space: 'Space Duel', brawl: 'Desk Brawl' }[quick || gm.game];
      log('🕹️ the Mind said it could not open the game, but it is open: replacing that line');
      r.text = pickLine([`${g || 'The arcade'} is up on your screen! Press Start, I'm ready to win 😎`, `Game's on! ${g || 'Pick a game'} and let's go, no mercy!`, `There it is, ${g || 'the arcade'}! Hit Start, I've been practising 🎮`]); }
    if (r.music) musicCommand(r.music);
    else if (!quick && !gm) { const inf = inferMusic(text, r.text); if (inf) { log('🎵 the Mind said it would play music but sent no music tag, so playing', inf.op, '"' + inf.arg + '"'); openMusic(inf); } }
    log(`buddy (${((Date.now() - t0) / 1000).toFixed(1)} s):`, r.text.slice(0, 100), r.done.length ? JSON.stringify(r.done) : '');
    for (const d of r.done) if (d.type === 'remind') setTimeout(() => toUI('reminder-set', { note: setNote(d.at, d.repeat), text: d.text }), 700);
    if (!/^\[/.test(text) && promisedReminder(r.text, r.done)) { log('⏰ the Mind promised a reminder without setting one: fixing it'); setTimeout(() => keepPromise(text, r.text), 300); }
    recentReplies.push({ k: replyKey(r.text), t: Date.now() }); if (recentReplies.length > 20) recentReplies.shift();
    return r;
  } catch (err){ log('ask failed:', err.message); return { text: friendlyError(err), mood: 'confused', action: 'shrug', done: [], error: true }; }
}
function friendlyError(e){
  const m = e.message || String(e);
  if (/Cannot find package/i.test(m)) return 'My brain library is missing. Run npm install in my folder.';
  if (/is not set in \.env/i.test(m)) return 'My Minds key is missing. Put MINDS_BUILDER_API_KEY in the .env file.';
  if (/invalid|expired|401|403|unauthori[sz]ed|forbidden/i.test(m)) return 'The Minds server says my key is not accepted (' + m.slice(0, 70) + '). Run node check-key.mjs in my folder.';
  if (/No Mind/i.test(m)) return 'I can\'t find your Mind. Check MIND_ID in the .env file.';
  return 'Oops, my brain hiccuped: ' + m.slice(0, 90);
}

const VOICE_STYLE = 'Playful, upbeat cartoon sidekick who sits on the user\'s desk: warm, bright and smiley, quick and a little bouncy, ' +
  'natural human intonation with a grin you can hear, an occasional tiny laugh when something is funny. Friendly adult voice, not a child, never robotic, never shouty.';
const MOOD = { happy: 'Sound happy.', excited: 'Sound excited, a bit faster.', curious: 'Sound curious.', calm: 'Sound calm and gentle.', focused: 'Sound focused and crisp.',
  sleepy: 'Sound sleepy and cozy, slow, with a small yawn.', confused: 'Sound puzzled.', proud: 'Sound proud and cheerful.', worried: 'Sound a bit worried but kind.' };
// Voice + hearing: OpenAI or ElevenLabs. VOICE_PROVIDER=openai|elevenlabs picks one when both keys are set.
const VOICE = () => (E.VOICE_PROVIDER || (E.OPENAI_API_KEY ? 'openai' : E.ELEVENLABS_API_KEY ? 'elevenlabs' : '')).toLowerCase();
const ELEVEN_VOICE = () => E.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';   // default: a premade ElevenLabs voice ("Sarah")
const ELEVEN_MOOD = { excited: { stability: .28, style: .75, speed: 1.08 }, happy: { stability: .33, style: .65 }, proud: { stability: .33, style: .65 }, curious: { stability: .38, style: .55 },
  sleepy: { stability: .7, style: .25, speed: .9 }, calm: { stability: .55, style: .35 }, worried: { stability: .45, style: .45 }, confused: { stability: .4, style: .5 } };
let elevenFallback = false;
ipcMain.handle('tts', (e, { text, mood }) => ipcTts(text, mood));
async function ipcTts(text, mood){
  if (!VOICE() || quiet || settings.voiceOff) { log('🔇 no voice:', !VOICE() ? 'no voice service set' : quiet ? 'quiet mode is on' : 'voice is switched off', '|', String(text || '').slice(0, 30)); return null; }
  try {
    if (VOICE() === 'elevenlabs'){
      log(`🔊 ElevenLabs speaking the reply (${String(text || '').length} characters)`);
      const m = ELEVEN_MOOD[mood] || { stability: .35, style: .6 };   // lively by default
      const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(ELEVEN_VOICE())}?output_format=mp3_44100_128`, {
        method: 'POST', headers: { 'xi-api-key': E.ELEVENLABS_API_KEY, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({ text: String(text).slice(0, 1200), model_id: settings.ttsModel || E.ELEVENLABS_MODEL || 'eleven_multilingual_v2',
          voice_settings: { stability: m.stability, similarity_boost: .8, style: m.style, use_speaker_boost: true, ...(m.speed ? { speed: m.speed } : {}) } }) });
      if (r.status === 404 && E.ELEVENLABS_VOICE_ID && !elevenFallback){ elevenFallback = true; log(`voice id ${E.ELEVENLABS_VOICE_ID} not found in your ElevenLabs account, using the default voice`); E.ELEVENLABS_VOICE_ID = ''; return ipcTts(text, mood); }
      if (!r.ok) throw new Error('ElevenLabs ' + r.status + ' ' + (await r.text()).slice(0, 160));
      return new Uint8Array(await r.arrayBuffer());
    }
    const r = await fetch('https://api.openai.com/v1/audio/speech', { method: 'POST', headers: { authorization: 'Bearer ' + E.OPENAI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ model: E.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts', voice: E.BUDDY_VOICE || 'coral', input: String(text).slice(0, 1200), response_format: 'mp3', instructions: VOICE_STYLE + ' ' + (MOOD[mood] || '') }) });
    if (!r.ok) throw new Error(r.status + ' ' + (await r.text()).slice(0, 120));
    return new Uint8Array(await r.arrayBuffer());
  } catch (err){ log('voice failed:', err.message); return null; }
}
ipcMain.handle('stt', async (e, bytes) => {
  if (!VOICE()) return { error: 'Add ELEVENLABS_API_KEY or OPENAI_API_KEY to .env so I can hear you. You can type to me meanwhile (Ctrl+Alt+T).' };
  try {
    if (VOICE() === 'elevenlabs'){
      const t0 = Date.now(), fd = new FormData();
      fd.append('file', new Blob([bytes], { type: 'audio/webm' }), 'speech.webm');
      fd.append('model_id', E.ELEVENLABS_STT_MODEL || 'scribe_v1');
      fd.append('tag_audio_events', 'false');
      const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': E.ELEVENLABS_API_KEY }, body: fd });
      const j = await r.json(); if (!r.ok) throw new Error(j.detail?.message || j.detail || r.status);
      log(`heard (${Math.round(bytes.length / 1024)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s):`, String(j.text || '').trim() || '(nothing)');
      lastHeard = Date.now();
      return { text: String(j.text || '').trim() };
    }
    const fd = new FormData();
    fd.append('file', new Blob([bytes], { type: 'audio/webm' }), 'speech.webm');
    fd.append('model', E.OPENAI_STT_MODEL || 'gpt-4o-mini-transcribe');
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + E.OPENAI_API_KEY }, body: fd });
    const j = await r.json(); if (!r.ok) throw new Error(j.error?.message || r.status);
    return { text: String(j.text || '').trim() };
  } catch (err){ log('hearing failed:', err.message); return { error: 'I couldn\'t hear that properly (' + err.message.slice(0, 60) + ').' }; }
});

// ---------- confirm questions (shown as Yes / No in the bubble) ----------
const pendingConfirm = new Map();
function confirmAsk(question){
  return new Promise(res => { const id = Math.random().toString(36).slice(2);
    pendingConfirm.set(id, res); toUI('confirm', { id, question });
    setTimeout(() => { if (pendingConfirm.delete(id)) res(false); }, 90_000); });
}
ipcMain.on('confirm-answer', (e, { id, yes }) => { const r = pendingConfirm.get(id); if (r){ pendingConfirm.delete(id); r(!!yes); } });

// ---------- typing help: select text anywhere, press the hotkey ----------
let fixing = false;
async function fixSelection(mode){
  if (fixing) return; fixing = true;
  const saved = { text: clipboard.readText(), html: clipboard.readHTML(), image: clipboard.readImage() };
  try {
    if (!winwatch.available) return toUI('say', { text: 'Typing help only works on Windows for now.', mood: 'confused' });
    clipboard.clear();
    await winwatch.copy();
    let sel = ''; for (let i = 0; i < 12 && !sel; i++){ await wait(60); sel = clipboard.readText(); }
    if (!sel.trim()) { restore(saved); return toUI('say', { text: 'Select some text first, then press the hotkey again!', mood: 'curious', action: 'shrug' }); }
    if (sel.length > 6000) { restore(saved); return toUI('say', { text: 'Whoa, that\'s a lot! Select up to about a page at a time.', mood: 'worried' }); }
    toUI('working', { mode });
    const fixed = await brain.fixText(sel, mode);
    if (!fixed) { restore(saved); return toUI('say', { text: 'My brain didn\'t answer in time. Try once more?', mood: 'confused' }); }
    if (fixed === sel.trim()) { restore(saved); return toUI('fixed', { changes: 0, mode }); }
    clipboard.writeText(sel.endsWith('\n') && !fixed.endsWith('\n') ? fixed + '\n' : fixed);
    await winwatch.paste(); await wait(350);
    restore(saved);
    toUI('fixed', { changes: countChanges(sel, fixed), mode });
  } catch (e){ log('fix failed:', e.message); restore(saved); toUI('say', { text: friendlyError(e), mood: 'confused' }); }
  finally { fixing = false; }
}
function restore(s){ try { if (s.html) clipboard.write({ text: s.text, html: s.html }); else if (s.text) clipboard.writeText(s.text); else if (!s.image.isEmpty()) clipboard.writeImage(s.image); else clipboard.clear(); } catch (_) {} }
export function countChanges(a, b){ const A = a.split(/\s+/), B = new Set(b.split(/\s+/)); return Math.max(1, A.filter(w => w && !B.has(w)).length); }
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- hotkeys ----------
function registerHotkeys(){
  const keys = {
    'Control+Alt+F': () => fixSelection('fix'),
    'Control+Alt+I': () => fixSelection('improve'),
    'Control+Alt+Space': () => { wakeUp(false); toUI('listen-toggle'); },
    'Control+Alt+M': () => { wakeUp(false); toUI('listen-toggle'); },   // same, in case another app owns Ctrl+Alt+Space
    'Control+Alt+T': () => { wakeUp(false); win.focus(); toUI('type'); },
    'Control+Alt+H': () => setHandsFree(!handsfree),
    'Control+Alt+Q': () => setQuiet(!quiet),
    'Control+Alt+P': () => setOffRecord(!timeline.paused()),
    'Control+Alt+B': () => toggleHide(),
    'Control+Alt+=': () => setScale(scale * 1.15),
    'Control+Alt+-': () => setScale(scale / 1.15),
  };
  const failed = Object.entries(keys).filter(([k, f]) => !globalShortcut.register(k, f)).map(([k]) => k);
  if (failed.length) log('hotkeys already used by another app:', failed.join(', '));
}
function setHandsFree(v){ handsfree = v; toUI('handsfree', v); }
ipcMain.on('handsfree-set', (e, v) => { handsfree = !!v; });
let hiddenAt = 0;
// hidden: a small buddy icon waits in the Windows tray (bottom-right); click it, or press Ctrl+Alt+B, to bring the buddy back
let tray = null;
function trayOn(){ if (tray) return; try { let ic = nativeImage.createFromPath(path.join(DIR, 'renderer', 'buddy-base.png')); if (!ic.isEmpty()) ic = ic.resize({ width: 16, height: 16, quality: 'best' });
  tray = new Tray(ic); tray.setToolTip('Minds Buddy is hiding: click to bring me back (Ctrl+Alt+B)'); tray.on('click', () => toggleHide());
  tray.setContextMenu(Menu.buildFromTemplate([{ label: '👋 Show Buddy', click: () => toggleHide() }, { label: 'Quit', click: () => app.quit() }])); } catch (e) { log('tray icon failed:', e.message); } }
function trayOff(){ try { tray?.destroy(); } catch (_) {} tray = null; }
// MINIMIZED = STANDBY: no activity tracking, no nudges, no listening, no new Mind messages; radio and music keep playing.
// Her reminders and meeting alerts still come: the buddy pops up with the bubble, then hides again (or stays if she uses it)
let minimized = false, hfBefore = false, peekT = null;
function standby(on){ if (minimized === on) return; minimized = on;
  if (on) { hfBefore = handsfree; if (handsfree) setHandsFree(false); log('💤 standby: minimized (tracking and nudges paused, music keeps playing)'); }
  else { if (hfBefore) setHandsFree(true); log('👋 back from standby'); } }
function toggleHide(){ if (win.isVisible() && !(minimized && peekT)) { win.hide(); hiddenAt = Date.now(); trayOn(); standby(true); log('🙈 hidden (tray icon / Ctrl+Alt+B brings me back)'); } else { clearTimeout(peekT); peekT = null; toUIraw('bubble-only', false); win.showInactive(); trayOff(); standby(false); if (Date.now() - hiddenAt > 3000) toUI('peekaboo'); } }
// a reminder or meeting while minimized: pop up for it, then go back to hiding unless she starts using the buddy
// only the bubble shows (the buddy itself stays hidden); after the alert it goes back to standby
function peekForAlert(){ if (!minimized || !alive()) return; toUIraw('bubble-only', true); win.showInactive(); log('💤 standby: showing only the reminder bubble');
  clearTimeout(peekT); peekT = setTimeout(function back(){ if (!minimized) return;
    if (Date.now() - lastSaid < 12_000) { peekT = setTimeout(back, 8000); return; }            // still showing it
    win.hide(); peekT = null; toUIraw('bubble-only', false); log('💤 back to standby'); }, 30_000); }
ipcMain.on('hide-buddy', () => { if (win?.isVisible()) toggleHide(); });
function setQuiet(v){ quiet = v; toUI('info', info()); toUI('say', { text: v ? 'Quiet mode: I\'ll only pop up for meetings and reminders. Shh!' : 'I\'m back to chatty mode!', mood: v ? 'calm' : 'happy', silent: true }); }
function setOffRecord(v){ timeline.pause(v); toUI('info', info()); toUI('say', { text: v ? 'Off the record! I\'m not noting which windows you use.' : 'Okay, I\'m keeping track again so I can tell you where you left off.', mood: v ? 'calm' : 'happy', action: v ? 'wink' : 'nod', silent: true }); }

// ---------- right-click menu ----------
const cmd = (type, arg) => () => toUI('cmd', { type, arg });
ipcMain.on('menu', (e, pet = {}) => {
  const pend = reminders.pending().slice(0, 6);
  const wardrobe = (pet.unlocked || []).map(a => ({ label: a.label, type: 'radio', checked: pet.wearing === a.id, click: cmd('wear', a.id) }));
  const colors = (pet.colors || []).map(c => ({ label: c.label, type: 'radio', checked: pet.color === c.id, click: cmd('color', c.id) }));
  const T = [
    { label: '🎤 Talk  (Ctrl+Alt+M)', click: () => toUI('listen-toggle') },
    { label: '⌨️ Type to me  (Ctrl+Alt+T)', click: () => { win.focus(); toUI('type'); } },
    { type: 'separator' },
    { label: '🍪 Feed', submenu: [['🍪 Cookie', 'cookie'], ['🍎 Apple', 'apple'], ['🍜 Noodles', 'noodles'], ['☕ Coffee (energy!)', 'coffee'], ['🧋 Boba (party!)', 'boba']].map(([l, id]) => ({ label: l, click: cmd('feed', id) })) },
    { label: '🎵 Music', submenu: [{ label: '📻 Open the radio player', click: () => openMusic({ op: 'ui' }) }, ...(settings.favStations?.length ? [{ label: '⭐ Play my favourites', click: () => openMusic({ op: 'favs', arg: 0 }) }] : []), { type: 'separator' }].concat([['📻 Lofi radio', 'radio|lofi'], ['📻 Jazz radio', 'radio|jazz'], ['📻 Indonesian pop radio', 'radio|indonesia pop'], ['📻 Chill radio', 'radio|chillout']].map(([l, c]) => ({ label: l, click: () => musicCommand(c) })))
      .concat([{ type: 'separator' }, { label: '⏯ Pause / play', enabled: !!musicWin, click: () => musicCommand('toggle') }, { label: '⏭ Next', enabled: !!musicWin, click: () => musicCommand('next') }, { label: '⏹ Stop music', enabled: !!musicWin, click: () => musicCommand('stop') }, { type: 'separator' }, { label: 'Tip: say "play <song>" or "jazz radio"', enabled: false }]) },
    { label: pres ? '🎤 End my presentation' : '🎤 Present yourself (slides!)', click: () => pres ? endPresentation() : startPresentation() },
    { label: '🎤 Presentation studio' + (showoff().pending?.length ? '  (new slides to check!)' : ''), click: () => openShowoff() },
    { label: '🕹️ Arcade (you vs me!)', submenu: [{ label: '🫧 Bubble Pop Battle', click: () => openArcade('bubbles') }, { label: '🚀 Space Duel', click: () => openArcade('space') }, { label: '🥊 Desk Brawl', click: () => openArcade('brawl') }] },
    { label: '🎮 Play', submenu: [['✊ Rock paper scissors', 'rps'], ['🔢 Guess the number', 'guess'], ['❓ Quick quiz', 'quiz'], ['🤔 Would you rather', 'wyr'], ['🙌 High five', 'highfive'], ['💃 Dance', 'dance']].map(([l, id]) => ({ label: l, click: cmd('play', id) })) },
    { label: '🎯 Focus timer', submenu: [...[15, 25, 45, 60].map(m => ({ label: `${m} minutes`, click: cmd('focus', m) })), { type: 'separator' }, { label: 'Stop focus', enabled: !!pet.focusing, click: cmd('focus', 0) }] },
    { label: `📊 My stats  (Lv ${pet.level || 1})`, click: cmd('stats') },
    { label: '🎨 Costume studio' + (settings.costumeLab?.pending?.status === 'ready' ? '  (new design to check!)' : ''), click: () => openStudio() },
    { label: '👒 Wardrobe', submenu: [
      ...(pet.costumes?.length ? [{ label: 'Costume (a full look)', enabled: false }, { label: '🙂 No costume', type: 'radio', checked: !pet.costume, click: cmd('costume', null) },
        ...pet.costumes.map(c => ({ label: c.label, type: 'radio', checked: pet.costume === c.id, click: cmd('costume', c.id) })), { type: 'separator' },
        ...(pet.costume ? [{ label: 'Hats and headsets show when the costume is off', enabled: false }] : [])] : []),
      ...(pet.faces?.length ? [{ label: 'Face', enabled: false }, { label: '🙂 My own mouth', type: 'radio', checked: !pet.face, click: cmd('face', null) },
        ...pet.faces.map(a => ({ label: a.label, type: 'radio', checked: pet.face === a.id, click: cmd('face', a.id) })), { type: 'separator' }] : []),
      { label: 'Hat or accessory', enabled: false }, { label: 'Nothing', type: 'radio', checked: !pet.wearing, click: cmd('wear', null) }, ...wardrobe,
      ...(pet.headsets?.length ? [{ type: 'separator' }, { label: 'Headset', enabled: false }, { label: '🎧 Classic headset', type: 'radio', checked: !pet.headset, click: cmd('headset', null) },
        ...pet.headsets.map(h => ({ label: h.label, type: 'radio', checked: pet.headset === h.id, click: cmd('headset', h.id) }))] : []),
      ...(pet.skins?.length ? [{ type: 'separator' }, { label: 'Skin', enabled: false }, { label: '💙 Classic blue', type: 'radio', checked: !pet.skin, click: cmd('skin', null) },
        ...pet.skins.map(s => ({ label: s.label, type: 'radio', checked: pet.skin === s.id, click: cmd('skin', s.id) }))] : []), ...(colors.length ? [{ type: 'separator' }, { label: 'Headset colour', enabled: false }, ...colors] : []), { type: 'separator' }, { label: pet.nextUnlock || 'Keep caring for me to unlock more!', enabled: false }] },
    { label: '😊 Expressions', submenu: [...['shy', 'giggle', 'hide', 'teary', 'beaming'].map(x => ({ label: x[0].toUpperCase() + x.slice(1), click: cmd('expr', x) })),
      ...(pet.exprs?.length ? [{ type: 'separator' }, { label: 'Unlocked from blind boxes', enabled: false }, ...pet.exprs.map(x => ({ label: '✨ ' + x[0].toUpperCase() + x.slice(1), click: cmd('expr', x) }))] : [{ type: 'separator' }, { label: 'More can come in blind boxes 🎁', enabled: false }])] },
    { label: '📏 Size', submenu: [...Object.entries(SIZES).map(([l, k]) => ({ label: l, type: 'radio', checked: Math.abs(scale - k) < .04, click: () => setScale(k) })), { type: 'separator' }, { label: 'Tip: Ctrl + mouse wheel on me', enabled: false }] },
    { label: '💬 Chattiness', submenu: [...Object.entries(CHATTY).map(([k, l]) => ({ label: l, type: 'radio', checked: (settings.chattiness || 'normal') === k, click: () => setChattiness(k) })),
      { type: 'separator' }, { label: '✨ Say something now!', click: () => initiative.tick({ idle: 30, win: current, force: ['fun', 'followup', 'stuck'][Math.floor(Math.random() * (profile.facts.length ? 2 : 1))] }) }] },
    { label: '💤 Doze when there\'s nothing to do', type: 'checkbox', checked: settings.doze !== false, click: () => { settings.doze = settings.doze === false; writeJson('settings', settings); } },
    { label: '💭 Dreams', submenu: [{ label: '💭 Dreams while sleeping', type: 'checkbox', checked: settings.dreams !== false, click: () => { settings.dreams = settings.dreams === false; writeJson('settings', settings); toUI('info', info()); } },
      { label: '✨ Dream something new now (1 Mind message)', enabled: settings.dreams !== false, click: () => dreamNow() },
      { label: '👀 Replay my latest dream', enabled: habits.dreams().length > 0, click: () => toUI('dream-preview', habits.dreams().slice(-1)[0]) },
      { label: `${habits.dreams().length} dreams designed by your Mind so far`, enabled: false }] },
    { label: '🗣️ Voice', submenu: [
      { label: 'Voice on: speaks answers and alerts', type: 'radio', checked: !settings.voiceOff, click: () => { settings.voiceOff = false; writeJson('settings', settings); toUI('info', info()); toUI('say', { text: 'Voice on! I\'ll talk again. 🔊', mood: 'happy', silent: true }); } },
      { label: 'Voice off: everything in chat bubbles (even when you talk to it)', type: 'radio', checked: !!settings.voiceOff, click: () => { settings.voiceOff = true; writeJson('settings', settings); toUI('info', info()); toUI('say', { text: 'Voice off: I\'ll answer in bubbles, even when you talk to me. 🔇', mood: 'calm', silent: true }); } },
      { type: 'separator' },
      { label: 'Best quality: Multilingual v2 (1 credit per character)', type: 'radio', checked: (settings.ttsModel || E.ELEVENLABS_MODEL || 'eleven_multilingual_v2') === 'eleven_multilingual_v2', click: () => { settings.ttsModel = 'eleven_multilingual_v2'; writeJson('settings', settings); log('voice model: multilingual v2'); } },
      { label: 'Saver: Flash v2.5 (about half the credits)', type: 'radio', checked: (settings.ttsModel || E.ELEVENLABS_MODEL) === 'eleven_flash_v2_5', click: () => { settings.ttsModel = 'eleven_flash_v2_5'; writeJson('settings', settings); log('voice model: flash v2.5'); } }] },
    { label: '🌱 Evolution', submenu: [
      { label: '✨ Evolve now (1 Mind message)', click: () => runEvolution(true) },
      { label: evo.quest() ? `⭐ This week: ${evo.quest().name} (${EVO_GAMES[evo.quest().game]})` : 'No quest right now', enabled: !!evo.quest(), click: () => evo.quest() && openArcade(evo.quest().game) },
      { label: `💡 Upgrade ideas (${evo.data.ideas.filter(i => i.status === 'approved').length} approved) — open IDEAS.md`, click: () => { writeIdeas(); shell.openPath(path.join(DIR, 'IDEAS.md')); } },
      { label: `${evo.data.history.length} evolutions so far`, enabled: false }] },
    ...(pet.boxes ? [{ label: `🎁 Open blind box (${pet.boxes})`, click: cmd('openbox') }] : []),
    { label: '🔊 Sound effects', type: 'checkbox', checked: settings.sounds !== false, click: () => { settings.sounds = settings.sounds === false; writeJson('settings', settings); toUI('info', info()); } },
    { type: 'separator' },
    { label: google.connected() ? '✅ Google connected — disconnect' : '🔗 Connect Google Calendar + Drive', click: () => google.connected() ? (google.disconnect(), toUI('info', info())) : connectGoogle() },
    { label: `⏰ Reminders${pend.length ? ` (${pend.length})` : ''}`, submenu: [...(pend.length ? pend.slice(0, 20).map(r => ({ label: `${r.kind === 'meeting' ? '📅' : '⏰'} ${fmtTime(new Date(r.at))} — ${r.text.slice(0, 40)}${r.repeat ? ` (${r.repeat})` : ''}`, submenu: [{ label: r.repeat ? 'Skip this one' : 'Done', click: () => reminders.done(r.id) }, { label: 'Delete', click: () => reminders.cancel(r.id) }] })) : [{ label: 'No reminders yet — just ask me!', enabled: false }]),
      { type: 'separator' }, { label: `📅 Check today's meetings now${meetSync.last ? ` (last: ${fmtTime(new Date(meetSync.last))})` : ''}`, click: () => syncMeetings(true) }] },
    { type: 'separator' },
    { label: '👂 Hands-free: "Hey ' + (mindName || 'Buddy') + '"  (Ctrl+Alt+H)', type: 'checkbox', checked: handsfree, click: () => setHandsFree(!handsfree) },
    { label: '🤫 Quiet mode  (Ctrl+Alt+Q)', type: 'checkbox', checked: quiet, click: () => setQuiet(!quiet) },
    { label: '🙈 Off the record  (Ctrl+Alt+P)', type: 'checkbox', checked: timeline.paused(), click: () => setOffRecord(!timeline.paused()) },
    { label: '🧽 Forget my activity timeline', click: () => { timeline.clear(); toUI('say', { text: 'Poof! Timeline forgotten.', mood: 'happy', action: 'spin', silent: true }); } },
    { label: `🧠 Forget what I remember about you (${profile.facts.length})`, enabled: profile.facts.length > 0, click: () => { profile.facts = []; writeJson('profile', profile); toUI('say', { text: 'Memory wiped! Who are you again? Kidding. Mostly.', mood: 'confused', action: 'spin', silent: true }); } },
    { label: sleeping ? '☀️ Wake up' : '😴 Nap now', click: () => sleeping ? wakeUp(false) : goSleep(Date.now(), true) },
    memoryMenu(),
    { label: '🚀 Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings({ path: process.execPath, args: [DIR] }).openAtLogin,
      click: m => app.setLoginItemSettings({ openAtLogin: m.checked, path: process.execPath, args: [DIR] }) },
    { label: '🙈 Hide  (Ctrl+Alt+B)', click: () => toggleHide() },
    { type: 'separator' },
    { label: '❓ Hotkeys', click: () => toUI('help') },
    { label: '📄 Open log file', click: () => shell.openPath(LOGFILE) },
    { label: '👋 Quit', click: () => app.quit() },
  ];
  // ---- a short top level; everything else lives in a few sections
  const g = re => { const i = T.findIndex(x => x.label && re.test(x.label)); return i < 0 ? null : T.splice(i, 1)[0]; };
  const grp = (label, items) => { items = items.filter(Boolean); return { label: label + (items.some(x => /to check!/.test(x.label || '')) ? '  🔴' : ''), submenu: items }; };
  const sep = { type: 'separator' }, w = wx(), now1 = w.kind ? `${WX[w.kind]?.[0] || ''} ${w.temp}°` : 'no city yet';
  const top = [g(/^🎤 Talk/), g(/^⌨️/), g(/^🎁 Open blind box/), sep,
    grp('🎮 Play & fun', [g(/^🕹️ Arcade/), g(/^🎮 Play/), g(/^🍪 Feed/), g(/^😊 Expressions/), g(/^💭 Dreams/), g(/^🌱 Evolution/), g(/^📊 My stats/)]),
    grp('👗 My look', [g(/^👒 Wardrobe/), g(/^🎨 Costume studio/), g(/^📏 Size/)]),
    g(/^🎵 Music/),
    ...(BROWSE_MIND() ? [bTask ? { label: '⏹ Stop browsing', click: () => stopBrowse('stopped from the menu') }
      : { label: '🌐 Browser task…', click: () => { win.focus(); toUI('type'); toUI('say', { text: 'Tell me the task, like "use the browser to find the next public holidays on officeholidays.com". I\'ll ask before I start.', mood: 'curious', silent: true }); } }] : []),
    { label: '🔎 Research' + (pages().length ? `  (${pages().length} saved)` : ''), submenu: [
      { label: research.busy ? '⏳ Open (still searching…)' : research.result ? '📄 Open the last results' : 'No results yet', enabled: !!(research.result || research.busy), click: () => openResearch() },
      ...(pages().length ? [{ type: 'separator' }, { label: 'Saved pages', enabled: false }, ...pages().map(p => ({ label: `${pageIcon(p.result)} ${p.title}  ·  ${ago(p.updatedAt)}`, submenu: [
        { label: '📄 Open', click: () => openPage(p.id) },
        { label: '🔄 Open and refresh prices', click: () => { openPage(p.id); runResearch('', { refresh: true }); } },
        { label: '🗑️ Delete this page', click: () => deletePage(p.id) }] }))] : []),
      { type: 'separator' },
      { label: RESEARCH_MIND() ? 'Ask me, e.g. "find flights KUL to JKT, 4-6 Dec, under 200 USD"' : 'Add RESEARCH_MIND_ID to .env to turn this on', enabled: false }] },
    grp('🎤 Presentation', [g(/Present yourself|End my presentation/), g(/Presentation studio/)]),
    grp('⏰ Reminders & focus', [g(/^⏰ Reminders/), g(/^🎯 Focus timer/), g(/Google/)]),
    { label: `🌦️ Weather  (${now1})`, submenu: [
      { label: w.city ? `📍 ${w.city}${w.country ? ', ' + w.country : ''}` : '📍 No city yet', enabled: false },
      { label: 'Always on: stays above me and follows the real weather', type: 'radio', checked: w.mode === 'always', click: () => setWxMode('always') },
      { label: 'Moments only: shows when it changes, then a tiny icon', type: 'radio', checked: w.mode === 'moments', click: () => setWxMode('moments') },
      { label: 'Off', type: 'radio', checked: w.mode === 'off', click: () => setWxMode('off') }, sep,
      { label: '🔄 Check the weather now', click: () => weatherTick(true) },
      { label: '📍 Change my location…', click: () => askLocation() }] },
    sep,
    grp('⚙️ Settings', [g(/^☁️ Memory|^💻 Memory/), g(/^🗣️ Voice/), g(/^💬 Chattiness/), g(/^👂 Hands-free/), g(/^🤫 Quiet/), g(/^🔊 Sound/), g(/^💤 Doze/), g(/^🚀 Start/),
      grp('🔒 Privacy', [g(/Off the record/), g(/Forget my activity/), g(/Forget what I remember/)]), g(/^❓ Hotkeys/), g(/^📄 Open log/),
      { label: 'Use the classic Windows menu', type: 'checkbox', checked: !!settings.classicMenu, click: () => { settings.classicMenu = !settings.classicMenu; writeJson('settings', settings); } }]),
    (h => ({ label: h ? `📍 My location: ${h.city}${h.country ? ', ' + h.country : ''}` : '📍 My location: not set', submenu: [
      { label: h ? `Used by the weather, live-page searches and chats · time zone ${h.timeZone}` : 'Set it so searches and the weather know where you are', enabled: false },
      { label: '✏️ Change my location…', click: () => askLocation() },
      { label: '📡 Detect from my internet connection', click: () => detectLocation() }] }))(here()),
    { label: '🔇 Silent mode: bubbles only, no speech or sounds', type: 'checkbox', checked: !!settings.voiceOff, click: () => setSilent(!settings.voiceOff) },
    g(/Wake up|Nap now/), g(/^🙈 Hide/), { label: '🔄 Restart', click: () => { log('restart from the menu'); app.relaunch(); app.quit(); } }, g(/^👋 Quit/)].filter(Boolean);
  const rest = T.filter(x => x.type !== 'separator'); if (rest.length) top.find(x => /Settings/.test(x.label)).submenu.push(sep, ...rest);
  showBuddyMenu(top);
});
// ---------- the menu window (modern look); "classic Windows menu" in Settings switches back ----------
let menuWin = null, menuActs = {}, menuModel = null, menuSeq = 0;
function modelOf(items){ return items.filter(Boolean).map(it => { if (it.type === 'separator') return { sep: true };
  const o = { label: it.label, enabled: it.enabled !== false, type: it.type || null, checked: !!it.checked };
  if (it.submenu) o.sub = modelOf(it.submenu); else if (it.click) { o.id = 'm' + (++menuSeq); menuActs[o.id] = it; } return o; }); }
function showBuddyMenu(top){
  if (settings.classicMenu) return Menu.buildFromTemplate(top).popup({ window: win });
  try {
    menuActs = {}; menuModel = { title: (mindName || 'Buddy') + '  ·  Lv ' + (readJson('pet', {})?.level || 1), items: modelOf(top) };
    const b = win.getBounds(), d = screen.getDisplayMatching(b).workArea, w = 310, h = Math.min(560, d.height - 30);
    let x = b.x - w + 36; if (x < d.x) x = Math.min(b.x + b.width - 36, d.x + d.width - w); const y = Math.max(d.y + 8, Math.min(b.y + 20, d.y + d.height - h - 8));
    try { menuWin?.close(); } catch {}
    const mw = menuWin = new BrowserWindow({ x, y, width: w, height: h, frame: false, transparent: true, resizable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, title: 'Buddy menu',
      webPreferences: { preload: path.join(DIR, 'menu-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
    mw.setAlwaysOnTop(true, 'pop-up-menu'); mw.loadFile(path.join(DIR, 'renderer', 'menu.html'));
    mw.once('ready-to-show', () => { mw.show(); mw.focus(); }); mw.on('blur', () => { try { mw.close(); } catch {} }); mw.on('closed', () => { if (menuWin === mw) menuWin = null; });
  } catch (e) { log('menu window failed, using the classic menu:', e.message); Menu.buildFromTemplate(top).popup({ window: win }); }
}
ipcMain.handle('menu-model', () => menuModel);
// ---------- research projections: the research Mind looks things up, the buddy projects a live page ----------
const RESEARCH_MIND = () => (E.RESEARCH_MIND_ID || '').trim();
// research = what the window shows now; settings.researchPages = pages she saved (kept until she deletes them, refreshable for new prices)
const research = { busy: '', query: '', full: '', result: null, error: null, saved: [], hidden: [], pageId: null, ...(settings.research || {}), busy: '' };
const pages = () => (settings.researchPages ||= []);
let researchWin = null, researchJob = 0, pendingResearch = null, chatChosen = 0, pendingPages = null;
const toResearch = () => { try { researchWin?.webContents.send('research', { ...research, page: pages().find(p => p.id === research.pageId) || null }); } catch {} };
const saveResearch = () => { settings.research = { query: research.query, full: research.full, result: research.result, saved: research.saved, hidden: research.hidden, pageId: research.pageId, thread: research.thread }; writeJson('settings', settings); };
const pageIcon = r => ({ flights: '✈️', hotels: '🏨', products: '🛍️', places: '📍' }[r?.kind] || '🔎');
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
function openResearch(){
  if (researchWin && !researchWin.isDestroyed()) { if (researchWin.isMinimized()) researchWin.restore(); researchWin.show(); researchWin.focus(); toResearch(); return; }
  const b = win.getBounds(), d = screen.getDisplayMatching(b).workArea, sb = settings.researchBounds || {};
  const w = Math.max(520, Math.min(sb.width || 780, d.width - 20)), h = Math.max(420, Math.min(sb.height || 640, d.height - 20));
  let x = b.x - w - 10; if (x < d.x + 10) x = Math.min(b.x + b.width + 10, d.x + d.width - w - 10); let y = Math.max(d.y + 10, Math.min(b.y + b.height - h, d.y + d.height - h - 10));
  if (sb.x != null && screen.getDisplayMatching({ x: sb.x, y: sb.y, width: w, height: h })) { x = sb.x; y = sb.y; }
  researchWin = new BrowserWindow({ x: Math.round(x), y: Math.round(y), width: w, height: h, minWidth: 520, minHeight: 420, frame: false, transparent: true, resizable: true, alwaysOnTop: true,
    skipTaskbar: false, hasShadow: false, show: false, title: 'Buddy research', webPreferences: { preload: path.join(DIR, 'research-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  researchWin.loadFile(path.join(DIR, 'renderer', 'research.html'));
  researchWin.once('ready-to-show', () => { researchWin.show(); toResearch(); });
  const keep = () => { try { if (!researchWin.isMinimized()) { settings.researchBounds = researchWin.getBounds(); writeJson('settings', settings); } } catch {} };
  researchWin.on('moved', keep); researchWin.on('resized', keep);
  researchWin.on('closed', () => { researchWin = null; });
}
function openPage(id){ const p = pages().find(x => x.id === id); if (!p) return;
  researchJob++; Object.assign(research, { query: p.query, full: p.full, result: p.result, error: null, busy: '', saved: p.saved || [], hidden: p.hidden || [], pageId: p.id, thread: p.thread || 'buddy-research-' + p.id }); saveResearch(); openResearch(); toResearch(); }
function deletePage(id){ settings.researchPages = pages().filter(p => p.id !== id); if (research.pageId === id) research.pageId = null; saveResearch(); toResearch(); log('🔎 page deleted'); }
async function runResearch(ask, { followup = false, refresh = false } = {}){
  const job = ++researchJob, before = research.result;
  let full;
  if (refresh) full = research.full || research.query;
  else if (followup && (research.full || research.query)) { full = `${research.full || research.query}\nFollow-up from her: ${ask}\n(Earlier results: ${(research.result?.items || []).slice(0, 6).map(i => i.title + (i.price != null ? ' ' + i.price : '')).join('; ')})`; if (!/^Keep all current pairs/.test(ask)) research.pageId = null; }
  else { full = ask; research.query = ask; research.pageId = null; research.result = null; research.saved = []; research.hidden = []; research.thread = 'buddy-research-' + Date.now().toString(36); }   // a new search: the old page's title and results go away
  if (!research.thread) research.thread = 'buddy-research-' + Date.now().toString(36);
  research.full = full; research.busy = refresh ? 'refreshing the prices' : followup ? ask : 'for "' + ask.slice(0, 90) + '"'; research.error = null; openResearch(); toResearch();
  log('🔎 research', refresh ? 'refresh' : 'started', ':', (refresh ? research.query : ask).slice(0, 120));
  try {
    const raw = await askNamedMind(RESEARCH_MIND(), researchPrompt(full, { now: new Date(), city: here()?.city || '', country: here()?.country || '', timeZone: here()?.timeZone || '' }), { alias: research.thread, timeoutMs: Number(E.RESEARCH_TIMEOUT_MS || 600000) });
    if (job !== researchJob) return;
    const r = parseResearch(raw); if (!r) { log('🔎 research reply was not usable:', String(raw).slice(0, 300)); throw new Error('the research Mind did not send results I can show'); }
    if (before && (refresh || followup)) { const old = new Map(before.items.map(i => [i.title.toLowerCase(), i])); for (const i of r.items) { const o = old.get(i.title.toLowerCase()); if (!o || o.price == null || i.price == null) continue;
      if (Math.abs(o.price - i.price) / Math.max(1e-9, Math.abs(o.price)) >= .0005) i.was = o.price; i.history = [...(o.history || [o.price]), i.price].slice(-12); } }
    research.result = r; if (!refresh) research.saved = [];
    const pg = research.pageId && pages().find(p => p.id === research.pageId);
    if (pg) Object.assign(pg, { result: r, title: r.title, updatedAt: Date.now() });
    log('🔎 research ready:', r.title, '|', r.items.length, 'items');
    toUI('say', { text: refresh ? refreshSummary(r) : spokenSummary(r), mood: 'excited', action: 'point' });
  } catch (e) { if (job !== researchJob) return; research.error = e.message; log('🔎 research failed:', e.message); toUI('say', { text: 'Hmm, my scouting hit a wall. Try again from the results window?', mood: 'worried', silent: true }); }
  finally { if (job === researchJob) { research.busy = ''; saveResearch(); toResearch(); } }
}
function refreshSummary(r){ const ch = r.items.filter(i => i.was != null), c = r.currency ? ' ' + r.currency : '';
  if (!ch.length) return 'Fresh prices are in! Nothing changed since last time.';
  const down = ch.filter(i => i.price < i.was).sort((a, b) => (a.price - a.was) - (b.price - b.was))[0];
  return down ? `Fresh prices! ${down.title} dropped to ${Math.round(down.price)}${c}, was ${Math.round(down.was)}.` : `Fresh prices are in. ${ch.length} went up a bit, sorry!`; }
ipcMain.handle('research-state', () => ({ ...research, page: pages().find(p => p.id === research.pageId) || null }));
ipcMain.on('research-op', (e, { op, id, url, text, when, w, h } = {}) => {
  const item = id && research.result?.items.find(i => i.id === id);
  if (op === 'close') { try { researchWin?.close(); } catch {} return; }
  if (op === 'minimize') { try { researchWin?.minimize(); } catch {} return; }
  if (op === 'resize' && researchWin) { const b = researchWin.getBounds(), d = screen.getDisplayMatching(b).workArea;
    researchWin.setBounds({ x: b.x, y: b.y, width: Math.round(Math.max(520, Math.min(w || b.width, d.x + d.width - b.x))), height: Math.round(Math.max(420, Math.min(h || b.height, d.y + d.height - b.y))) }); return; }
  if (op === 'open' && /^https?:\/\//i.test(String(url || ''))) { shell.openExternal(String(url)); log('🔎 opened', String(url).slice(0, 120)); return; }
  if (op === 'hide' && item) { research.hidden = [...new Set([...(research.hidden || []), id])]; const pg = pages().find(p => p.id === research.pageId); if (pg) pg.hidden = research.hidden;
    if (research.full) research.full += `\n(She removed ${item.title}; leave it out.)`; if (pg) pg.full = research.full; saveResearch(); toResearch(); return; }
  if (op === 'save' && item) { research.saved = research.saved.includes(id) ? research.saved.filter(x => x !== id) : [...research.saved, id]; const pg = pages().find(p => p.id === research.pageId); if (pg) pg.saved = research.saved; saveResearch(); toResearch(); return; }
  if (op === 'pin' && research.result) {
    if (research.pageId) { deletePage(research.pageId); return; }                                   // pressing "Saved" again removes the page
    const p = { id: 'p' + Date.now().toString(36), title: research.result.title, query: research.query, full: research.full, thread: research.thread, result: research.result, saved: research.saved, savedAt: Date.now(), updatedAt: Date.now() };
    settings.researchPages = [p, ...pages()].slice(0, 20); research.pageId = p.id; saveResearch(); toResearch(); log('🔎 page saved:', p.title); return; }
  if (op === 'refresh' && (research.full || research.query) && !research.busy) { runResearch('', { refresh: true }); return; }
  if (op === 'remind' && item) {
    const at = when === 'tomorrow' ? (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0); return d; })() : new Date(Date.now() + Math.max(5, Number(when) || 60) * 60000);
    const c = research.result.currency ? ' ' + research.result.currency : '', txt = `Check ${item.title}${item.price != null ? ' (' + Math.round(item.price) + c + ' when I looked)' : ''}${item.link ? ' ' + item.link : ''}`;
    reminders.add(at, txt); log('⏰ research reminder:', txt.slice(0, 100), at.toISOString()); toUI('reminder-set', { note: setNote(at), text: txt }); return; }
  if (op === 'followup' && String(text || '').trim()) { runResearch(String(text).trim().slice(0, 300), { followup: true }); return; }
  if (op === 'retry' && research.query) runResearch(research.query);
});
ipcMain.on('ui-log', (e, m) => log('🎧', String(m || '').slice(0, 200)));
ipcMain.on('menu-close', () => { try { menuWin?.close(); } catch {} });
ipcMain.on('menu-click', (e, id) => { const it = menuActs[id]; try { menuWin?.close(); } catch {} if (!it) return;
  try { it.click({ checked: it.type === 'checkbox' ? !it.checked : true }); } catch (err) { log('menu action failed:', err.message); } });
// ---------- live weather (free Open-Meteo service; the city comes from what she told her Mind, or "my city is …") ----------
const wx = () => (settings.weather ||= { mode: 'moments' });
const sendWx = (show = false) => { const w = wx(); if (w.kind) toUI('weather', { kind: w.kind, temp: w.temp, mode: w.mode, show }); else toUI('weather', { kind: null, mode: w.mode }); };
function setWxMode(m){ wx().mode = m; writeJson('settings', settings); sendWx(true); if (m !== 'off') weatherTick(true); }
// ---------- MY LOCATION: one place, used by the weather, live-page searches (currency, local sites, time zone) and PuppetMind ----------
// set by voice/typing ("my location is Jakarta, Indonesia", "I moved to Bali"), from the menu, or detected from her internet connection
function here(){ const L = settings.location || {}, w = settings.weather || {};
  const city = L.city || w.city || '', country = L.country || w.country || '';
  return city ? { city, country, timeZone: L.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || '', how: L.how || 'weather' } : null; }
function hereNote(){ const h = here(); return h ? `She is in ${h.city}${h.country ? ', ' + h.country : ''} (time zone ${h.timeZone}); for anything local (places, prices, events, travel) think from there.` : ''; }
async function detectLocation(){
  try { const r = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(12000) }); const j = await r.json(); if (!j.city) throw new Error(j.reason || 'no city');
    log('📍 detected from the internet connection:', j.city, j.country_name); await setCity(`${j.city}, ${j.country_name}`, true, 'detected');
  } catch (e) { log('📍 could not detect the location:', e.message); toUI('say', { text: 'I couldn\'t work out where you are from the internet connection. Tell me instead: "my location is Kuala Lumpur, Malaysia".', mood: 'confused', silent: true }); } }
function askLocation(){ win.focus(); toUI('type'); toUI('say', { text: 'Type or say: "my location is Kuala Lumpur, Malaysia" and I\'ll use it for the weather, searches and chats.', mood: 'curious', silent: true }); }
async function setCity(q, announce = true, how = 'told'){
  try { const gco = await geocode(q); if (!gco) { if (announce) toUI('say', { text: `Hmm, I couldn't find "${q}". Try the city and country, like "my city is Kuala Lumpur, Malaysia".`, mood: 'confused', silent: true }); return false; }
    const { timeZone, ...wxPart } = gco; Object.assign(wx(), wxPart, { kind: null }); settings.location = { city: gco.city, country: gco.country, lat: gco.lat, lon: gco.lon, timeZone: timeZone || '', how, at: Date.now() };
    writeJson('settings', settings); log('📍 location set:', gco.city, gco.country, timeZone || '', '(' + how + ')');
    if (announce) toUI('say', { text: `📍 Got it: ${gco.city}${gco.country ? ', ' + gco.country : ''}. Weather, searches and our chats use it now.`, mood: 'happy', action: 'ok', silent: true });
    await weatherTick(true, false); return true;
  } catch (e) { log('🌦️ city lookup failed:', e.message); if (announce) toUI('say', { text: 'I couldn\'t reach the weather service just now. I\'ll try again later.', mood: 'worried', silent: true }); return false; } }
let wxBusy = false;
async function weatherTick(force = false, announce = false){
  const w = wx(); if (wxBusy || (w.mode === 'off' && !force)) return; wxBusy = true;
  try {
    if (w.lat == null) { if (provider() === 'mock' || Date.now() - (w.askedAt || 0) < 12 * 3600_000) return; w.askedAt = Date.now(); writeJson('settings', settings);
      const c = parseCity(await ask('weather', cityQuestion())); if (!c) { log('🌦️ no city known yet'); return; } wxBusy = false; await setCity(c, false); return; }
    const c = await wxCurrent(w), kind = kindOf(c), changed = kind !== w.kind; Object.assign(w, { kind, temp: Math.round(c.temp), at: Date.now() }); writeJson('settings', settings);
    log('🌦️', w.city + ':', WX[kind]?.[1], w.temp + '°'); sendWx(changed || force);
    if (announce) toUI('say', { text: `Got it, ${w.city}! It's ${WX[kind]?.[1]} there, ${w.temp} degrees.`, mood: 'happy', action: 'ok', silent: true });
  } catch (e) { log('🌦️ weather check failed:', e.message); } finally { wxBusy = false; }
}
async function connectGoogle(){
  if (!google.configured()) return toUI('say', { text: 'First add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the .env file. The README shows how!', mood: 'curious', action: 'think' });
  toUI('say', { text: 'Opening Google sign-in in your browser…', mood: 'excited', silent: true });
  try { await google.connect(url => shell.openExternal(url)); toUI('info', info()); toUI('say', { text: 'Yay, I can see your calendar and Drive now! Try asking: what\'s on today?', mood: 'excited', action: 'cheer' }); meetingCheck(); }
  catch (e){ toUI('say', { text: 'Google sign-in didn\'t work: ' + e.message.slice(0, 80), mood: 'confused' }); }
}
ipcMain.on('open', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });
ipcMain.handle('drop-file', async (e, file) => {
  if (!google.connected()) return { text: 'Connect Google first (right-click me) and I\'ll keep files in your Drive.', mood: 'curious' };
  if (!(await confirmAsk(`Upload "${path.basename(file)}" to your Drive (Minds Buddy folder)?`))) return { text: 'Okay, not uploading it.', mood: 'calm' };
  try { await google.uploadFile(file); return { text: 'Stored it in your Drive, in the Minds Buddy folder!', mood: 'proud', action: 'cheer' }; }
  catch (err){ return { text: 'Upload failed: ' + err.message.slice(0, 80), mood: 'worried' }; }
});

// ---------- music: YouTube + internet radio, projected with synced lyrics ----------
// The music page is served from 127.0.0.1 (only this PC can reach it) because YouTube's embedded player needs a real web origin.
const music = createMusic({ youtubeKey: E.YOUTUBE_API_KEY, log });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
let pagePort = null;
const allowedStreams = new Set();   // only streams the radio search returned can be relayed
const pageServer = http.createServer((req, res) => {
  if (req.url.startsWith('/radio?')) { const s = new URL(req.url, 'http://127.0.0.1').searchParams.get('u');
    if (!s || !allowedStreams.has(s)) { res.writeHead(403); return res.end(); } return relayStream(s, res, { log }); }
  const u = new URL(req.url, 'http://127.0.0.1'), f = path.normalize(path.join(DIR, 'renderer', decodeURIComponent(u.pathname)));
  if (!f.startsWith(path.join(DIR, 'renderer')) || !/^\/(music\.html|music\.js)$/.test(u.pathname)) { res.writeHead(404); return res.end(); }
  try { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(readFileSync(f)); } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1', () => { pagePort = pageServer.address().port; });
let musicWin = null, musicQueue = [];
// "play my favourite channel": the station you saved, else the one you've listened to most
const FAV = /\b(fav(ou?rite)?s?|favorit|kesukaan|kegemaran|usual|biasa)\b/i;
let nowPlaying = null;                                              // { kind, title, artist }
function favourite(kind){
  if (kind === 'radio' && settings.favStations?.length) return settings.favStations[0].name;
  if (kind === 'radio' && settings.favStation) return settings.favStation;
  if (kind === 'yt' && settings.favSong) return settings.favSong;
  const counts = {}; habits.data.music.filter(m => m.kind === kind && !m.query && m.text).forEach(m => { const k = m.text.split(' – ')[0]; counts[k] = (counts[k] || 0) + 1; });
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}
function setFavourite(name){
  const kind = nowPlaying?.kind === 'yt' && !name ? 'yt' : 'radio';
  const v = String(name || nowPlaying?.title || '').trim().slice(0, 80);
  if (!v) { toUI('say', { text: 'Play a station first, then tell me "save this as my favourite"!', mood: 'curious', silent: true }); return; }
  if (kind === 'yt') settings.favSong = v; else { settings.favStation = v; if (nowPlaying?.station && nowPlaying.station.name === v) addFavStation(nowPlaying.station); }
  writeJson('settings', settings);
  log('⭐ favourite', kind, '=', v);
  toUI('say', { text: `Saved! ⭐ "${v}" is your favourite ${kind === 'yt' ? 'song' : 'channel'}. Just say "play my favourite ${kind === 'yt' ? 'song' : 'channel'}".`, mood: 'happy', action: 'ok', silent: true });
}
// safety net: "988 FM, firing it now!" with no [music:…] tag still plays
// ---------- games: open the arcade when she asks to play, even if the Mind only says "let's go" ----------
function kissWanted(u){ u = String(u || '');
  if (!/\b(kiss|kisses|cium|sun)\b/i.test(u) || /\b(don'?t|do not|never|jangan|stop|no more)\b/i.test(u)) return null;
  if (!/\b(give|gimme|blow|want|need|how about|another|one more|again|can i (have|get)|kiss me|a kiss|some kiss|big(ger)? kiss|cium|sun dong|please)\b/i.test(u)) return null;
  return /\b(big|bigger|biggest|huge|giant|loud|louder|real|screen|besar|gede)\b/i.test(u) ? 'big' : 'blow'; }
let gameTalkAt = 0, lastGameName = null; const pickLine = a => a[Math.floor(Math.random() * a.length)];
const GAME_RES = [['bubbles', /\bbubble(s| pop)?\b(?! ?tea)|gelembung|balon/i], ['space', /space ?(duel|ship|game|shooter)?|shoot(ing|er)|tembak|pesawat/i], ['brawl', /brawl|\bfight(ing)?\b|berantem|tinju|\bduel\b/i]];
const gameIn = t => { for (const [g, re] of GAME_RES) if (re.test(String(t || ''))) return g; return null; };
function inferGame(userText, reply = null){
  const u = String(userText || ''); if (/^\[/.test(u)) return null;
  const ctx = /\b(game|games|gaming|arcade|main game|mainan)\b/i.test(u), named = gameIn(u), recent = Date.now() - gameTalkAt < 180000;
  const intent = /\b(let'?s|play|playing|main|turn (it )?on|open|start|launch|nyalakan|buka|mulai|let'?s go|ayo|rematch|again|lagi|where is it|don'?t see|didn'?t (turn|open|start)|can'?t see)\b/i.test(u);
  if (ctx || (named && intent)) gameTalkAt = Date.now();
  if (!ctx && !named && /\b(radio|music|musik|song|lagu|channel|station|stasiun|fm|youtube|playlist)\b/i.test(u)) return null;   // that's music
  if (!intent || !(ctx || named || recent)) return null;
  if (reply === null) return named && !/\b(not|don'?t|jangan|stop)\b/i.test(u) ? named : null;     // clear ask with a game name: open right away
  const g = named || gameIn(reply) || (recent ? lastGameName : null);
  return { game: g };                                                                                        // no name: the arcade opens its game menu
}
function inferMusic(userText, reply){
  const u = String(userText || ''), rp = String(reply || '');
  if (!/\b(play|putar|setel|pasang|turn (it )?on|nyalakan|music|musik|radio|channel|song|lagu|station|stasiun|fm)\b/i.test(u)) return null;
  if (!/\b(play|playing|firing|fire|cranking|crank|putting|tuning|turning|starting|spinning|queu\w*|blasting|here comes|coming up|let'?s go)\b/i.test(rp)) return null;
  const st = rp.match(/\b(\d{2,3}(?:\.\d)?\s?FM)\b/i) || rp.match(/\b((?:[A-Z][\w&'-]*\s){1,3}(?:FM|Radio))\b/);
  if (st) return { op: 'radio', arg: st[1].trim() };
  if (FAV.test(u) || FAV.test(rp)) return { op: 'radio', arg: 'my favourite channel' };
  return null;
}
function openMusic(cmd){
  if (cmd?.arg && FAV.test(cmd.arg) && String(cmd.arg).split(/\s+/).length <= 7) {
    const kind = cmd.op === 'radio' || /\b(channel|station|radio|fm|saluran|stasiun)\b/i.test(cmd.arg) ? 'radio' : 'yt', fav = favourite(kind);
    if (!fav) { toUI('say', { text: `I don't know your favourite ${kind === 'radio' ? 'channel' : 'song'} yet! Play one and say "save this as my favourite", or tell me "my favourite channel is 988 FM".`, mood: 'curious', silent: true }); return; }
    log('⭐ playing favourite', kind, ':', fav); cmd = kind === 'radio' && settings.favStations?.length ? { op: 'favs', arg: 0 } : { op: kind, arg: fav };
  }
  if (cmd?.arg && (cmd.op === 'yt' || cmd.op === 'radio')) habits.music({ kind: cmd.op, query: cmd.arg });
  if (musicWin && !musicWin.isDestroyed()) { musicWin.showInactive(); if (cmd) musicWin.webContents.send('music-cmd', cmd); return; }
  if (!pagePort) { setTimeout(() => openMusic(cmd), 200); return; }
  const b = win.getBounds(), d = screen.getDisplayMatching(b).workArea, [w, h] = settings.musicCompact ? MUSIC_MINI : MUSIC_FULL;
  const x = Math.max(d.x + 8, Math.min(d.x + d.width - w - 8, b.x + b.width / 2 - w - 10)), y = Math.max(d.y + 8, Math.min(d.y + d.height - h - 8, b.y + b.height - h - 20));
  musicWin = new BrowserWindow({ width: w, height: h, x: Math.round(x), y: Math.round(y), frame: false, transparent: true, resizable: false, alwaysOnTop: true, skipTaskbar: false, show: false, title: 'Buddy Music',
    webPreferences: { preload: path.join(DIR, 'music-preload.cjs'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' } });
  musicWin.loadURL(`http://127.0.0.1:${pagePort}/music.html`);
  musicWin.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  musicWin.once('ready-to-show', () => musicWin.showInactive());
  musicWin.webContents.once('did-finish-load', () => { if (cmd) musicWin.webContents.send('music-cmd', cmd); });
  musicWin.on('closed', () => { musicWin = null; uiStatus.music = false; toUI('music', { playing: false, closed: true }); });
}
function musicCommand(raw){                                   // "[music:play|Tulus Hati-Hati di Jalan]", "[music:radio|jazz]", "[music:stop]" …
  const [op, ...rest] = String(raw || '').split('|'), arg = rest.join('|').trim(), o = op.trim().toLowerCase();
  if (o === 'play' || o === 'youtube' || o === 'yt') return openMusic({ op: 'yt', arg });
  if (o === 'radio') return openMusic({ op: 'radio', arg: arg || 'pop' });
  if (['pause', 'resume', 'next', 'prev', 'stop', 'toggle', 'volume', 'duck', 'unduck', 'mute'].includes(o) && musicWin) return musicWin.webContents.send('music-cmd', { op: o, arg });
}
ipcMain.handle('music-youtube', async (e, q) => { try { return { items: await music.youtube(q) }; } catch (err) { log('youtube:', err.message); return { error: err.message }; } });
ipcMain.handle('music-lyrics', async (e, m) => { try { return await music.lyrics(m); } catch (err) { log('lyrics:', err.message); return null; } });
ipcMain.handle('music-radio', async (e, q) => { try { const items = await music.radio(q); items.forEach(s => allowedStreams.add(s.url)); return { items }; } catch (err) { log('radio:', err.message); return { error: err.message }; } });
ipcMain.on('music-state', (e, st) => { uiStatus.music = !!st.playing; if (st.playing && st.title) nowPlaying = { kind: st.kind, title: st.title, artist: st.artist, station: st.station || null }; toUI('music', st); if (st.playing) { log('♪', st.kind, st.title || ''); if (st.title) habits.music({ kind: st.kind, title: [st.title, st.artist].filter(Boolean).join(' – ') }); } });
ipcMain.on('music-close', () => musicWin?.close());
// ---------- radio player: favourites list, country picker, window size ----------
const MUSIC_FULL = [640, 420], MUSIC_MINI = [500, 84];
function cleanStation(st){ return st && st.url ? { id: String(st.id || '').slice(0, 60), name: String(st.name || 'Station').slice(0, 80), url: String(st.url).slice(0, 500), favicon: String(st.favicon || '').slice(0, 500),
  country: String(st.country || '').slice(0, 60), tags: (st.tags || []).slice(0, 4).map(t => String(t).slice(0, 24)) } : null; }
function addFavStation(st){ const c = cleanStation(st); if (!c) return false; settings.favStations = [c, ...(settings.favStations || []).filter(f => f.url !== c.url && f.name !== c.name)].slice(0, 20);
  writeJson('settings', settings); allowedStreams.add(c.url); log('⭐ favourite station saved:', c.name); return true; }
ipcMain.handle('music-favs', () => { (settings.favStations || []).forEach(f => allowedStreams.add(f.url)); return settings.favStations || []; });
ipcMain.handle('music-fav-add', (e, st) => { addFavStation(st); return settings.favStations || []; });
ipcMain.handle('music-fav-remove', (e, url) => { settings.favStations = (settings.favStations || []).filter(f => f.url !== url); writeJson('settings', settings); return settings.favStations; });
ipcMain.handle('music-countries', async () => { try { return { items: await music.countries() }; } catch (err) { log('radio countries:', err.message); return { error: err.message }; } });
ipcMain.handle('music-country', async (e, { code, tag } = {}) => { try { const items = await music.byCountry(code, tag); items.forEach(st => allowedStreams.add(st.url)); settings.radioCountry = String(code || '').slice(0, 2).toUpperCase(); writeJson('settings', settings); return { items }; } catch (err) { log('radio country:', err.message); return { error: err.message }; } });
ipcMain.handle('music-prefs', () => ({ country: settings.radioCountry || '', compact: !!settings.musicCompact }));
ipcMain.on('music-minimize', () => musicWin?.minimize());
ipcMain.on('music-compact', (e, on) => {
  if (!musicWin || musicWin.isDestroyed()) return; settings.musicCompact = !!on; writeJson('settings', settings);
  const b = musicWin.getBounds(), [w, h] = on ? MUSIC_MINI : MUSIC_FULL, d = screen.getDisplayMatching(b).workArea;
  const x = Math.max(d.x, Math.min(d.x + d.width - w, b.x + b.width - w)), y = Math.max(d.y, Math.min(d.y + d.height - h, b.y + b.height - h));   // keep the bottom-right corner in place
  musicWin.setResizable(true); musicWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h }); musicWin.setResizable(false);
});
ipcMain.on('music-log', (e, m) => log('music:', String(m).slice(0, 300)));
ipcMain.on('music', (e, cmd) => cmd?.op === 'fav-set' ? setFavourite(cmd.arg) : cmd?.op === 'raw' ? musicCommand(cmd.arg) : cmd?.op && ['yt', 'radio'].includes(cmd.op) ? openMusic(cmd) : musicCommand(cmd?.op));
app.on('will-quit', () => { try { pageServer.close(); } catch (_) {} });

// ---------- arcade: the buddy projects a game window ----------
let arcade = null;
// ---------- announcement voice picker ----------
let picker = null;
function openVoicePicker(){
  if (picker && !picker.isDestroyed()) { picker.show(); picker.focus(); return; }
  picker = new BrowserWindow({ width: 460, height: 640, title: 'Announcement voice', autoHideMenuBar: true, backgroundColor: '#0a1328', alwaysOnTop: true,
    webPreferences: { preload: path.join(DIR, 'picker-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  picker.loadFile(path.join(DIR, 'renderer', 'voice-picker.html'));
  picker.on('closed', () => { picker = null; });
}
ipcMain.handle('announce-get', () => settings.announce || null);
ipcMain.on('announce-set', (e, c) => {
  const ok = v => String(v || '').slice(0, 120);
  settings.announce = { voice: ok(c?.voice), style: ok(c?.style) || 'mall', chime: ok(c?.chime) || 'mall', opener: c?.opener !== false, picked: true };
  writeJson('settings', settings); toUI('announce', settings.announce); log('announcement voice:', settings.announce.voice, settings.announce.style, settings.announce.chime);
});
ipcMain.on('picker-close', () => picker?.close());

// ---------- blind box celebration: a full-screen party on top of everything ----------
let cele = null, celeReady = false, celeQueue = [];
function toCele(ch, d){ if (cele && !cele.isDestroyed() && celeReady) cele.webContents.send(ch, d); else celeQueue.push([ch, d]); }
function openCelebrate(){
  if (cele && !cele.isDestroyed()) { cele.show(); cele.focus(); return true; }
  if (uiStatus.inCall) { log('🎁 blind box: in a meeting, keeping the party for later'); return false; }
  if (deepFocus.on) { log('🎁 blind box: she is focused, keeping the party for later'); return false; }   // never pop a party over a meeting
  const d = screen.getDisplayMatching(win.getBounds()).bounds;
  cele = new BrowserWindow({ x: d.x, y: d.y, width: d.width, height: d.height, frame: false, transparent: true, resizable: false, movable: false, alwaysOnTop: true, skipTaskbar: true,
    hasShadow: false, show: false, title: 'Blind box!', webPreferences: { preload: path.join(DIR, 'celebrate-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  cele.setAlwaysOnTop(true, 'screen-saver'); celeReady = false;
  cele.loadFile(path.join(DIR, 'renderer', 'celebrate.html'));
  cele.webContents.once('did-finish-load', () => { celeReady = true; celeQueue.splice(0).forEach(([ch, x]) => cele.webContents.send(ch, x)); });
  cele.once('ready-to-show', () => { cele.show(); cele.focus(); });
  cele.on('closed', () => { cele = null; celeReady = false; celeQueue = []; });
  return true;
}
ipcMain.on('celebrate', (e, d = {}) => {
  if (d.stage === 'box') openCelebrate();
  if (d.stage === 'opening') { if (openCelebrate()) toCele('cele-opening'); }
  if (d.stage === 'reveal' && cele && !cele.isDestroyed()) toCele('cele-reveal', d);
});
ipcMain.on('cele-open', () => toUI('cmd', { type: 'openbox' }));
ipcMain.on('cele-later', () => cele?.close());
ipcMain.on('cele-done', () => cele?.close());

function openArcade(name, { demo = false } = {}){
  if (arcade && !arcade.isDestroyed()) { arcade.show(); arcade.focus(); if (name) arcade.webContents.send('arcade-game', name); return; }
  const d = screen.getDisplayMatching(win.getBounds()).workArea, w = 760, h = 540;
  arcade = new BrowserWindow({ width: w, height: h, x: Math.round(d.x + (d.width - w) / 2), y: Math.round(d.y + (d.height - h) / 2), frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: false, show: false, title: 'Buddy Arcade', webPreferences: { preload: path.join(DIR, 'arcade-preload.cjs'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' } });   // trash talk is spoken from the game loop, not from a click
  const bb = win.getBounds(), bx = (bb.x + bb.width / 2 - (d.x + d.width / 2)) / (w / 2), by = (bb.y + bb.height / 2 - (d.y + d.height / 2)) / (h / 2);   // beam comes from the buddy's side
  arcade.loadFile(path.join(DIR, 'renderer', 'arcade.html'), { query: { ...(name ? { game: name } : {}), ...(demo ? { demo: '1' } : {}), bx: String(Math.max(-1, Math.min(1, bx)).toFixed(2)), by: String(Math.max(-1, Math.min(1, by)).toFixed(2)) } });
  arcade.once('ready-to-show', () => { arcade.show(); arcade.focus(); });
  arcade.on('closed', () => { arcade = null; uiStatus.game = false; toUI('arcade', { type: 'closed' }); });
  uiStatus.game = true; toUI('arcade', { type: 'open', game: name });
}
ipcMain.on('arcade-close', () => arcade?.close());
ipcMain.on('arcade-event', (e, ev) => toUI('arcade', ev));
ipcMain.on('arcade-result', (e, r) => { habits.game(r.game); if (r.weekly && r.won) { const q = evo.completeQuest(); if (q) { log('⭐ weekly quest done:', q.name); setTimeout(() => toUI('evolution-reward', q), 2500); } } log('arcade:', r.game, r.won ? 'you won' : r.tie ? 'tie' : 'buddy won', r.score); toUI('arcade', { type: 'result', ...r }); });
ipcMain.on('open-arcade', (e, name) => openArcade(name));

// ---------- presentation: the buddy presents itself on projected slides (script in lib/presentation.js) ----------
let pres = null, presWin = null;
function presenterName(){
  if ((E.PRESENTER_NAME || '').trim()) return E.PRESENTER_NAME.trim();
  for (const f of profile.facts || []) { const m = String(f).match(/(?:name is|named|called)\s+([A-Z][\p{L}'-]+)/u); if (m) return m[1]; }
  return '';
}
const presSend = (ch, d) => { if (presWin && !presWin.isDestroyed()) presWin.webContents.send(ch, d); };
const presAlive = tok => pres && pres.tok === tok;
async function startPresentation(opts = {}){
  if (pres || !alive()) return;
  const disp = screen.getDisplayMatching(win.getBounds()), d = disp.bounds, wa = disp.workArea, old = win.getBounds();
  const slides = allSlides(opts.preview || []).filter(s => !s.hidden).map(s => ({ ...s, final: false })); if (!slides.length) return; slides[slides.length - 1].final = true;
  pres = { i: 0, tok: 0, slides, paused: false, old, wait: null, radio: false, arcade: false };
  uiStatus.presenting = true; if (sleeping) { await wakeUp(false); await wait(800); }
  moveTo(wa.x + wa.width * .80 - old.width / 2, wa.y + wa.height * .52 - old.height / 2);           // the buddy stands beside its projection
  presWin = new BrowserWindow({ x: d.x, y: d.y, width: d.width, height: d.height, frame: false, transparent: true, resizable: false, movable: false, skipTaskbar: true, hasShadow: false, show: false,
    title: 'Buddy presents', webPreferences: { preload: path.join(DIR, 'present-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  presWin.loadFile(path.join(DIR, 'renderer', 'present.html'));
  presWin.once('ready-to-show', () => { presWin.show(); presWin.focus(); win.moveTop();
    const b = win.getBounds(); presSend('present-init', { bx: b.x - d.x + b.width * .28, by: b.y - d.y + b.height * .66 }); setTimeout(() => runSlide(opts.preview?.length ? Math.max(0, slides.findIndex(x => x.id === opts.preview[0].id)) : 0), 1300); });
  presWin.on('closed', () => { presWin = null; if (pres) endPresentation(); });
  log('🎤 presentation started:', slides.length, 'slides');
}
function sayLine(st, tok){
  const id = Date.now() + Math.random();
  toUI('present-line', { id, text: st.say, mood: st.mood, action: st.action });
  return new Promise(res => { const done = () => { if (pres?.wait?.id === id) pres.wait = null; res(); };
    if (pres) pres.wait = { id, done }; setTimeout(done, Math.max(5000, st.say.length * 110) + 4000); });
}
ipcMain.on('present-done', (e, id) => { if (pres?.wait?.id === id) pres.wait.done(); });
async function presDemo(what){
  if (what === 'radio-on') { pres.radio = true; presSend('present-radio', true); openMusic(settings.favStations?.length ? { op: 'favs', arg: 0 } : { op: 'radio', arg: 'pop' }); }
  if (what === 'radio-off') { pres.radio = false; presSend('present-radio', false); musicCommand('stop'); setTimeout(() => { try { musicWin?.minimize(); } catch {} }, 300); }
  if (what === 'arcade-open') { pres.arcade = true; openArcade('bubbles', { demo: true }); }
  if (what === 'arcade-close') { pres.arcade = false; arcade?.close(); setTimeout(() => { try { presWin?.focus(); win.moveTop(); } catch {} }, 300); }
}
async function runSlide(i){
  if (!pres) return; i = Math.max(0, Math.min(pres.slides.length - 1, i));
  const tok = ++pres.tok; pres.i = i; const s = pres.slides[i]; pres.qa = false; toUI('present-deaf', true);
  if (pres.radio && s.id !== 'radio') await presDemo('radio-off'); if (pres.arcade && s.id !== 'arcade') await presDemo('arcade-close');
  presSend('present-slide', { i, n: pres.slides.length, slide: (s.art || s.duo) ? withArt(s) : s, layers: layerList().map(l => ({ id: l.id, name: l.name, file: l.file })) });
  await wait(1100);
  for (const st of s.steps){
    while (pres?.paused && presAlive(tok)) await wait(200);
    if (!presAlive(tok)) return;
    if (st.reveal) presSend('present-reveal');
    if ('wear' in st) { toUI('present-wear', st.wear); presSend('present-wear', st.wear); }
    if (st.action) presSend('present-hot', st.action); if (st.mood) presSend('present-hot', st.mood);
    if (st.demo) await presDemo(st.demo);
    if (st.say) { presSend('present-caption', st.say); await sayLine(st, tok); }
    else if (st.mood || st.action) toUI('present-line', { id: 0, text: '', mood: st.mood, action: st.action });
    if (st.wait) await wait(st.wait);
  }
  if (presAlive(tok)) presSend('present-reveal', true);                // anything still hidden on this slide appears
  if (presAlive(tok) && s.final) { pres.qa = true; toUI('present-deaf', false); log('🎤 last slide: listening again for questions'); }
  if (!presAlive(tok) || s.final) return;
  await wait(1400); if (presAlive(tok)) runSlide(i + 1);
}
function presentCtl(op){
  if (!pres) return;
  const skip = () => { toUI('present-stop'); pres.wait?.done(); };
  if (op === 'next') { skip(); runSlide(pres.i + 1); }
  if (op === 'back') { skip(); runSlide(pres.i - 1); }
  if (op === 'pause' || (op === 'toggle' && !pres.paused)) { pres.paused = true; presSend('present-paused', true); }
  else if (op === 'resume' || op === 'toggle') { pres.paused = false; presSend('present-paused', false); }
  if (op === 'end') endPresentation();
}
ipcMain.on('present-ctl', (e, op) => presentCtl(op));
// ---------- the BIG kiss: zooms up from the buddy and squishes against the whole screen ----------
let kissWin = null;
ipcMain.on('big-kiss', () => {
  if (kissWin || pres || uiStatus.inCall || !alive()) return;
  const d = screen.getDisplayMatching(win.getBounds()).bounds, b = win.getBounds(), silent = quiet || settings.voiceOff;
  kissWin = new BrowserWindow({ x: d.x, y: d.y, width: d.width, height: d.height, frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, show: false,
    alwaysOnTop: true, title: 'Muach!', webPreferences: { contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' } });
  kissWin.setAlwaysOnTop(true, 'screen-saver'); kissWin.setIgnoreMouseEvents(true);
  kissWin.loadFile(path.join(DIR, 'renderer', 'kiss.html'), { query: { bx: String(Math.round(b.x - d.x + b.width / 2)), by: String(Math.round(b.y - d.y + b.height * .65)), ...(silent ? { quiet: '1' } : {}) } });
  kissWin.once('ready-to-show', () => kissWin?.showInactive());
  kissWin.on('closed', () => { kissWin = null; });
  setTimeout(() => toUI('say', { text: 'Muaaaaach!', mood: 'lovestruck', answer: true }), 900);
  setTimeout(() => { try { kissWin?.close(); } catch {} }, 3400); log('💋 big kiss');
});
// ---------- presentation studio: showoff.mind writes new slides for the features she picks ----------
const showoff = () => { const o = (settings.showoff ||= { extras: [], pending: null, lastRefresh: 0, error: null }); o.extras ||= []; o.edits ||= {}; o.order ||= []; o.art ||= {}; o.icons ||= {}; return o; };
// every slide as it will be shown: built-in + added, with her edits, order and hidden flags
function allSlides(preview = []){ const o = showoff();
  return applyEdits(presentationScript({ name: presenterName(), layers: layerList().map(l => l.id), costumes: costumeList().filter(c => !c.body && !c.remakeOf).map(c => c.id), extras: [...o.extras, ...preview] }), o).map(s => !s.art && o.art[s.id]?.art ? { ...s, art: o.art[s.id].art } : s); }   // built-in slides can have a painted picture too
async function askShowoff(what, fn){ const o = showoff(); if (showoffBusy || !SLIDES_MIND()) return; showoffBusy = what; o.error = null; toShowoff();
  try { await fn(o); } catch (e) { o.error = e.message; log('🎤', what, 'failed:', e.message); } finally { showoffBusy = false; writeJson('settings', settings); toShowoff(); } }
let showoffWin = null, showoffBusy = false, showoffCands = [];
const SLIDES_MIND = () => (E.SLIDES_MIND_ID || '').trim();
const gitOut = args => new Promise(ok => { try { execFile('git', args, { cwd: DIR, timeout: 8000, windowsHide: true, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } }, (err, out) => ok(err ? '' : String(out))); } catch { ok(''); } });
async function readmeThen(since){ const rev = (await gitOut(['rev-list', '-1', `--before=${new Date(since).toISOString()}`, 'HEAD'])).trim(); return rev ? gitOut(['show', `${rev}:README.md`]) : ''; }
function gitLog(since){ return new Promise(ok => { try { execFile('git', ['log', '--no-merges', `--since=${new Date(since).toISOString()}`, '--pretty=%s', '-n', '40'], { cwd: DIR, timeout: 8000, windowsHide: true }, (err, out) => ok(err ? '' : String(out))); } catch { ok(''); } }); }
async function showoffCandidates(){
  const o = showoff(), shown = new Set(o.extras.flatMap(e => e.from || []));
  const since = o.lastRefresh || Date.now() - 30 * 86400_000;
  let now = ''; try { now = readFileSync(path.join(DIR, 'README.md'), 'utf8'); } catch {}
  const docs = readmeCandidates(await readmeThen(since), now);                       // what's new, found by itself from the README
  const git = dropRepeats(commitCandidates(await gitLog(since)), docs);
  const out = docs.length || git.length ? [...docs, ...git] : FEATURES;               // the hand list only if git/README can't be read
  return out.filter(c => !shown.has(c.id));
}
async function showoffState(){ const o = showoff(); if (!showoffBusy) showoffCands = await showoffCandidates();
  return { mind: SLIDES_MIND(), painter: IMG_SERVICE() === 'mind' ? E.DRAW_MIND_ID.trim() : '', busy: showoffBusy, pending: o.pending && o.pending.map(withArt), extras: o.extras.map(withArt), error: o.error, candidates: showoffCands, revision: o.revision || null,
    slides: allSlides().map(s => ({ id: s.id, title: s.title, kicker: s.kicker, hidden: !!s.hidden, edited: !!o.edits[s.id] && Object.keys(o.edits[s.id]).some(k => k !== 'hidden'), added: o.extras.some(x => x.id === s.id), last: !!s.final, demo: s.steps.some(x => x.demo || x.wear), ed: editable(s), layout: layoutOf(s),
      cards: s.duo ? s.duo.map(c => { const k = iconKey(c.name), it = o.icons[k] || {}; return { ...c, key: k, iconUrl: iconUrl(k), painting: it.status === 'painting', iconError: it.error || null }; }) : null, pic: (a => ({ id: s.id, art: a.art || null, artUrl: artUrl(a), artStale: !!a.artStale, artError: a.artError || null, noArt: !!a.noArt }))(o.extras.find(x => x.id === s.id) || o.art[s.id] || {}) })) }; }
// ---- painter.buddy paints a picture for each new slide (one at a time); she can redraw or drop it
const SLIDE_ART = path.join(DATA, 'slide-art'); mkdirSync(SLIDE_ART, { recursive: true });
const artUrl = s => { if (!s?.art || s.art === 'painting') return null; try { return 'data:image/png;base64,' + readFileSync(path.join(SLIDE_ART, path.basename(s.art))).toString('base64'); } catch { return null; } };
const withArt = s => ({ ...s, artUrl: layoutOf(s) === 'cards' ? null : artUrl(s), imageFile: imageFile(s.image || (layoutOf(s) === 'cards' ? 'buddy' : autoImage(s))),
  ...(s.duo ? { duo: s.duo.map(c => ({ ...c, iconUrl: iconUrl(iconKey(c.name)) })) } : {}) });      // cards: one library icon per card, no scene
// ---- the shared icon library: one painted icon per named thing (PuppetMind, painter.buddy…), reused on every slide
const iconUrl = k => { const f = showoff().icons[k]?.file; if (!f) return null; try { return 'data:image/png;base64,' + readFileSync(path.join(SLIDE_ART, path.basename(f))).toString('base64'); } catch { return null; } };
function queueIcon(name, role = ''){ if (IMG_SERVICE() !== 'mind') return; const o = showoff(), k = iconKey(name); if (!k) return; const it = (o.icons[k] ||= {});
  if (it.status === 'painting') return; Object.assign(it, { name, role, status: 'painting', error: null, fresh: !!it.file }); if (!paintQueue.includes('icon:' + k)) paintQueue.push('icon:' + k); writeJson('settings', settings); toShowoff(); paintNext(); }
function ensureIcons(){ if (IMG_SERVICE() !== 'mind') return; const o = showoff(); for (const s of [...allSlides(), ...(o.pending || [])]) if (s.duo && !s.hidden) for (const c of s.duo) { const it = o.icons[iconKey(c.name)]; if (!it?.file && it?.status !== 'painting' && !it?.error) queueIcon(c.name, c.role); } }
async function paintIcon(k){ const o = showoff(), it = o.icons[k]; if (!it) return;
  try { log('🎨 painter.buddy is painting the icon:', it.name);
    const buf = await drawWithMind(iconMessage(it.name, it.role), 'buddy-slide-art', { fresh: !!it.fresh, withRef: false });
    const w = await labWindow(), cut = await w.webContents.executeJavaScript(`cutBg(${JSON.stringify('data:image/png;base64,' + buf.toString('base64'))})`, true);
    const file = `icon-${k}-${Date.now().toString(36)}.png`; writeFileSync(path.join(SLIDE_ART, file), Buffer.from(cut.split(',')[1], 'base64')); Object.assign(it, { file, status: null, error: null }); log('🎨 icon ready:', it.name);
  } catch (e) { Object.assign(it, { status: null, error: e.message }); log('🎨 icon failed:', it.name, e.message); }
  writeJson('settings', settings); toShowoff(); }
const paintQueue = []; let painting = false;
function slideById(id){ const o = showoff(), l = [...(o.pending || []), ...o.extras].filter(s => s.id === id);
  if (!l.length && allSlides().some(s => s.id === id)) l.push(o.art[id] ||= { id, builtin: true }); return l; }
function queuePaint(id){ if (IMG_SERVICE() !== 'mind') return; slideById(id).forEach(s => { if (s.art && s.art !== 'painting') s.fresh = true; s.art = 'painting'; s.artError = null; s.noArt = false; }); if (!paintQueue.includes(id)) paintQueue.push(id); writeJson('settings', settings); toShowoff(); paintNext(); }
async function paintNext(){
  if (painting || !paintQueue.length) return; painting = true; const id = paintQueue.shift();
  if (String(id).startsWith('icon:')) { await paintIcon(id.slice(5)); painting = false; paintNext(); return; }
  const s0 = slideById(id)[0]; let file = null, err = null;
  if (s0 && !s0.noArt) try {
    log('🎨 painter.buddy is painting the slide:', s0.title || id);
    const now1 = allSlides().find(x => x.id === id), scene = (s0.artStale || s0.builtin) && now1 ? `props that show "${now1.title}": ${[...(now1.bullets || now1.flow || []), ...now1.steps.map(x => x.say).filter(Boolean)].join('; ').slice(0, 200)}` : (s0.illustration || `props that show: ${s0.title}`);
    let directed = null;                                                       // showoff.mind directs the scene whenever the slide's own description is missing or out of date
    if (SLIDES_MIND() && now1 && (s0.artStale || s0.builtin || !s0.illustration)) try { directed = parseScene(await askNamedMind(SLIDES_MIND(), scenePrompt({ slide: now1, name: presenterName() }), { alias: 'buddy-slides', timeoutMs: 180000 })); if (directed) { s0.illustration = directed; log('🎬', SLIDES_MIND(), 'directed the scene:', directed.slice(0, 140)); } } catch (e) { log('🎬 scene direction failed, using the slide text:', e.message); }
    const buf = await drawWithMind(slideArtMessage(directed || scene), 'buddy-slide-art', { fresh: !!s0.fresh, withRef: false });   // props only: no buddy reference, so it isn't tempted to draw her
    const w = await labWindow(), cut = await w.webContents.executeJavaScript(`cutBg(${JSON.stringify('data:image/png;base64,' + buf.toString('base64'))})`, true);
    file = `${id}-${Date.now().toString(36)}.png`; writeFileSync(path.join(SLIDE_ART, file), Buffer.from(cut.split(',')[1], 'base64')); log('🎨 slide picture ready:', s0.title || id);
  } catch (e) { err = e.message; log('🎨 slide picture failed:', e.message); }
  slideById(id).forEach(s => { if (s.noArt) return; s.art = file; s.artError = err; if (file) s.artStale = false; });
  writeJson('settings', settings); toShowoff(); painting = false; paintNext();
}
const toShowoff = async () => { if (showoffWin && !showoffWin.isDestroyed()) showoffWin.webContents.send('showoff', await showoffState()); };
ipcMain.handle('showoff-state', () => showoffState());
function openShowoff(){
  if (showoffWin && !showoffWin.isDestroyed()) { showoffWin.show(); showoffWin.focus(); toShowoff(); return; }
  showoffWin = new BrowserWindow({ width: 600, height: 760, title: 'Presentation studio', autoHideMenuBar: true, backgroundColor: '#0d1030', alwaysOnTop: true,
    webPreferences: { preload: path.join(DIR, 'showoff-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  showoffWin.loadFile(path.join(DIR, 'renderer', 'showoff.html')); showoffWin.on('closed', () => { showoffWin = null; });
}
async function refreshSlides(pickedIds = [], own = ''){
  const o = showoff(); if (showoffBusy || !SLIDES_MIND()) return;
  const picked = showoffCands.filter(c => pickedIds.includes(c.id)); if (own) picked.push({ id: 'own:' + Date.now(), name: own.slice(0, 120), note: 'described by her' });
  if (!picked.length) return;
  showoffBusy = true; o.error = null; toShowoff(); log('🎤 asking', SLIDES_MIND(), 'for slides about:', picked.map(p => p.name).join(', '));
  try {
    const current = presentationScript({ name: presenterName(), extras: o.extras });
    const reply = await askNamedMind(SLIDES_MIND(), slidesPrompt({ current, picked, name: presenterName() }), { alias: 'buddy-slides' });
    const slides = parseSlides(reply).map(s => ({ ...s, from: picked.map(p => p.id) }));
    o.pending = slides; log('🎤 new slides ready for her check:', slides.map(s => s.title).join(' | '));
    setTimeout(() => slides.forEach(s => queuePaint(s.id)), 200);
    toUI('say', { text: 'Ooh, new slides about me are ready! Check them in the presentation studio.', mood: 'excited', action: 'jump', silent: true });
  } catch (e) { o.error = e.message; log('🎤 slides failed:', e.message); }
  finally { showoffBusy = false; writeJson('settings', settings); toShowoff(); }
}
ipcMain.on('showoff', (e, { op, picked, own, id, ids, edit, dir, instruction } = {}) => {
  const o = showoff(), cur = () => allSlides(), E1 = i => (o.edits[i] ||= {});
  const stale = i => { o.extras.filter(x => x.id === i).forEach(x => { x.artStale = true; }); if (o.art[i]?.art) o.art[i].artStale = true; };      // her words changed: the picture may no longer match
  if (op === 'edit' && id) { const s = cur().find(x => x.id === id); if (s) { Object.assign(E1(id), cleanEdit(edit, s)); stale(id); } }
  if (op === 'hide' && id) E1(id).hidden = !E1(id).hidden;
  if (op === 'icon-paint' && edit?.name) { const k = iconKey(edit.name); if (o.icons[k]) o.icons[k].error = null; queueIcon(edit.name, edit.role || ''); return; }
  if (op === 'sync' && id) { op = 'revise'; instruction = SYNC_INSTRUCTION; }
  if (op === 'reset' && id) delete o.edits[id];
  if (op === 'move' && id) { const L = cur().map(s => s.id), i = L.indexOf(id), j = i + (dir < 0 ? -1 : 1); if (i >= 0 && j >= 0 && j < L.length) { [L[i], L[j]] = [L[j], L[i]]; o.order = L; } }
  if (op === 'revise' && id && instruction) { askShowoff('revising a slide', async () => { const s = cur().find(x => x.id === id); if (!s) return;
      const r = await askNamedMind(SLIDES_MIND(), revisePrompt({ slide: s, instruction, name: presenterName() }), { alias: 'buddy-slides' });
      o.revision = { id, title: s.title, before: editable(s), after: { ...editable(s), ...Object.fromEntries(Object.entries(parseRevision(r, s)).filter(([, v]) => Array.isArray(v) ? v.length : v)) } }; log('🎤 revised slide ready:', s.title); }); return; }
  if (op === 'use-revision' && o.revision) { const s = cur().find(x => x.id === o.revision.id); if (s) { Object.assign(E1(s.id), cleanEdit(o.revision.after, s)); stale(s.id); } o.revision = null; }
  if (op === 'skip-revision') o.revision = null;
  if (op === 'combine' && ids?.length >= 2) { askShowoff('combining slides', async () => { const ss = cur().filter(x => ids.includes(x.id)); if (ss.length < 2) return;
      const r = await askNamedMind(SLIDES_MIND(), combinePrompt({ slides: ss, name: presenterName() }), { alias: 'buddy-slides' });
      const one = parseSlides(r).slice(0, 1).map(s => ({ ...s, replaces: ss.map(x => x.id), from: ss.flatMap(x => o.extras.find(e => e.id === x.id)?.from || []) }));
      o.pending = one; log('🎤 combined slide ready:', one[0].title); setTimeout(() => queuePaint(one[0].id), 200); }); return; }
  if (op === 'use' && o.pending) for (const p of o.pending) if (p.replaces?.length) {            // a combined slide takes the place of the slides it replaces
    const L = cur().map(s => s.id), at = L.indexOf(p.replaces[0]); o.order = L.filter(i => !p.replaces.includes(i) && i !== p.id); o.order.splice(Math.max(0, Math.min(at, o.order.length)), 0, p.id);
    for (const rid of p.replaces) { if (o.extras.some(x => x.id === rid)) o.extras = o.extras.filter(x => x.id !== rid); else E1(rid).hidden = true; } }
  if (op === 'refresh') refreshSlides(picked || [], own || '');
  if (op === 'use' && o.pending) { const ids = new Set(o.pending.map(s => s.id)); o.extras = [...o.extras.filter(s => !ids.has(s.id)), ...o.pending.map(s => ({ ...s, fresh: undefined }))]; o.pending = null; o.lastRefresh = Date.now(); log('🎤 slides added to the presentation'); }
  if (op === 'skip') o.pending = null;
  if (op === 'remove') o.extras = o.extras.filter(s => s.id !== id);
  if (op === 'redraw' && id) { queuePaint(id); return; }
  if (op === 'noart' && id) slideById(id).forEach(s => { s.noArt = true; s.art = null; const q = paintQueue.indexOf(id); if (q >= 0) paintQueue.splice(q, 1); });
  if (op === 'preview' && o.pending) { const p = o.pending; if (!pres) startPresentation({ preview: p }); }
  writeJson('settings', settings); toShowoff(); setTimeout(ensureIcons, 300);      // any card without a library icon gets one painted
});
function endPresentation(){
  if (!pres) return; const p = pres; pres = null; uiStatus.presenting = false;
  toUI('present-stop'); toUI('present-wear', { clear: true }); toUI('present-deaf', false);
  if (p.radio) musicCommand('stop'); if (p.arcade) arcade?.close();
  presSend('present-end'); setTimeout(() => { try { presWin?.close(); } catch {} }, 900);
  moveTo(p.old.x, p.old.y); log('🎤 presentation ended');
  setTimeout(() => toUI('say', { text: 'Phew! How did I do? Be honest. Actually, be nice.', mood: 'shy', action: 'giggle', silent: true }), 1200);
}

// ---------- initiative: it starts conversations at natural pauses ----------
const uiStatus = { busy: false, focus: false, inCall: false, touched: Date.now(), hidden: false, game: false, music: false };
ipcMain.on('status', (e, st) => Object.assign(uiStatus, st));
ipcMain.on('initiative-feedback', (e, v) => initiative.feedback(v));
const CHATTY = { quiet: '🤐 Quiet (only when asked)', normal: '🙂 Normal (every ~40 min)', chatty: '🤩 Chatty (every ~20 min)' };
const initiative = createInitiative({
  level: () => settings.chattiness || 'normal',
  flags: () => (settings.initiative ||= {}), saveFlags: () => writeJson('settings', settings),
  blocked: () => !alive() || (sleeping && !dozing) || quiet || !win.isVisible() || uiStatus.busy || uiStatus.focus || uiStatus.inCall || uiStatus.game || uiStatus.music || uiStatus.presenting || deepFocus.on || fixing,
  lastTouchAgo: () => Date.now() - (uiStatus.touched || 0),
  timeline, google, reminders, facts: () => profile.facts, log,
  speak: async (kind, ctx) => {
    if (sleeping && dozing) { await wakeUp(false); await wait(1200); }   // *yawn*… oh! I just thought of something
    toUI('thinking');
    const r = await brain.proactive(kind, ctx);
    if (r?.text) { log('buddy (initiative):', r.text.slice(0, 100)); toUI('say', { text: r.text, mood: r.mood || 'happy', action: r.action || 'wave', scene: r.scene, show: r.show, fx: r.fx, choices: r.choices, proactive: kind }); }
    else toUI('thinking-done');
    return r;
  },
});
function setChattiness(v){ settings.chattiness = v; writeJson('settings', settings); toUI('say', { text: { quiet: 'Okay, I\'ll zip it unless you need me. 🤐', normal: 'Normal chat mode! I\'ll pop in now and then.', chatty: 'Chatty mode! You won\'t get rid of me now. 😄' }[v], mood: 'happy', action: 'wink', silent: true }); }

// ---------- sleep / wake / welcome back ----------
let sleeping = false, sleptAt = 0, focusSince = Date.now(), lastStretch = Date.now();
let manualNap = false, dozing = false;   // dozing = it nodded off because nothing was happening, while you're still working   // "Nap now": stays asleep until you poke it, talk to it or an alert comes (the click itself must not wake it)
// ---------- dreams your Mind designs from what you've been into lately ----------
const DREAMS_PER_DAY = Number(E.DREAMS_PER_DAY ?? 3), DREAM_GAP_H = Number(E.DREAM_EVERY_HOURS ?? 3);
let dreamBusy = false;
async function newDream(force = false){
  if (dreamBusy || settings.dreams === false || provider() === 'mock') return null;
  if (!force && (quiet || habits.dreamsToday() >= DREAMS_PER_DAY || Date.now() - habits.lastDreamAt() < DREAM_GAP_H * 3600_000)) return null;
  dreamBusy = true;
  try {
    const dogName = E.DOG_NAME || settings.dogName || '';
    const r = await ask('dreams', dreamPrompt({ lately: habits.summary({ facts: profile.facts, dogName }), past: habits.dreams().map(d => d.title), dogName }));
    const d = parseDream(r);
    if (!d) { log('dream: no recipe in the reply:', String(r || '').slice(0, 120)); return null; }
    habits.addDream(d); log('💭 new dream:', d.title, '|', d.place, d.props.join(','), '|', d.why); toUI('dreams', habits.dreams()); return d;
  } catch (e){ log('dream failed:', e.message); return null; } finally { dreamBusy = false; }
}
ipcMain.handle('dreams-get', () => habits.dreams());
const ART_FILES = new Set(['buddy-base.png', 'buddy-mask-headset.png', 'buddy-mask-mic.png', 'buddy-mask-headset-full.png']);
// costumes: full outfit artworks of the buddy, listed in renderer/costumes/costumes.json
function costumeList(){ try { return Object.values(JSON.parse(readFileSync(path.join(DIR, 'renderer', 'costumes', 'costumes.json'), 'utf8'))); } catch { return []; } }
ipcMain.handle('costumes', () => costumeList());
ipcMain.handle('remakes', () => remakeMap());
// merch LAYERS drawn on the one shared buddy body (renderer/layers/layers.json); see tools/make-layer.py
function layerList(){ try { return Object.values(JSON.parse(readFileSync(path.join(DIR, 'renderer', 'layers', 'layers.json'), 'utf8'))); } catch { return []; } }
ipcMain.handle('layers', () => layerList());
// face accessories (e.g. a duck bill over the mouth), listed in renderer/accessories/accessories.json
function accessoryList(){ try { return Object.values(JSON.parse(readFileSync(path.join(DIR, 'renderer', 'accessories', 'accessories.json'), 'utf8'))); } catch { return []; } }
ipcMain.handle('accessories', () => accessoryList());
ipcMain.handle('art', (e, f = 'buddy-base.png') => { if (!ART_FILES.has(f) && !/^(costumes|accessories|layers|poses|food)\/[a-z0-9-]+\.png$/.test(f)) return null; try { return 'data:image/png;base64,' + readFileSync(path.join(DIR, 'renderer', f)).toString('base64'); } catch { return null; } });
ipcMain.on('touch', (e, k) => { uiStatus.touched = Date.now(); if (!minimized) habits.touch(String(k || '').slice(0, 24)); });

// ---------- weekly evolution: your Mind grows the buddy from your week ----------
let evoBusy = false;
const writeIdeas = () => { try { writeFileSync(path.join(DIR, 'IDEAS.md'), ideasMarkdown(evo.data.ideas)); } catch (e){ log('IDEAS.md:', e.message); } };
async function runEvolution(force = false){
  if (evoBusy || provider() === 'mock') return;
  if (!force && (quiet || !evo.due())) return;
  evoBusy = true;
  if (force) toUI('say', { text: '🌱 Evolution time! Let me look back at your week…', mood: 'excited', action: 'think', silent: true });
  try {
    const dogName = E.DOG_NAME || settings.dogName || '';
    const r = await ask('evolution', evolutionPrompt({ lately: habits.summary({ facts: profile.facts, dogName }), petLevel: Number((petNote.match(/level (\d+)/) || [])[1]) || 1,
      outfits: evo.data.history.map(h => h.outfit), dreams: habits.dreams().map(d => d.title), history: evo.historyText(), ideas: evo.ideasText(), twists: TWISTS, dreamFormat: dreamFormatPart() }));
    const ev = parseEvolution(r, { twists: TWISTS });
    if (!ev) { log('evolution: no plan in the reply:', String(r || '').slice(0, 160)); if (force) toUI('say', { text: 'Hmm, my evolution brain is foggy. Try again in a bit?', mood: 'confused', silent: true }); return; }
    const d = parseDream(r); if (d) { habits.addDream(d); toUI('dreams', habits.dreams()); ev.dream = d.title; }
    const id = evo.add(ev); writeIdeas();
    log('🌱 evolution:', ev.title, '| outfit', ev.outfit.name, ev.outfit.kind, ev.outfit.color, '| quest', ev.quest.name, ev.quest.game, ev.quest.twist, '| dream', ev.dream || '-', '| idea', ev.idea?.text || '-');
    if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
    toUI('evolution', { ...ev, id, gameLabel: EVO_GAMES[ev.quest.game] });
    // a new evolution outfit gets drawn on the green mannequin right away, so it can be worn as a real layer once she approves it
    if (ev.outfit) setTimeout(() => { if (!remakeBusy && !labBusy && !lab().pending && remakeQueue().some(x => x.name === ev.outfit.name)) { log('🎨 drawing the new evolution outfit:', ev.outfit.name); remakeNext(ev.outfit.name); } }, 30000);
  } catch (e){ log('evolution failed:', e.message); } finally { evoBusy = false; }
}
// a blind box was earned: the Mind designs the surprise (1 message); a built-in designer covers when it's busy
ipcMain.on('blindbox', async (e, { id, rarity, owned = [], exprs = [], costumesOwned = [], facesOwned = [] } = {}) => {
  const costumes = costumeList().filter(c => !costumesOwned.includes(c.id) && !c.remakeOf && !c.body && !RETIRED.has(c.id) && !needsRedraw(c.id)).map(c => ({ id: c.id, name: c.name }));
  const faces = accessoryList().filter(a => a.slot === 'face' && !facesOwned.includes(a.id)).map(a => ({ id: a.id, name: a.name }));
  if (!RARITY[rarity]) rarity = 'common';
  const lately = habits.summary({ facts: profile.facts, dogName: E.DOG_NAME || settings.dogName || '' });
  let box = null;
  if (provider() !== 'mock') { try { box = parseBlindbox(await ask('blindbox', blindboxPrompt({ lately, rarity, owned, exprs, costumes, faces })), rarity, { costumes, faces }); } catch (err){ log('blind box failed:', err.message); } }
  if (!box) { box = localBlindbox(rarity, lately, exprs, costumes, faces); log('🎁 blind box: built-in design (the Mind was busy)'); }
  log('🎁 blind box', rarity, box.type, '|', box.item.series, '·', box.item.name, JSON.stringify(box.item).slice(0, 140), '|', box.why);
  toUI('blindbox-ready', { id, ...box });
});
// ---------- costume studio: once a week, when few costumes are left to win, the Mind designs a new one ----------
// The Mind writes the brief from her habits → an image service draws it from the buddy's reference picture →
// the costume lab lines it up → SHE approves it (or asks for another try) before it can appear in a blind box.
const LAB_DIR = path.join(DATA, 'costume-lab'); mkdirSync(LAB_DIR, { recursive: true });
// the drawing service: Gemini (GEMINI_API_KEY) or OpenAI (OPENAI_IMAGE_KEY, its own key so the voice stays on ElevenLabs)
// first choice: a separate drawing Mind (DRAW_MIND_ID), so PuppetMind stays the brain and another Mind does the drawing
const IMG_SERVICE = () => (E.DRAW_MIND_ID && E.MINDS_BUILDER_API_KEY) ? 'mind' : E.GEMINI_API_KEY ? 'gemini' : E.OPENAI_IMAGE_KEY ? 'openai' : '';
const IMG_KEY = () => IMG_SERVICE();
const WEEK = 7 * 864e5, MAX_TRIES = 3;
const lab = () => { const L = (settings.costumeLab ||= { lastRun: 0, pending: null, history: [] }); if (L.surprise === undefined) L.surprise = true; return L; };
const unownedCostumes = () => { const owned = new Set((readJson('pet', {}).costumes || []).map(c => c.costume)); return costumeList().filter(c => !owned.has(c.id) && !c.remakeOf && !c.body && !RETIRED.has(c.id)); };
let labWin = null, studio = null, labBusy = false;
setTimeout(() => { try { const p = lab().pending; if (p?.status === 'drawing' && !labBusy) { lab().pending = { ...p, status: 'failed', error: 'I was restarted while drawing it' }; writeJson('settings', settings); } } catch {} }, 4000);   // a drawing cut short by a restart would otherwise spin forever
function labWindow(){
  if (labWin && !labWin.isDestroyed()) return Promise.resolve(labWin);
  labWin = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { contextIsolation: true, nodeIntegration: false } });
  return labWin.loadFile(path.join(DIR, 'renderer', 'costume-lab.html')).then(() => labWin);
}
async function convertCostume(pngBuf, id, name){
  const w = await labWindow(), src = 'data:image/png;base64,' + pngBuf.toString('base64');
  return w.webContents.executeJavaScript(`convert(${JSON.stringify(src)}, ${JSON.stringify(id)}, ${JSON.stringify(name)})`, true);
}
async function drawCostume(outfit, fresh = false){
  log('🎨 drawing with', IMG_SERVICE() === 'mind' ? `the drawing Mind "${E.DRAW_MIND_ID.trim()}"` : IMG_SERVICE() === 'gemini' ? 'Gemini' : 'OpenAI');
  if (IMG_SERVICE() === 'mind') return drawWithMind(costumeDrawMessage(outfit), 'buddy-costume-artist', { fresh });
  return drawWithApi(outfit);
}
// a picture from the drawing Mind (painter.buddy), with the reference attached; returns the PNG/JPG bytes
let drawFix = '';                                                    // her reason from the Fix it editor, for the redraw in progress
async function drawWithMind(message, alias = 'buddy-costume-artist', { fresh = false, withRef = true, refFile = 'reference.png', extraRefs = [] } = {}){
  {
    if (fresh) message += `\n(Redraw request ${Date.now().toString(36)}: she wants a NEW, different picture than last time.)`;   // otherwise an identical job would hand back the old picture
    if (drawFix) message += `\nWHAT WAS WRONG WITH THE LAST DRAWING (she said so, fix it this time): ${drawFix}`;
    let ref = null; if (withRef) try { ref = readFileSync(path.join(DIR, 'renderer', 'costumes', refFile)).toString('base64'); } catch {}
    const att = (data, name) => ({ type: 'image', mimeType: 'image/png', fileName: name, name, data, url: 'data:image/png;base64,' + data });
    let attachments = ref ? [att(ref, 'buddy-' + refFile)] : null;
    for (const f of extraRefs) try { (attachments ||= []).push(att(readFileSync(path.join(DIR, 'renderer', 'costumes', f)).toString('base64'), 'example-' + f)); } catch {}
    let r; try { r = await askDrawingMind(E.DRAW_MIND_ID.trim(), message, { alias, timeoutMs: Number(E.DRAW_TIMEOUT_MS || 1800000), attachments, onNote: n => log('🎨', n) }); }
    catch (e) { if (e.raw) log('🎨 drawing Mind raw reply:', e.raw); throw e; }
    if (!r.images.length) { log('🎨 drawing Mind raw reply:', r.raw || ''); throw new Error('the drawing Mind answered without a picture' + (r.text ? ': ' + String(r.text).slice(0, 120) : ' (empty reply)')); }
    for (const u of r.images){
      try {
        if (u.startsWith('data:image/')) return Buffer.from(u.split(',')[1], 'base64');
        const own = /(^|\.)hellominds\.ai$/i.test(new URL(u).hostname);                  // pictures kept on the Minds server need her key
        const res = await fetch(u, { signal: AbortSignal.timeout(60000), headers: own && E.MINDS_BUILDER_API_KEY ? { 'X-Api-Key': E.MINDS_BUILDER_API_KEY.trim() } : {} });
        if (!res.ok) { log('🎨 could not fetch the drawing:', res.status, u.slice(0, 120)); continue; }
        const buf = Buffer.from(await res.arrayBuffer()), magic = buf.subarray(0, 12).toString('latin1');
        const isPic = /^\x89PNG|^\xff\xd8\xff|^RIFF....WEBP|^GIF8/.test(magic) || /^image\//.test(res.headers.get('content-type') || '');
        if (isPic && buf.length > 5000) return buf; log('🎨 that link was not a picture:', res.headers.get('content-type'), u.slice(0, 120));
      } catch (e) { log('🎨 could not fetch the drawing:', e.message); }
    }
    throw new Error('the drawing Mind\'s picture could not be downloaded');
  }
}
async function drawWithApi(outfit){
  const ref = readFileSync(path.join(DIR, 'renderer', 'costumes', '_reference.png'));
  if (IMG_SERVICE() === 'gemini') {
    const model = E.GEMINI_IMAGE_MODEL || 'gemini-2.5-flash-image';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', signal: AbortSignal.timeout(180000),
      headers: { 'x-goog-api-key': E.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: costumeImagePrompt(outfit, { transparent: false }) }, { inline_data: { mime_type: 'image/png', data: ref.toString('base64') } }] }],
        generationConfig: { responseModalities: ['IMAGE'] } }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.error?.message || ('Gemini ' + r.status));
    const part = (j?.candidates?.[0]?.content?.parts || []).find(p => p.inlineData?.data || p.inline_data?.data);
    if (!part) throw new Error('Gemini sent no picture' + (j?.candidates?.[0]?.finishReason ? ' (' + j.candidates[0].finishReason + ')' : ''));
    return Buffer.from((part.inlineData || part.inline_data).data, 'base64');
  }
  const fd = new FormData();
  fd.append('model', E.OPENAI_IMAGE_MODEL || 'gpt-image-1.5'); fd.append('prompt', costumeImagePrompt(outfit));
  fd.append('image[]', new Blob([ref], { type: 'image/png' }), 'buddy.png');
  fd.append('background', 'transparent'); fd.append('output_format', 'png'); fd.append('size', '1024x1024'); fd.append('quality', E.OPENAI_IMAGE_QUALITY || 'medium');
  const r = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { authorization: 'Bearer ' + IMG_KEY() }, body: fd, signal: AbortSignal.timeout(180000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || ('image service ' + r.status));
  const b64 = j?.data?.[0]?.b64_json; if (!b64) throw new Error('the image service sent no picture');
  return Buffer.from(b64, 'base64');
}
// one attempt: draw (or take her own picture) → line up → wait for her
// where a new piece goes on the shared body; whole-body outfits (hoodies, suits, onesies) stay full costumes
function slotFor(outfit = ''){
  const t = String(outfit).toLowerCase();
  if (/hoodie|onesie|suit|costume|robe|armou?r|dress|jacket|sweater|kigurumi|mascot|astronaut|space helmet|wings|cape|cloak|\bcoat|puffer|parka|poncho|raincoat|kimono|apron|overalls|\bvest\b|shirt|\btee\b|pajama|pyjama|outfit|uniform|tuxedo|gown|cardigan|blazer|dungarees/.test(t)) return 'full';
  if (/halo/.test(t)) return 'halo';
  if (/bow ?tie|necktie|\btie\b|scarf|necklace|collar|bandana|medal/.test(t)) return 'neck';
  if (/hat|cap|crown|tiara|beret|beanie|headband|ears|earmuff|wreath|flower|bow\b|helmet|hood|bonnet|turban|horns|antlers|goggles|sunglasses|glasses|monocle|visor|clip|hairpin|feather|propeller|antenna|bandana|headscarf/.test(t)) return 'head';
  return 'full';
}
const dataUrlOf = f => { try { return 'data:image/png;base64,' + readFileSync(path.join(DIR, 'renderer', f)).toString('base64'); } catch { return null; } };
async function cutLayerFor(brief, conv){
  const slot = slotFor(brief.outfit), base = costumeList().find(c => c.id === 'base'); if (slot === 'full' || !base) return null;
  const w = await labWindow(), args = [conv.sprite, conv.hsMask || null, conv.spec, dataUrlOf(base.file), base.hsMask ? dataUrlOf(base.hsMask) : null, base, slot];
  try { const r = await w.webContents.executeJavaScript(`cutLayer(...${JSON.stringify(args)})`, true);
    writeFileSync(path.join(LAB_DIR, brief.id + '-layer.png'), Buffer.from(r.layer.split(',')[1], 'base64')); log('🎨 cut as a layer:', brief.name, slot, r.pixels + 'px'); return { slot }; }
  catch (e) { log('🎨 could not cut a layer, keeping it as a full costume:', e.message); return null; }
}
// ---- merch the clean way: painter.buddy dresses our GREEN MANNEQUIN (magenta background). Nothing of the buddy is in the picture,
// so the cut is just "remove green and magenta": no leftover headband or antennae to double up. Full costumes still use the old way.
const hatKind = o => { o = String(o || '').toLowerCase(); if (/\b(head ?band|sweat ?band|band cover|headband sleeve)\b/.test(o) && !/\b(ears?|horns?|bow|flowers?|antlers?|crown)\b/.test(o)) return 'band'; if (/glasses|goggles|shades|monocle|visor|\bmask\b/.test(o)) return 'eyewear'; if (/crown|tiara|diadem|circlet|wreath|garland/.test(o)) return 'crown'; if (/party|\bcone\b|birthday|dunce/.test(o)) return 'cone'; if (/wizard|witch|top hat|sombrero|cowboy|stetson|fedora|\bchef|toque blanche|pirate|tricorn|sun ?hat|straw hat/.test(o)) return 'tall'; if (/beanie|bobble|toque|beret|\bcap\b|bonnet|\bhood\b|bucket hat|\bknit|balaclava|turban|\bhat\b|helmet|bandana|headscarf/.test(o)) return 'soft'; return 'accent'; };
const MANNEQUIN = () => path.join(DIR, 'renderer', 'costumes', 'mannequin.png');
const WHERE = { outfit: 'It is an OUTFIT for a buddy that is only a head: a hoodie whose hood wraps around the ball and frames the face, or wings, a cape or a halo behind and above it. The ball itself stays the buddy\'s head.',
  head: 'It goes ON THE HEAD like a real hat or head accessory: it sits on top of the ball and may cover part of the headband and the antennae.',
  halo: 'It floats just above the top of the ball.', neck: 'It goes at the bottom front of the ball, just above the microphone, like something worn at the neck.' };
// where things are on the mannequin picture (1024 x 1024), so the item comes back at the right size, place, angle and curve
const M_PX = v => Math.round((v / 1.5625 + 192 - 96) * 1024 / 704);          // a face point of the base body -> mannequin picture
function mannequinGeometry(slot, outfit){
  const b = costumeList().find(c => c.id === 'base') || {}, pt = c => c ? `x ${M_PX(c[0])}, y ${M_PX(c[1])}` : null, eL = pt(b.L?.c), eR = pt(b.R?.c), mo = pt(b.mouth);
  const lines = ['The picture is 1024 x 1024. The head is a ball centred at about x 523, y 503, radius about 245 px (its top is at y 258).',
    'Camera: straight on, very slightly from above. The head is turned a little so its face looks slightly to the viewer\'s left; the three antennae stick out at the upper right; the big ear cup is on the right.',
    'The headband runs over the top of the ball from the left ear cup to the right one; its highest point is at about x 515, y 195.',
    eL && eR ? `The face is not drawn, but the eyes belong at about ${eL} and ${eR}${mo ? `, the mouth at about ${mo}` : ''}. Leave the face area free unless the item is eyewear.` : ''];
  const eyewear = hatKind(outfit) === 'eyewear';
  if (slot === 'outfit') lines.push('SIZE AND FIT: the outfit fits THIS ball exactly, like clothes on this exact body: the ball does not get smaller, bigger or moved.',
    'FACE: the front of the ball stays completely free: nothing covers the area from x 320 to x 620 and y 400 to y 690, where the eyes and mouth will be. A hood frames the head around its edge, never over the face.',
    'IN FRONT OR BEHIND: like the attached hoodie example, the hood is pulled up OVER the headset: it covers the top of the headset band and the outer edge of both ear cups, and its opening frames the face. The microphone and its arm stay in front of the hood, green. Wings, capes and tails go behind the ball.',
    ...(/wings?|halo|cape|cloak/i.test(outfit) && !/hood/i.test(outfit) ? ['BODY: the buddy is only a head. Wings, a cape or a halo attach behind or above the ball; no torso.']
      : ['HOODIE, NOT A BODY: the buddy is only a round head, so whatever the description says (a vest, jacket, shirt, suit, sweater), draw it as a HOODIE: a soft HOOD pulled up around the ball, framing the face, in that outfit\'s colours, materials and details (buckles, patches, stitching, little charms go on the hood and its edge). Below the ball only the top of the hoodie (shoulders, a zip, drawstrings, a small patch), at most down to y 1000, like the attached example; never a full body, arms or legs. No backpack or bag hanging off the side.']));
  else if (eyewear) lines.push('SIZE AND CURVE: eyewear spans both eye positions, about 330-380 px wide in total. It wraps around the ball: the lens on the right looks slightly bigger and nearer, the arms run back and disappear under the ear cups.');
  else if (slot === 'neck') lines.push('SIZE AND PLACE: about 120-170 px wide, centred near x 480, y 700, just above the microphone foam, sitting flat against the curve of the ball.');
  else if (slot === 'halo') lines.push('SIZE AND PLACE: about 260-320 px wide, floating 30-60 px above the headband, tilted like the headband.');
  else { const k = hatKind(outfit) === 'eyewear' ? 'soft' : hatKind(outfit);
    lines.push({
      soft: 'SIZE: a soft hat (beanie, bobble hat, beret, cap) is WIDE: from about x 245 to x 810, so about 540-560 px across. It is wider than the ball because it goes OVER the headband and covers it.',
      crown: 'SIZE: a crown is about 455 px across, from about x 312 to x 768.',
      tall: 'SIZE: a tall hat (wizard, witch, top hat) has a brim about 585 px across, from about x 234 to x 818; the top may rise to about y 30.',
      cone: 'SIZE: a party cone is about 290 px across at its base, sitting toward the upper right of the head (base centre near x 600, y 268), tilted with the head.',
      band: 'THIS IS A HEADBAND, which is NOT the headset. The headset (its band over the top, the ear cups, the mic) belongs to the buddy and stays exactly as it is: never cover, wrap, recolour or replace it. The headband is a separate band worn ON THE HEAD ITSELF, on the ball, just under the headset band, like a tiara band across the top-front of the head: about x 266 to x 737 (around 470 px across), ear cup to ear cup.',
      accent: 'SIZE: this is an ACCENT, not a hat (ears, horns, a bow, a clip, a flower, a propeller…). It does not cover the head. Overall about 150-350 px across, attached to the headband or the top of the ball like the real thing would be.' }[k],
    { soft: 'PLACE AND CURVE: the hat is pulled DOWN onto the head and tilted with it, never a flat band sitting on top. Its lower edge is a strong curve, not a straight line: about y 430 at x 245 (left side), rising to y 320-330 across the middle (x 400-520), then dropping on the right: y 380 at x 640, y 435 at x 720, y 495 at x 800, where it covers the top of the right ear cup. The top of the hat (not counting a pompom) is at about y 110-130.',
      crown: 'PLACE: the crown\'s lower band sits at about y 240 in the middle (around x 540), resting on the headband.',
      tall: 'PLACE: the brim crosses the front of the head at about y 340 in the middle (around x 525).',
      cone: 'PLACE: the base of the cone sits on top of the headband, not lower.',
      band: 'PLACE AND CURVE: it hugs the ball and curves with it: its lower edge about y 470 at x 273 (left), rising to y 358 in the middle (x 500), and y 425 at x 730 (right); its top about y 240-300, staying UNDER the headset band (the headset band remains visible above it). Decorations (a badge, stars, a gem) sit on the band itself, the biggest one in the middle front. Never above the headset, never floating.',
      accent: 'PLACE: on the top half of the head (above y 330), following the tilt of the headband. If it comes in a pair (ears, horns), place them left and right of the headband\'s highest point (around x 400 and x 640), the far one slightly smaller.' }[k],
    'Between x 320 and x 620 (in front of the face) the lower edge NEVER goes below y 380, so the eyes (about y 440-570) stay fully visible.',
    'A second picture is attached when there is one: EXAMPLE OF A CORRECT FIT, an item she approved (a hat, or for an outfit the plain cream hoodie). Match its size, angle, how low it sits and how its lower edge curves. Draw your own item, not that one, and ignore the little burst marks in it.',
    'CURVE: the lower edge follows the round ball like a real hat pulled onto a head: lower at the sides, the far side hidden behind the ball. It covers the top of the headband and may hide the top antenna.'); }
  return lines.filter(Boolean).join('\n');
}
const mannequinMessage = (outfit, slot) => `[drawing job, not a chat] The attached picture is our GREEN MANNEQUIN on a MAGENTA background. ${slot === 'outfit' && !/wings?|halo|cape|cloak/i.test(outfit) ? `Draw ONE HOODIE on it, styled after this outfit idea: ${outfit}.` : `Draw ONE item on it: ${outfit}.`}
${/glasses|goggles|shades|mask|monocle|visor/i.test(outfit) ? 'It is eyewear, worn over the eyes at the front of the ball.' : (WHERE[slot] || WHERE.head)}
${mannequinGeometry(slot, outfit)}${/glasses|goggles|shades|mask|monocle/i.test(outfit) ? ' It is eyewear: put it across the front of the ball where eyes would be, with the arms going back to the ear cups.' : ''}
Rules, all of them matter:
1. Keep the mannequin exactly as attached: same size, same position, same angle. Every part of it stays chroma green (#00FF00 and its darker shades): the ball, the headset, the microphone, the antennae. No face, no other colours on it.
2. Keep the background flat magenta #FF00FF, edge to edge.
3. Draw ONLY the item, in our glossy 3D toy style with soft studio light. No sparkles, motion lines, confetti, text, shadows on the background, or second objects.
4. The item itself must have no pure green and no magenta in it.
5. Square picture. Attach the finished image to your reply.`;
async function mannequinCandidate(brief, slot){
  const base = costumeList().find(c => c.id === 'base'); if (!base) throw new Error('no base body');
  const fk = hatKind(brief.outfit), ex = slot === 'head' && /soft|crown|tall|cone|band/.test(fk) ? ['fit-' + fk + '.png'] : slot === 'outfit' && !/wings?|halo|cape|cloak/i.test(brief.outfit) ? ['fit-hood.png'] : [];   // no example for eyewear and accents: none approved yet
  const buf = await drawWithMind(mannequinMessage(brief.outfit, slot), 'buddy-costume-artist', { fresh: !!brief.fresh, refFile: 'mannequin.png', extraRefs: ex });
  writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
  const w = await labWindow(), raw = 'data:image/png;base64,' + buf.toString('base64');
  const r = await w.webContents.executeJavaScript(`cutMannequin(...${JSON.stringify([raw, dataUrlOf(base.file), slot, brief.outfit])})`, true);
  writeFileSync(path.join(LAB_DIR, brief.id + '-layer.png'), Buffer.from(r.layer.split(',')[1], 'base64'));
  if (r.source) writeFileSync(path.join(LAB_DIR, brief.id + '-src.png'), Buffer.from(r.source.split(',')[1], 'base64'));
  log('🎨 cut from the green mannequin:', brief.name, slot, r.pixels + 'px', 'scale', r.scale, r.fit ? '| ' + r.fit : '', r.lost != null ? `| lost in the cut ${Math.round(r.lost * 100)}%` : '');
  const { id, file, name, hsMask, remakeOf, made, series, why, ...spec } = base;        // same face and body as the base: it IS the base, wearing the item
  return { sprite: r.sprite, spec, hsMask: null, fit: 1, layer: { slot, top: true } };
}
// ---- HOODIES as one picture: painter.buddy draws the hoodie on the real buddy (hoodie base, no face) on magenta; the app cuts the
// magenta, lines it up with our buddy (same size and place every time) and finds the headset so her headset colour applies
// ---- NECK ITEMS (scarf, necklace, collar, bow tie): drawn on the real buddy like hoodies (her scarf picture is the size example),
// then only the item is kept as a layer under the mic, so it can be worn with a hat. An empty or misplaced drawing is redrawn by itself.
const neckMessage = outfit => `[drawing job, not a chat] NECK ITEM ON THE BUDDY: ${outfit}
Attached: 1) the base buddy on magenta (no face). 2) an example of a correct neck item (the beige scarf).
Copy the base exactly and add only the neck item.
Keep exactly as the base: same size, position and angle, ball not squeezed. No face, plain blue ball. Headset, ear cups, all three blue antennae, the mic arm and the orange mic foam stay exactly as in the base.
Placement, like the example: the item wraps around the bottom of the ball, where a neck would be. It sits BEHIND the mic arm and the orange foam (they stay in front). It never covers the face area or the ear cups, and goes no higher than the mic arm. Any hanging ends go down, inside the picture.
Item colours: never blue, magenta, hot pink, chroma green or orange (so it doesn't blend with the ball, background or mic). Mint, sage, cream, red, navy-free colours are fine.
Our glossy 3D toy style with soft studio light. No sparkles, text, shadows on the background or extra objects.
Output: flat magenta #FF00FF background, one square 1024 PNG attached.`;
async function neckCandidate(brief){
  const base = costumeList().find(c => c.id === 'base'); if (!base) throw new Error('no base body');
  const w = await labWindow(), baseUrl = dataUrlOf(base.file), hsUrl = base.hsMask ? dataUrlOf(base.hsMask) : null; let best = null;
  for (let k = 0; k < 3; k++){
    const buf = await drawWithMind(neckMessage(brief.outfit), 'buddy-costume-artist', { fresh: !!brief.fresh || k > 0, refFile: 'buddy-on-magenta.png', extraRefs: ['fit-neck.png'] });
    writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
    let r = null, L = { pixels: 0 };
    try { r = await w.webContents.executeJavaScript(`cutHoodie(...${JSON.stringify(['data:image/png;base64,' + buf.toString('base64'), baseUrl, hsUrl])})`, true);
      L = await w.webContents.executeJavaScript(`layerFromOnBuddy(...${JSON.stringify([r.sprite, baseUrl, hsUrl])})`, true); } catch (e) { log('🎨 neck item could not be lined up:', e.message); }
    const ok = r && r.match >= 45 && L.pixels >= 2500;
    log('🎨 neck item on the real buddy:', brief.name, r ? `scale ${r.scale} match ${r.match}` : 'not lined up', `| item ${L.pixels}px`, ok ? '✓' : '✗ drawing it again');
    if (r && (!best || L.pixels > best.L.pixels)) best = { r, L };
    if (ok) break;
  }
  if (!best || best.L.pixels < 800) throw new Error('painter.buddy did not draw the item (tried 3 times)');
  writeFileSync(path.join(LAB_DIR, brief.id + '-layer.png'), Buffer.from(best.L.layer.split(',')[1], 'base64'));
  const { id, file, name, hsMask, remakeOf, made, series, why, ...spec } = base;
  return { sprite: best.r.sprite, spec, hsMask: null, fit: 1, layer: { slot: 'neck' } };     // under the mic: not "top"
}
// which way a new picture is drawn: on the real buddy (hoodies, suits, neck items) or on the green mannequin (hats and other head pieces)
const drawMethod = outfit => { const sl = slotFor(outfit); return isHoodieJob(sl, outfit) || sl === 'neck' ? 'on-buddy' : 'mannequin'; };
const isHoodieJob = (slot, outfit) => slot === 'full' && !/wings?|halo|cape|cloak|armou?r/i.test(outfit || '');   // space suits too: drawn on the real buddy like a hoodie, so size and place always match
const hoodieMessage = outfit => `[drawing job, not a chat] HOODIE ON THE BUDDY: ${outfit}
(attached = the hoodie base: our buddy in a cream hoodie, no face). Copy the base and change only the hoodie.
Keep exactly as the base: same size, position and angle, ball not squeezed. No face, plain blue ball. Headset dark grey/silver with black pads, orange mic, all three blue antennae poking out over the hood. Hood over the headset top and outer ear cups; mic and arm in front. Below the ball only shoulders, zip, drawstrings, a small patch; no arms.
${/astronaut|space/i.test(outfit) ? 'Suit colour: clean bright white with cool light-grey shading, never cream. Keep the headset dark gunmetal grey with black pads so it stands apart from the white suit.' : 'Hoodie colour: never grey, silver, black, white, blue, orange, green, magenta, hot pink or purple (muted greens and soft pastel pink are fine). Hood inside and shadows a darker shade of the same colour.'}
Output: flat magenta #FF00FF background, no sparkles or text, one square 1024 PNG attached.`;
async function hoodieCandidate(brief){
  const base = costumeList().find(c => c.id === 'base'); if (!base) throw new Error('no base body');
  const buf = await drawWithMind(hoodieMessage(brief.outfit), 'buddy-costume-artist', { fresh: !!brief.fresh, refFile: 'hoodie-base-noface.png' });
  writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
  const w = await labWindow(), raw = 'data:image/png;base64,' + buf.toString('base64');
  const r = await w.webContents.executeJavaScript(`cutHoodie(...${JSON.stringify([raw, dataUrlOf(base.file), base.hsMask ? dataUrlOf(base.hsMask) : null])})`, true);
  log('🎨 hoodie on the real buddy:', brief.name, 'scale', r.scale, 'match', r.match);
  const { id, file, name, hsMask, remakeOf, made, series, why, body, ...spec } = base;        // same face spots as the base: it is lined up with it
  return { sprite: r.sprite, spec: { ...spec, ...(r.hsMask ? { hsMask: `costumes/${brief.id}-hs.png` } : {}) }, hsMask: r.hsMask, fit: 1, layer: null };
}
// QUALITY GATE: before she sees a new drawing, the app looks at it on our buddy the way she will (lookCheck in costume-lab.js):
// white cracks where the item meets the buddy, a pink rim from the background, or part of it cut off by the picture edge, and it is quietly drawn again (up to 2 more times).
const GATE = { cracks: 60, pinkRim: .05, clipped: 0 };   // clipped: solid item pixels on the picture's edge = part of it is cut off
async function lookOf(id){ const base = costumeList().find(c => c.id === 'base'); if (!base) return null;
  let f = path.join(LAB_DIR, id + '-layer.png'); if (!existsSync(f)) f = path.join(LAB_DIR, id + '.png'); if (!existsSync(f)) return null;
  try { const w = await labWindow(); return await w.webContents.executeJavaScript(`lookCheck(${JSON.stringify({ layer: 'data:image/png;base64,' + readFileSync(f).toString('base64') })}, ${JSON.stringify(dataUrlOf(base.file))})`, true); } catch (e) { log('🎨 look check could not run:', e.message); return null; } }
async function makeCandidate(brief, pngBuf){
  for (let round = 0; ; round++){
    await makeCandidateOnce(round ? { ...brief, fresh: true } : brief, pngBuf, round);
    if (pngBuf) return;                                                   // her own picture: shown as it is
    const q = await lookOf(brief.id); if (!q) return;
    const bad = [q.cracks > GATE.cracks && `${q.cracks} px of white cracks`, q.pinkRim > GATE.pinkRim && `pink rim on ${Math.round(q.pinkRim * 100)}% of the outline`, (q.clipped || 0) > GATE.clipped && `cut off by the picture edge (${q.clipped} px)`].filter(Boolean);
    if (lab().pending) { lab().pending.look = q; lab().pending.issues = bad; writeJson('settings', settings); }
    log('🎨 look check:', brief.name, `cracks ${q.cracks}, pink rim ${Math.round(q.pinkRim * 100)}%, cut off ${q.clipped || 0} px`, bad.length ? '✗ ' + bad.join(', ') : '✓');
    if (!bad.length || round >= 2) { if (bad.length) log('🎨 still not clean after 3 drawings: showing the best try so she can decide'); return finishCandidate(brief, pngBuf); }
    log('🎨 drawing it again before she sees it');
  }
}
async function makeCandidateOnce(brief, pngBuf, round = 0){
  for (const f of ['-layer.auto.png', '-auto.png', '-edit.json']) try { unlinkSync(path.join(LAB_DIR, brief.id + f)); } catch {}   // a new drawing: hand edits of the old one no longer apply
  drawFix = brief.fix || '';
  try { return await makeCandidateOnce0(brief, pngBuf, round); } finally { drawFix = ''; } }
async function makeCandidateOnce0(brief, pngBuf, round = 0){
  const L = lab(); L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf || round ? 0 : 1), status: 'drawing', t: Date.now(), method: drawMethod(brief.outfit) }; writeJson('settings', settings); toStudio();
  let buf = pngBuf, conv = null;
  { const slot0 = slotFor(brief.outfit);
    if (!pngBuf && IMG_SERVICE() === 'mind' && existsSync(MANNEQUIN())) {
      try { conv = isHoodieJob(slot0, brief.outfit) ? await hoodieCandidate(brief) : slot0 === 'neck' ? await neckCandidate(brief) : await mannequinCandidate(brief, slot0 === 'full' ? 'outfit' : slot0); } catch (e) {
        if (/in time/.test(e.message)) { log('🎨 painter.buddy is still drawing it; press "Draw it again" in a few minutes to collect the picture'); throw new Error('painter.buddy is still drawing. Press "Draw it again" in a few minutes to collect it.'); }
        log('🎨 the green-mannequin way did not work (' + e.message + '), drawing it the classic way'); conv = null; } } }
  for (let attempt = 0; attempt < 2 && !conv; attempt++){
    if (!pngBuf) buf = await drawCostume(brief.outfit, !!brief.fresh);
    writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
    try { conv = await convertCostume(buf, brief.id, brief.name); } catch (e) { log('🎨 costume lab could not line it up:', e.message); if (pngBuf) throw e; }
  }
  if (!conv) throw new Error('the drawing came out without a clear face twice');
  writeFileSync(path.join(LAB_DIR, brief.id + '.png'), Buffer.from(conv.sprite.split(',')[1], 'base64'));
  if (conv.hsMask) writeFileSync(path.join(LAB_DIR, brief.id + '-hs.png'), Buffer.from(conv.hsMask.split(',')[1], 'base64'));
  const layer = conv.layer || await cutLayerFor(brief, conv);
  L.pending = { ...L.pending, status: 'drawing', spec: conv.spec, fit: conv.fit, peeked: false, layer }; writeJson('settings', settings);
}
function finishCandidate(brief, pngBuf){ const L = lab(); if (!L.pending) return;
  L.pending = { ...L.pending, status: 'ready' }; writeJson('settings', settings);
  log('🎨 costume ready for her check:', brief.name, '|', brief.why); toStudio();
  toUI('studio-offer', { name: lab().surprise && !pngBuf ? null : brief.name, mine: !!pngBuf });
}
async function designCostume({ manual = false, want = '' } = {}){
  if (minimized && !manual) return;
  if (labBusy) return; const L = lab();
  if (!manual) { if (L.pending || Date.now() - (L.lastRun || 0) < WEEK || unownedCostumes().length >= 2) return; }
  if (!IMG_KEY()) { if (manual) toStudio({ note: 'Add OPENAI_IMAGE_KEY to the .env file so I can draw costumes. Meanwhile you can load a picture you made yourself.' }); return; }
  labBusy = true; L.lastRun = Date.now(); writeJson('settings', settings);
  try {
    const lately = habits.summary({ facts: profile.facts, dogName: E.DOG_NAME || settings.dogName || '' });
    // she asked for one specific thing: no brief from the Mind, draw exactly that
    const asked = want && want.length >= 3 ? (() => { const nm = want.replace(/^(an?|the|some)\s+/i, '').split(/\s+/).slice(0, 4).join(' '), name = nm.charAt(0).toUpperCase() + nm.slice(1);
      return { id: (name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'item') + '-' + Math.random().toString(36).slice(2, 5), name: name.slice(0, 28), series: 'Made By Me', why: 'You asked me for it', outfit: want }; })() : null;
    const brief = asked || parseCostumeBrief(await ask('costume', costumeBriefPrompt({ lately, have: costumeList().map(c => c.name), history: L.history })));
    if (!brief) throw new Error('the Mind\'s costume brief was not usable');
    log(asked ? '🎨 she asked for:' : '🎨 the Mind designed a costume:', brief.name, '—', brief.outfit);
    await makeCandidate(brief);
  } catch (e) { log('🎨 costume design failed:', e.message); if (L.pending?.status === 'drawing') L.pending = { ...L.pending, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
  finally { labBusy = false; }
}
function approveCostume(){
  const L = lab(), p = L.pending; if (!p?.spec) return;
  const dst = path.join(DIR, 'renderer', 'costumes'); writeFileSync(path.join(dst, p.id + '.png'), readFileSync(path.join(LAB_DIR, p.id + '.png')));
  try { writeFileSync(path.join(dst, p.id + '-hs.png'), readFileSync(path.join(LAB_DIR, p.id + '-hs.png'))); } catch { delete p.spec.hsMask; }
  const manPath = path.join(dst, 'costumes.json'); let man = {}; try { man = JSON.parse(readFileSync(manPath, 'utf8')); } catch {}
  man[p.id] = { ...p.spec, name: p.name, series: p.series, why: p.why, made: 'mind', ...(p.outfit ? { outfit: p.outfit } : {}), ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) }; writeFileSync(manPath, JSON.stringify(man, null, 1));
  if (p.remakeOf) { remakes()[p.remakeOf] = { costume: p.id, status: 'approved' }; }
  if (p.layer) try {                                               // a merch piece: it lives as a layer on the shared body
    const ld = path.join(DIR, 'renderer', 'layers'); mkdirSync(ld, { recursive: true });
    writeFileSync(path.join(ld, p.id + '.png'), readFileSync(path.join(LAB_DIR, p.id + '-layer.png')));
    const lp = path.join(ld, 'layers.json'); let lm = {}; try { lm = JSON.parse(readFileSync(lp, 'utf8')); } catch {}
    lm[p.id] = { id: p.id, name: p.name, slot: p.layer.slot, file: `layers/${p.id}.png`, from: p.id, ...(p.layer.top ? { top: true } : {}), ...(p.outfit ? { outfit: p.outfit } : {}), ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) };
    writeFileSync(lp, JSON.stringify(lm, null, 1));
  } catch (e) { log('🎨 layer save failed:', e.message); }
  L.history = [...(L.history || []), { name: p.name, decision: 'approved', secret: L.surprise && !p.peeked && p.series !== 'Made By Me' && !p.remakeOf, ...(p.remakeOf ? { remake: true } : {}) }].slice(-12); L.pending = null; writeJson('settings', settings);
  try { addTestCase(p); } catch (e) { log('🎨 could not add it to the wardrobe test set:', e.message); }
  for (const f of ['-auto.png', '.json', '-src.png']) try { unlinkSync(path.join(FIX_DIR, p.id + f)); } catch {}   // a new picture: the old "as drawn" and edits go
  for (const f of ['-edit.json']) try { const a = path.join(LAB_DIR, p.id + f); if (existsSync(a)) { mkdirSync(FIX_DIR, { recursive: true }); writeFileSync(path.join(FIX_DIR, p.id + '.json'), readFileSync(a)); } } catch {}   // her hand edits stay editable later
  for (const [a, b] of [['-layer.auto.png', '-auto.png'], ['-src.png', '-src.png']]) try { const f = path.join(LAB_DIR, p.id + a); if (existsSync(f)) { mkdirSync(FIX_DIR, { recursive: true }); writeFileSync(path.join(FIX_DIR, p.id + b), readFileSync(f)); } } catch {}
  log('🎨 costume approved:', p.name, p.edited ? '(she fixed it by hand: ' + p.edited + ')' : ''); toUI('costumes-changed', { id: p.id }); toStudio();
  if (p.remakeOf) { toUI('say', { text: `Your ${p.name} got a glow-up! ✨ Wear it from the Wardrobe.`, mood: 'beaming', action: 'jump', silent: true }); setTimeout(() => remakeNext(), 1500); return; }
  const secret = L.surprise && !p.peeked && p.series !== 'Made By Me' && !p.remakeOf;
  toUI('say', { text: secret ? 'Yay! A mystery costume just joined the blind box collection 🎁 Level up to find out what it is!' : `Yay! "${p.name}" is in the blind box collection now 🎁 Level up to win it!`, mood: 'beaming', action: 'jump', silent: true });
}
function skipCostume(){ const L = lab(), p = L.pending; if (!p) return; L.history = [...(L.history || []), { name: p.name, decision: 'declined' }].slice(-12); L.pending = null; writeJson('settings', settings); log('🎨 costume declined:', p.name); toStudio(); }
async function retryCostume(){ const L = lab(), p = L.pending;
  freshBrief(p);
  if (!p || labBusy || (p.tries || 0) >= MAX_TRIES || !IMG_KEY()) return; labBusy = true;
  try { await makeCandidate({ id: p.id, name: p.name, series: p.series, why: p.why, outfit: p.outfit, fresh: p.status === 'ready', ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) }); } catch (e) { log('🎨 retry failed:', e.message); L.pending = { ...L.pending, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); } finally { labBusy = false; } }
async function importCostume(){
  const r = await dialog.showOpenDialog({ title: 'Choose a costume picture of your buddy', filters: [{ name: 'Pictures', extensions: ['png', 'webp', 'jpg', 'jpeg'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return; const name = path.basename(r.filePaths[0]).replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 28) || 'My Costume';
  const brief = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) + '-' + Math.random().toString(36).slice(2, 5), name, series: 'Made By Me', why: 'you made this one yourself', outfit: '(your own picture)' };
  try { await makeCandidate(brief, readFileSync(r.filePaths[0])); } catch (e) { lab().pending = { ...brief, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
}
// when a remake's drawing brief has been improved, the waiting card gets the new brief and fresh tries
function freshBrief(p){
  if (p && p.status === 'ready' && p.method !== drawMethod(p.outfit)) { p.method = drawMethod(p.outfit); p.tries = 0; writeJson('settings', settings); log('🎨 a better way to draw', p.name, '- tries reset'); }   // drawn the old way: fresh tries with the new way
  if (p?.remakeOf && OUTFIT_REMAKES[p.remakeOf] && p.outfit !== OUTFIT_REMAKES[p.remakeOf]) { p.outfit = OUTFIT_REMAKES[p.remakeOf]; p.tries = 0; writeJson('settings', settings); log('🎨 new drawing brief for', p.name, '- tries reset'); } }
function studioState(extra = {}){ const L = lab(), p0 = L.pending; freshBrief(p0); let raw = null, sprite = null;
  const hide = L.surprise && p0 && !p0.peeked && p0.series !== 'Made By Me' && !p0.remakeOf;                    // surprise mode: no picture, no name, until she peeks
  const p = hide ? { id: p0.id, status: p0.status, tries: p0.tries, error: p0.error, series: p0.series, hidden: true, checks: p0.status === 'ready' ? { face: true, fits: (p0.fit || 1) > .6, original: true } : null } : p0;
  if (!hide) try { if (p) raw = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-raw.png')).toString('base64'); } catch {}
  if (!hide) try { if (p?.status === 'ready') sprite = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '.png')).toString('base64'); } catch {}
  let look = null;                                                 // a layer item: show it on her real buddy, not the drawing Mind's picture
  if (!hide && p?.status === 'ready' && p.layer) try { const b = costumeList().find(c => c.id === 'base');
    look = { slot: p.layer.slot, top: !!p.layer.top, face: { L: b.L, R: b.R, mouth: b.mouth }, base: dataUrlOf(b.file), front: dataUrlOf(b.front), cups: dataUrlOf(b.cups), layer: 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-layer.png')).toString('base64') }; } catch {}
  return { remakeLeft: remakeQueue().length, remakeBusy, pending: p, raw, sprite, look, surprise: !!L.surprise, service: IMG_SERVICE(), history: (L.history || []).map(h => h.secret && !h.remake && !/^(Flower|Crown|Wizard|Bowtie|Shades|Beanie)$/i.test(h.name) ? { ...h, name: 'Mystery costume' } : h), fixable: fixList().map(x => ({ id: x.id, name: x.name })), hasKey: !!IMG_KEY(), busy: labBusy, nextRun: (L.lastRun || 0) + WEEK, left: unownedCostumes().length, maxTries: MAX_TRIES, ...extra }; }
// ---------- ✏️ FIX IT: her own editor for any wardrobe picture (the waiting card or anything she owns) ----------
// Every tool keeps the drawing as painter.buddy made it ("as drawn") and stores her changes as a recipe on top (erase/restore mask,
// move, size, tilt, in front or behind the headset), so undo, "back to as drawn" and later edits always work.
const FIX_DIR = path.join(LAB_DIR, 'edits');
let fixWin = null, fixTarget = null;
const b64 = f => { try { return 'data:image/png;base64,' + readFileSync(f).toString('base64'); } catch { return null; } };
const putPng = (f, u) => writeFileSync(f, Buffer.from(String(u).split(',')[1], 'base64'));
function readJsonFile(f, d = null){ try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return d; } }
// every item she owns that has a picture she can fix: layers (hats, halos, neck items, glasses) and whole outfits (hoodies)
function fixList(){ const out = [], seen = new Set(), owned = readJson('pet', {}) || {};
  for (const l of layerList()) { seen.add(l.id); out.push({ id: l.id, name: l.name, type: 'layer', slot: l.slot }); }
  for (const c of costumeList()) if (c.id !== 'base' && !c.body && !seen.has(c.id) && !RETIRED.has(c.id) && existsSync(path.join(DIR, 'renderer', c.file || ''))) out.push({ id: c.id, name: c.name, type: 'costume' });
  return out; }
const allRemakeItems = () => remakeItems();                            // same briefs as the remake queue, without the "already done" filter
function outfitOf(entry){ if (entry?.outfit) return entry.outfit; const r = entry?.remakeOf && allRemakeItems().find(x => x.id === entry.remakeOf); return r?.outfit || null; }
function fixData(t){
  const base = costumeList().find(c => c.id === 'base') || {}, body = { base: dataUrlOf(base.file), front: dataUrlOf(base.front), cups: dataUrlOf(base.cups), face: { L: base.L, R: base.R, mouth: base.mouth } };
  if (t.kind === 'pending') { const p = lab().pending; if (!p || p.status !== 'ready') return null; const id = p.id;
    if (p.layer) { const auto = existsSync(path.join(LAB_DIR, id + '-layer.auto.png')) ? path.join(LAB_DIR, id + '-layer.auto.png') : path.join(LAB_DIR, id + '-layer.png');
      return { mode: 'layer', id, name: p.name, slot: p.layer.slot, top: !!p.layer.top, autoTop: p.layer.autoTop ?? !!p.layer.top, orig: b64(auto), src: b64(path.join(LAB_DIR, id + '-src.png')), recipe: readJsonFile(path.join(LAB_DIR, id + '-edit.json')), body, issues: p.issues || [], canRedraw: !!IMG_KEY() && (p.fixTries || 0) < 3, redrawsLeft: 3 - (p.fixTries || 0), pending: true }; }
    const auto = existsSync(path.join(LAB_DIR, id + '-auto.png')) ? path.join(LAB_DIR, id + '-auto.png') : path.join(LAB_DIR, id + '.png');
    return { mode: 'sprite', id, name: p.name, orig: b64(auto), src: null, recipe: readJsonFile(path.join(LAB_DIR, id + '-edit.json')), body: { ...body, face: { L: p.spec?.L, R: p.spec?.R, mouth: p.spec?.mouth } }, issues: p.issues || [], canRedraw: !!IMG_KEY() && (p.fixTries || 0) < 3, redrawsLeft: 3 - (p.fixTries || 0), pending: true }; }
  const it = fixList().find(x => x.id === t.id); if (!it) return null; mkdirSync(FIX_DIR, { recursive: true });
  const busy = !!lab().pending, canRedraw = !!IMG_KEY() && !busy;
  if (it.type === 'layer') { const l = layerList().find(x => x.id === it.id), cur = path.join(DIR, 'renderer', l.file), auto = path.join(FIX_DIR, l.id + '-auto.png');
    if (!existsSync(auto)) writeFileSync(auto, readFileSync(cur));                         // the first time: what she has now is "as drawn"
    const rec = readJsonFile(path.join(FIX_DIR, l.id + '.json'));
    return { mode: 'layer', id: l.id, name: l.name, slot: l.slot, top: !!l.top, autoTop: rec?.autoTop ?? !!l.top, orig: b64(auto), src: b64(path.join(FIX_DIR, l.id + '-src.png')), recipe: rec, body, issues: [], canRedraw: canRedraw && !!outfitOf(l), redrawWhy: busy ? 'Finish the waiting card in the studio first.' : !outfitOf(l) ? 'I don\'t know how this one was described, so it can\'t be redrawn.' : '', redrawsLeft: 3 }; }
  const c = costumeList().find(x => x.id === it.id), cur = path.join(DIR, 'renderer', c.file), auto = path.join(FIX_DIR, c.id + '-auto.png');
  if (!existsSync(auto)) writeFileSync(auto, readFileSync(cur));
  return { mode: 'sprite', id: c.id, name: c.name, orig: b64(auto), src: null, recipe: readJsonFile(path.join(FIX_DIR, c.id + '.json')), body: { ...body, face: { L: c.L, R: c.R, mouth: c.mouth } }, issues: [], canRedraw: canRedraw && !!outfitOf(c), redrawWhy: busy ? 'Finish the waiting card in the studio first.' : !outfitOf(c) ? 'I don\'t know how this one was described, so it can\'t be redrawn.' : '', redrawsLeft: 3 }; }
function openFixit(t){ fixTarget = t;
  if (fixWin && !fixWin.isDestroyed()) { fixWin.webContents.reload(); fixWin.show(); fixWin.focus(); return; }
  fixWin = new BrowserWindow({ width: 980, height: 780, minWidth: 760, minHeight: 600, title: '✏️ Fix it', autoHideMenuBar: true, backgroundColor: '#0d1030', alwaysOnTop: true,
    webPreferences: { preload: path.join(DIR, 'fixit-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  fixWin.loadFile(path.join(DIR, 'renderer', 'fixit.html')); fixWin.on('closed', () => { fixWin = null; }); }
ipcMain.handle('fixit-load', () => fixTarget ? fixData(fixTarget) : null);
ipcMain.handle('fixit-list', () => fixList());
ipcMain.handle('fixit-save', (e, d = {}) => {
  const t = fixTarget; if (!t || !d.picture) return { ok: false, error: 'nothing to save' };
  const edits = String(d.summary || 'edited').slice(0, 200), rec = d.recipe ? JSON.stringify(d.recipe) : null;
  try {
    if (t.kind === 'pending') { const p = lab().pending; if (!p || p.status !== 'ready') return { ok: false, error: 'the card is gone' };
      if (p.layer) { const lf = path.join(LAB_DIR, p.id + '-layer.png'), af = path.join(LAB_DIR, p.id + '-layer.auto.png');
        if (!existsSync(af)) writeFileSync(af, readFileSync(lf)); if (p.layer.autoTop === undefined) p.layer.autoTop = !!p.layer.top;
        putPng(lf, d.picture); if (d.sprite) putPng(path.join(LAB_DIR, p.id + '.png'), d.sprite); p.layer.top = !!d.top; }
      else { const sf = path.join(LAB_DIR, p.id + '.png'), af = path.join(LAB_DIR, p.id + '-auto.png'); if (!existsSync(af)) writeFileSync(af, readFileSync(sf)); putPng(sf, d.picture); }
      if (rec) writeFileSync(path.join(LAB_DIR, p.id + '-edit.json'), rec); else try { unlinkSync(path.join(LAB_DIR, p.id + '-edit.json')); } catch {}
      p.edited = d.reset ? null : edits; p.peeked = true; writeJson('settings', settings); log('✏️ she fixed the waiting', p.name + ':', d.reset ? 'back to as drawn' : edits); toStudio(); return { ok: true }; }
    const it = fixList().find(x => x.id === t.id); if (!it) return { ok: false, error: 'item not found' }; mkdirSync(FIX_DIR, { recursive: true });
    if (it.type === 'layer') { const lp = path.join(DIR, 'renderer', 'layers', 'layers.json'), lm = readJsonFile(lp, {}), l = lm[it.id];
      putPng(path.join(DIR, 'renderer', l.file), d.picture); if (d.top) l.top = true; else delete l.top; writeFileSync(lp, JSON.stringify(lm, null, 1));
      const c = costumeList().find(x => x.id === it.id); if (c && d.sprite) putPng(path.join(DIR, 'renderer', c.file), d.sprite); }
    else { const c = costumeList().find(x => x.id === it.id); putPng(path.join(DIR, 'renderer', c.file), d.picture); }
    if (rec) writeFileSync(path.join(FIX_DIR, it.id + '.json'), rec); else try { unlinkSync(path.join(FIX_DIR, it.id + '.json')); } catch {}
    log('✏️ she fixed', it.name + ':', d.reset ? 'back to as drawn' : edits); toUI('costumes-changed', { id: it.id }); return { ok: true };
  } catch (e) { log('✏️ save failed:', e.message); return { ok: false, error: e.message }; } });
// redraw with her reason: painter.buddy gets the reason in the drawing job, the same checks run, and the new card waits in the studio
const FIX_REASONS = { floating: 'it floated above the head; it must sit ON the head, touching it, like a real one would',
  cutoff: 'part of it was cut off by the edge of the picture; keep the whole item inside the picture with a margin',
  gaps: 'there were see-through gaps between the item and the head; it must cover the head where it sits, with no gaps',
  pink: 'there was a pink or magenta edge around it; the item itself must have no pink-magenta along its outline',
  place: 'it was in the wrong place; follow the size and place in the instructions exactly',
  size: 'it was the wrong size; follow the size in the instructions exactly',
  colour: 'the colours were wrong; follow the colours in the description exactly',
  shape: 'the shape looked wrong or messy; draw it clean and simple, exactly as described' };
ipcMain.handle('fixit-redraw', async (e, { reasons = [], note = '' } = {}) => {
  const t = fixTarget; if (!t) return { ok: false }; const why = [...reasons.map(r => FIX_REASONS[r]).filter(Boolean), String(note || '').trim().slice(0, 300)].filter(Boolean).join('; ');
  if (!why) return { ok: false, error: 'Pick what was wrong first.' }; if (labBusy) return { ok: false, error: 'painter.buddy is busy with another drawing.' };
  if (t.kind === 'pending') { const p = lab().pending; if (!p) return { ok: false, error: 'the card is gone' }; if ((p.fixTries || 0) >= 3) return { ok: false, error: 'No redraws left for this one: fix it by hand or skip it.' };
    p.fixTries = (p.fixTries || 0) + 1; writeJson('settings', settings); labBusy = true; log('✏️ redraw with her reason:', p.name, '|', why); fixWin?.close();
    makeCandidate({ id: p.id, name: p.name, series: p.series, why: p.why, outfit: p.outfit, fresh: true, fix: why, ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) })
      .catch(err => { log('🎨 redraw failed:', err.message); lab().pending = { ...lab().pending, status: 'failed', error: err.message }; writeJson('settings', settings); toStudio(); })
      .finally(() => { labBusy = false; const q = lab().pending; if (q) { q.fixTries = p.fixTries; writeJson('settings', settings); } });
    openStudio(); return { ok: true }; }
  if (lab().pending) return { ok: false, error: 'Finish the waiting card in the studio first.' };
  const it = fixList().find(x => x.id === t.id), entry = it && (it.type === 'layer' ? layerList() : costumeList()).find(x => x.id === it.id), outfit = outfitOf(entry);
  if (!outfit) return { ok: false, error: 'I don\'t know how this one was described, so it can\'t be redrawn.' };
  const brief = { id: it.id, name: entry.name, series: 'Wardrobe remake', why: 'your ' + entry.name + ', redrawn the way you asked', outfit, fresh: true, fix: why, remakeOf: entry.remakeOf || it.id };
  labBusy = true; log('✏️ redraw of her', entry.name, 'with her reason:', why); fixWin?.close();
  makeCandidate(brief).catch(err => { log('🎨 redraw failed:', err.message); lab().pending = { ...brief, status: 'failed', error: err.message }; writeJson('settings', settings); toStudio(); }).finally(() => { labBusy = false; });
  openStudio(); return { ok: true }; });
ipcMain.on('fixit-close', () => fixWin?.close());
// APPROVED = TEST CASE: every drawing she approves joins the wardrobe test set (its raw drawing + the automatic cut as the expected result),
// so a later change to the cutting code can never quietly make an approved item worse. Her hand edits are noted, not tested.
function addTestCase(p){
  const raw = path.join(LAB_DIR, p.id + '-raw.png'); if (!existsSync(raw) || p.series === 'Made By Me') return;
  const route = !p.layer ? (p.method === 'on-buddy' ? 'hood' : null) : p.layer.slot === 'neck' ? 'neck' : (p.layer.autoTop ?? p.layer.top) ? p.layer.slot : null; if (!route) return;   // the old drawing ways cannot be re-run
  const T = path.join(DIR, 'test', 'wardrobe'), cid = p.id.replace(/^remake-/, '').replace(/[^a-z0-9-]/g, '').slice(0, 40) || 'item'; mkdirSync(path.join(T, 'fixtures'), { recursive: true }); mkdirSync(path.join(T, 'expected'), { recursive: true });
  writeFileSync(path.join(T, 'fixtures', cid + '.png'), readFileSync(raw));
  const pick = (...fs) => fs.map(f => path.join(LAB_DIR, p.id + f)).find(f => existsSync(f));
  if (route === 'hood') { writeFileSync(path.join(T, 'expected', cid + '-sprite.png'), readFileSync(pick('-auto.png', '.png'))); const hs = pick('-hs.png'); if (hs) writeFileSync(path.join(T, 'expected', cid + '-headset.png'), readFileSync(hs)); }
  else writeFileSync(path.join(T, 'expected', cid + '-layer.png'), readFileSync(pick('-layer.auto.png', '-layer.png')));
  if (p.look) writeFileSync(path.join(T, 'expected', cid + '.json'), JSON.stringify(p.look, null, 1));
  const cf = path.join(T, 'cases.js'); let txt = ''; try { txt = readFileSync(cf, 'utf8'); } catch { return; }
  const m = txt.match(/window\.WARDROBE_CASES = (\[[\s\S]*\]);/); if (!m) return; const cases = JSON.parse(m[1]).filter(c => c.id !== cid);
  cases.push({ id: cid, route, ...(route !== 'hood' && route !== 'neck' ? { outfit: p.outfit } : {}), added: new Date().toISOString().slice(0, 10), ...(p.edited ? { handFixed: p.edited } : {}) });
  writeFileSync(cf, txt.replace(m[0], 'window.WARDROBE_CASES = ' + JSON.stringify(cases, null, 1) + ';')); log('🧪 added to the wardrobe test set:', cid, '(' + route + ')'); }
function toStudio(extra){ if (studio && !studio.isDestroyed()) studio.webContents.send('studio', studioState(extra)); }
function openStudio(){
  if (studio && !studio.isDestroyed()) { studio.show(); studio.focus(); toStudio(); return; }
  studio = new BrowserWindow({ width: 560, height: 720, title: 'Costume studio', autoHideMenuBar: true, backgroundColor: '#0d1030', alwaysOnTop: true,
    webPreferences: { preload: path.join(DIR, 'studio-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  studio.loadFile(path.join(DIR, 'renderer', 'studio.html')); studio.on('closed', () => { studio = null; });
}
// ---------- wardrobe remake: painter.buddy redraws the older hats and accessories in the new costume style ----------
// Each item she owns (and the ones she'll unlock later) gets a full picture of the buddy wearing it. She checks each one.
// Items that already have a costume twin (party hat → Party Time, halo → Little Angel) use that art straight away.
const REMAKE_ITEMS = { bowtie: 'a neat red velvet bow tie under its mouth area, on a crisp little white shirt collar', shades: 'cool black sunglasses pushed up on top of its head (NOT over the eyes), with a tiny gold chain',
  beanie: 'a cosy chunky-knit beanie hat in soft cream with a fluffy pompom on top', flower: 'a sweet flower crown of pink cherry blossoms and little white daisies around the top of its head',
  crown: 'a small shiny golden royal crown with red and blue gems, tilted on top of its head', wizard: 'a tall starry deep-violet wizard hat with a bent tip and a gold band, sitting on top of its head' };
const TWINS = { party: 'party', halo: 'angel' };
const OUTFIT_REMAKES = { teddy: 'a cosy brown teddy-bear hoodie with round bear ears on the hood and a little bear patch on the front',
  dino: 'a green dinosaur hoodie with soft yellow spikes along the hood and a toothy dino-mouth rim around the face opening',
  angel: 'little white feathered angel wings behind the ball and a glowing golden halo floating above it',
  astronaut: 'a puffy clean BRIGHT WHITE astronaut space-suit hoodie (not cream, not yellowish; soft cool-grey shading): quilted padded panels, the hood is a soft padded helmet ring around the face opening (no glass, no tall helmet on top), a small round navy mission patch with a rocket on the chest, a short silver zipper' };
const RETIRED = new Set(['party']);                    // replaced by the party hat layer
const needsRedraw = id => !!OUTFIT_REMAKES[id] && !bundledRemakes()[id] && remakes()[id]?.status !== 'approved';
const REMAKE_LIMIT = 10;
const remakes = () => (settings.remakes ||= {});                       // itemId → { costume, status }
function remakeQueue(){ const done = remakes(), bundled = bundledRemakes();
  return remakeItems().filter(x => !bundled[x.id] && (!done[x.id] || !['approved', 'kept-old'].includes(done[x.id].status))); }
function remakeItems(){
  const pet = readJson('pet', {}) || {}, list = [];
  Object.entries(REMAKE_ITEMS).forEach(([id, outfit]) => list.push({ id, name: id[0].toUpperCase() + id.slice(1), outfit }));
  Object.entries(OUTFIT_REMAKES).forEach(([id, outfit]) => list.push({ id, name: (costumeList().find(c => c.id === id) || {}).name || id, outfit }));
  (pet.evo || []).forEach(o => { if (o.kind === 'halo') return list.push({ id: o.id, name: o.name, outfit: `a glowing ${o.color || 'golden'} halo ring called "${o.name}", floating just above the top of the head${o.badge ? `, with a tiny ${o.badge} charm hanging from it` : ''}`.replace(/\s+/g, ' ') });   // halos get their own drawing too
    if (/band/.test(o.kind || '')) return list.push({ id: o.id, name: o.name, outfit: `a ${o.color || ''} headband called "${o.name}", worn on the head under the headset (not on the headset)${o.badge ? `, with a small ${o.badge} badge on it` : ''}`.replace(/\s+/g, ' ') }); list.push({ id: o.id, name: o.name, outfit: `a ${o.color || ''} ${o.kind || 'hat'} called "${o.name}"${o.badge ? ` with a small ${o.badge} badge on it` : ''}, worn on top of its head`.replace(/\s+/g, ' ') }); });
  return list;
}
// remakes that ship with the app (costumes.json entries with "remakeOf"), unless she chose to keep the old look
const bundledRemakes = () => { const m = {}; [...costumeList(), ...layerList()].forEach(c => { if (c.remakeOf && remakes()[c.remakeOf]?.status !== 'kept-old') m[c.remakeOf] = c.id; }); return m; };
function remakeMap(){ const m = bundledRemakes(); Object.entries(remakes()).forEach(([k, v]) => { if (v.status === 'approved') m[k] = v.costume; }); Object.assign(m, TWINS); return m; }
let remakeBusy = false;
// once: headbands kept as the old look before the "dress the headset band" brief existed get another chance in the remake queue
setTimeout(() => { try { if (settings.bandRetry) return; const r = remakes(); for (const [k, v] of Object.entries(r)) if (/^evo:/.test(k) && v?.status === 'kept-old' && /band/.test(((readJson('pet', {}) || {}).evo || []).find(o => o.id === k)?.kind || '')) delete r[k];
  settings.bandRetry = true; writeJson('settings', settings); } catch {} }, 3000);
async function remakeNext(name){
  if (remakeBusy || labBusy || lab().pending) return; const q = remakeQueue(); if (!q.length || !IMG_KEY()) { toStudio(); return; }
  const it = (name && q.find(x => x.name === name)) || q[0], brief = { id: 'remake-' + String(it.id).replace(/^evo:/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20), name: it.name, series: 'Wardrobe remake', why: 'your ' + it.name + ', redrawn in the new style', outfit: it.outfit, remakeOf: it.id };
  remakeBusy = true; labBusy = true;
  try { await makeCandidate(brief); } catch (e) { log('🎨 remake failed:', it.name, e.message); if (e.raw) log('🎨 drawing Mind raw reply:', e.raw); lab().pending = { ...brief, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
  finally { remakeBusy = false; labBusy = false; }
}
ipcMain.handle('studio-state', () => studioState());
ipcMain.on('studio', (e, { op, want } = {}) => {
  if (op === 'peek') { const p = lab().pending; if (p) { p.peeked = true; writeJson('settings', settings); toStudio(); } }
  if (op === 'surprise-on' || op === 'surprise-off') { lab().surprise = op === 'surprise-on'; writeJson('settings', settings); toStudio(); }
  if (op === 'remake') remakeNext();
  if (op === 'skip-remake') { const p = lab().pending; if (p?.remakeOf) { remakes()[p.remakeOf] = { status: 'kept-old' }; lab().pending = null; writeJson('settings', settings); toStudio(); setTimeout(() => remakeNext(), 800); return; } }
  if (op === 'fixit') openFixit({ kind: 'pending' }); if (op === 'fixit-item' && want) openFixit({ kind: 'owned', id: String(want) });
  if (op === 'approve') approveCostume(); if (op === 'skip') skipCostume(); if (op === 'retry') retryCostume(); if (op === 'import') importCostume();
  if (op === 'design') designCostume({ manual: true, want: String(want || '').trim().slice(0, 200) }); if (op === 'close') studio?.close(); if (op === 'open') openStudio();
  if (op === 'try') { const p = lab().pending; if (p?.spec) { let u = null; try { u = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '.png')).toString('base64'); } catch {} let hu = null; try { hu = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-hs.png')).toString('base64'); } catch {}
    let lu = null; if (p.layer) try { lu = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-layer.png')).toString('base64'); } catch {}
    if (u) toUI('try-costume', { ...p.spec, dataUrl: u, ...(hu ? { hsMaskUrl: hu } : { hsMask: undefined }), ...(lu ? { layer: { slot: p.layer.slot, name: p.name, ...(p.layer.top ? { top: true } : {}) }, layerUrl: lu } : {}), ms: 12000 }); } }
});
ipcMain.on('idea-answer', (e, { id, yes }) => { const i = evo.answerIdea(id, yes); if (!i) return; writeIdeas(); log('💡 idea', yes ? 'approved:' : 'skipped:', i.text); });
ipcMain.handle('arcade-weekly', () => { const q = evo.quest(); return q ? { game: q.game, twist: q.twist, name: q.name } : null; });
async function dreamNow(){
  toUI('say', { text: 'Ooh, let me dream something up from your week… 💭', mood: 'sleepy', action: 'think', silent: true });
  const d = await newDream(true);
  toUI('dream-preview', d || habits.dreams().slice(-1)[0] || null);
  if (!d) toUI('say', { text: 'My dream machine is a bit foggy. Here\'s one I had before!', mood: 'confused', silent: true });
}
function goSleep(at, manual = false, doze = false){ if (sleeping) return; sleeping = true; manualNap = manual || doze; dozing = doze; sleptAt = at; toUI('sleep', { doze }); setTimeout(() => sleeping && newDream(), 4000); log(doze ? 'dozing (nothing to do)' : manual ? 'napping (you asked)' : 'napping'); }
async function wakeUp(welcome = true){
  setTimeout(() => sendWx(true), 2500);
  if (!sleeping) return; sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now();
  const away = (Date.now() - sleptAt) / 60000; focusSince = Date.now(); lastStretch = Date.now();
  toUI('wake'); log(`awake after ${away.toFixed(1)} min`);
  if (!welcome || away < IDLE_MIN) return;
  const recent = timeline.summary(sleptAt - 3 * 3600_000, sleptAt);
  let upcoming = '';
  if (google.connected()) { try { upcoming = google.formatEvents(await google.upcoming(240), 'next 4 hours'); } catch (_) {} }
  const due = reminders.soon(2 * 3600_000).map(r => `- ${fmtTime(new Date(r.at))}: ${r.text}`).join('\n');
  toUI('thinking');
  let r = null;
  const dreamt = habits.dreams().filter(d => d.t >= sleptAt - 60000).pop();
  try { r = await brain.welcomeBack({ awayMinutes: away, recent, upcoming, dueReminders: due, dream: dreamt ? `${dreamt.title} (${dreamt.why})` : '' }); } catch (e){ log('welcome failed:', e.message); }
  const last = timeline.summary(sleptAt - 3600_000, sleptAt, 1).replace(/^- /, '').replace(/ \(.*$/, '');
  toUI('say', r?.text ? { text: r.text, mood: r.mood || 'happy', action: r.action || 'wave', welcome: { recent } }
    : { text: `Welcome back! ${last ? 'You were in ' + last + '.' : 'Ready when you are!'}`, mood: 'happy', action: 'wave', welcome: { recent } });
}
powerMonitor.on('lock-screen', () => goSleep(Date.now()));
powerMonitor.on('suspend', () => goSleep(Date.now()));
powerMonitor.on('unlock-screen', () => wakeUp(true));
ipcMain.on('wake-me', () => wakeUp(false));

async function tick(){
  const idle = powerMonitor.getSystemIdleTime();
  if (minimized) { if (!uiStatus.presenting) for (const r of reminders.due()) fireReminder(r);
    if (Date.now() - meetSync.last > (meetSync.ok ? 60 : 20) * 60_000) syncMeetings(false); return; }   // still keeps her meetings up to date   // standby: only her reminders (meetings come from meetingCheck)
  if (!sleeping && idle >= IDLE_MIN * 60 && !uiStatus.presenting) goSleep(Date.now() - idle * 1000);
  else if (sleeping && manualNap && idle >= IDLE_MIN * 60) { manualNap = false; if (dozing) { dozing = false; sleptAt = Date.now() - idle * 1000; } }   // you really went away: wake normally (with a welcome back) when you return
  else if (!sleeping && DOZE_MIN > 0 && settings.doze !== false && idle < 60 && Date.now() - (uiStatus.touched || 0) > DOZE_MIN * (deepFocus.on ? 4 : 1) * 60_000 &&
    !uiStatus.busy && !uiStatus.game && !uiStatus.presenting && !uiStatus.inCall && !fixing && Date.now() - lastSaid > DOZE_MIN * 60_000) goSleep(Date.now(), false, true);
  else if (sleeping && !manualNap && idle < 3 && powerMonitor.getSystemIdleState(60) === 'active') wakeUp(true);
  if (!sleeping){
    const w = await winwatch.win();
    if (w?.title) { const changed = !current || current.app !== w.app || current.title !== w.title; current = w; timeline.record(w); if (!timeline.paused() && idle < 60) habits.app(w.app, w.title, 5);
      if (changed && !timeline.paused()) toUI('activity', { app: w.app, title: w.title.slice(0, 160), activeMin: Math.round((Date.now() - focusSince) / 60000) }); }
    // fun nudge after a long focus stretch (not in quiet mode)
    { const f = deepFocus.update({ idle, app: current?.app || '', title: current?.title || '' });
      if (f.changed) { uiStatus.deepFocus = f.on; toUI('focus-mode', f.on); log(f.on ? '🧘 she is focused: no interruptions, sipping coffee quietly' : '🧘 focus over'); } }
    if (!quiet && !deepFocus.on && Date.now() - lastStretch > 100 * 60_000 && idle < 60){ lastStretch = Date.now();
      toUI('say', { text: ['You\'ve been at it for over an hour and a half! Stretch break? I\'ll stretch with you.', 'Hydration check! When did you last drink some water?', 'Shoulders down, deep breath… okay, back to being awesome.'][Math.floor(Math.random() * 3)], mood: 'happy', action: 'dance' }); }
    initiative.tick({ idle, win: timeline.paused() ? null : current }).catch(e => log('initiative tick failed:', e.message));
    { const h = new Date().getHours(); if (idle < 30 && h >= 10 && h < 20 && !deepFocus.on && !uiStatus.inCall && !uiStatus.game && !uiStatus.busy && !fixing && evo.due()) runEvolution(); }
  }
  if (!uiStatus.presenting) for (const r of reminders.due()) fireReminder(r);          // held until the show is over
  if (Date.now() - meetSync.last > (meetSync.ok ? 60 : 20) * 60_000 && !sleeping) syncMeetings(false);
}
ipcMain.on('snooze', (e, { id, minutes }) => reminders.snooze(id, minutes * 60_000));

// ---------- reminders are the buddy's own job ----------
const deepFocus = createFocus();
const meetSync = { last: 0, ok: false, busy: false };
function fireReminder(r){
  const late = Date.now() - r.at > 30 * 60_000 && r.kind === 'meeting'; reminders.done(r.id); if (late) return;    // a meeting alert from long ago: skip
  const soft = deepFocus.on && !r.startingNow, loud = !!r.startingNow, mute = !!(uiStatus.game || uiStatus.music) && !loud;   // playing or listening to the radio: bubble with buttons only
  if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
  if (r.kind !== 'meeting' && /\b(rundown|agenda|meetings? today|today'?s meetings|jadwal)\b/i.test(r.text)) { meetingRundown(r, soft); return; }
  const say = r.say || (soft ? `Psst. Reminder: ${r.text}.` : `Hey! Reminder: ${r.text}.`);
  peekForAlert(); toUI('alert', { kind: r.kind === 'meeting' ? 'meeting' : 'reminder', id: r.id, text: r.text, say: soft && r.kind === 'meeting' ? `Psst. ${r.text} in about 10 minutes.` : say, soft: soft || mute, mute, startingNow: loud, repeat: r.repeat || null });
  log('⏰', soft ? 'softly reminded:' : 'reminded:', r.text);
}
async function meetingRundown(r, soft){
  let text = ''; try { text = (await ask('schedule', scheduleQuestion())) || ''; } catch {}
  const { access, list } = parseSchedule(text); addMeetings(list);
  const say = !access ? `Reminder: ${r.text}. I couldn't peek at your calendar this time.` : !list.length ? 'Morning rundown: no more meetings today. Clear skies!'
    : `Today's meetings: ${list.slice(0, 5).map(m => `${m.title} at ${fmtTime(m.at)}`).join(', ')}.`;
  peekForAlert(); toUI('alert', { kind: 'reminder', id: r.id, text: r.text, say: soft ? 'Psst. ' + say : say, soft, repeat: r.repeat || null });
}
function addMeetings(list){ let n = 0; for (const m of list) for (const x of meetingReminders(m, ALERT_MIN)) if (reminders.add(x.at, x.text, { key: x.key, kind: 'meeting', say: x.say, startingNow: !!x.startingNow })) n++; return n; }
async function syncMeetings(manual = false){
  if (meetSync.busy || provider() === 'mock') return; meetSync.busy = true; meetSync.last = Date.now();
  try {
    const h = new Date().getHours(); if (!manual && (h < 7 || h > 20)) return;
    const reply = await ask('schedule', scheduleQuestion());
    const { access, list } = parseSchedule(reply || ''); meetSync.ok = access;
    const n = addMeetings(list); log('📅 meeting check:', access ? `${list.length} meeting(s) left today, ${n} new alert(s)` : 'PuppetMind could not see the calendar');
    if (manual) toUI('say', { text: !access ? "I couldn't see your calendar just now. Is PuppetMind's Google skill still connected?" : list.length ? `Got it! ${list.length} meeting${list.length > 1 ? 's' : ''} left today. I'll ping you ${ALERT_MIN} minutes before each one.` : 'No more meetings today. Enjoy the quiet!', mood: access ? 'happy' : 'worried', action: access ? 'ok' : 'shrug', silent: true });
  } catch (e) { log('📅 meeting check failed:', e.message); }
  finally { meetSync.busy = false; }
}
// the Mind said "I'll remind you" but sent no tag: the buddy makes it real
async function keepPromise(userText, replyText){
  if (aboutMeetings(userText + ' ' + replyText) && /\b(each|every|all|before|sebelum)\b.*\b(meeting|rapat)|\bmeetings?\b.*\b(before|sebelum|alert|remind)/i.test(userText + ' ' + replyText)) {
    syncMeetings(true); return; }                                                           // "remind me before my meetings" = the meeting alerts
  try {
    const fix = await ask('buddy', `[reminder fix, not a chat — no mood tags] In your last reply you told the user you would remind them, but you sent no reminder tag, so nothing was scheduled. ` +
      `Reply ONLY with the reminder tag(s), nothing else: [remind:YYYY-MM-DDTHH:MM|what] in their local time (now ${new Date().toString().slice(0, 24)}), add |daily, |weekdays or |weekly at the end if it repeats. If no time was agreed, reply NONE.\nThe user said: ${userText.slice(0, 400)}\nYou said: ${replyText.slice(0, 400)}`);
    const tags = [...String(fix || '').matchAll(/\[remind:([^\]]+)\]/gi)];
    for (const [, v] of tags){ const { when, text, repeat } = splitRemind(v); const at = new Date(when); if (!text || isNaN(at)) continue;
      reminders.add(at, text, repeat ? { repeat } : {}); log('⏰ kept the Mind\'s promise:', text, at.toISOString(), repeat || '');
      toUI('reminder-set', { note: setNote(at, repeat), text }); }
    if (!tags.length) toUI('say', { text: 'Wait, I said I\'d remind you but I don\'t have a time! When should I ping you?', mood: 'confused', action: 'think', silent: true });
  } catch (e) { log('⏰ promise fix failed:', e.message); }
}

// ---------- meeting alerts ----------
const alerted = new Set();
async function meetingCheck(){
  if (!google.connected()) return;
  try {
    const list = await google.upcoming(ALERT_MIN + 1);
    for (const ev of list){
      if (ev.allDay) continue;
      const mins = (ev.start - Date.now()) / 60000, k1 = ev.id + ev.start.getTime(), k2 = k1 + ':1';
      const who = ev.attendees.length ? ` with ${ev.attendees.slice(0, 3).join(', ')}${ev.attendees.length > 3 ? ' and others' : ''}` : '';
      if (mins <= 1.5 && mins > -2 && !alerted.has(k2)){ alerted.add(k2); alerted.add(k1);
        if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
        peekForAlert(); toUI('alert', { kind: 'meeting', text: ev.title, join: ev.join, link: ev.link, say: `${ev.title} is starting now! Go go go!`, mood: 'excited', startingNow: true, endsAt: ev.end ? ev.end.getTime() : null }); }
      else if (mins <= ALERT_MIN && mins > 1.5 && !alerted.has(k1)){ alerted.add(k1);
        if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
        peekForAlert(); toUI('alert', { kind: 'meeting', text: ev.title, join: ev.join, link: ev.link, say: `Heads up! ${ev.title} in ${Math.round(mins)} minutes${who}.` }); }
    }
  } catch (e){ log('calendar check failed:', e.message); if (/expired/.test(e.message)) toUI('say', { text: 'My Google sign-in expired. Right-click me to connect again.', mood: 'worried', silent: true }); }
}
