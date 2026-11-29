// Your Mind as the buddy's brain. Same official library and approach as Puppy v2 / trio-chat:
// send, then race the library's waitForReply event against a history poll.
const E = process.env;
export const provider = () => (E.PROVIDER || (E.MINDS_BUILDER_API_KEY ? 'minds' : 'mock')).toLowerCase();
const MIND_REF = () => (E.MIND_ID || '').trim();
const TIMEOUT = () => Number(E.MINDS_TIMEOUT_MS || 150000);   // look-ups (weather, web) can take a while
let lateHandler = null;
export function onLateReply(fn){ lateHandler = fn; }   // answers that arrive after the time limit are still delivered

let clientPromise = null, mindsCache = null, resolvedMind = null;
let factory = async (key) => (await import('@animocabrands/minds-client-lib')).createMindsClient({ builderApiKey: key });
export function _setClientFactory(fn){ factory = fn; clientPromise = null; mindsCache = null; resolvedMind = null; ready.clear(); } // tests

function client(){
  if (!E.MINDS_BUILDER_API_KEY) throw new Error('MINDS_BUILDER_API_KEY is not set in .env');
  return (clientPromise ||= factory(E.MINDS_BUILDER_API_KEY));
}
export async function resolveMind(){
  if (resolvedMind) return resolvedMind;
  const ref = MIND_REF(), c = await client();
  const all = mindsCache ||= await c.listMinds();
  const m = /^[0-9a-f-]{36}$/i.test(ref) ? (all.find(x => x.mindId === ref) || { mindId: ref, name: null })
    : ref ? all.find(x => (x.name || '').toLowerCase() === ref.toLowerCase()) : all[0];
  if (!m) throw new Error(ref ? `No Mind named "${ref}" on this account` : 'No Minds on this account');
  return (resolvedMind = { mindId: m.mindId, name: m.name || null });
}

