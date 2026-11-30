// The buddy's memory can live in a cloud folder (Google Drive for desktop) so every PC shares it.
// Only one PC is "awake" with the memory at a time: a small note in the folder (buddy-awake.json) says which one,
// with a heartbeat. Another PC can ask to take over: the awake one saves, writes a list of its files (manifest),
// steps aside, and the new one waits until Drive has delivered those exact files before it loads them.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, copyFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const LOCK = 'buddy-awake.json';
export const POINTER = 'memory-location.json';                    // kept on this PC: where the memory lives
export const SHARED_DIRS = ['costume-lab', 'slide-art'];
export const LOCAL_ONLY = new Set(['buddy.log', 'buddy.log.old', 'google.bin', POINTER, 'local.json', LOCK]);
export const BEAT_MS = 60_000, STALE_MS = 4 * 60_000;
export const FOLDER = 'Minds Buddy';

// memory files: the small JSON stores, plus the drawing folders
export function memoryFiles(dir){
  const out = [];
  try { for (const f of readdirSync(dir)) { if (LOCAL_ONLY.has(f) || !f.endsWith('.json')) continue; try { if (statSync(path.join(dir, f)).isFile()) out.push(f); } catch (_) {} } } catch (_) {}
  for (const d of SHARED_DIRS) { const p = path.join(dir, d); try { for (const f of readdirSync(p)) if (statSync(path.join(p, f)).isFile()) out.push(d + '/' + f); } catch (_) {} }
  return out.sort();
}
const sha = b => crypto.createHash('sha1').update(b).digest('hex').slice(0, 16);
// what the memory looks like right now: size of every file, and a fingerprint of the small ones
export function manifest(dir){
  const m = {};
  for (const f of memoryFiles(dir)) { try { const p = path.join(dir, f), s = statSync(p); m[f] = { size: s.size, ...(s.size < 2_000_000 ? { sha: sha(readFileSync(p)) } : {}) }; } catch (_) {} }
  return m;
}
// does this folder already hold everything a manifest lists? (Drive may still be bringing files down)
export function missingFrom(dir, man){
  const miss = [];
  for (const [f, w] of Object.entries(man || {})) { try { const p = path.join(dir, f), s = statSync(p); if (s.size !== w.size || (w.sha && sha(readFileSync(p)) !== w.sha)) miss.push(f); } catch { miss.push(f); } }
  return miss;
}
export function copyMemory(from, to){
  mkdirSync(to, { recursive: true }); let n = 0;
  for (const f of memoryFiles(from)) { const dst = path.join(to, f); mkdirSync(path.dirname(dst), { recursive: true }); copyFileSync(path.join(from, f), dst); n++; }
  return n;
}

// Google Drive for desktop on Windows: a drive letter (usually G:) or a folder in the user's home, with "My Drive" inside
export function findGoogleDrive({ home = os.homedir(), exists = existsSync, platform = process.platform } = {}){
  const c = [];
  if (platform === 'win32') for (const L of 'GHIJKLMNOPQRSTUVWXYZDEF') c.push(`${L}:\\My Drive`);
  c.push(path.join(home, 'My Drive'), path.join(home, 'Google Drive', 'My Drive'), path.join(home, 'Google Drive'));
  if (platform === 'darwin') { try { for (const d of readdirSync('/Volumes')) if (/google ?drive/i.test(d)) c.push(path.join('/Volumes', d, 'My Drive')); } catch (_) {} }
  return c.find(p => { try { return exists(p); } catch { return false; } }) || null;
}

export function readPointer(local){ try { return JSON.parse(readFileSync(path.join(local, POINTER), 'utf8')); } catch { return null; } }
export function writePointer(local, v){ writeFileSync(path.join(local, POINTER), JSON.stringify(v || {}, null, 1)); }

