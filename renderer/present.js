// The buddy's projected presentation screen. main.js drives it (slides, reveals, captions); the buddy narrates.
(() => {
const P = window.present || { on: {}, ctl: () => {} };
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let cur = null, revealN = 0, eqOn = false, layersAll = [];

// trimmed thumbnails of merch layers (the layer pictures are full 896px canvases)
const thumbs = {};
function thumb(file){
  if (thumbs[file]) return thumbs[file];
  return thumbs[file] = new Promise(ok => { const im = new Image(); im.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 896; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 896, 896);
      const d = g.getImageData(0, 0, 896, 896).data; let x0 = 896, y0 = 896, x1 = 0, y1 = 0;
      for (let y = 0; y < 896; y += 2) for (let x = 0; x < 896; x += 2) if (d[(y * 896 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0) return ok(file); const s = Math.max(x1 - x0, y1 - y0) + 24, o = document.createElement('canvas'); o.width = o.height = 256;
      o.getContext('2d').drawImage(c, (x0 + x1) / 2 - s / 2, (y0 + y1) / 2 - s / 2, s, s, 0, 0, 256, 256); ok(o.toDataURL()); };
    im.onerror = () => ok(file); im.src = file; });
}

function flowHTML(list, cls = ''){ return `<div class="flow ${cls}">${list.map((n, i) => `${i ? '<span class="ar r">➜</span>' : ''}<span class="n r">${esc(n)}</span>`).join('')}</div>`; }
function visual(s){
  switch (s.visual){
    case 'hero': return `<div class="hero"><img src="costumes/hero.png" alt=""><div>${s.id === 'hello'
      ? `<div class="sub">${esc(s.sub)}</div><div class="sub r" style="margin-top:3vh;font-size:2vw">Presented by my <span class="strike">spare human</span> <span class="fix">human creator</span> ✨</div>`
      : `<div class="sub" style="font-size:2vw">${esc(s.sub)}</div>`}</div></div>`;
    case 'flow': case 'pipeline': return ((s.imageFile && !s.artUrl) ? `<div class="pic sm" data-src="${esc(s.imageFile)}"></div>` : '') + flowHTML(s.flow);
    case 'duo': return `<div class="pic sm" data-src="${esc(s.imageFile || 'costumes/hero.png')}"></div><div class="duo n${s.duo.length}" style="flex:1;min-width:0;grid-template-columns:repeat(${s.duo.length},minmax(0,1fr))">${s.duo.map(d => `<div class="card r"><div class="ic">${d.iconUrl ? `<img src="${d.iconUrl}" alt="">` : esc(d.icon)}</div><div class="nm">${esc(d.name)}</div><div class="rl">${esc(d.role)}</div></div>`).join('')}</div>`;
    case 'radio': return `<div class="eq" style="flex:1">${Array.from({ length: 18 }, () => '<i></i>').join('')}</div><ul class="b r" style="flex:1">${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`;
    case 'arcade': return `<div class="games">${s.games.map(([ic, nm]) => `<div class="card r"><div class="ic">${ic}</div><div class="nm" style="font-size:1.5vw">${esc(nm)}</div></div>`).join('')}</div>`;
    case 'moves': return `<div class="chips">${s.chips.map(c => `<span class="chip ${['teary', 'beaming', 'shy', 'giggle', 'peekaboo'].includes(c) ? 'r' : ''}" data-chip="${c}">${esc(c)}</span>`).join('')}</div>`;
    case 'wardrobe': return `<ul class="b sm" style="flex:1">${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul><div class="gallery r" style="flex:1.2" id="gal"></div>`;
    case 'list': return `${s.artUrl ? `<div class="pic art" data-art="${esc(s.artUrl)}" data-src="${esc(s.imageFile || 'costumes/hero.png')}"></div>` : s.imageFile ? `<div class="pic" data-src="${esc(s.imageFile)}"></div>` : `<div class="shield" style="font-size:7vw">${esc(s.icon || '✨')}</div>`}<ul class="b" style="flex:1">${(s.bullets || []).map(b => `<li class="r">${esc(b)}</li>`).join('')}</ul>`;
    case 'privacy': return `<div class="shield">🛡️</div><ul class="b">${s.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>`;
  }
  return '';
}
function render({ i, n, slide, layers }){
  cur = slide; revealN = 0; seq++; layersAll = layers || layersAll;
  const side = slide.artUrl && slide.visual !== 'list' && slide.visual !== 'duo' ? `<div class="pic art side" data-art="${esc(slide.artUrl)}" data-src="${esc(slide.imageFile || 'costumes/hero.png')}"></div>` : '';   // a painted picture on any slide
  $('slide').innerHTML = `<div class="enter"><div class="kicker">${esc(slide.kicker)}</div><h1>${esc(slide.title)}</h1></div><div class="body enter">${side}${visual(slide)}</div>`;
  $('prog').firstChild.style.width = ((i + 1) / n * 100) + '%';
  document.querySelectorAll('#slide .pic[data-src]').forEach(d => thumb(d.dataset.src).then(u => { d.innerHTML = d.dataset.art   // painter.buddy's scene behind, her real buddy in front
    ? `<img class="bg" src="${d.dataset.art}" alt=""><img class="fg" src="${u}" alt="">` : `<img src="${u}" alt="">`; d.classList.add('in'); }));
  if (slide.visual === 'wardrobe') { const g = $('gal'); layersAll.slice(0, 8).forEach(l => { const d = document.createElement('div'); d.className = 'it'; d.dataset.id = l.id; d.title = l.name; g.appendChild(d);
      thumb(l.file).then(u => { d.innerHTML = `<img src="${u}" alt="">`; }); }); }
  burst(14);
}
let seq = 0;
function stagger(els, gap = 420, first = 0){ const my = seq; els.forEach((e, i) => setTimeout(() => { if (my === seq) e.classList.add('shown'); }, first + i * gap)); }
function revealAll(){ stagger([...document.querySelectorAll('#slide .r:not(.shown)')], 260); }
function reveal(){ const rs = [...document.querySelectorAll('#slide .r:not(.shown)')]; if (!rs.length) return;
  if (cur?.visual === 'arcade' || cur?.visual === 'duo') { stagger(rs, 420); burst(6); return; }
  // reveal one "unit": a node + its arrow, or a card, or a list
  const first = rs[0]; first.classList.add('shown'); if (first.classList.contains('ar') && rs[1]) rs[1].classList.add('shown');
  else if (first.classList.contains('n')) { /* lone node */ }
  if (cur?.visual === 'flow' || cur?.visual === 'pipeline') { const next = document.querySelectorAll('#slide .r:not(.shown)'); if (next[0]?.classList.contains('ar')) { next[0].classList.add('shown'); next[1]?.classList.add('shown'); } }
  burst(6);
}
function revealAllFlowStart(){ // flows show their first node right away
  const n = document.querySelector('#slide .flow .n'); if (n) n.classList.add('shown'); }
let capT = null;
function caption(text){ const c = $('cap'); if (!text) { c.classList.remove('on'); return; } c.innerHTML = '<b>Buddy:</b>' + esc(text); c.classList.add('on'); clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), Math.max(4000, text.length * 85)); }
function hot(name){ document.querySelectorAll('.chip').forEach(c => { const on = c.dataset.chip === name; c.classList.toggle('hot', on); if (on) c.classList.add('shown'); }); }
function wear(w){ document.querySelectorAll('#gal .it').forEach(d => d.classList.toggle('on', !!w?.layers?.includes(d.dataset.id))); }
function burst(k){ for (let i = 0; i < k; i++) setTimeout(() => { const s = document.createElement('i'); s.className = 'sparkle'; const r = $('panel').getBoundingClientRect();
  s.style.left = (r.left + Math.random() * r.width) + 'px'; s.style.top = (r.top + Math.random() * r.height) + 'px'; document.body.appendChild(s); setTimeout(() => s.remove(), 2500); }, i * 60); }