const sleep = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(new Error('aborted')); }, { once: true }); });
const keyOf = r => String(r?.fingerprint || r?.messageId || r?.id || '');
const isMindRow = r => r?.senderType === 0 || r?.senderType === 2 || !!r?.mindId;
function newestMindReply(rows, beforeKeys, sent){
  return rows.filter(r => { const t = String(r?.messageText || '').trim(), k = keyOf(r); return t && t !== sent && isMindRow(r) && (!k || !beforeKeys.has(k)); })
    .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0))[0];
}
const META = /moods? allowed|allowed moods|app note|buddy (app )?instructions|tag rules|start every reply|my wires crossed|ignore that (first )?line|format rules/i;
const isMeta = t => { const x = String(t || '').replace(/\[[^\]]*\]/g, ' ').trim(); return META.test(String(t || '').slice(0, 200)) && x.length < 260; };
const ready = new Set();
const queue = new Map();   // one request at a time per conversation
export function askMind(alias, text){
  const prev = queue.get(alias) || Promise.resolve();
  const p = prev.catch(() => {}).then(() => askNow(alias, text));
  queue.set(alias, p); return p;
}
async function askNow(alias, messageText){
  const c = await client(), mind = await resolveMind();
  if (!ready.has(alias)){ await c.ensureConversation(alias, mind.mindId); ready.add(alias); }
  const before = await c.getHistory(alias, { limit: 40 });
  const beforeKeys = new Set(before.map(keyOf).filter(Boolean));
  const afterFingerprint = before.map(keyOf).filter(Boolean).sort().at(-1);
  await c.sendMessage({ alias, messageText });
  const stop = new AbortController(), never = () => new Promise(() => {});
  const byEvent = c.waitForReply({ alias, timeoutMs: TIMEOUT(), afterFingerprint, sentMessageText: messageText, signal: stop.signal })
    .then(o => (!o.timedOut && o.reply?.messageText) ? o.reply : never()).catch(() => never());
  const byHistory = (async () => {
    await sleep(1000, stop.signal);
    while (!stop.signal.aborted){
      try { const r = newestMindReply(await c.getHistory(alias, { limit: 40, signal: stop.signal }), beforeKeys, messageText); if (r) return r; } catch (_) {}
      await sleep(1600, stop.signal);
    }
    return never();
  })().catch(() => never());
  const timeout = sleep(TIMEOUT(), stop.signal).then(() => null, () => null);
  try {
    const r = await Promise.race([byEvent, byHistory, timeout]);
    if (r && isMeta(r.messageText)) {                       // a "thinking about the rules" message: wait for the real answer
      beforeKeys.add(keyOf(r)); stop.abort();
      const again = await waitMore(c, alias, beforeKeys, messageText, 45_000);
      if (again) return cleanReply(again.messageText);
      if (lateHandler) watchLate(c, alias, beforeKeys, messageText);
      return null;
    }
    if (!r && lateHandler) watchLate(c, alias, beforeKeys, messageText);
    return r ? cleanReply(r.messageText) : null;
  }
  finally { stop.abort(); }
}
async function waitMore(c, alias, beforeKeys, sent, ms){
  const until = Date.now() + ms;
  while (Date.now() < until){ await new Promise(r => setTimeout(r, 1600));
    try { const r = newestMindReply(await c.getHistory(alias, { limit: 40 }), beforeKeys, sent); if (r) { if (isMeta(r.messageText)) { beforeKeys.add(keyOf(r)); continue; } return r; } } catch (_) {} }
  return null;
}
// keep looking for a late answer for up to 5 more minutes
async function watchLate(c, alias, beforeKeys, sent){
  const until = Date.now() + 5 * 60_000;
  while (Date.now() < until){
    await new Promise(r => setTimeout(r, 5000));
    try { const r = newestMindReply(await c.getHistory(alias, { limit: 40 }), beforeKeys, sent); if (r) { if (isMeta(r.messageText)) { beforeKeys.add(keyOf(r)); continue; } lateHandler?.(alias, cleanReply(r.messageText)); return; } } catch (_) {}
  }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export function cleanReply(raw){
  let t = String(raw || '');
  t = t.replace(/<\s*(br|\/p|\/div|\/li|\/h\d)\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ');
  t = t.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : (ENT[e.toLowerCase()] ?? m));
  t = t.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  return t.replace(/^((?:\s*\[[^\]]+\])*)\s*(plain answer|answer|reply|response|in character)\b[^:\n]{0,40}:\s*/i, '$1 ').trim();
}

// ---------- practice brain (PROVIDER=mock) ----------
export async function mockReply(text){
  await new Promise(r => setTimeout(r, 500));
  const l = text.toLowerCase();
  if (l.includes('[fix-typing]')) { const m = text.match(/<<<([\s\S]*)>>>/); return m ? m[1].replace(/\bteh\b/g, 'the').replace(/\bi\b/g, 'I').replace(/\s{2,}/g, ' ') : ''; }
  if (l.includes('[welcome-back]')) return '[mood:happy][action:wave] Welcome back! Your last few windows are in the list. Ready when you are!';
  if (/\b(hi|hello|hey)\b/.test(l)) return '[mood:happy][action:wave] Hey hey! I\'m on my practice brain. Put your Mind\'s key in .env and I get smart!';
  if (/remind/.test(l)) { const t = new Date(Date.now() + 60_000); return `[mood:happy][action:nod][remind:${localIso(t)}|Practice reminder] Okay! I'll remind you in a minute (practice mode).`; }
  if (/meeting|calendar/.test(l)) return '[mood:curious][action:think][calendar:today] Let me peek at your calendar.';
  return '[mood:curious][action:think] Hmm! I\'m on my practice brain, so I can only do tricks. Set PROVIDER=minds in .env.';
}
export function localIso(d){ const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; }

