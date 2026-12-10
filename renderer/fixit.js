// ✏️ FIX IT: her own editor for a wardrobe picture. The drawing stays as painter.buddy made it ("as drawn"); her changes are a recipe on top:
//   keep  (0-255 per pixel): how much of the automatic cut stays   (Erase lowers it, Cut away / Keep only set it to 0)
//   rest  (0-255 per pixel): how much of painter.buddy's own picture comes back where the cut removed it (Restore)
//   dx, dy, k, rot: move, size and tilt of the whole item; top: in front of or behind the headset
// Everything can be undone, and "Back to as drawn" clears the recipe. Same tools for every item: hats, halos, neck items, hoodies.
(() => {
'use strict';
const F = window.fixit || { load: async () => null, save: async () => ({ ok: true }), redraw: async () => ({ ok: true }), close: () => {} };
const $ = id => document.getElementById(id), N = 896;
const load = src => new Promise((ok, bad) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('picture would not load')); i.src = src; });
const cv = (w = N, h = N) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pixelsOf = im => { const c = cv(), g = c.getContext('2d', { willReadFrequently: true }); if (im) g.drawImage(im, 0, 0, N, N); return g.getImageData(0, 0, N, N); };

let D = null, ORIG = null, SRC = null, BODY = {}, PIV = [N / 2, N / 2];
const S = { keep: new Uint8Array(N * N).fill(255), rest: new Uint8Array(N * N), dx: 0, dy: 0, k: 1, rot: 0, top: false };
const item = cv(), itemG = item.getContext('2d', { willReadFrequently: true }), itemData = itemG.createImageData(N, N);
let tool = 'move', bg = 'dark', showBefore = false, dirty = false, counts = { erase: 0, restore: 0, cut: 0, keep: 0 };
const undo = [], redo = [];

// ---- the item: cut × keep, with painter.buddy's own pixels where she restored
function compose(x0 = 0, y0 = 0, x1 = N, y1 = N){
  const o = ORIG.data, s = SRC.data, d = itemData.data;
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(N, Math.ceil(x1)); y1 = Math.min(N, Math.ceil(y1));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++){ const i = y * N + x, j = i * 4, a1 = o[j + 3] * S.keep[i] / 255, a2 = s[j + 3] * S.rest[i] / 255;
    if (a2 > a1) { d[j] = s[j]; d[j + 1] = s[j + 1]; d[j + 2] = s[j + 2]; d[j + 3] = a2; } else { d[j] = o[j]; d[j + 1] = o[j + 1]; d[j + 2] = o[j + 2]; d[j + 3] = a1; } }
  itemG.putImageData(itemData, 0, 0, x0, y0, x1 - x0, y1 - y0);
}
const layerMode = () => D.mode === 'layer';
function placed(src = item, st = S){                                 // the item moved, sized and tilted, as it will be saved
  const c = cv(), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (layerMode()) { g.translate(PIV[0] + st.dx, PIV[1] + st.dy); g.rotate(st.rot * Math.PI / 180); g.scale(st.k, st.k); g.translate(-PIV[0], -PIV[1]); }
  g.drawImage(src, 0, 0); return c; }