// open the memory. Returns { dir, mode: 'local' | 'cloud' | 'guest', owner, ... }.
//  - local: no cloud folder set up (or it can't be reached): memory stays on this PC, as before
//  - cloud: this PC is awake with the shared memory
//  - guest: another PC is awake with it. This PC runs on a read-only copy until she takes over (nothing is written to the cloud)
export function openMemory({ local, log = () => {}, now = () => Date.now(), pc = os.hostname() }){
  const id = pc + '-' + now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  const ptr = readPointer(local), cloud = ptr?.dir;
  if (!cloud) return { dir: local, mode: 'local', pc, id };
  if (!existsSync(cloud)) { log('☁️ memory folder not reachable (' + cloud + '): using this PC\'s copy for now'); return { dir: local, mode: 'local', pc, id, unreachable: cloud }; }
  const lockP = path.join(cloud, LOCK), lock = readLock(lockP);
  const busy = lock && lock.state === 'awake' && lock.pc !== pc && now() - (lock.beat || 0) < STALE_MS;
  if (busy) {                                                     // the other PC has it: run on a copy, write nothing to the cloud
    const g = path.join(local, 'guest-copy'); try { copyMemory(cloud, g); } catch (e) { log('☁️ could not copy the shared memory:', e.message); }
    log(`☁️ memory is awake on ${lock.pc}: running on a copy until you take over`);
    return { dir: g, mode: 'guest', pc, id, cloud, owner: lock.pc };
  }
  // after a hand-over: make sure Drive has delivered everything the other PC saved before reading it
  if (lock?.state === 'released' && lock.pc !== pc && lock.manifest) {
    const miss = missingFrom(cloud, lock.manifest); if (miss.length) log(`☁️ ${miss.length} memory file(s) from ${lock.pc} not synced yet: ${miss.slice(0, 4).join(', ')}`);
  }
  writeLock(lockP, { state: 'awake', pc, id, beat: now() });
  log('☁️ memory: ' + cloud + ' (this PC is awake with it)');
  return { dir: cloud, mode: 'cloud', pc, id, cloud };
}
export function readLock(p){ try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } }
export function writeLock(p, v){ const t = p + '.tmp'; writeFileSync(t, JSON.stringify(v)); renameSync(t, p); }

// while awake: heartbeat, and watch for another PC asking to take over (or having taken over while this PC slept)
export function keepAwake(mem, { onTakeover, onLost, now = () => Date.now(), every = BEAT_MS } = {}){
  if (mem.mode !== 'cloud') return () => {};
  const p = path.join(mem.cloud, LOCK);
  const tick = () => {
    const l = readLock(p);
    if (l && l.id !== mem.id && l.state === 'awake' && now() - (l.beat || 0) < STALE_MS) { stop(); onLost?.(l.pc); return; }      // someone else is awake with it now
    if (l?.takeover && l.takeover.id !== mem.id && now() - (l.takeover.at || 0) < 10 * 60_000) { stop(); onTakeover?.(l.takeover.pc); return; }
    writeLock(p, { ...(l?.id === mem.id ? l : {}), state: 'awake', pc: mem.pc, id: mem.id, beat: now(), takeover: null });
  };
  const t = setInterval(tick, every); const stop = () => clearInterval(t); setTimeout(tick, 2000);
  return stop;
}
// stepping aside: write what the memory looks like, so the next PC can wait for exactly these files
export function release(mem, { now = () => Date.now() } = {}){
  if (mem.mode !== 'cloud') return;
  const p = path.join(mem.cloud, LOCK), l = readLock(p);
  if (l && l.id !== mem.id && l.state === 'awake') return;        // not ours any more
  writeLock(p, { state: 'released', pc: mem.pc, id: mem.id, at: now(), manifest: manifest(mem.cloud) });
}
// from a guest PC: ask the awake one to hand over, then wait until it has (and its files have arrived)
export function requestTakeover(mem, { now = () => Date.now() } = {}){
  const p = path.join(mem.cloud, LOCK), l = readLock(p) || {};
  writeLock(p, { ...l, takeover: { pc: mem.pc, id: mem.id, at: now() } });
}
export function takeoverStatus(mem, { now = () => Date.now() } = {}){
  const l = readLock(path.join(mem.cloud, LOCK));
  if (!l) return { ready: true, missing: [] };
  if (l.state === 'awake' && now() - (l.beat || 0) < STALE_MS) return { ready: false, waiting: 'handover', from: l.pc };
  const missing = l.state === 'released' ? missingFrom(mem.cloud, l.manifest) : [];
  return { ready: !missing.length, waiting: missing.length ? 'sync' : null, missing, from: l.pc };
}