setInterval(() => { if (!eqOn) return; document.querySelectorAll('.eq i').forEach(b => { b.style.height = (15 + Math.random() * 85) + '%'; }); }, 130);

// the light beam from the buddy to the panel
function beam(bx, by){ const r = $('panel').getBoundingClientRect(), W = innerWidth, H = innerHeight;
  $('beam').setAttribute('viewBox', `0 0 ${W} ${H}`);
  $('beam').innerHTML = `<defs><linearGradient id="g" x1="1" x2="0"><stop offset="0" stop-color="#5fe3ff" stop-opacity=".55"/><stop offset="1" stop-color="#9b7bff" stop-opacity=".04"/></linearGradient></defs>
    <polygon points="${bx},${by - 6} ${r.right},${r.top + 20} ${r.right},${r.bottom - 20} ${bx},${by + 6}" fill="url(#g)"/><circle cx="${bx}" cy="${by}" r="7" fill="#bff4ff"><animate attributeName="r" values="5;9;5" dur="1.2s" repeatCount="indefinite"/></circle>`; }

P.on.init?.(d => { requestAnimationFrame(() => { document.body.classList.add('on'); setTimeout(() => beam(d.bx, d.by), 50); }); });
P.on.slide?.(d => { render(d); if (d.slide.visual === 'flow' || d.slide.visual === 'pipeline') revealAllFlowStart(); if (d.slide.visual === 'duo') stagger([...document.querySelectorAll('#slide .card.r')], 550, 700); });   // cards come in one by one, left to right, right after the buddy
P.on.reveal?.(all => all ? revealAll() : reveal());
P.on.caption?.(t => caption(t));
P.on.hot?.(n => hot(n));
P.on.wear?.(w => wear(w));
P.on.radio?.(v => { eqOn = !!v; if (!v) document.querySelectorAll('.eq i').forEach(b => { b.style.height = '20%'; }); });
P.on.paused?.(v => { $('pp').textContent = v ? '▶︎ resume' : '⏸'; });
P.on.end?.(() => { document.body.classList.remove('on'); });
document.querySelectorAll('#ctl button').forEach(b => b.onclick = () => P.ctl(b.dataset.op));
addEventListener('keydown', e => { const k = e.key;
  if (k === 'ArrowRight' || k === 'PageDown') P.ctl('next'); else if (k === 'ArrowLeft' || k === 'PageUp') P.ctl('back');
  else if (k === ' ') P.ctl('toggle'); else if (k === 'Escape') P.ctl('end'); });
$('panel').addEventListener('click', () => P.ctl('next'));
})();
