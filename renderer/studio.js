(() => {
const S = window.studio || { state: async () => ({ pending: null, hasKey: false, left: 1, nextRun: Date.now() + 864e5, history: [] }), op: o => console.log('op', o), on: () => {} };
const $ = id => document.getElementById(id), esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const when = t => new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const ISSUE = s => String(s).replace(/(\d+) px of white cracks/, 'white gaps where it meets the head').replace(/pink rim on (\d+)% of the outline/, 'a pink edge around it').replace(/cut off by the picture edge.*/, 'part of it is cut off');
const issues = p => (p.issues?.length ? `<div class="note">⚠️ I couldn't get it perfect after 3 drawings: ${p.issues.map(ISSUE).map(esc).join(', ')}. Press <b>✏️ Fix it</b> to touch it up, or redraw it with the reason.</div>` : '') + (p.edited ? `<div class="outfit" style="margin-top:6px">✏️ You touched it up: ${esc(p.edited)}</div>` : '');
function render(st){
  window.__look = st.look || null;
  const p = st.pending, v = $('view');
  $('note').innerHTML = (st.note ? `<div class="note">${esc(st.note)}</div>` : '') + (!st.hasKey ? `<div class="note">To let me draw costumes by myself, add a line <code>DRAW_MIND_ID=…</code> to the <code>.env</code> file (the name of your drawing Mind) and restart me. Until then you can load a picture you made yourself.</div>` : '')
    + `<div class="card" style="padding:10px 14px"><label style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="checkbox" id="sur" ${st.surprise ? 'checked' : ''}> <span><b>🤫 Surprise mode</b>: keep new designs secret until I win them${st.service ? ` · drawing with ${st.service === 'mind' ? 'your drawing Mind' : st.service === 'gemini' ? 'Gemini' : 'OpenAI'}` : ''}</span></label></div>`;
  $('sur').onchange = e => S.op(e.target.checked ? 'surprise-on' : 'surprise-off');
  if (p && p.status === 'drawing') v.innerHTML = `<div class="card" style="text-align:center"><div class="spin"></div><div class="name">${p.hidden ? 'A secret costume' : esc(p.name)}</div><div class="why">${p.hidden ? '🤫' : esc(p.why)}</div><div class="outfit">Drawing it now… painter.buddy can take up to 15 minutes. You can close this window; I'll tell you when it's ready.</div></div>`;
  else if (p && p.status === 'ready' && p.remakeOf) v.innerHTML = `<div class="card"><img class="pic" src="${st.raw || st.sprite}" ${st.look ? 'data-look="1"' : ''}><div><span class="name">${esc(p.name)}</span><span class="series">· wardrobe remake</span></div>
    <div class="why">✨ ${esc(p.why)}</div>${issues(p)}<div class="btns"><button class="ok" data-op="approve">✅ Use the new look</button><button data-op="try">🪞 Try it on</button><button class="go" data-op="fixit">✏️ Fix it</button>
    <button data-op="retry" ${(p.tries || 0) >= st.maxTries ? 'disabled' : ''}>🔄 Draw it again (${Math.max(0, st.maxTries - (p.tries || 0))} left)</button><button data-op="skip-remake">Keep my old one</button></div>
    <div class="outfit" style="margin-top:8px">${st.remakeLeft} item${st.remakeLeft === 1 ? '' : 's'} left to remake. The next one starts when you choose.</div></div>`;
  else if (p && p.status === 'ready' && p.hidden) v.innerHTML = `<div class="card" style="text-align:center"><div style="font-size:84px;line-height:1.1">🎁</div><div class="name">A secret costume is ready</div>
    <div class="outfit" style="margin:8px 0 4px">Your Mind designed it from your habits. I checked it for you:</div>
    <div class="why" style="line-height:1.8">${p.checks?.face ? '✅' : '⚠️'} the face is clear for my eyes and mouth<br>${p.checks?.fits ? '✅' : '⚠️'} it fits on my window<br>✅ no brands, logos or famous characters</div>
    <div class="btns" style="justify-content:center"><button class="ok" data-op="approve">✅ Approve without looking</button><button data-op="retry" ${(p.tries || 0) >= st.maxTries || !st.hasKey ? 'disabled' : ''}>🔄 Draw another (${Math.max(0, st.maxTries - (p.tries || 0))} left)</button><button data-op="skip">✕ Skip it</button></div>
    <div class="btns" style="justify-content:center"><button data-op="peek" style="background:#ffffff10;font-weight:500">👀 Peek (spoils the surprise)</button></div></div>`;
  else if (p && p.status === 'ready') v.innerHTML = `<div class="card"><img class="pic" src="${st.raw || st.sprite}" ${st.look ? 'data-look="1"' : ''}><div><span class="name">${esc(p.name)}</span><span class="series">· ${esc(p.series)}</span></div>
    <div class="why">💡 ${esc(p.why)}</div><div class="outfit">${esc(p.outfit)}</div>${issues(p)}
    <div class="btns"><button class="ok" data-op="approve">✅ Approve: add to blind boxes</button><button data-op="try">🪞 Try it on</button><button class="go" data-op="fixit">✏️ Fix it</button>
    <button data-op="retry" ${(p.tries || 0) >= st.maxTries || !st.hasKey || p.series === 'Made By Me' ? 'disabled' : ''}>🔄 Draw it again (${Math.max(0, st.maxTries - (p.tries || 0))} left)</button><button data-op="skip">✕ Not this one</button></div></div>`;
  else if (p && p.status === 'failed') v.innerHTML = `<div class="card"><div class="name">${p.hidden ? 'A secret costume' : esc(p.name)}</div><div class="note">That didn't work: ${esc(p.error)}</div>
    <div class="btns"><button class="go" data-op="retry" ${!st.hasKey ? 'disabled' : ''}>🔄 Try again</button><button data-op="skip">✕ Skip it</button></div></div>`;
  else v.innerHTML = `<div class="card"><div class="name" style="font-size:17px">No design waiting</div><div class="outfit" style="margin-top:6px">${st.left} costume${st.left === 1 ? '' : 's'} left to win. ${st.left >= 2 ? 'Your Mind designs a new one once fewer than 2 are left.' : 'Your Mind will design a new one ' + (st.nextRun > Date.now() ? 'on ' + when(st.nextRun) : 'soon') + '.'}</div>
    ${st.remakeLeft ? `<div class="outfit" style="margin-top:10px">👒 <b>Wardrobe remake:</b> ${st.remakeLeft} of your hats and accessories can be redrawn in the new style.</div>` : ''}
    <div class="btns">${st.remakeLeft ? `<button class="go" data-op="remake" ${!st.hasKey || st.busy ? 'disabled' : ''}>👒 Remake my wardrobe</button>` : ''}<button class="go" data-op="design" ${!st.hasKey || st.busy ? 'disabled' : ''}>✨ Design one now</button><button data-op="import">📁 Use my own picture</button></div>
    <div style="display:flex;gap:8px;margin-top:12px"><input id="want" maxlength="200" placeholder="Or ask for one thing: a red knitted bobble hat" style="flex:1;min-width:0;padding:9px 12px;border-radius:10px;border:1px solid #ffffff33;background:#ffffff14;color:inherit;font:inherit" ${!st.hasKey || st.busy ? 'disabled' : ''}><button class="go" data-op="want" ${!st.hasKey || st.busy ? 'disabled' : ''}>🎩 Draw this</button></div></div>`;
  v.insertAdjacentHTML('beforeend', st.fixable?.length ? `<div class="card"><div class="name" style="font-size:17px">✏️ Fix one of my items</div><div class="outfit" style="margin:6px 0 10px">Erase, restore, move, resize or redraw anything you own. Your buddy updates as soon as you save.</div>
    <div style="display:flex;gap:8px"><select id="fixPick" style="flex:1;min-width:0;padding:9px 12px;border-radius:10px;border:1px solid #ffffff33;background:#1b1f4a;color:inherit;font:inherit">${st.fixable.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select><button class="go" data-op="fixit-item">✏️ Fix it</button></div></div>` : '');
  $('hist').innerHTML = st.history?.length ? '<b>Your past answers</b><br>' + st.history.slice().reverse().map(h => `${h.decision === 'approved' ? '✅' : '✕'} ${esc(h.name)}`).join('<br>') : 'Your answers help your Mind design costumes you\'ll love.';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-op]'); if (!b || b.disabled) return;
  if (b.dataset.op === 'fixit-item') { const v = $('fixPick')?.value; if (v) S.op('fixit-item', v); return; }
  if (b.dataset.op === 'want') { const t = ($('want')?.value || '').trim(); if (t.length < 3) { $('want')?.focus(); return; } S.op('design', t); return; }
  S.op(b.dataset.op); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target?.id === 'want') document.querySelector('[data-op="want"]')?.click(); });
