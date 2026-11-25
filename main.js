// Minds Buddy — a fun talking-head desk buddy for Windows, powered by your Mind.
import { app, BrowserWindow, ipcMain, globalShortcut, powerMonitor, screen, clipboard, Menu, shell, session, safeStorage, dialog } from 'electron';
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, statSync, renameSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { askMind, mockReply, provider, resolveMind, onLateReply, askDrawingMind } from './lib/minds.js';
import { createBrain, fmtTime, parseTags } from './lib/brain.js';
import { createGoogle } from './lib/google.js';
import { createWinWatch } from './lib/winwatch.js';
import { createTimeline, createReminders } from './lib/store.js';
import { createInitiative, LEVELS } from './lib/initiative.js';
import { createMusic } from './lib/music.js';
import { relayStream } from './lib/streamproxy.js';
import { createHabits } from './lib/habits.js';
import { parseDream, dreamPrompt, dreamFormatPart } from './lib/dreamspec.js';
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
const DATA = app.getPath('userData'); mkdirSync(DATA, { recursive: true }); LOGFILE = path.join(DATA, 'buddy.log'); log('--- Minds Buddy started ---');

// ---------- parts ----------
const timeline = createTimeline(DATA, { days: Number(E.TIMELINE_DAYS || 3), ignoreApps: E.IGNORE_APPS, ignoreTitles: E.IGNORE_TITLES });
const reminders = createReminders(DATA);
const winwatch = createWinWatch({ log });
const TOKENS = path.join(DATA, 'google.bin');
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
const readJson = (n, d) => { try { return JSON.parse(readFileSync(jsonPath(n), 'utf8')); } catch { return d; } };
const writeJson = (n, v) => { try { writeFileSync(jsonPath(n), JSON.stringify(v)); } catch (_) {} };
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
  extra: () => [petNote, profile.facts.length ? 'Things you remember about the user: ' + profile.facts.slice(-25).join('; ') + '.' : ''].filter(Boolean).join(' '),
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
onLateReply((alias, text) => {
  if (!/minds-buddy-buddy$/.test(alias)) return;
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
  timers.push(setInterval(() => alive() && meetingCheck(), 60_000)); setTimeout(() => alive() && meetingCheck(), 8000);
  timers.push(setInterval(() => alive() && eyes(), 90));
  if (provider() !== 'mock') resolveMind().then(m => { mindName = m.name; toUI('info', info()); log('Mind:', m.name || m.mindId); })
    .catch(e => { log('Mind not ready:', e.message); toUI('say', { text: friendlyError(e), mood: 'confused', silent: true }); });
});
const timers = [];
app.on('before-quit', () => { quitting = true; timers.forEach(clearInterval); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); winwatch.stop(); });
app.on('second-instance', () => win?.showInactive());

function info(){
  return { name: mindName || 'Buddy', provider: provider(), voice: VOICE() || null, ears: !!VOICE(), google: google.connected(), googleReady: google.configured(),
    quiet, handsfree, scale, voiceOff: !!settings.voiceOff, announce: settings.announce || null, sounds: settings.sounds !== false, dreams: settings.dreams !== false, dogName: E.DOG_NAME || settings.dogName || '', offRecord: timeline.paused(), dimAfterMin: Number(E.DIM_AFTER_MINUTES ?? 2), dimOpacity: Number(E.DIM_OPACITY ?? .35), idleMin: IDLE_MIN, hadEnv, windows: winwatch.available };
}

