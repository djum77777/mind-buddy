// Memory shared through Google Drive: two PCs, one awake at a time, safe hand-over.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openMemory, keepAwake, release, requestTakeover, takeoverStatus, writePointer, copyMemory, memoryFiles, manifest, missingFrom, findGoogleDrive, LOCK, STALE_MS } from '../lib/memory.js';

let n = 0, bad = 0;
const ok = (c, m) => { n++; if (c) console.log('  ✓', n + '.', m); else { bad++; console.log('  ✗', n + '.', m); } };
const tmp = () => mkdtempSync(path.join(tmpdir(), 'mem-'));
const put = (d, f, v) => { mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); writeFileSync(path.join(d, f), typeof v === 'string' ? v : JSON.stringify(v)); };
const lock = d => JSON.parse(readFileSync(path.join(d, LOCK), 'utf8'));

// two PCs, one Drive folder
const drive = tmp(), pcA = tmp(), pcB = tmp(); let clock = 1_000_000; const now = () => clock;
put(pcA, 'profile.json', { facts: ['loves hiking'] }); put(pcA, 'settings.json', { pos: { x: 1 } }); put(pcA, 'costume-lab/x.png', 'img'); put(pcA, 'buddy.log', 'log'); put(pcA, 'google.bin', 'secret');

ok(memoryFiles(pcA).join() === 'costume-lab/x.png,profile.json,settings.json', 'only the memory moves: the log and the Google sign-in stay on the PC');
copyMemory(pcA, drive); writePointer(pcA, { dir: drive }); writePointer(pcB, { dir: drive });
ok(!existsSync(path.join(drive, 'google.bin')) && !existsSync(path.join(drive, 'buddy.log')), 'the Drive folder never gets the Google sign-in or the log');

const a = openMemory({ local: pcA, pc: 'PC-A', now });
ok(a.mode === 'cloud' && a.dir === drive && lock(drive).pc === 'PC-A', 'PC A wakes up with the shared memory and says so in the folder');

clock += 30_000;
const b = openMemory({ local: pcB, pc: 'PC-B', now });
ok(b.mode === 'guest' && b.owner === 'PC-A' && b.dir !== drive, 'PC B sees PC A is awake: runs on a copy, writes nothing to Drive');
ok(JSON.parse(readFileSync(path.join(b.dir, 'profile.json'), 'utf8')).facts[0] === 'loves hiking', 'the copy still knows her (read-only)');

// hand-over
requestTakeover(b, { now });
let st = takeoverStatus(b, { now });
ok(!st.ready && st.waiting === 'handover', 'PC B waits for PC A to hand over');
let asked = null; const stopA = keepAwake(a, { onTakeover: pc => { asked = pc; }, now, every: 1e9 });
await new Promise(r => setTimeout(r, 2100)); stopA();
ok(asked === 'PC-B', 'PC A notices the request on its next heartbeat');
put(drive, 'profile.json', { facts: ['loves hiking', 'new fact from A'] });   // A's last save
release(a, { now });
ok(lock(drive).state === 'released' && lock(drive).manifest['profile.json'], 'PC A steps aside and lists exactly what it saved');

// Drive hasn't delivered A's last save to B yet: B must wait
const man = lock(drive).manifest; const driveOnB = tmp(); copyMemory(drive, driveOnB); put(driveOnB, 'profile.json', { facts: ['loves hiking'] });
ok(missingFrom(driveOnB, man).join() === 'profile.json', 'a file Drive has not synced yet is noticed (wrong fingerprint)');
st = takeoverStatus(b, { now });
ok(st.ready, 'once the files match, PC B can wake up');
const b2 = openMemory({ local: pcB, pc: 'PC-B', now });
ok(b2.mode === 'cloud' && lock(drive).pc === 'PC-B', 'after restarting, PC B is awake with the memory');
ok(JSON.parse(readFileSync(path.join(b2.dir, 'profile.json'), 'utf8')).facts.includes('new fact from A'), 'and has PC A\'s latest memory');

// PC A wakes from sleep later: it must not write over B
let lost = null; const stopA2 = keepAwake(a, { onLost: pc => { lost = pc; }, now, every: 1e9 });
await new Promise(r => setTimeout(r, 2100)); stopA2();
ok(lost === 'PC-B' && lock(drive).pc === 'PC-B', 'a PC that wakes up after the hand-over steps aside instead of overwriting');
release(a, { now });
ok(lock(drive).pc === 'PC-B' && lock(drive).state === 'awake', 'and its quit does not release memory it no longer has');

// a PC that crashed or went offline: its note goes stale, the other can take it after a few minutes
clock += STALE_MS + 1000;
const a2 = openMemory({ local: pcA, pc: 'PC-A', now });
ok(a2.mode === 'cloud', 'a stale note (PC off or asleep) doesn\'t lock her out');

// Drive not running: keep working on this PC's copy
const pcC = tmp(); put(pcC, 'profile.json', { facts: [] }); writePointer(pcC, { dir: path.join(drive, 'nope', 'gone') });
const c = openMemory({ local: pcC, pc: 'PC-C', now });
ok(c.mode === 'local' && c.unreachable, 'Drive folder unreachable: the buddy still works from this PC\'s copy');
ok(openMemory({ local: tmp(), pc: 'X', now }).mode === 'local', 'not set up: memory stays on the PC, exactly as before');

// finding Google Drive for desktop
ok(findGoogleDrive({ platform: 'win32', home: 'C:\\Users\\maria', exists: p => p === 'G:\\My Drive' }) === 'G:\\My Drive', 'finds Google Drive on its drive letter (G:)');
ok(findGoogleDrive({ platform: 'win32', home: '/h', exists: p => p === path.join('/h', 'My Drive') }) === path.join('/h', 'My Drive'), 'or as a folder in her home');
ok(findGoogleDrive({ platform: 'win32', home: '/h', exists: () => false }) === null, 'and says so when it is not installed');

ok(Object.keys(manifest(drive)).includes('costume-lab/x.png'), 'the hand-over list includes her costume drawings');
[drive, pcA, pcB, pcC, driveOnB].forEach(d => rmSync(d, { recursive: true, force: true }));
console.log(bad ? `\n${bad} memory check(s) FAILED` : `\nAll ${n} memory checks passed.`); if (bad) process.exit(1);