S.on(render); S.state().then(render);
})();

// a layer item: draw it on her real buddy (body → item → headset/ear cups), the way the buddy will wear it
async function lookPreview(L){
  const ld = u => new Promise(ok => { if (!u) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; });
  const [b, l, f, c] = await Promise.all([L.base, L.layer, L.front, L.cups].map(ld)); if (!b || !l) return null;
  const N = 896, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d');
  const part = m => { const k = document.createElement('canvas'); k.width = k.height = N; const q = k.getContext('2d'); q.drawImage(b, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(m, 0, 0, N, N); return k; };
  const hat = L.slot === 'head' || L.slot === 'halo';
  g.fillStyle = '#fff'; g.fillRect(0, 0, N, N); g.drawImage(b, 0, 0, N, N);
  const F = L.face, P = v => v / 1.5625 + 192;
  if (F) { for (const e of [F.L, F.R]) { const x = P(e.c[0]), y = P(e.c[1]), rx = e.rx / 1.5625, ry = e.ry / 1.5625;
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); g.fillStyle = '#101018'; g.beginPath(); g.ellipse(x + rx * .1, y + ry * .05, rx * .55, ry * .55, 0, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x + rx * .3, y - ry * .2, rx * .16, 0, 7); g.fill(); }
    g.fillStyle = '#0a0612'; g.beginPath(); g.ellipse(P(F.mouth[0]), P(F.mouth[1]), 15, 18, 0, 0, 7); g.fill(); }
  if (L.top) g.drawImage(l, 0, 0, N, N);                         // cut from the green mannequin: the item goes on top, as drawn
  else { if (!hat) g.drawImage(l, 0, 0, N, N); if (f) g.drawImage(part(f), 0, 0, N, N); if (hat) { g.drawImage(l, 0, 0, N, N); if (c) g.drawImage(part(c), 0, 0, N, N); } }
  const o = document.createElement('canvas'); o.width = o.height = 600; o.getContext('2d').drawImage(cv, 110, 120, 680, 680, 0, 0, 600, 600); return o.toDataURL('image/png');
}
new MutationObserver(() => { const im = document.querySelector('img.pic[data-look]'); if (!im || im.dataset.done || !window.__look) return; im.dataset.done = '1';
  lookPreview(window.__look).then(u => { if (u) { im.src = u; im.title = 'How your buddy will wear it'; } }); }).observe(document.body, { childList: true, subtree: true });