// ---------- mouse: click-through except on the buddy ----------
ipcMain.on('hover', (e, over) => alive() && win.setIgnoreMouseEvents(!over, { forward: true }));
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
ipcMain.on('store-set', (e, { k, v }) => { if (['pet'].includes(k)) writeJson(k, v); });
ipcMain.on('pet-note', (e, note) => { petNote = String(note || '').slice(0, 600); });
ipcMain.handle('facts', () => profile.facts.slice(-40));
ipcMain.handle('ask', async (e, text) => {
  text = String(text || '').trim().slice(0, 2000); if (!text) return null;
  uiStatus.touched = Date.now(); if (!/^\[game helper/.test(text)) initiative.feedback('yes');
  log('you:', text.slice(0, 100)); habits.talk(text, Date.now() - lastHeard < 5000); const t0 = Date.now(); log('🧠 Mind is thinking… (not listening, no voice until the reply is here)');
  const quick = inferGame(text); if (quick) { log('🕹️ opening the arcade (she asked):', quick); lastGameName = quick; openArcade(quick); }
  try {
    const GN = { bubbles: 'Bubble Pop Battle', space: 'Space Duel', brawl: 'Desk Brawl' };
    const said = quick ? `${text}\n\n[app note, not from her: the app has ALREADY opened ${GN[quick]} on her screen for you two. Don't say you can't open or press it; just get hyped and trash-talk a little.]` : text;
    const r = await brain.talk(said, { onThinking: (t, mood) => toUI('say', { text: t, mood, interim: true }) });
    const gm = !quick && inferGame(text, r.text);
    if (gm) { log('🕹️ opening the arcade (the Mind agreed to play):', gm.game || 'menu'); if (gm.game) lastGameName = gm.game; openArcade(gm.game); }
    const CANT = /\b(can'?t|cannot|unable to|not able to|no way (for me )?to)\b[^.!?]{0,60}\b(open|press|switch|turn|start|launch|click|buttons?)\b|tidak bisa (membuka|buka)|nggak bisa (buka|nyalain)/i;
    if ((quick || gm) && CANT.test(r.text || '')) { const g = { bubbles: 'Bubble Pop Battle', space: 'Space Duel', brawl: 'Desk Brawl' }[quick || gm.game];
      log('🕹️ the Mind said it could not open the game, but it is open: replacing that line');
      r.text = pickLine([`${g || 'The arcade'} is up on your screen! Press Start, I'm ready to win 😎`, `Game's on! ${g || 'Pick a game'} and let's go, no mercy!`, `There it is, ${g || 'the arcade'}! Hit Start, I've been practising 🎮`]); }
    if (r.music) musicCommand(r.music);
    else if (!quick && !gm) { const inf = inferMusic(text, r.text); if (inf) { log('🎵 the Mind said it would play music but sent no music tag, so playing', inf.op, '"' + inf.arg + '"'); openMusic(inf); } }
    log(`buddy (${((Date.now() - t0) / 1000).toFixed(1)} s):`, r.text.slice(0, 100), r.done.length ? JSON.stringify(r.done) : '');
    recentReplies.push({ k: replyKey(r.text), t: Date.now() }); if (recentReplies.length > 20) recentReplies.shift();
    return r;
  } catch (err){ log('ask failed:', err.message); return { text: friendlyError(err), mood: 'confused', action: 'shrug', done: [], error: true }; }
});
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
  if (!VOICE() || quiet || settings.voiceOff) return null;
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
function toggleHide(){ if (win.isVisible()) { win.hide(); hiddenAt = Date.now(); } else { win.showInactive(); if (Date.now() - hiddenAt > 3000) toUI('peekaboo'); } }
function setQuiet(v){ quiet = v; toUI('info', info()); toUI('say', { text: v ? 'Quiet mode: I\'ll only pop up for meetings and reminders. Shh!' : 'I\'m back to chatty mode!', mood: v ? 'calm' : 'happy', silent: true }); }
function setOffRecord(v){ timeline.pause(v); toUI('info', info()); toUI('say', { text: v ? 'Off the record! I\'m not noting which windows you use.' : 'Okay, I\'m keeping track again so I can tell you where you left off.', mood: v ? 'calm' : 'happy', action: v ? 'wink' : 'nod', silent: true }); }

// ---------- right-click menu ----------
const cmd = (type, arg) => () => toUI('cmd', { type, arg });
ipcMain.on('menu', (e, pet = {}) => {
  const pend = reminders.pending().slice(0, 6);
  const wardrobe = (pet.unlocked || []).map(a => ({ label: a.label, type: 'radio', checked: pet.wearing === a.id, click: cmd('wear', a.id) }));
  const colors = (pet.colors || []).map(c => ({ label: c.label, type: 'radio', checked: pet.color === c.id, click: cmd('color', c.id) }));
  Menu.buildFromTemplate([
    { label: '🎤 Talk  (Ctrl+Alt+M)', click: () => toUI('listen-toggle') },
    { label: '⌨️ Type to me  (Ctrl+Alt+T)', click: () => { win.focus(); toUI('type'); } },
    { type: 'separator' },
    { label: '🍪 Feed', submenu: [['🍪 Cookie', 'cookie'], ['🍎 Apple', 'apple'], ['🍜 Noodles', 'noodles'], ['☕ Coffee (energy!)', 'coffee'], ['🧋 Boba (party!)', 'boba']].map(([l, id]) => ({ label: l, click: cmd('feed', id) })) },
    { label: '🎵 Music', submenu: [{ label: '📻 Open the radio player', click: () => openMusic({ op: 'ui' }) }, ...(settings.favStations?.length ? [{ label: '⭐ Play my favourites', click: () => openMusic({ op: 'favs', arg: 0 }) }] : []), { type: 'separator' }].concat([['📻 Lofi radio', 'radio|lofi'], ['📻 Jazz radio', 'radio|jazz'], ['📻 Indonesian pop radio', 'radio|indonesia pop'], ['📻 Chill radio', 'radio|chillout']].map(([l, c]) => ({ label: l, click: () => musicCommand(c) })))
      .concat([{ type: 'separator' }, { label: '⏯ Pause / play', enabled: !!musicWin, click: () => musicCommand('toggle') }, { label: '⏭ Next', enabled: !!musicWin, click: () => musicCommand('next') }, { label: '⏹ Stop music', enabled: !!musicWin, click: () => musicCommand('stop') }, { type: 'separator' }, { label: 'Tip: say "play <song>" or "jazz radio"', enabled: false }]) },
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
    { label: '⏰ Reminders', submenu: pend.length ? pend.map(r => ({ label: `${fmtTime(new Date(r.at))} — ${r.text.slice(0, 40)}`, submenu: [{ label: 'Done / delete', click: () => reminders.done(r.id) }] })) : [{ label: 'No reminders yet — just ask me!', enabled: false }] },
    { type: 'separator' },
    { label: '👂 Hands-free: "Hey ' + (mindName || 'Buddy') + '"  (Ctrl+Alt+H)', type: 'checkbox', checked: handsfree, click: () => setHandsFree(!handsfree) },
    { label: '🤫 Quiet mode  (Ctrl+Alt+Q)', type: 'checkbox', checked: quiet, click: () => setQuiet(!quiet) },
    { label: '🙈 Off the record  (Ctrl+Alt+P)', type: 'checkbox', checked: timeline.paused(), click: () => setOffRecord(!timeline.paused()) },
    { label: '🧽 Forget my activity timeline', click: () => { timeline.clear(); toUI('say', { text: 'Poof! Timeline forgotten.', mood: 'happy', action: 'spin', silent: true }); } },
    { label: `🧠 Forget what I remember about you (${profile.facts.length})`, enabled: profile.facts.length > 0, click: () => { profile.facts = []; writeJson('profile', profile); toUI('say', { text: 'Memory wiped! Who are you again? Kidding. Mostly.', mood: 'confused', action: 'spin', silent: true }); } },
    { label: sleeping ? '☀️ Wake up' : '😴 Nap now', click: () => sleeping ? wakeUp(false) : goSleep(Date.now(), true) },
    { label: '🚀 Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings({ path: process.execPath, args: [DIR] }).openAtLogin,
      click: m => app.setLoginItemSettings({ openAtLogin: m.checked, path: process.execPath, args: [DIR] }) },
    { label: '🙈 Hide  (Ctrl+Alt+B)', click: () => toggleHide() },
    { type: 'separator' },
    { label: '❓ Hotkeys', click: () => toUI('help') },
    { label: '📄 Open log file', click: () => shell.openPath(LOGFILE) },
    { label: '👋 Quit', click: () => app.quit() },
  ]).popup({ window: win });
});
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
  if (uiStatus.inCall) { log('🎁 blind box: in a meeting, keeping the party for later'); return false; }   // never pop a party over a meeting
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

function openArcade(name){
  if (arcade && !arcade.isDestroyed()) { arcade.show(); arcade.focus(); if (name) arcade.webContents.send('arcade-game', name); return; }
  const d = screen.getDisplayMatching(win.getBounds()).workArea, w = 760, h = 540;
  arcade = new BrowserWindow({ width: w, height: h, x: Math.round(d.x + (d.width - w) / 2), y: Math.round(d.y + (d.height - h) / 2), frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: false, show: false, title: 'Buddy Arcade', webPreferences: { preload: path.join(DIR, 'arcade-preload.cjs'), contextIsolation: true, nodeIntegration: false } });
  const bb = win.getBounds(), bx = (bb.x + bb.width / 2 - (d.x + d.width / 2)) / (w / 2), by = (bb.y + bb.height / 2 - (d.y + d.height / 2)) / (h / 2);   // beam comes from the buddy's side
  arcade.loadFile(path.join(DIR, 'renderer', 'arcade.html'), { query: { ...(name ? { game: name } : {}), bx: String(Math.max(-1, Math.min(1, bx)).toFixed(2)), by: String(Math.max(-1, Math.min(1, by)).toFixed(2)) } });
  arcade.once('ready-to-show', () => { arcade.show(); arcade.focus(); });
  arcade.on('closed', () => { arcade = null; uiStatus.game = false; toUI('arcade', { type: 'closed' }); });
  uiStatus.game = true; toUI('arcade', { type: 'open', game: name });
}
ipcMain.on('arcade-close', () => arcade?.close());
ipcMain.on('arcade-event', (e, ev) => toUI('arcade', ev));
ipcMain.on('arcade-result', (e, r) => { habits.game(r.game); if (r.weekly && r.won) { const q = evo.completeQuest(); if (q) { log('⭐ weekly quest done:', q.name); setTimeout(() => toUI('evolution-reward', q), 2500); } } log('arcade:', r.game, r.won ? 'you won' : r.tie ? 'tie' : 'buddy won', r.score); toUI('arcade', { type: 'result', ...r }); });
ipcMain.on('open-arcade', (e, name) => openArcade(name));

// ---------- initiative: it starts conversations at natural pauses ----------
const uiStatus = { busy: false, focus: false, inCall: false, touched: Date.now(), hidden: false, game: false, music: false };
ipcMain.on('status', (e, st) => Object.assign(uiStatus, st));
ipcMain.on('initiative-feedback', (e, v) => initiative.feedback(v));
const CHATTY = { quiet: '🤐 Quiet (only when asked)', normal: '🙂 Normal (every ~40 min)', chatty: '🤩 Chatty (every ~20 min)' };
const initiative = createInitiative({
  level: () => settings.chattiness || 'normal',
  flags: () => (settings.initiative ||= {}), saveFlags: () => writeJson('settings', settings),
  blocked: () => !alive() || (sleeping && !dozing) || quiet || !win.isVisible() || uiStatus.busy || uiStatus.focus || uiStatus.inCall || uiStatus.game || uiStatus.music || fixing,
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
ipcMain.handle('art', (e, f = 'buddy-base.png') => { if (!ART_FILES.has(f) && !/^(costumes|accessories|layers)\/[a-z0-9-]+\.png$/.test(f)) return null; try { return 'data:image/png;base64,' + readFileSync(path.join(DIR, 'renderer', f)).toString('base64'); } catch { return null; } });
ipcMain.on('touch', (e, k) => habits.touch(String(k || '').slice(0, 24)));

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
  } catch (e){ log('evolution failed:', e.message); } finally { evoBusy = false; }
}
// a blind box was earned: the Mind designs the surprise (1 message); a built-in designer covers when it's busy
ipcMain.on('blindbox', async (e, { id, rarity, owned = [], exprs = [], costumesOwned = [], facesOwned = [] } = {}) => {
  const costumes = costumeList().filter(c => !costumesOwned.includes(c.id) && !c.remakeOf && !c.body).map(c => ({ id: c.id, name: c.name }));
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
const unownedCostumes = () => { const owned = new Set((readJson('pet', {}).costumes || []).map(c => c.costume)); return costumeList().filter(c => !owned.has(c.id) && !c.remakeOf && !c.body); };
let labWin = null, studio = null, labBusy = false;
function labWindow(){
  if (labWin && !labWin.isDestroyed()) return Promise.resolve(labWin);
  labWin = new BrowserWindow({ show: false, width: 200, height: 200, webPreferences: { contextIsolation: true, nodeIntegration: false } });
  return labWin.loadFile(path.join(DIR, 'renderer', 'costume-lab.html')).then(() => labWin);
}
async function convertCostume(pngBuf, id, name){
  const w = await labWindow(), src = 'data:image/png;base64,' + pngBuf.toString('base64');
  return w.webContents.executeJavaScript(`convert(${JSON.stringify(src)}, ${JSON.stringify(id)}, ${JSON.stringify(name)})`, true);
}
async function drawCostume(outfit){
  if (IMG_SERVICE() === 'mind') {
    let ref = null; try { ref = readFileSync(path.join(DIR, 'renderer', 'costumes', 'reference.png')).toString('base64'); } catch {}
    const attachments = ref ? [{ type: 'image', mimeType: 'image/png', fileName: 'buddy-reference.png', name: 'buddy-reference.png', data: ref, url: 'data:image/png;base64,' + ref }] : null;
    let r; try { r = await askDrawingMind(E.DRAW_MIND_ID.trim(), costumeDrawMessage(outfit), { timeoutMs: Number(E.DRAW_TIMEOUT_MS || 900000), attachments, onNote: n => log('🎨', n) }); }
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
  if (/hoodie|onesie|suit|costume|robe|armou?r|dress|jacket|sweater|kigurumi|mascot|helmet|wings|cape|cloak/.test(t)) return 'full';
  if (/halo/.test(t)) return 'halo';
  if (/bow ?tie|necktie|\btie\b|scarf|necklace|collar|bandana|medal/.test(t)) return 'neck';
  if (/hat|cap|crown|tiara|beret|beanie|headband|ears|wreath|flower crown|bow\b|helmet|hood|bonnet|turban|horns|antlers|goggles|sunglasses|glasses/.test(t)) return 'head';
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
async function makeCandidate(brief, pngBuf){
  const L = lab(); L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf ? 0 : 1), status: 'drawing', t: Date.now() }; writeJson('settings', settings); toStudio();
  let buf = pngBuf, conv = null;
  for (let attempt = 0; attempt < 2 && !conv; attempt++){
    if (!pngBuf) buf = await drawCostume(brief.outfit);
    writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
    try { conv = await convertCostume(buf, brief.id, brief.name); } catch (e) { log('🎨 costume lab could not line it up:', e.message); if (pngBuf) throw e; }
  }
  if (!conv) throw new Error('the drawing came out without a clear face twice');
  writeFileSync(path.join(LAB_DIR, brief.id + '.png'), Buffer.from(conv.sprite.split(',')[1], 'base64'));
  if (conv.hsMask) writeFileSync(path.join(LAB_DIR, brief.id + '-hs.png'), Buffer.from(conv.hsMask.split(',')[1], 'base64'));
  const layer = await cutLayerFor(brief, conv);
  L.pending = { ...L.pending, status: 'ready', spec: conv.spec, fit: conv.fit, peeked: false, layer }; writeJson('settings', settings);
  log('🎨 costume ready for her check:', brief.name, '|', brief.why); toStudio();
  toUI('studio-offer', { name: lab().surprise && !pngBuf ? null : brief.name, mine: !!pngBuf });
}
async function designCostume({ manual = false } = {}){
  if (labBusy) return; const L = lab();
  if (!manual) { if (L.pending || Date.now() - (L.lastRun || 0) < WEEK || unownedCostumes().length >= 2) return; }
  if (!IMG_KEY()) { if (manual) toStudio({ note: 'Add OPENAI_IMAGE_KEY to the .env file so I can draw costumes. Meanwhile you can load a picture you made yourself.' }); return; }
  labBusy = true; L.lastRun = Date.now(); writeJson('settings', settings);
  try {
    const lately = habits.summary({ facts: profile.facts, dogName: E.DOG_NAME || settings.dogName || '' });
    const brief = parseCostumeBrief(await ask('costume', costumeBriefPrompt({ lately, have: costumeList().map(c => c.name), history: L.history })));
    if (!brief) throw new Error('the Mind\'s costume brief was not usable');
    log('🎨 the Mind designed a costume:', brief.name, '—', brief.outfit);
    await makeCandidate(brief);
  } catch (e) { log('🎨 costume design failed:', e.message); if (L.pending?.status === 'drawing') L.pending = { ...L.pending, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
  finally { labBusy = false; }
}
function approveCostume(){
  const L = lab(), p = L.pending; if (!p?.spec) return;
  const dst = path.join(DIR, 'renderer', 'costumes'); writeFileSync(path.join(dst, p.id + '.png'), readFileSync(path.join(LAB_DIR, p.id + '.png')));
  try { writeFileSync(path.join(dst, p.id + '-hs.png'), readFileSync(path.join(LAB_DIR, p.id + '-hs.png'))); } catch { delete p.spec.hsMask; }
  const manPath = path.join(dst, 'costumes.json'); let man = {}; try { man = JSON.parse(readFileSync(manPath, 'utf8')); } catch {}
  man[p.id] = { ...p.spec, name: p.name, series: p.series, why: p.why, made: 'mind', ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) }; writeFileSync(manPath, JSON.stringify(man, null, 1));
  if (p.remakeOf) { remakes()[p.remakeOf] = { costume: p.id, status: 'approved' }; }
  if (p.layer) try {                                               // a merch piece: it lives as a layer on the shared body
    const ld = path.join(DIR, 'renderer', 'layers'); mkdirSync(ld, { recursive: true });
    writeFileSync(path.join(ld, p.id + '.png'), readFileSync(path.join(LAB_DIR, p.id + '-layer.png')));
    const lp = path.join(ld, 'layers.json'); let lm = {}; try { lm = JSON.parse(readFileSync(lp, 'utf8')); } catch {}
    lm[p.id] = { id: p.id, name: p.name, slot: p.layer.slot, file: `layers/${p.id}.png`, from: p.id, ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) };
    writeFileSync(lp, JSON.stringify(lm, null, 1));
  } catch (e) { log('🎨 layer save failed:', e.message); }
  L.history = [...(L.history || []), { name: p.name, decision: 'approved', secret: L.surprise && !p.peeked && p.series !== 'Made By Me' && !p.remakeOf, ...(p.remakeOf ? { remake: true } : {}) }].slice(-12); L.pending = null; writeJson('settings', settings);
  log('🎨 costume approved:', p.name); toUI('costumes-changed'); toStudio();
  if (p.remakeOf) { toUI('say', { text: `Your ${p.name} got a glow-up! ✨ Wear it from the Wardrobe.`, mood: 'beaming', action: 'jump', silent: true }); setTimeout(() => remakeNext(), 1500); return; }
  const secret = L.surprise && !p.peeked && p.series !== 'Made By Me' && !p.remakeOf;
  toUI('say', { text: secret ? 'Yay! A mystery costume just joined the blind box collection 🎁 Level up to find out what it is!' : `Yay! "${p.name}" is in the blind box collection now 🎁 Level up to win it!`, mood: 'beaming', action: 'jump', silent: true });
}
function skipCostume(){ const L = lab(), p = L.pending; if (!p) return; L.history = [...(L.history || []), { name: p.name, decision: 'declined' }].slice(-12); L.pending = null; writeJson('settings', settings); log('🎨 costume declined:', p.name); toStudio(); }
async function retryCostume(){ const L = lab(), p = L.pending; if (!p || labBusy || (p.tries || 0) >= MAX_TRIES || !IMG_KEY()) return; labBusy = true;
  try { await makeCandidate({ id: p.id, name: p.name, series: p.series, why: p.why, outfit: p.outfit, ...(p.remakeOf ? { remakeOf: p.remakeOf } : {}) }); } catch (e) { log('🎨 retry failed:', e.message); L.pending = { ...L.pending, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); } finally { labBusy = false; } }
async function importCostume(){
  const r = await dialog.showOpenDialog({ title: 'Choose a costume picture of your buddy', filters: [{ name: 'Pictures', extensions: ['png', 'webp', 'jpg', 'jpeg'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return; const name = path.basename(r.filePaths[0]).replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 28) || 'My Costume';
  const brief = { id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) + '-' + Math.random().toString(36).slice(2, 5), name, series: 'Made By Me', why: 'you made this one yourself', outfit: '(your own picture)' };
  try { await makeCandidate(brief, readFileSync(r.filePaths[0])); } catch (e) { lab().pending = { ...brief, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
}
function studioState(extra = {}){ const L = lab(), p0 = L.pending; let raw = null, sprite = null;
  const hide = L.surprise && p0 && !p0.peeked && p0.series !== 'Made By Me' && !p0.remakeOf;                    // surprise mode: no picture, no name, until she peeks
  const p = hide ? { id: p0.id, status: p0.status, tries: p0.tries, error: p0.error, series: p0.series, hidden: true, checks: p0.status === 'ready' ? { face: true, fits: (p0.fit || 1) > .6, original: true } : null } : p0;
  if (!hide) try { if (p) raw = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-raw.png')).toString('base64'); } catch {}
  if (!hide) try { if (p?.status === 'ready') sprite = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '.png')).toString('base64'); } catch {}
  let look = null;                                                 // a layer item: show it on her real buddy, not the drawing Mind's picture
  if (!hide && p?.status === 'ready' && p.layer) try { const b = costumeList().find(c => c.id === 'base');
    look = { slot: p.layer.slot, face: { L: b.L, R: b.R, mouth: b.mouth }, base: dataUrlOf(b.file), front: dataUrlOf(b.front), cups: dataUrlOf(b.cups), layer: 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-layer.png')).toString('base64') }; } catch {}
  return { remakeLeft: remakeQueue().length, remakeBusy, pending: p, raw, sprite, look, surprise: !!L.surprise, service: IMG_SERVICE(), history: (L.history || []).map(h => h.secret && !h.remake && !/^(Flower|Crown|Wizard|Bowtie|Shades|Beanie)$/i.test(h.name) ? { ...h, name: 'Mystery costume' } : h), hasKey: !!IMG_KEY(), busy: labBusy, nextRun: (L.lastRun || 0) + WEEK, left: unownedCostumes().length, maxTries: MAX_TRIES, ...extra }; }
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
const REMAKE_LIMIT = 10;
const remakes = () => (settings.remakes ||= {});                       // itemId → { costume, status }
function remakeQueue(){
  const pet = readJson('pet', {}) || {}, done = remakes(), list = [];
  Object.entries(REMAKE_ITEMS).forEach(([id, outfit]) => list.push({ id, name: id[0].toUpperCase() + id.slice(1), outfit }));
  (pet.evo || []).forEach(o => { if (o.kind === 'halo') return; list.push({ id: o.id, name: o.name, outfit: `a ${o.color || ''} ${o.kind || 'hat'} called "${o.name}"${o.badge ? ` with a small ${o.badge} badge on it` : ''}, worn on top of its head`.replace(/\s+/g, ' ') }); });
  const bundled = bundledRemakes();
  return list.filter(x => !bundled[x.id] && (!done[x.id] || !['approved', 'kept-old'].includes(done[x.id].status)));
}
// remakes that ship with the app (costumes.json entries with "remakeOf"), unless she chose to keep the old look
const bundledRemakes = () => { const m = {}; [...costumeList(), ...layerList()].forEach(c => { if (c.remakeOf && remakes()[c.remakeOf]?.status !== 'kept-old') m[c.remakeOf] = c.id; }); return m; };
function remakeMap(){ const m = bundledRemakes(); Object.entries(remakes()).forEach(([k, v]) => { if (v.status === 'approved') m[k] = v.costume; }); Object.assign(m, TWINS); return m; }
let remakeBusy = false;
async function remakeNext(){
  if (remakeBusy || labBusy || lab().pending) return; const q = remakeQueue(); if (!q.length || !IMG_KEY()) { toStudio(); return; }
  const it = q[0], brief = { id: 'remake-' + String(it.id).replace(/^evo:/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20), name: it.name, series: 'Wardrobe remake', why: 'your ' + it.name + ', redrawn in the new style', outfit: it.outfit, remakeOf: it.id };
  remakeBusy = true; labBusy = true;
  try { await makeCandidate(brief); } catch (e) { log('🎨 remake failed:', it.name, e.message); if (e.raw) log('🎨 drawing Mind raw reply:', e.raw); lab().pending = { ...brief, status: 'failed', error: e.message }; writeJson('settings', settings); toStudio(); }
  finally { remakeBusy = false; labBusy = false; }
}
ipcMain.handle('studio-state', () => studioState());
ipcMain.on('studio', (e, { op } = {}) => {
  if (op === 'peek') { const p = lab().pending; if (p) { p.peeked = true; writeJson('settings', settings); toStudio(); } }
  if (op === 'surprise-on' || op === 'surprise-off') { lab().surprise = op === 'surprise-on'; writeJson('settings', settings); toStudio(); }
  if (op === 'remake') remakeNext();
  if (op === 'skip-remake') { const p = lab().pending; if (p?.remakeOf) { remakes()[p.remakeOf] = { status: 'kept-old' }; lab().pending = null; writeJson('settings', settings); toStudio(); setTimeout(() => remakeNext(), 800); return; } }
  if (op === 'approve') approveCostume(); if (op === 'skip') skipCostume(); if (op === 'retry') retryCostume(); if (op === 'import') importCostume();
  if (op === 'design') designCostume({ manual: true }); if (op === 'close') studio?.close(); if (op === 'open') openStudio();
  if (op === 'try') { const p = lab().pending; if (p?.spec) { let u = null; try { u = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '.png')).toString('base64'); } catch {} let hu = null; try { hu = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-hs.png')).toString('base64'); } catch {}
    let lu = null; if (p.layer) try { lu = 'data:image/png;base64,' + readFileSync(path.join(LAB_DIR, p.id + '-layer.png')).toString('base64'); } catch {}
    if (u) toUI('try-costume', { ...p.spec, dataUrl: u, ...(hu ? { hsMaskUrl: hu } : { hsMask: undefined }), ...(lu ? { layer: { slot: p.layer.slot, name: p.name }, layerUrl: lu } : {}), ms: 12000 }); } }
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
  if (!sleeping && idle >= IDLE_MIN * 60) goSleep(Date.now() - idle * 1000);
  else if (sleeping && manualNap && idle >= IDLE_MIN * 60) { manualNap = false; if (dozing) { dozing = false; sleptAt = Date.now() - idle * 1000; } }   // you really went away: wake normally (with a welcome back) when you return
  else if (!sleeping && DOZE_MIN > 0 && settings.doze !== false && idle < 60 && Date.now() - (uiStatus.touched || 0) > DOZE_MIN * 60_000 &&
    !uiStatus.busy && !uiStatus.game && !uiStatus.inCall && !fixing && Date.now() - lastSaid > DOZE_MIN * 60_000) goSleep(Date.now(), false, true);
  else if (sleeping && !manualNap && idle < 3 && powerMonitor.getSystemIdleState(60) === 'active') wakeUp(true);
  if (!sleeping){
    const w = await winwatch.win();
    if (w?.title) { const changed = !current || current.app !== w.app || current.title !== w.title; current = w; timeline.record(w); if (!timeline.paused() && idle < 60) habits.app(w.app, w.title, 5);
      if (changed && !timeline.paused()) toUI('activity', { app: w.app, title: w.title.slice(0, 160), activeMin: Math.round((Date.now() - focusSince) / 60000) }); }
    // fun nudge after a long focus stretch (not in quiet mode)
    if (!quiet && Date.now() - lastStretch > 100 * 60_000 && idle < 60){ lastStretch = Date.now();
      toUI('say', { text: ['You\'ve been at it for over an hour and a half! Stretch break? I\'ll stretch with you.', 'Hydration check! When did you last drink some water?', 'Shoulders down, deep breath… okay, back to being awesome.'][Math.floor(Math.random() * 3)], mood: 'happy', action: 'dance' }); }
    initiative.tick({ idle, win: timeline.paused() ? null : current }).catch(e => log('initiative tick failed:', e.message));
    { const h = new Date().getHours(); if (idle < 30 && h >= 10 && h < 20 && !uiStatus.inCall && !uiStatus.game && !uiStatus.busy && !fixing && evo.due()) runEvolution(); }
  }
  for (const r of reminders.due()){
    reminders.done(r.id); if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
    toUI('alert', { kind: 'reminder', id: r.id, text: r.text, say: `Hey! Reminder: ${r.text}` });
  }
}
ipcMain.on('snooze', (e, { id, minutes }) => reminders.snooze(id, minutes * 60_000));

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
        toUI('alert', { kind: 'meeting', text: ev.title, join: ev.join, link: ev.link, say: `${ev.title} is starting now! Go go go!`, mood: 'excited', startingNow: true, endsAt: ev.end ? ev.end.getTime() : null }); }
      else if (mins <= ALERT_MIN && mins > 1.5 && !alerted.has(k1)){ alerted.add(k1);
        if (sleeping) { sleeping = false; manualNap = false; dozing = false; uiStatus.touched = Date.now(); toUI('wake'); }
        toUI('alert', { kind: 'meeting', text: ev.title, join: ev.join, link: ev.link, say: `Heads up! ${ev.title} in ${Math.round(mins)} minutes${who}.` }); }
    }
  } catch (e){ log('calendar check failed:', e.message); if (/expired/.test(e.message)) toUI('say', { text: 'My Google sign-in expired. Right-click me to connect again.', mood: 'worried', silent: true }); }
}