// ---- on the buddy, the way she will see it (same order as the studio preview and the desktop buddy)
function scene(layer, top, bgOn = true){
  const c = cv(), g = c.getContext('2d');
  if (bgOn) { if (bg === 'dark') { g.fillStyle = '#2a2350'; g.fillRect(0, 0, N, N); } else if (bg === 'light') { g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); }
    else { for (let y = 0; y < N; y += 28) for (let x = 0; x < N; x += 28) { g.fillStyle = ((x + y) / 28) % 2 ? '#8d8da8' : '#c9c9dc'; g.fillRect(x, y, 28, 28); } } }
  const part = m => { const k = cv(), q = k.getContext('2d'); q.drawImage(BODY.base, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(m, 0, 0, N, N); return k; };
  const face = () => { const Fc = D.body.face, P = v => v / 1.5625 + 192; if (!Fc?.L || !Fc?.R) return;
    for (const e of [Fc.L, Fc.R]) { const x = P(e.c[0]), y = P(e.c[1]), rx = e.rx / 1.5625, ry = e.ry / 1.5625;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.fillStyle = '#101018'; g.beginPath(); g.ellipse(x + rx * .1, y + ry * .05, rx * .55, ry * .55, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + rx * .3, y - ry * .2, rx * .16, 0, 7); g.fill(); }
    if (Fc.mouth) { g.fillStyle = '#0a0612'; g.beginPath(); g.ellipse(P(Fc.mouth[0]), P(Fc.mouth[1]), 15, 18, 0, 0, 7); g.fill(); } };
  if (!layerMode()) { g.drawImage(layer, 0, 0, N, N); face(); return c; }
  const hat = D.slot === 'head' || D.slot === 'halo';
  g.drawImage(BODY.base, 0, 0, N, N); face();
  if (top) g.drawImage(layer, 0, 0);
  else { if (!hat) g.drawImage(layer, 0, 0); if (BODY.front) g.drawImage(part(BODY.front), 0, 0); if (hat) { g.drawImage(layer, 0, 0); if (BODY.cups) g.drawImage(part(BODY.cups), 0, 0); } }
  return c; }
const stage = $('stage'), sg = stage.getContext('2d'), over = $('over'), og = over.getContext('2d');
let raf = 0; const draw = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0;
  const pic = showBefore ? scene(origPlain, D.autoTop) : scene(placed(), S.top); sg.clearRect(0, 0, N, N); sg.drawImage(pic, 0, 0); drawOverlay(); tfText(); }); };
let origPlain = null;

// ---- history
const snap = () => ({ keep: S.keep.slice(), rest: S.rest.slice(), dx: S.dx, dy: S.dy, k: S.k, rot: S.rot, top: S.top, counts: { ...counts } });
let lastPush = { t: 0, kind: '' };
function push(kind){ const t = Date.now(); if (kind && kind === lastPush.kind && t - lastPush.t < 700 && !/brush|cut|keep/.test(kind)) { lastPush.t = t; return; }
  undo.push(snap()); if (undo.length > 40) undo.shift(); redo.length = 0; lastPush = { t, kind }; dirty = true; buttons(); }
function restoreSnap(st){ S.keep.set(st.keep); S.rest.set(st.rest); Object.assign(S, { dx: st.dx, dy: st.dy, k: st.k, rot: st.rot, top: st.top }); counts = { ...st.counts }; compose(); draw(); buttons(); checkSoon(); }
function doUndo(){ if (!undo.length) return; redo.push(snap()); restoreSnap(undo.pop()); dirty = true; lastPush = { t: 0, kind: '' }; }
function doRedo(){ if (!redo.length) return; undo.push(snap()); restoreSnap(redo.pop()); dirty = true; lastPush = { t: 0, kind: '' }; }

// ---- pointer: screen → picture (896) → the item's own pixels (before move/size/tilt)
const toPic = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) * N / r.width, (e.clientY - r.top) * N / r.height]; };
const toItem = ([x, y]) => { if (!layerMode()) return [x, y]; const a = -S.rot * Math.PI / 180; let u = x - PIV[0] - S.dx, v = y - PIV[1] - S.dy;
  const ru = u * Math.cos(a) - v * Math.sin(a), rv = u * Math.sin(a) + v * Math.cos(a); return [ru / S.k + PIV[0], rv / S.k + PIV[1]]; };
let drag = null, hover = null, lasso = null;
function dab([x, y], mode){ const r = Number($('bsize').value) / (layerMode() ? S.k : 1), r2 = r * r, x0 = Math.floor(x - r), x1 = Math.ceil(x + r), y0 = Math.floor(y - r), y1 = Math.ceil(y + r);
  for (let yy = Math.max(0, y0); yy < Math.min(N, y1 + 1); yy++) for (let xx = Math.max(0, x0); xx < Math.min(N, x1 + 1); xx++){ const d2 = (xx - x) ** 2 + (yy - y) ** 2; if (d2 > r2) continue;
    const f = Math.min(1, (1 - Math.sqrt(d2) / r) * 2.2), i = yy * N + xx;                 // soft edge, solid middle
    if (mode === 'erase') { S.keep[i] = Math.round(S.keep[i] * (1 - f)); S.rest[i] = Math.round(S.rest[i] * (1 - f)); }
    else { S.keep[i] = Math.max(S.keep[i], Math.round(255 * f)); S.rest[i] = Math.max(S.rest[i], Math.round(255 * f)); } }
  compose(x0 - 1, y0 - 1, x1 + 2, y1 + 2); }
