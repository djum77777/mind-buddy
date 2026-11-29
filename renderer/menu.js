// The buddy's menu: short top level, sections open in place (← goes back). Esc closes.
(() => {
const M = window.buddyMenu, esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let stack = [];
function show(){ const cur = stack[stack.length - 1], head = document.getElementById('head'), list = document.getElementById('list');
  head.innerHTML = (stack.length > 1 ? '<button data-back>←</button>' : '') + `<span>${esc(cur.title)}</span><button class="x" data-close>✕</button>`;
  list.innerHTML = `<div class="page">${cur.items.map((it, i) => it.sep ? '<div class="sep"></div>'
    : `<div class="it${!it.enabled && !it.sub ? ' off' : ''}" data-i="${i}"><span class="ck">${it.type === 'checkbox' || it.type === 'radio' ? (it.checked ? (it.type === 'radio' ? '●' : '✓') : '') : ''}</span><span class="l">${esc(it.label)}</span>${it.sub ? '<span class="go">›</span>' : ''}</div>`).join('')}</div>`;
  list.scrollTop = 0; }
document.addEventListener('click', e => { if (e.target.closest('[data-close]')) return M.close(); if (e.target.closest('[data-back]')) { stack.pop(); return show(); }
  const el = e.target.closest('.it'); if (!el) return; const it = stack[stack.length - 1].items[Number(el.dataset.i)];
  if (it.sub) { stack.push({ title: it.label, items: it.sub }); return show(); } if (it.enabled && it.id) M.click(it.id); });
addEventListener('keydown', e => { if (e.key === 'Escape') M.close(); if (e.key === 'Backspace' || e.key === 'ArrowLeft') { if (stack.length > 1) { stack.pop(); show(); } } });
M.model().then(m => { stack = [{ title: m.title, items: m.items }]; show(); });
})();
