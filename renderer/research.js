(() => {
const R = window.research, $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let st = null, view = { sort: '', dir: 1, tags: [] }, remindFor = null;
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const fmt = (n, c) => n == null ? '' : (Math.round(n * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: n >= 100 ? 0 : 2 }) + (c ? ' ' + c : '');
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : null; };
function viewItems(items){ let out = items.filter(i => view.tags.every(t => i.tags.includes(t)));
  if (view.sort) { const val = i => view.sort === 'price' ? i.price : num(i.fields[view.sort]);
    out = [...out].sort((a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return a.rank - b.rank; if (x == null) return 1; if (y == null) return -1; return (x - y) * view.dir || a.rank - b.rank; }); }
  return out; }
const HIDE = /^(duration_min|depart_hour|stops|rating_num|score)$/;   // numbers kept for sorting, not shown twice
function render(){
  const b = $('body'), r = st?.result;
  $('title').textContent = r?.title || (st?.query ? st.query : 'Research');
  const pg = st?.page; $('pin').textContent = pg ? '📌 Saved' : '📌 Save page'; $('pin').classList.toggle('on', !!pg); $('pin').title = pg ? 'Saved in the menu under Research. Click to delete this page.' : 'Keep this page in the menu';
  $('pin').disabled = !r || !!st?.busy; $('refresh').disabled = !(st?.full || st?.query) || !!st?.busy;
  $('upd').textContent = pg?.updatedAt ? 'Updated ' + ago(pg.updatedAt) : r?.checked_at ? 'Checked ' + r.checked_at : '';
  if (st?.busy) { b.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0';
    b.innerHTML = `<div id="load"><div><div class="radar"></div><p style="font-weight:700;margin:16px 0 4px">Scouting the web for you…</p><p class="muted">${esc(st.busy)}</p><p class="muted" style="font-size:11.5px">This can take a minute or two. You can keep working.</p></div></div>`; return; }
  if (!r) { b.innerHTML = `<div id="load"><div><p style="font-weight:700">${st?.error ? 'That didn\'t work' : 'Nothing here yet'}</p><p class="muted">${esc(st?.error || 'Ask me to look something up, like flights or hotels.')}</p>
    ${st?.query ? '<button class="ab go" data-a="retry">Try again</button>' : ''}</div></div>`; return; }
  const items = viewItems(r.items), saved = new Set(st.saved || []);
  b.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0';
  b.innerHTML = `<div id="q">${Object.entries(r.query).map(([k, v]) => `<span class="chip">${esc(k)}: <b>${esc(v)}</b></span>`).join('')}</div>
    ${r.summary ? `<div id="sum">${esc(r.summary)}</div>` : ''}
    <div id="bar">${r.sorts.map(s => `<button class="tg ${view.sort === s.key ? 'on' : ''}" data-sort="${esc(s.key)}">${esc(s.label)}${view.sort === s.key ? (view.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`).join('')}
      ${r.filters.map(f => `<button class="tg ${view.tags.includes(f.tag) ? 'on' : ''}" data-tag="${esc(f.tag)}">${esc(f.label)}</button>`).join('')}
      ${view.sort || view.tags.length ? '<button class="tg" data-a="reset">Reset</button>' : ''}</div>
    <div id="list">${items.length ? items.map((i, n) => `<div class="card" style="animation-delay:${n * 45}ms">
      <div class="t">${esc(i.title)}</div><div class="pr">${i.price != null ? `<b>${esc(fmt(i.price, r.currency))}</b>` : ''}${i.was != null ? `<span class="was ${i.price < i.was ? 'dn' : 'up'}">${i.price < i.was ? '↓' : '↑'} was ${esc(fmt(i.was, r.currency))}</span>` : ''}<span>${esc(i.price_note)}</span></div>
      <div class="s">${esc(i.subtitle)}</div>
      ${Object.keys(i.fields).length ? `<div class="f">${Object.entries(i.fields).filter(([k]) => !HIDE.test(k)).map(([k, v]) => `<span><i>${esc(k.replace(/_/g, ' '))}</i> ${esc(v)}</span>`).join('')}</div>` : ''}
      ${i.tags.length ? `<div class="tags">${i.tags.map(t => `<span class="${/over|sold|full|no /i.test(t) ? 'bad' : ''}">${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="act">${i.link ? `<button class="ab go" data-open="${esc(i.link)}">Open ${esc(i.source || 'site')} ↗</button>` : ''}
        <button class="ab ${saved.has(i.id) ? 'on' : ''}" data-save="${esc(i.id)}">${saved.has(i.id) ? '★ Saved' : '☆ Save'}</button>
        <button class="ab" data-remind="${esc(i.id)}">⏰ Remind me</button>
        <button class="ab" data-more="${esc(i.id)}">More like this</button>
        ${i.source ? `<span class="src">via ${esc(i.source)}</span>` : ''}</div></div>`).join('') : '<p class="muted" style="text-align:center;padding:20px">Nothing matches these filters. <button class="ab" data-a="reset">Reset</button></p>'}</div>
    <div id="ft">${r.followups.length ? `<div id="fu">${r.followups.map(f => `<button class="tg" data-fu="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}
      <div id="ask"><input id="in" placeholder="Ask a follow-up, e.g. only morning flights" maxlength="300"><button class="ab go" data-a="ask">Ask</button></div>
      <div id="note">${esc([r.notes, r.checked_at ? 'Checked ' + r.checked_at : '', 'Prices change: confirm on the site before booking.'].filter(Boolean).join(' · '))}</div></div>
    ${remindFor ? `<div class="remind"><b style="font-size:12px;padding:2px 6px">Remind me about it…</b>${[['in 1 hour', 60], ['in 3 hours', 180], ['tomorrow 9:00', 'tomorrow'], ['in 3 days', 4320]].map(([l, v]) => `<button class="ab" data-when="${v}">${l}</button>`).join('')}<button class="ab" data-a="nore">Cancel</button></div>` : ''}`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return; const d = t.dataset;
  if (t.id === 'close') return R.op('close');
  if (t.id === 'min') return R.op('minimize');
  if (t.id === 'pin') { if (st?.page && !confirmDel()) return; return R.op('pin'); }
  if (t.id === 'refresh') return R.op('refresh');
  if (d.sort) { view.dir = view.sort === d.sort ? -view.dir : 1; view.sort = d.sort; return render(); }
  if (d.tag) { view.tags = view.tags.includes(d.tag) ? view.tags.filter(x => x !== d.tag) : [...view.tags, d.tag]; return render(); }
  if (d.a === 'reset') { view = { sort: '', dir: 1, tags: [] }; return render(); }
  if (d.open) return R.op('open', { url: d.open });
  if (d.save) return R.op('save', { id: d.save });
  if (d.remind) { remindFor = d.remind; return render(); }
  if (d.when) { R.op('remind', { id: remindFor, when: d.when }); remindFor = null; return render(); }
  if (d.a === 'nore') { remindFor = null; return render(); }
  if (d.more) { const i = st.result.items.find(x => x.id === d.more); return R.op('followup', { text: `More options like "${i?.title}" (${i?.subtitle || ''})` }); }
  if (d.fu) return R.op('followup', { text: d.fu });
  if (d.a === 'ask') { const v = $('in')?.value.trim(); if (v) R.op('followup', { text: v }); return; }
  if (d.a === 'retry') return R.op('retry');
});
function confirmDel(){ const b = $('pin'); if (b.dataset.sure) { delete b.dataset.sure; return true; } b.dataset.sure = '1'; b.textContent = '🗑️ Delete page?'; setTimeout(() => { delete b.dataset.sure; render(); }, 3000); return false; }
// resize from the corner grip (a see-through window has no edges to grab)
{ const g = $('grip'); let s0 = null;
  g.addEventListener('pointerdown', e => { s0 = { x: e.screenX, y: e.screenY, w: innerWidth, h: innerHeight }; g.setPointerCapture(e.pointerId); e.preventDefault(); });
  g.addEventListener('pointermove', e => { if (!s0) return; R.op('resize', { w: s0.w + e.screenX - s0.x, h: s0.h + e.screenY - s0.y }); });
  g.addEventListener('pointerup', () => { s0 = null; }); }
setInterval(() => { if (st?.page && !st.busy && !$('pin').dataset.sure) $('upd').textContent = 'Updated ' + ago(st.page.updatedAt); }, 30000);
addEventListener('keydown', e => { if (e.key === 'Escape') R.op('close'); if (e.key === 'Enter' && e.target.id === 'in') document.querySelector('[data-a="ask"]')?.click(); });
R.on(s => { const fresh = s?.result && s.result !== st?.result && s.result.title !== st?.result?.title; st = s; if (fresh) view = { sort: '', dir: 1, tags: [] }; render(); });
R.state().then(s => { st = s; render(); });
})();