function stroke(a, b, mode){ const st = Math.max(1, Number($('bsize').value) / (layerMode() ? S.k : 1) / 3), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / st);
  for (let k = 1; k <= n; k++) dab([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], mode); }
stage.addEventListener('pointerdown', e => { if (!D) return; stage.setPointerCapture(e.pointerId); const p = toPic(e);
  if (tool === 'move') { if (!layerMode()) return; push('move-drag'); drag = { p, dx: S.dx, dy: S.dy }; return; }
  if (tool === 'erase' || tool === 'restore') { push('brush'); counts[tool]++; const q = toItem(p); dab(q, tool); drag = { last: q }; draw(); return; }
  lasso = [p]; });
stage.addEventListener('pointermove', e => { if (!D) return; const p = toPic(e); hover = p;
  if (drag && tool === 'move' && drag.p) { S.dx = Math.round(drag.dx + p[0] - drag.p[0]); S.dy = Math.round(drag.dy + p[1] - drag.p[1]); draw(); return; }
  if (drag && drag.last) { const q = toItem(p); stroke(drag.last, q, tool); drag.last = q; draw(); return; }
  if (lasso) { const l = lasso[lasso.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 3) lasso.push(p); }
  drawOverlay(); });
stage.addEventListener('pointerleave', () => { hover = null; drawOverlay(); });
const endPointer = () => { if (drag) { drag = null; checkSoon(); } if (lasso) { const pts = lasso; lasso = null; if (pts.length > 4) cutLasso(pts, tool); drawOverlay(); } };
stage.addEventListener('pointerup', endPointer); stage.addEventListener('pointercancel', endPointer);
function cutLasso(pts, mode){                                         // inside the line: cut away; or keep only what is inside
  push(mode); counts[mode]++; const c = cv(), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.beginPath();
  pts.map(toItem).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill();
  const m = g.getImageData(0, 0, N, N).data;
  for (let i = 0; i < N * N; i++){ const inside = m[i * 4 + 3] / 255, f = mode === 'cut' ? inside : 1 - inside; if (f > 0) { S.keep[i] = Math.round(S.keep[i] * (1 - f)); S.rest[i] = Math.round(S.rest[i] * (1 - f)); } }
  compose(); draw(); checkSoon(); }
function drawOverlay(){ og.clearRect(0, 0, N, N); const sc = N / stage.getBoundingClientRect().width || 1;
  if (lasso?.length > 1) { og.lineWidth = 2 * sc; og.setLineDash([8 * sc, 6 * sc]); og.strokeStyle = tool === 'cut' ? '#ff5d8f' : '#36d399'; og.fillStyle = tool === 'cut' ? '#ff5d8f22' : '#36d39922';
    og.beginPath(); lasso.forEach(([x, y], i) => i ? og.lineTo(x, y) : og.moveTo(x, y)); og.closePath(); og.fill(); og.stroke(); og.setLineDash([]); }
  if (hover && (tool === 'erase' || tool === 'restore')) { og.lineWidth = 1.5 * sc; og.strokeStyle = tool === 'erase' ? '#fff' : '#ffd36b'; og.beginPath(); og.arc(hover[0], hover[1], Number($('bsize').value), 0, 7); og.stroke();
    og.strokeStyle = '#0008'; og.beginPath(); og.arc(hover[0], hover[1], Number($('bsize').value) + 1.5 * sc, 0, 7); og.stroke(); }
  if (hover && (tool === 'cut' || tool === 'keep') && !lasso) { og.fillStyle = tool === 'cut' ? '#ff5d8f' : '#36d399'; og.beginPath(); og.arc(hover[0], hover[1], 4 * sc, 0, 7); og.fill(); } }