// ---------- a second Mind that only draws (DRAW_MIND_ID in .env: its name or UUID) ----------
// PuppetMind stays the brain; the drawing Mind gets one instruction and answers with a picture.
// Pictures can come back as an attachment, a link in the text, or image data: all three are picked up.
const drawMinds = new Map();
async function resolveNamed(ref){
  const c = await client(); if (drawMinds.has(ref)) return drawMinds.get(ref);
  const all = mindsCache ||= await c.listMinds();
  const m = /^[0-9a-f-]{36}$/i.test(ref) ? (all.find(x => x.mindId === ref) || { mindId: ref, name: null }) : all.find(x => (x.name || '').toLowerCase() === ref.toLowerCase());
  if (!m) throw new Error(`No Mind named "${ref}" on this account`);
  drawMinds.set(ref, m); return m;
}
const API_BASE = 'https://api.build.hellominds.ai/';
export function findImages(rec){
  const out = [], seen = new Set(), add = u => { if (u && !seen.has(u)) { seen.add(u); out.push(u); } };
  const B64 = { 'iVBORw0KGgo': 'png', '/9j/': 'jpeg', 'UklGR': 'webp', 'R0lGOD': 'gif' };
  const walk = (v, depth = 0, key = '') => { if (depth > 5 || v == null) return;
    if (typeof v === 'string') { const t = v.trim();
      if (/^data:image\//.test(t)) add(t); else if (/^https?:\/\//.test(t)) add(t);
      else if (t.length > 2000) { const k = Object.keys(B64).find(p => t.startsWith(p)); if (k) add(`data:image/${B64[k]};base64,${t.replace(/\s+/g, '')}`); }   // raw base64 picture
      else if (/^\/[\w\-./%]+\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(t) || (/^\/[\w\-./%]+$/.test(t) && /url|path|src|file|link|href/i.test(key))) add(new URL(t, API_BASE).href);   // a path on the Minds server
      return; }
    if (Array.isArray(v)) { v.forEach(x => walk(x, depth + 1, key)); return; }
    if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, depth + 1, k)); };
  walk(rec?.attachments);
  // pictures may also sit in other fields of the reply (custom, status, files…): take links under picture-like keys
  const IMGKEY = /image|img|url|src|file|media|attach|photo|picture|asset|content|output|result/i, IMGEXT = /\.(png|jpe?g|webp|gif)(\?|$)/i;
  const deep = (v, key = '', depth = 0) => { if (depth > 6 || v == null) return;
    if (typeof v === 'string') { if (/^data:image\//.test(v)) add(v); else if (/^https?:\/\//.test(v) && (IMGKEY.test(key) || IMGEXT.test(v))) add(v); return; }
    if (Array.isArray(v)) { v.forEach(x => deep(x, key, depth + 1)); return; }
    if (typeof v === 'object') Object.entries(v).forEach(([k, x]) => deep(x, k, depth + 1)); };
  Object.entries(rec || {}).forEach(([k, v]) => { if (k !== 'messageText' && k !== 'attachments') deep(v, k); });
  const t = String(rec?.messageText || '');
  for (const m of t.matchAll(/<img[^>]+src=["']([^"']+)["']/gi)) if (/^(https?:|data:image\/)/.test(m[1])) add(m[1]);   // HTML replies
  for (const m of t.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)) add(m[1]);                       // markdown images first
  for (const m of t.matchAll(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/g)) add(m[0]);
  for (const m of t.matchAll(/https?:\/\/[^\s)"'<>\]]+/g)) add(m[0].replace(/[.,;!]+$/, ''));
  return out.sort((a, b) => (/\.(png|jpe?g|webp)(\?|$)|^data:image/i.test(b) ? 1 : 0) - (/\.(png|jpe?g|webp)(\?|$)|^data:image/i.test(a) ? 1 : 0));
}
// a short copy of what the drawing Mind sent (long strings cut), for the log: shows where its pictures live
export const rawOf = rows => { try { return JSON.stringify(rows.slice(0, 3), (k, v) => typeof v === 'string' && v.length > 300 ? v.slice(0, 300) + '…(' + v.length + ')' : v).slice(0, 4000); } catch { return ''; } };
export async function askDrawingMind(ref, messageText, { alias = 'buddy-costume-artist', timeoutMs = 900000, attachments = null, onNote = () => {} } = {}){
  const c = await client(), mind = await resolveNamed(ref);
  if (!ready.has(alias)){ await c.ensureConversation(alias, mind.mindId); ready.add(alias); }
  const before = await c.getHistory(alias, { limit: 20 }), beforeKeys = new Set(before.map(keyOf).filter(Boolean));
  // the same job sent before (a retry)? if its picture arrived late, take it instead of asking for a new drawing
  const tms = r => Date.parse(r.createdAt || '') || 0;
  const asked = before.filter(r => !isMindRow(r) && String(r.messageText || '').trim() === messageText.trim()).sort((a, b) => tms(b) - tms(a))[0];
  if (asked) { const late = before.filter(r => isMindRow(r) && tms(r) >= tms(asked)).sort((a, b) => tms(a) - tms(b));
    for (const r of late){ const imgs = findImages(r); if (imgs.length) return { images: imgs, text: r.messageText || '', late: true }; } }
  if (attachments?.length) {                                       // the reference picture; if the server won't take it, send the job without
    try { await c.sendMessage({ alias, messageText, attachments }); onNote('reference picture attached'); }
    catch (e) { onNote('reference picture not accepted (' + String(e.message || e).slice(0, 80) + '), sending the job without it'); await c.sendMessage({ alias, messageText }); }
  } else await c.sendMessage({ alias, messageText });
  const until = Date.now() + timeoutMs; let lastRows = [];
  while (Date.now() < until){                                      // drawing is slow: watch the history until a reply with a picture arrives
    await new Promise(r => setTimeout(r, 4000));
    let rows = []; try { rows = await c.getHistory(alias, { limit: 20 }); } catch (_) { continue; }
    const fresh = rows.filter(r => isMindRow(r) && !beforeKeys.has(keyOf(r))).sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    for (const r of fresh){ const imgs = findImages(r); if (imgs.length) return { images: imgs, text: r.messageText || '' }; }
    const refused = fresh.find(r => /^\s*CANNOT_DRAW\s*:/i.test(r.messageText || '')); if (refused) return { images: [], text: refused.messageText.replace(/^\s*CANNOT_DRAW\s*:\s*/i, 'it could not draw this: ') };
    const plain = r => String(r.messageText || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();          // "<p></p>" = nothing yet
    const textOnly = fresh.find(r => plain(r).length > 0 && !/drawing|generating|working on|one moment|sebentar|creating|painting/i.test(plain(r)));
    if (textOnly && Date.now() > until - timeoutMs + 90000) { lastRows = fresh; return { images: [], text: plain(textOnly), raw: rawOf(fresh) }; }   // it answered in words only
    lastRows = fresh;
  }
  const e = new Error('the drawing Mind did not send a picture in time' + (lastRows.length ? ' (it replied ' + lastRows.length + ' time(s) without one)' : '')); e.raw = rawOf(lastRows); throw e;
}

// a text job for another named Mind (e.g. showoff.mind writes presentation slides), in its own conversation
export async function askNamedMind(ref, messageText, { alias = 'buddy-slides', timeoutMs = 600000 } = {}){
  const c = await client(), mind = await resolveNamed(ref);
  if (!ready.has(alias)){ await c.ensureConversation(alias, mind.mindId); ready.add(alias); }
  const before = await c.getHistory(alias, { limit: 20 }), beforeKeys = new Set(before.map(keyOf).filter(Boolean));
  await c.sendMessage({ alias, messageText });
  const until = Date.now() + timeoutMs, plain = r => String(r.messageText || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').trim();
  while (Date.now() < until){
    await new Promise(r => setTimeout(r, 4000));
    let rows = []; try { rows = await c.getHistory(alias, { limit: 20 }); } catch (_) { continue; }
    const fresh = rows.filter(r => isMindRow(r) && !beforeKeys.has(keyOf(r)) && plain(r).length > 20).sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    if (fresh.length) return plain(fresh[0]).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  }
  throw new Error(`${ref} did not answer in time`);
}
