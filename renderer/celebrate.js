// The big blind-box moment: a full-screen celebration on top of everything.
// Main opens this window when a box is earned (or opened from the little box by the buddy); the buddy's pet layer
// decides what's inside, then sends the reveal here with a snapshot of the buddy already wearing it.
const C = window.cele || { open: () => setTimeout(() => window.__reveal({ type: 'skin', rarity: 'super', item: { name: 'Passport Stripes', series: 'Wanderlust' }, line: 'Ready for takeoff! ✈️', why: 'all your travel planning' }), 1500), later: () => {}, done: () => {}, on: {} };
const $ = id => document.getElementById(id), body = document.body;
const RC = { common: '#9be7ff', rare: '#7cf29a', super: '#ffd84d', secret: '#ff7ad9' };
const RL = { common: '★ COMMON', rare: '★★ RARE', super: '★★★ SUPER RARE', secret: '★★★★ SECRET!' };
const KIND = { outfit: '👕 New outfit', headset: '🎧 New headset', skin: '🎨 New skin', expression: '😊 New expression' };
let opening = false, revealed = false;

// ---------- sound: a little fanfare made on the fly ----------
let ac; const tone = (f, t0, d, type = 'triangle', v = .18) => { ac ||= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, ac.currentTime + t0); g.gain.linearRampToValueAtTime(v, ac.currentTime + t0 + .02); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t0 + d);
  o.connect(g).connect(ac.destination); o.start(ac.currentTime + t0); o.stop(ac.currentTime + t0 + d + .05); };
const sound = {
  arrive(){ [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, .35)); },
  rattle(){ for (let i = 0; i < 10; i++) tone(180 + Math.random() * 120, i * .1, .06, 'square', .05); },
  fanfare(r){ const big = r === 'super' || r === 'secret'; [[523, 0], [659, .12], [784, .24], [1047, .36], [784, .52], [1047, .64]].forEach(([f, t]) => { tone(f, t, .45); tone(f / 2, t, .45, 'sine', .08); });
    if (big) [1319, 1568, 2093].forEach((f, i) => tone(f, .9 + i * .1, .6, 'sine', .12)); },
};

// ---------- confetti + sparkles ----------
const cv = $('fx'), g = cv.getContext('2d'); let W, H, bits = [];
const fit = () => { W = cv.width = innerWidth; H = cv.height = innerHeight; }; fit(); addEventListener('resize', fit);
const COLS = ['#ff5fc8', '#ffd84d', '#7cf29a', '#7cc8ff', '#b28cff', '#ff8a3d', '#ffffff'];
function blast(n, x = W / 2, y = H * .5, power = 1){ for (let i = 0; i < n; i++){ const a = Math.random() * 6.283, v = (4 + Math.random() * 11) * power;
  bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6 * power, r: 4 + Math.random() * 6, c: COLS[i % COLS.length], s: Math.random() < .25 ? 'star' : 'rect', rot: Math.random() * 6, vr: (Math.random() - .5) * .4, life: 1 }); } }
function rain(n){ for (let i = 0; i < n; i++) bits.push({ x: Math.random() * W, y: -20 - Math.random() * H * .5, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, r: 4 + Math.random() * 5, c: COLS[i % COLS.length], s: Math.random() < .2 ? 'star' : 'rect', rot: Math.random() * 6, vr: (Math.random() - .5) * .3, life: 1, slow: true }); }
function star(r){ g.beginPath(); for (let i = 0; i < 10; i++){ const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
(function loop(){ g.clearRect(0, 0, W, H);
  bits = bits.filter(b => b.life > 0 && b.y < H + 40);
  for (const b of bits){ b.vy += b.slow ? .03 : .28; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.rot += b.vr; if (!b.slow) b.life -= .004;
    g.save(); g.globalAlpha = Math.min(1, b.life * 1.5); g.translate(b.x, b.y); g.rotate(b.rot); g.fillStyle = b.c;
    if (b.s === 'star') star(b.r * 1.3); else g.fillRect(-b.r, -b.r * .45, b.r * 2, b.r * .9); g.restore(); }
  requestAnimationFrame(loop); })();

// ---------- the flow ----------
function arrive(){ body.classList.add('on'); sound.arrive(); setTimeout(() => blast(70, W / 2, H * .45, .8), 750); }
function open(){ if (opening || revealed) return; opening = true; $('box').classList.add('shake'); $('hint').textContent = '✨ Opening…'; sound.rattle(); C.open();
  setTimeout(() => { if (!revealed) $('hint').textContent = '🎁 Your Mind is wrapping it up…'; }, 2200); }
window.__reveal = r => { if (revealed) return; revealed = true; opening = false;
  const col = RC[r.rarity] || RC.rare; document.documentElement.style.setProperty('--rc', col); document.documentElement.style.setProperty('--ray', col + '44');
  $('box').classList.remove('shake'); $('flash').classList.add('go'); body.classList.add('revealed'); $('hint').style.display = 'none'; $('later').style.display = 'none';
  $('title').querySelector('h1').textContent = r.rarity === 'secret' ? '🌟 SECRET FIND! 🌟' : r.rarity === 'super' ? '🎉 JACKPOT! 🎉' : '🎉 SURPRISE! 🎉';
  $('title').querySelector('p').textContent = 'Designed by your Mind, just for you';
  $('rar').textContent = RL[r.rarity] || RL.rare; $('kind').textContent = KIND[r.type] || KIND.outfit;
  const it = r.item || {}; $('name').textContent = (it.badge ? it.badge + ' ' : '') + (it.name || 'Mystery'); $('series').textContent = it.series ? '· ' + it.series + ' ·' : '';
  $('line').textContent = r.line || ''; $('why').textContent = r.why ? 'Inspired by: ' + r.why : '';
  if (r.pic) $('pic').src = r.pic; else $('pic').style.display = 'none';
  sound.fanfare(r.rarity); blast(r.rarity === 'secret' ? 320 : r.rarity === 'super' ? 240 : 160, W / 2, H * .48, 1.2);
  setTimeout(() => { blast(90, W * .2, H * .7); blast(90, W * .8, H * .7); }, 350); rain(r.rarity === 'common' ? 80 : 160);
  setTimeout(() => close(), 30000); };
function close(){ body.classList.remove('on'); setTimeout(() => C.done(), 350); }
$('stage').addEventListener('click', open);
$('yay').addEventListener('click', () => { blast(60, W / 2, H * .7); setTimeout(close, 250); });
$('later').addEventListener('click', () => { if (opening) return; body.classList.remove('on'); setTimeout(() => C.later(), 350); });
addEventListener('keydown', e => { if (e.key === 'Escape') (revealed ? close() : !opening && C.later()); if ((e.key === 'Enter' || e.key === ' ') && !revealed) open(); });
C.on.reveal?.(r => window.__reveal(r));
C.on.opening?.(() => { if (!opening && !revealed) { opening = true; $('box').classList.add('shake'); $('hint').textContent = '✨ Opening…'; sound.rattle(); } });
requestAnimationFrame(() => setTimeout(arrive, 60));
if (new URLSearchParams(location.search).get('auto') === '1') setTimeout(() => C.on.opening ? null : open(), 1300);
