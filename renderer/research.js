(() => {
const R = window.research, $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let st = null, view = { sort: '', dir: 1, tags: [] }, remindFor = null;
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
const fmt = (n, c) => n == null ? '' : (Math.round(n * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: n >= 100 ? 0 : 2 }) + (c ? ' ' + c : '');
const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : null; };
function viewItems(items){ const hid = new Set(st?.hidden || []); let out = items.filter(i => !hid.has(i.id) && view.tags.every(t => i.tags.includes(t)));
  if (view.sort) { const val = i => view.sort === 'price' ? i.price : num(i.fields[view.sort]);
    out = [...out].sort((a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return a.rank - b.rank; if (x == null) return 1; if (y == null) return -1; return (x - y) * view.dir || a.rank - b.rank; }); }
  return out; }
const HIDE = /^(duration_min|depart_hour|stops|rating_num|score|(out|back|return|total)_duration_min|return_depart_hour|back_depart_hour|change_24h_pct|base|quote)$/;   // numbers kept for sorting, not shown twice

// ---------- one layout per kind of result, picked automatically ----------
const PAIR = /\b([A-Z]{3})\s*(?:to|\/|→|-|in)\s*([A-Z]{3})\b/;
function kindOf(r){ const k = String(r.kind || '').toLowerCase();
  if (/rate|currenc|forex|fx|stock|crypto/.test(k) || r.items.filter(i => PAIR.test(i.title)).length >= Math.max(1, r.items.length * .6)) return 'rates';
  if (/flight/.test(k)) return 'flights'; if (/hotel|stay|place|restaurant|cafe/.test(k)) return 'places'; if (/product/.test(k)) return 'products';
  return k === 'general' ? 'general' : 'cards'; }
const acts = (i, saved, extra = '') => `<div class="act">${i.link ? `<button class="ab go" data-open="${esc(i.link)}">Open ${esc(i.source || 'site')} ↗</button>` : ''}${extra}
  <button class="ab ${saved.has(i.id) ? 'on' : ''}" data-save="${esc(i.id)}">${saved.has(i.id) ? '★' : '☆'}</button><button class="ab" data-remind="${esc(i.id)}">⏰</button>${i.source ? `<span class="src">via ${esc(i.source)}</span>` : ''}</div>`;
const delta = (i, cur) => i.was == null || i.price == null ? '' : `<span class="dl ${i.price < i.was ? 'dn' : 'up'}">${i.price < i.was ? '▼' : '▲'} ${Math.abs((i.price - i.was) / i.was * 100).toFixed(2)}%<em>was ${esc(fmt(i.was, cur))}</em></span>`;
function spark(h){ if (!h || h.length < 2) return ''; const mn = Math.min(...h), mx = Math.max(...h), W = 120, H = 30, d = h.map((v, k) => `${(k / (h.length - 1) * W).toFixed(1)},${(H - (mx === mn ? H / 2 : (v - mn) / (mx - mn) * (H - 4) + 2)).toFixed(1)}`).join(' ');
  const up = h[h.length - 1] >= h[0]; return `<svg class="spark" viewBox="0 0 ${W} ${H}"><polyline points="${d}" fill="none" stroke="${up ? '#7dffb0' : '#ff9fc4'}" stroke-width="2" stroke-linejoin="round"/></svg>`; }
function listHTML(items, r, saved){
  const k = kindOf(r), cur = r.currency;
  if (k === 'rates') return items.map((i, n) => { const m = i.title.match(PAIR) || [], base = i.fields.base || m[1] || '', quote = i.fields.quote || m[2] || '';
    return `<div class="tile" style="animation-delay:${n * 70}ms"><button class="x" data-hide="${esc(i.id)}" title="Remove this pair">✕</button>
      <div class="pair"><b>${esc(base)}</b><span>→</span><b>${esc(quote)}</b></div>
      <div class="big" data-count="${i.price ?? ''}">${i.price != null ? esc(fmt(i.price)) : '—'}</div><div class="unit">${esc(quote)} for 1 ${esc(base)}</div>
      ${delta(i, '')}${spark(i.history)}
      <div class="conv"><input type="number" min="0" value="100" data-rate="${i.price ?? 0}" data-q="${esc(quote)}"><span>${esc(base)} =</span><b class="out">${i.price != null ? esc(fmt(100 * i.price)) : '—'} ${esc(quote)}</b></div>
      ${acts(i, saved)}</div>`; }).join('');
  if (k === 'flights') { const q = r.query || {}, code = v => { v = String(v || ''); return (v.match(/\(([A-Z]{3})\)/) || v.match(/\b([A-Z]{3})\b/) || [])[1] || v.slice(0, 14); }, A = code(q.from || q.origin), B = code(q.to || q.destination);
    const pick = (f, re) => Object.keys(f).find(k => re.test(k)), dur = m => { m = num(m); return m ? `${Math.floor(m / 60)}h ${String(Math.round(m % 60)).padStart(2, '0')}m` : ''; };
    const leg = (lab, s, d, a, b) => { if (!s) return ''; s = String(s); const dt = (s.match(/\(([^)]+)\)/) || [])[1] || '', t = s.replace(/\([^)]*\)/, '').trim().split(/\s*(?:→|->|–|—|-|to)\s*/);
      return `<div class="leg"><em>${esc(lab)}${dt ? ' · ' + esc(dt) : ''}</em><div class="lt"><b>${esc(t[0])}</b>${a ? `<small>${esc(a)}</small>` : ''}</div><i></i><span>✈${d ? ' ' + esc(d) : ''}</span><i></i><div class="lt r"><b>${esc(t[1] || '')}</b>${b ? `<small>${esc(b)}</small>` : ''}</div></div>`; };
    return items.map((i, n) => { const f = i.fields, ko = pick(f, /^(out|outbound|depart|departure|going)(_?time)?s?$/i), kb = pick(f, /^(back|return|inbound|returning)(_?time)?s?$/i);
      const used = new Set([ko, kb].filter(Boolean));
      return `<div class="card fl" style="animation-delay:${n * 60}ms"><div class="t">${esc(i.title)}</div><div class="pr">${i.price != null ? `<b>${esc(fmt(i.price, cur))}</b>` : ''}${delta(i, cur)}<span>${esc(i.price_note)}</span></div>
      <div class="s">${esc(i.subtitle)}</div><div class="legs">${leg('Out', f[ko], dur(f.duration_min ?? f.out_duration_min), A, B)}${leg('Back', f[kb], dur(f.return_duration_min ?? f.back_duration_min), B, A)}</div>
      <div class="f">${Object.entries(f).filter(([k]) => !HIDE.test(k) && !used.has(k)).map(([k, v]) => `<span><i>${esc(k.replace(/_/g, ' '))}</i> ${esc(v)}</span>`).join('')}</div>
      ${i.tags.length ? `<div class="tags">${i.tags.map(t => `<span class="${/over|sold|full|no /i.test(t) ? 'bad' : ''}">${esc(t)}</span>`).join('')}</div>` : ''}${acts(i, saved, `<button class="ab" data-more="${esc(i.id)}">More like this</button>`)}</div>`; }).join(''); }
  if (k === 'places') return items.map((i, n) => { const rt = num(i.fields.rating ?? i.fields.stars), stars = rt != null ? '★'.repeat(Math.round(rt)) + '☆'.repeat(Math.max(0, 5 - Math.round(rt))) : '';
    const maps = 'https://www.google.com/maps/search/' + encodeURIComponent(i.title + ' ' + (i.fields.area || i.fields.location || i.subtitle || ''));
    return `<div class="card pl" style="animation-delay:${n * 60}ms"><div class="t">${esc(i.title)}</div><div class="pr">${i.price != null ? `<b>${esc(fmt(i.price, cur))}</b>` : ''}${delta(i, cur)}<span>${esc(i.price_note)}</span></div>
      <div class="s">${stars ? `<span class="stars">${stars}</span> ${esc(rt)} · ` : ''}${esc(i.subtitle)}</div>
      <div class="f">${Object.entries(i.fields).filter(([k]) => !HIDE.test(k) && !/^(rating|stars)$/.test(k)).map(([k, v]) => `<span><i>${esc(k.replace(/_/g, ' '))}</i> ${esc(v)}</span>`).join('')}</div>
      ${acts(i, saved, `<button class="ab" data-open="${esc(maps)}">📍 Maps</button>`)}</div>`; }).join('');
  if (k === 'products') { const keys = [...new Set(items.flatMap(i => Object.keys(i.fields)))].filter(k => !HIDE.test(k)).slice(0, 6), best = items.filter(i => i.price != null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.price - b.price)[0];
    return `<div class="cmp">${items.map((i, n) => `<div class="col ${i === best ? 'best' : ''}" style="animation-delay:${n * 70}ms">${i === best ? '<div class="crown">Best pick</div>' : ''}<div class="t">${esc(i.title)}</div>
      <div class="big sm">${i.price != null ? esc(fmt(i.price, cur)) : '—'}</div>${delta(i, cur)}${keys.map(k => `<div class="row"><i>${esc(k.replace(/_/g, ' '))}</i><span>${esc(i.fields[k] ?? '—')}</span></div>`).join('')}${acts(i, saved)}</div>`).join('')}</div>`; }
  if (k === 'general') return items.map((i, n) => `<div class="pt" style="animation-delay:${n * 60}ms"><div class="no">${n + 1}</div><div><div class="t">${esc(i.title)}</div><div class="s">${esc(i.subtitle)}</div>
      ${Object.keys(i.fields).length ? `<div class="f">${Object.entries(i.fields).map(([k, v]) => `<span><i>${esc(k.replace(/_/g, ' '))}</i> ${esc(v)}</span>`).join('')}</div>` : ''}${acts(i, saved)}</div></div>`).join('');
  return items.map((i, n) => `<div class="card" style="animation-delay:${n * 45}ms"><div class="t">${esc(i.title)}</div><div class="pr">${i.price != null ? `<b>${esc(fmt(i.price, cur))}</b>` : ''}${delta(i, cur)}<span>${esc(i.price_note)}</span></div>
    <div class="s">${esc(i.subtitle)}</div>${Object.keys(i.fields).length ? `<div class="f">${Object.entries(i.fields).filter(([k]) => !HIDE.test(k)).map(([k, v]) => `<span><i>${esc(k.replace(/_/g, ' '))}</i> ${esc(v)}</span>`).join('')}</div>` : ''}
    ${i.tags.length ? `<div class="tags">${i.tags.map(t => `<span class="${/over|sold|full|no /i.test(t) ? 'bad' : ''}">${esc(t)}</span>`).join('')}</div>` : ''}${acts(i, saved, `<button class="ab" data-more="${esc(i.id)}">More like this</button>`)}</div>`).join('');
}
// numbers count up when they appear, converters work live
function animate(){ document.querySelectorAll('[data-count]').forEach(el => { const v = parseFloat(el.dataset.count); if (!Number.isFinite(v) || el.dataset.done) return; el.dataset.done = 1; const t0 = performance.now(), dur = 700;
    const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(v * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
document.addEventListener('input', e => { const el = e.target; if (!el.dataset.rate) return; const o = el.closest('.conv')?.querySelector('.out'); if (o) o.textContent = fmt((parseFloat(el.value) || 0) * parseFloat(el.dataset.rate)) + ' ' + el.dataset.q; });
let render = function(){
  const b = $('body'), r = st?.result;
  $('title').textContent = st?.busy && !r ? 'Scouting…' : r?.title || (st?.query ? st.query : 'Research');
  const pg = st?.page; $('pin').innerHTML = pg ? '📌<span class="lbl"> Saved</span>' : '📌<span class="lbl"> Save page</span>'; $('pin').classList.toggle('on', !!pg); $('pin').title = pg ? 'Saved in the menu under Research. Click to delete this page.' : 'Keep this page in the menu';
  $('pin').disabled = !r || !!st?.busy; $('refresh').disabled = !(st?.full || st?.query) || !!st?.busy;
  $('upd').textContent = pg?.updatedAt ? 'Updated ' + ago(pg.updatedAt) : r?.checked_at ? 'Checked ' + r.checked_at : '';
  if (st?.busy) { b.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0';
    b.innerHTML = `<div id="load"><div><div class="radar"></div><p style="font-weight:700;margin:16px 0 4px">Scouting the web for you…</p><p class="muted">${esc(st.busy)}</p><p class="muted" style="font-size:11.5px">This can take a minute or two. You can keep working.</p></div></div>`; return; }
  if (!r) { b.innerHTML = `<div id="load"><div><p style="font-weight:700">${st?.error ? 'That didn\'t work' : 'Nothing here yet'}</p><p class="muted">${esc(st?.error || 'Ask me to look something up, like flights or hotels.')}</p>
    ${st?.query ? '<button class="ab go" data-a="retry">Try again</button>' : ''}</div></div>`; return; }
  const items = viewItems(r.items), saved = new Set(st.saved || []);
  b.style.cssText = 'flex:1;display:flex;flex-direction:column;min-height:0';
  b.innerHTML = `<div id="sc"><div id="q">${Object.entries(r.query).map(([k, v]) => `<span class="chip">${esc(k)}: <b>${esc(v)}</b></span>`).join('')}</div>
    ${r.summary ? `<div id="sum">${esc(r.summary)}</div>` : ''}
    <div id="bar">${r.sorts.map(s => `<button class="tg ${view.sort === s.key ? 'on' : ''}" data-sort="${esc(s.key)}">${esc(s.label)}${view.sort === s.key ? (view.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`).join('')}
      ${r.filters.map(f => `<button class="tg ${view.tags.includes(f.tag) ? 'on' : ''}" data-tag="${esc(f.tag)}">${esc(f.label)}</button>`).join('')}
      ${view.sort || view.tags.length ? '<button class="tg" data-a="reset">Reset</button>' : ''}</div>
    <div id="list" class="k-${kindOf(r)}">${items.length ? listHTML(items, r, saved) : '<p class="muted" style="text-align:center;padding:20px">Nothing matches these filters. <button class="ab" data-a="reset">Reset</button></p>'}</div>
    <div id="note">${esc([r.notes, r.checked_at ? 'Checked ' + r.checked_at : '', kindOf(r) === 'rates' ? 'Rates move all day: check with your bank or app before you exchange.' : kindOf(r) === 'general' ? '' : 'Prices change: confirm on the site before booking.'].filter(Boolean).join(' · '))}</div></div>
    <div id="ft">${r.followups.length ? `<div id="fu">${r.followups.map(f => `<button class="tg" data-fu="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}
      <div id="ask"><input id="in" placeholder="${kindOf(r) === 'rates' ? 'Add a pair, e.g. USD to SGD' : 'Ask a follow-up, e.g. only morning flights'}" maxlength="300"><button class="ab go" data-a="ask">Ask</button></div>
</div>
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
  if (d.a === 'ask') { const v = $('in')?.value.trim(); if (v) R.op('followup', { text: kindOf(st.result) === 'rates' ? 'Keep all current pairs and also add: ' + v : v }); return; }
  if (d.a === 'retry') return R.op('retry');
  if (d.hide) return R.op('hide', { id: d.hide });
});
function confirmDel(){ const b = $('pin'); if (b.dataset.sure) { delete b.dataset.sure; return true; } b.dataset.sure = '1'; b.textContent = '🗑️ Delete page?'; setTimeout(() => { delete b.dataset.sure; render(); }, 3000); return false; }
// resize from the corner grip (a see-through window has no edges to grab)
{ const g = $('grip'); let s0 = null;
  g.addEventListener('pointerdown', e => { s0 = { x: e.screenX, y: e.screenY, w: innerWidth, h: innerHeight }; g.setPointerCapture(e.pointerId); e.preventDefault(); });
  g.addEventListener('pointermove', e => { if (!s0) return; R.op('resize', { w: s0.w + e.screenX - s0.x, h: s0.h + e.screenY - s0.y }); });
  g.addEventListener('pointerup', () => { s0 = null; }); }
setInterval(() => { if (st?.page && !st.busy && !$('pin').dataset.sure) $('upd').textContent = 'Updated ' + ago(st.page.updatedAt); }, 30000);
addEventListener('keydown', e => { if (e.key === 'Escape') R.op('close'); if (e.key === 'Enter' && e.target.id === 'in') document.querySelector('[data-a="ask"]')?.click(); });
const _render = render; render = () => { _render(); animate(); };
R.on(s => { const fresh = s?.result && s.result !== st?.result && s.result.title !== st?.result?.title; st = s; if (fresh) view = { sort: '', dir: 1, tags: [] }; render(); });
R.state().then(s => { st = s; render(); });
})();
