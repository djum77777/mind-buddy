(() => {
const S = window.showoff, $ = id => document.getElementById(id), esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const artHTML = (s, painter) => !painter ? '' : s.art === 'painting' ? `<div class="art wait"><div class="spin"></div>${esc(painter)} is painting…</div>`
  : s.artUrl ? `<div class="art"><div class="stack"><img src="${s.artUrl}" alt="">${s.imageFile === undefined && !s.title ? '' : `<img class="fg" src="${esc(s.imageFile || 'costumes/hero.png')}" alt="">`}</div><div>${s.artStale ? '<div style="color:#ffd36e">✏️ You edited this slide</div>' : ''}<button class="alt sm" data-redraw="${esc(s.id)}">${s.artStale ? '🎨 Repaint to match' : '🎨 Redraw'}</button><button class="alt sm" data-noart="${esc(s.id)}">✕ No picture</button></div></div>`
  : `<div class="art none">${s.artError ? `Couldn't paint it: ${esc(s.artError).slice(0, 90)}<br>` : s.noArt ? 'Using the app\'s picture.<br>' : ''}<button class="alt sm" data-redraw="${esc(s.id)}">🎨 Ask ${esc(painter)} to paint one</button></div>`;
let PAINTER = '';
const slideHTML = s => `<div class="sl">${artHTML(s, PAINTER)}<div class="row"><div><div class="k">${esc(s.icon || '')} ${esc(s.kicker)}</div><div class="t">${esc(s.title)}</div></div>${s.removable ? `<button class="x" data-rm="${esc(s.id)}">✕ remove</button>` : ''}</div>
  ${(s.bullets || s.flow || []).length ? `<ul>${(s.bullets || s.flow).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}${(s.duo || []).map(d => `<div class="say">${esc(d.icon)} <b>${esc(d.name)}</b>: ${esc(d.role)}</div>`).join('')}
  ${s.steps.filter(x => x.say).map(x => `<div class="say">🗣️ “${esc(x.say)}”</div>`).join('')}</div>`;
let OPEN = null, LAST = null; const LAY = { title: 'Title (your buddy only)', points: 'Points + one painted scene', cards: 'Cards, one icon each (no scene)', steps: 'Steps', demo: 'Live demo (the demo is the picture)' };
const formOf = f => { const v = q => f.querySelector(q)?.value ?? null, list = v('.e-list'), rows = [...f.querySelectorAll('.crow')];
  return { title: v('.e-title'), kicker: v('.e-kicker'), ...(list != null ? { list: list.split('\n') } : {}), says: [...f.querySelectorAll('.e-say')].map(t => t.value), ...(rows.length ? { cards: rows.map(r => ({ icon: r.querySelector('.c-ic').value, name: r.querySelector('.c-nm').value, role: r.querySelector('.c-rl').value })) } : {}) }; };
function render(st){ LAST = st;
  $('who').textContent = st.mind || 'showoff.mind'; PAINTER = st.painter || ''; const v = $('view'); let h = '';
  if (!st.mind) h += `<div class="note">Add <code>SLIDES_MIND_ID=showoff.mind</code> to the <code>.env</code> file and restart, so I know which Mind writes the slides.</div>`;
  if (st.error) h += `<div class="note">That didn't work: ${esc(st.error)}</div>`;
  if (st.busy) h += `<div class="card" style="text-align:center"><div class="spin"></div>${esc(st.mind)} is ${typeof st.busy === 'string' ? esc(st.busy) : 'writing your slides'}… this can take a few minutes. You can close this window.</div>`;
  else if (st.pending?.length) h += `<div class="card"><h2>✨ New slides from ${esc(st.mind)}</h2>${st.pending.map(slideHTML).join('')}<button data-op="use">✅ Use them</button><button class="alt" data-op="preview">▶ Preview in the presentation</button><button class="alt" data-op="skip">✕ Skip</button></div>`;
  else h += `<div class="card"><h2>What's new? Tick what's worth presenting</h2>${st.candidates.map(c => `<label class="f"><input type="checkbox" value="${esc(c.id)}"><span>${esc(c.name)}${c.src === 'git' ? '<span class="src">from git</span>' : ''}<small>${esc(c.note || '')}</small></span></label>`).join('') || '<p class="lead">Nothing new found.</p>'}
    <h2 style="margin-top:12px">Or describe something yourself</h2><textarea id="own" placeholder="e.g. Buddy can now take notes in meetings"></textarea>
    <button data-op="refresh" ${st.mind ? '' : 'disabled'}>🔄 Refresh my presentation</button></div>`;
  if (st.revision && !st.busy) { const r = st.revision, row = (k, a, b) => String(a) === String(b) ? '' : `<div class="say" style="color:#98a1d6"><s>${esc(a)}</s></div><div class="say">→ ${esc(b)}</div>`;
    h += `<div class="card"><h2>✏️ ${esc(st.mind)}'s new version of “${esc(r.title)}”</h2>${row('t', r.before.title, r.after.title)}${row('k', r.before.kicker, r.after.kicker)}${row('l', r.before.list.join(' · '), r.after.list.join(' · '))}${r.after.cards ? row('c', (r.before.cards || []).map(c => c.name).join(' · '), r.after.cards.map(c => `${c.name} (${c.role})`).join(' · ')) : ''}${r.after.says.map((x, i) => row(i, r.before.says[i] || '', x)).join('')}
      <button data-op="use-revision">✅ Use it</button><button class="alt" data-op="skip-revision">✕ Keep the old one</button></div>`; }
  if (st.slides?.length) h += `<div class="card"><h2>All slides (${st.slides.filter(x => !x.hidden).length} shown) · edit, reorder, hide or combine</h2>${st.slides.map((x, i) => `<div class="srow${x.hidden ? ' hid' : ''}">
      <div class="row"><label class="f" style="flex:1;padding:4px 0"><input type="checkbox" class="cmb" value="${esc(x.id)}" ${x.last ? 'disabled' : ''}><span><b>${i + 1}. ${esc(x.title)}</b>${x.demo ? ' <span class="src">live demo</span>' : ''}${x.added ? ' <span class="src">added</span>' : ''}${x.edited ? ' <span class="src">edited</span>' : ''}${x.pic.artUrl ? (x.pic.artStale ? ' <span class="src" style="color:#ffd36e">🎨 picture needs a repaint</span>' : ' <span class="src">🎨</span>') : x.pic.art === 'painting' ? ' <span class="src">🎨 painting…</span>' : ''}${x.hidden ? ' <span class="src">hidden</span>' : ''}</span></label>
      <span><button class="alt sm" data-edit="${esc(x.id)}">✏️</button><button class="alt sm" data-mv="${esc(x.id)}" data-dir="-1" ${i === 0 || x.last ? 'disabled' : ''}>↑</button><button class="alt sm" data-mv="${esc(x.id)}" data-dir="1" ${x.last || st.slides[i + 1]?.last ? 'disabled' : ''}>↓</button><button class="alt sm" data-hide="${esc(x.id)}" ${x.last ? 'disabled' : ''}>${x.hidden ? '👁 Show' : '🙈 Hide'}</button></span></div>
      ${OPEN === x.id ? `<div class="edit" data-id="${esc(x.id)}"><label>Title<input class="e-title" value="${esc(x.ed.title)}"></label><label>Small heading<input class="e-kicker" value="${esc(x.ed.kicker)}"></label>
        ${x.ed.list.length ? `<label>Points (one per line)<textarea class="e-list">${esc(x.ed.list.join('\n'))}</textarea></label>` : ''}
        ${x.ed.says.map((t, k) => `<label>Buddy says (${k + 1})<textarea class="e-say">${esc(t)}</textarea></label>`).join('')}
        <div class="lay">Layout: <b>${esc(LAY[x.layout] || x.layout)}</b></div>
        ${x.cards ? `<div class="cards">${x.cards.map((c, k) => `<div class="crow"><div class="cic">${c.painting ? '<div class="spin" style="width:22px;height:22px;margin:8px auto"></div>' : c.iconUrl ? `<img src="${c.iconUrl}" alt="">` : esc(c.icon)}</div>
            <div style="flex:1"><div class="row"><input class="c-ic" value="${esc(c.icon)}" style="width:44px" title="emoji shown until the icon is painted"><input class="c-nm" value="${esc(c.name)}" placeholder="name"></div><input class="c-rl" value="${esc(c.role)}" placeholder="what it does (max 8 words)">
            ${c.iconError ? `<div style="color:#ff9bb0;font-size:11px">Couldn't paint it: ${esc(c.iconError).slice(0, 80)}</div>` : ''}</div>
            <div><button class="alt sm" data-icon="${k}" ${PAINTER && !c.painting ? '' : 'disabled'}>🎨 ${c.iconUrl ? 'Repaint' : 'Paint'}</button><button class="x" data-rmcard="${k}" ${x.cards.length <= 2 ? 'disabled' : ''}>✕</button></div></div>`).join('')}
          <button class="alt sm" data-addcard ${x.cards.length >= 4 ? 'disabled' : ''}>＋ Add a card</button></div>` : artHTML(x.pic, PAINTER)}
        <button data-save="${esc(x.id)}">💾 Save</button><button class="alt" data-sync="${esc(x.id)}" ${st.mind && !st.busy ? '' : 'disabled'} title="showoff.mind updates the rest of the slide to fit your changes">✨ Bring this slide in line</button>${x.edited ? `<button class="alt" data-reset="${esc(x.id)}">↺ Back to the original</button>` : ''}
        <label style="margin-top:10px">Or tell ${esc(st.mind || 'showoff.mind')} what to change<input class="e-ins" placeholder="e.g. make it funnier, mention focus mode"></label><button class="alt" data-revise="${esc(x.id)}" ${st.mind && !st.busy ? '' : 'disabled'}>✨ Ask ${esc(st.mind || 'showoff.mind')} to revise</button></div>` : ''}</div>`).join('')}
    <button class="alt" data-combine ${st.mind && !st.busy ? '' : 'disabled'}>🔗 Combine the ticked slides</button></div>`;
  if (st.extras?.length) h += `<div class="card"><h2>Slides you added (${st.extras.length})</h2>${st.extras.map(s => slideHTML({ ...s, removable: true })).join('')}</div>`;
  v.innerHTML = h;
}
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.edit) { OPEN = OPEN === b.dataset.edit ? null : b.dataset.edit; return render(LAST); }
  if (b.dataset.mv) return S.op({ op: 'move', id: b.dataset.mv, dir: Number(b.dataset.dir) });
  if (b.dataset.hide) return S.op({ op: 'hide', id: b.dataset.hide });
  if (b.dataset.reset) { OPEN = null; return S.op({ op: 'reset', id: b.dataset.reset }); }
  if (b.dataset.save) { const f = b.closest('.edit'); OPEN = null; return S.op({ op: 'edit', id: b.dataset.save, edit: formOf(f) }); }
  if (b.hasAttribute('data-addcard') || b.dataset.rmcard || b.dataset.icon) { const f = b.closest('.edit'), ed = formOf(f), id = f.dataset.id;
    if (b.hasAttribute('data-addcard')) ed.cards.push({ icon: '✨', name: 'New card', role: '' });
    if (b.dataset.rmcard) ed.cards.splice(Number(b.dataset.rmcard), 1);
    S.op({ op: 'edit', id, edit: ed }); if (b.dataset.icon) { const c = ed.cards[Number(b.dataset.icon)]; if (c?.name) S.op({ op: 'icon-paint', edit: c }); } return; }
  if (b.dataset.sync) { const f = b.closest('.edit'); S.op({ op: 'edit', id: b.dataset.sync, edit: formOf(f) }); OPEN = null; return S.op({ op: 'sync', id: b.dataset.sync }); }
  if (b.dataset.revise) { const ins = b.closest('.edit').querySelector('.e-ins').value.trim(); if (!ins) return; OPEN = null; return S.op({ op: 'revise', id: b.dataset.revise, instruction: ins }); }
  if (b.hasAttribute('data-combine')) { const ids = [...document.querySelectorAll('.cmb:checked')].map(i => i.value); if (ids.length < 2) { b.textContent = 'Tick two slides first 🙂'; setTimeout(() => { b.textContent = '🔗 Combine the ticked slides'; }, 1800); return; } return S.op({ op: 'combine', ids }); }
  if (b.dataset.rm) return S.op({ op: 'remove', id: b.dataset.rm });
  if (b.dataset.redraw) return S.op({ op: 'redraw', id: b.dataset.redraw });
  if (b.dataset.noart) return S.op({ op: 'noart', id: b.dataset.noart });
  const op = b.dataset.op; if (!op) return;
  if (op === 'refresh') { const picked = [...document.querySelectorAll('input[type=checkbox]:not(.cmb):checked')].map(i => i.value), own = $('own').value.trim();
    if (!picked.length && !own) { b.textContent = 'Tick at least one first 🙂'; setTimeout(() => { b.textContent = '🔄 Refresh my presentation'; }, 1800); return; }
    return S.op({ op, picked, own }); }
  S.op({ op }); });
S.on(render); S.state().then(render);
})();