// ---- buttons
const setTool = t => { tool = t; document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t)); $('stageIn').className = t === 'move' ? 'move' : t === 'cut' || t === 'keep' ? 'lasso' : 'brush'; drawOverlay(); };
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
const nudge = (x, y, big) => { push('nudge'); S.dx += x * (big ? 10 : 2); S.dy += y * (big ? 10 : 2); draw(); checkSoon(); };
document.querySelectorAll('[data-nudge]').forEach(b => b.onclick = e => { const [x, y] = b.dataset.nudge.split(',').map(Number); nudge(x, y, e.shiftKey); });
const size = d => { push('size'); S.k = Math.max(.5, Math.min(1.6, Math.round((S.k + d * .02) * 100) / 100)); draw(); checkSoon(); };
const tilt = d => { push('tilt'); S.rot = Math.max(-30, Math.min(30, S.rot + d)); draw(); checkSoon(); };
document.querySelectorAll('[data-size]').forEach(b => b.onclick = () => size(Number(b.dataset.size)));
document.querySelectorAll('[data-tilt]').forEach(b => b.onclick = () => tilt(Number(b.dataset.tilt)));
$('center').onclick = () => { push('center'); S.dx = 0; S.dy = 0; S.k = 1; S.rot = 0; draw(); checkSoon(); };
document.querySelectorAll('[data-top]').forEach(b => b.onclick = () => { const t = b.dataset.top === '1'; if (t === S.top) return; push('top'); S.top = t; buttons(); draw(); });
document.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => { bg = b.dataset.bg; document.querySelectorAll('[data-bg]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
$('undo').onclick = doUndo; $('redo').onclick = doRedo;
$('reset').onclick = () => { push('reset'); S.keep.fill(255); S.rest.fill(0); Object.assign(S, { dx: 0, dy: 0, k: 1, rot: 0, top: !!D.autoTop }); counts = { erase: 0, restore: 0, cut: 0, keep: 0 }; compose(); draw(); buttons(); checkSoon(); };
const hold = on => { showBefore = on; $('before').classList.toggle('on', on); draw(); };
$('before').addEventListener('pointerdown', () => hold(true)); ['pointerup', 'pointerleave'].forEach(ev => $('before').addEventListener(ev, () => showBefore && hold(false)));
$('bsize').oninput = () => { $('bsizeV').textContent = $('bsize').value; drawOverlay(); };
const fitStage = () => { const box = $('stageBox'), z = Number($('zoom').value), cx = (box.scrollLeft + box.clientWidth / 2) / Math.max(1, box.scrollWidth), cy = (box.scrollTop + box.clientHeight / 2) / Math.max(1, box.scrollHeight);
  const s = Math.floor(Math.min(box.clientWidth, box.clientHeight) - 4) * z; $('stageIn').style.width = $('stageIn').style.height = s + 'px'; $('zoomV').textContent = z + '×';
  box.scrollLeft = cx * box.scrollWidth - box.clientWidth / 2; box.scrollTop = cy * box.scrollHeight - box.clientHeight / 2; drawOverlay(); };   // zoom keeps the middle in view
$('zoom').oninput = fitStage; addEventListener('resize', fitStage);
function buttons(){ $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  document.querySelectorAll('[data-top]').forEach(b => b.classList.toggle('on', (b.dataset.top === '1') === S.top)); }
function tfText(){ if (!D || !layerMode()) return; const bits = [];
  if (S.dx || S.dy) bits.push(`moved ${S.dx ? Math.abs(S.dx) + ' px ' + (S.dx > 0 ? 'right' : 'left') : ''}${S.dx && S.dy ? ', ' : ''}${S.dy ? Math.abs(S.dy) + ' px ' + (S.dy > 0 ? 'down' : 'up') : ''}`);
  if (S.k !== 1) bits.push(`${Math.round(Math.abs(S.k - 1) * 100)}% ${S.k > 1 ? 'bigger' : 'smaller'}`); if (S.rot) bits.push(`tilted ${Math.abs(S.rot)}° ${S.rot > 0 ? 'right' : 'left'}`);
  $('tf').textContent = bits.join(' · ') || 'as drawn'; }
function summary(){ const b = [];
  if (counts.erase) b.push(`erased ${counts.erase}×`); if (counts.restore) b.push(`restored ${counts.restore}×`); if (counts.cut) b.push(`cut away ${counts.cut}×`); if (counts.keep) b.push('kept only the item');
  if (layerMode()) { if (S.dx || S.dy) b.push(`moved ${S.dx},${S.dy} px`); if (S.k !== 1) b.push(`size ${Math.round(S.k * 100)}%`); if (S.rot) b.push(`tilt ${S.rot}°`); if (S.top !== !!D.autoTop) b.push(S.top ? 'in front of the headset' : 'behind the headset'); }
  return b.join(', ') || 'small touch-ups'; }
const untouched = () => S.dx === 0 && S.dy === 0 && S.k === 1 && S.rot === 0 && S.top === !!D.autoTop && S.keep.every(v => v === 255) && S.rest.every(v => v === 0);

// ---- live check: the same look check as the quality gate, on what she sees now
let ct = 0; function checkSoon(){ clearTimeout(ct); ct = setTimeout(runCheck, 500); }
async function runCheck(){ if (!window.lookCheck || !D) return; try {
  const pic = placed(); const q = layerMode() ? await window.lookCheck({ layer: pic.toDataURL('image/png') }, D.body.base) : await window.lookCheck({ sprite: pic.toDataURL('image/png') }, D.body.base);
  const ok = (b, good, bad) => `${b ? '✅' : '⚠️'} ${b ? good : bad}`;
  $('check').innerHTML = [ok(q.clipped === 0, 'nothing cut off by the edge', `cut off by the picture edge (${q.clipped} px)`), ok(q.cracks <= 60, 'no white gaps against the head', `white gaps against the head (${q.cracks} px)`), ok(q.pinkRim <= .05, 'no pink edge', `pink edge on ${Math.round(q.pinkRim * 100)}% of the outline`)].join('<br>');
} catch (e) { $('check').textContent = ''; } }

// ---- save, redraw, close
const toast = (t, bad) => { const el = $('toast'); el.textContent = t; el.className = bad ? 'bad' : ''; el.style.display = 'block'; clearTimeout(el._t); el._t = setTimeout(() => { el.style.display = 'none'; }, 2600); };
function maskUrl(){ const c = cv(), g = c.getContext('2d'), im = g.createImageData(N, N); for (let i = 0; i < N * N; i++){ im.data[i * 4] = S.keep[i]; im.data[i * 4 + 1] = S.rest[i]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); return c.toDataURL('image/png'); }
$('save').onclick = async () => { if (!D) return; $('save').disabled = true;
  try { const reset = untouched(), pic = reset ? origPlain : placed(), d = { picture: pic.toDataURL('image/png'), top: S.top, reset, summary: summary() };
    if (layerMode()) { const sp = cv(), q = sp.getContext('2d'); q.drawImage(BODY.base, 0, 0, N, N); q.drawImage(pic, 0, 0); d.sprite = sp.toDataURL('image/png'); }
    if (!reset) d.recipe = { v: 1, dx: S.dx, dy: S.dy, k: S.k, rot: S.rot, top: S.top, autoTop: !!D.autoTop, counts, mask: S.keep.every(v => v === 255) && S.rest.every(v => v === 0) ? null : maskUrl() };
    const r = await F.save(d); if (r?.ok) { dirty = false; toast(D.pending ? 'Saved. The card in the studio shows it now ✨' : 'Saved. Your buddy is wearing the fixed one ✨'); } else toast('Could not save: ' + (r?.error || 'unknown'), true);
  } catch (e) { toast('Could not save: ' + e.message, true); } finally { $('save').disabled = false; } };
$('close').onclick = () => { if (dirty && !confirm('Close without saving your changes?')) return; F.close(); };
document.querySelectorAll('#reasons [data-r]').forEach(b => b.onclick = () => b.classList.toggle('on'));
$('redraw').onclick = async () => { const reasons = [...document.querySelectorAll('#reasons .on')].map(b => b.dataset.r), note = $('rnote').value.trim();
  if (!reasons.length && !note) { toast('Tap what was wrong first', true); return; }
  $('redraw').disabled = true; const r = await F.redraw({ reasons, note }); if (!r?.ok) { toast(r?.error || 'Could not start the redraw', true); $('redraw').disabled = false; } };
addEventListener('keydown', e => { if (e.target.tagName === 'TEXTAREA') return; const k = e.key;
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); return; }
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'y') { e.preventDefault(); doRedo(); return; }
  if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 's') { e.preventDefault(); $('save').click(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const map = { m: 'move', e: 'erase', r: 'restore', c: 'cut', k: 'keep' }; if (map[k.toLowerCase()]) { setTool(map[k.toLowerCase()]); return; }
  if (!layerMode()) return;
  const ar = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]; if (ar) { e.preventDefault(); nudge(ar[0], ar[1], e.shiftKey); return; }
  if (k === '+' || k === '=') size(1); if (k === '-') size(-1); if (k === '[') tilt(-1); if (k === ']') tilt(1); });
addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

// ---- start
(async () => {
  D = await F.load(); if (!D) { document.body.innerHTML = '<div class="note" style="margin:24px">Nothing to fix right now: the card may have been approved or skipped.</div>'; return; }
  $('title').textContent = '✏️ Fix it: ' + D.name; document.title = '✏️ Fix it: ' + D.name;
  const [o, s, b, fr, cu] = await Promise.all([load(D.orig), load(D.src), load(D.body.base), load(D.body.front), load(D.body.cups)]);
  BODY = { base: b, front: fr, cups: cu }; ORIG = pixelsOf(o); SRC = s ? pixelsOf(s) : ORIG; origPlain = cv(); origPlain.getContext('2d').drawImage(o, 0, 0, N, N);
  { let x0 = N, y0 = N, x1 = 0, y1 = 0; const a = ORIG.data; for (let i = 0; i < N * N; i++) if (a[i * 4 + 3] > 60) { const x = i % N, y = (i / N) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 > x0) PIV = [(x0 + x1) / 2, (y0 + y1) / 2]; }
  S.top = !!D.top;
  const R = D.recipe; if (R?.v === 1) { Object.assign(S, { dx: R.dx || 0, dy: R.dy || 0, k: R.k || 1, rot: R.rot || 0, top: !!R.top }); if (R.counts) counts = { ...counts, ...R.counts };
    if (R.mask) { const m = pixelsOf(await load(R.mask)).data; for (let i = 0; i < N * N; i++){ S.keep[i] = m[i * 4]; S.rest[i] = m[i * 4 + 1]; } } }
  if (!layerMode()) { $('gPlace').style.display = 'none'; $('gLayer').style.display = 'none'; }
  if (D.issues?.length) { $('issues').style.display = 'block'; $('issues').innerHTML = `<div class="note">⚠️ The automatic checks found: ${D.issues.map(x => String(x).replace(/\d+ px of white cracks/, 'white gaps where it meets the head').replace(/pink rim on \d+% of the outline/, 'a pink edge around it').replace(/cut off by the picture edge.*/, 'part of it is cut off').replace(/</g, '&lt;')).join(', ')}. Touch it up here, or redraw it with a reason.</div>`; }
  if (!D.canRedraw) { $('redraw').disabled = true; $('redrawNote').textContent = D.redrawWhy || (D.pending ? 'No redraws left for this one: fix it by hand, or skip it in the studio.' : ''); }
  else $('redrawNote').textContent = D.pending ? `${D.redrawsLeft} redraw${D.redrawsLeft === 1 ? '' : 's'} with a reason left. The new drawing goes through the same checks and waits in the studio.` : 'A new drawing goes through the same checks and waits in the studio. Your current one stays until you approve the new one.';
  compose(); buttons(); $('zoom').value = layerMode() ? 1.5 : 1.25; fitStage(); { const box = $('stageBox'); box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; box.scrollTop = (box.scrollHeight - box.clientHeight) * .4; } draw(); runCheck();
})();
window.__fix = { S, setTool, get D(){ return D; } };          // for the tests
})();
