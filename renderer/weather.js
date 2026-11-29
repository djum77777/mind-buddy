// Live weather above the buddy: clouds, rain, sun, heat, thunderstorm, snow, fog, wind, clear night.
// mode "always": stays on and follows the real weather; "moments": plays ~12 s when it changes or the buddy wakes, then a tiny icon.
(() => {
const W = { kind: null, temp: null, mode: 'moments', until: 0, bolt: 0, nextBolt: 0 };
const ICON = { sun: '☀️', hot: '🥵', partly: '⛅', cloudy: '☁️', rain: '🌧️', storm: '⛈️', snow: '❄️', fog: '🌫️', wind: '💨', night: '🌙' };
function cloud(c, x, y, s, fill, a = 1){ c.save(); c.globalAlpha *= a; c.fillStyle = fill; c.beginPath();
  c.arc(x - 16 * s, y + 3 * s, 10 * s, 0, 7); c.arc(x - 4 * s, y - 5 * s, 13 * s, 0, 7); c.arc(x + 11 * s, y - 1 * s, 11 * s, 0, 7); c.arc(x + 21 * s, y + 4 * s, 8 * s, 0, 7); c.rect(x - 18 * s, y + 3 * s, 40 * s, 10 * s); c.fill(); c.restore(); }
function sun(c, x, y, r, t, col, glow){ c.save(); c.translate(x, y); c.shadowColor = glow; c.shadowBlur = 16; c.strokeStyle = col; c.lineWidth = 2.6; c.lineCap = 'round';
  for (let i = 0; i < 10; i++){ const a = t / 1400 + i * Math.PI / 5, p = 1 + Math.sin(t / 300 + i) * .12; c.beginPath(); c.moveTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4)); c.lineTo(Math.cos(a) * (r + 10) * p, Math.sin(a) * (r + 10) * p); c.stroke(); }
  const g = c.createRadialGradient(-r * .3, -r * .3, 1, 0, 0, r); g.addColorStop(0, '#fff7c2'); g.addColorStop(1, col); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.restore(); }
function drops(c, x, top, floor, n, t, speed, len, col){ c.save(); c.strokeStyle = col; c.lineWidth = 1.8; c.lineCap = 'round';
  for (let i = 0; i < n; i++){ const px = x - 44 + (i * 37 % 88), h = floor - top, py = top + ((t * speed / (5 + i % 3) + i * 53) % h); c.globalAlpha = .75 * (1 - (py - top) / h * .5); c.beginPath(); c.moveTo(px, py); c.lineTo(px - 2, py + len); c.stroke(); } c.restore(); }
// its own see-through canvas over the whole buddy window, so the weather can float well above hats (the head canvas ends just over the head)
let cv2 = null, c2 = null;
function ctx(){ if (c2) return c2; const base = document.getElementById('cv'); if (!base) return null;
  cv2 = document.createElement('canvas'); cv2.width = 560; cv2.height = 720; cv2.style.cssText = 'position:absolute;left:0;top:0;width:280px;height:360px;pointer-events:none;z-index:2';
  base.after(cv2); for (const id of ['bubble', 'tail', 'needs']) { const e = document.getElementById(id); if (e && !e.style.zIndex) e.style.zIndex = 3; }
  return c2 = cv2.getContext('2d'); }
function draw(_c, t, x, y, R){ const c = ctx(); if (!c) return; c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, 280, 360); c.translate(0, 130); paint(c, t, x, y, R); }
function paint(c, t, x, y, R){
  if (!W.kind || W.mode === 'off' || window.PRESENT_DEAF || window.PRESENT_WEAR !== undefined) return;
  const full = W.mode === 'always' ? !(typeof S !== 'undefined' && S.focusIdle) : t < W.until, k = W.kind, cy = y - R - 68, floor = 216;
  if (!full) { c.save(); c.font = '15px "Segoe UI Emoji", sans-serif'; c.textAlign = 'center'; c.globalAlpha = .9; c.fillText(ICON[k] || '', x - R - 14, y - R + 6);
    if (W.temp != null) { c.font = '600 10px "Segoe UI", sans-serif'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4; c.fillText(W.temp + '°', x - R - 14, y - R + 19); } c.restore(); return; }
  c.save(); if (W.mode !== 'always') c.globalAlpha = Math.min(1, (W.until - t) / 900);
  const dx = Math.sin(t / 1700) * 9;
  if (k === 'cloudy') { cloud(c, x - 26 + dx, cy + 2, 1, '#f4f7fc', .95); cloud(c, x + 34 - dx * .7, cy + 10, .72, '#dfe6f2', .9); }
  if (k === 'partly') { sun(c, x - 30, cy, 11, t, '#ffc93c', '#ffd76a'); cloud(c, x + 14 + dx, cy + 8, .9, '#f4f7fc', .96); }
  if (k === 'rain') { drops(c, x, cy + 12, floor, 14, t, 1, 7, '#9fd4ff'); cloud(c, x + dx * .5, cy, 1.15, '#b9c3d4'); }
  if (k === 'storm') { if (t > W.nextBolt) { W.bolt = t + 240; W.nextBolt = t + 2600 + Math.random() * 3800; if (typeof S !== 'undefined') S.poke = .7; }
    drops(c, x, cy + 12, floor, 26, t, 1.6, 10, '#a9c8ff'); cloud(c, x - 20 + dx * .4, cy + 2, 1.15, '#4b5468'); cloud(c, x + 22 - dx * .3, cy - 2, 1.05, '#3a4254');
    if (t < W.bolt) { c.save(); c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(0, -130, 280, 360); c.strokeStyle = '#ffe66b'; c.shadowColor = '#fff3a0'; c.shadowBlur = 14; c.lineWidth = 3; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(x + 6, cy + 10); c.lineTo(x - 6, cy + 34); c.lineTo(x + 5, cy + 34); c.lineTo(x - 9, cy + 62); c.stroke(); c.restore(); } }
  if (k === 'snow') { cloud(c, x + dx * .5, cy, 1.1, '#eef3fa'); c.fillStyle = '#fff'; c.shadowColor = '#bfe0ff'; c.shadowBlur = 5;
    for (let i = 0; i < 16; i++){ const h = floor - cy - 10, py = cy + 10 + ((t / (26 + i % 5 * 6) + i * 41) % h), px = x - 50 + (i * 29 % 100) + Math.sin(t / 600 + i) * 6; c.globalAlpha = .9; c.beginPath(); c.arc(px, py, 1.6 + i % 3 * .7, 0, 7); c.fill(); } }
  if (k === 'sun') sun(c, x - R - 2, cy + 6, 13, t, '#ffc93c', '#ffd76a');
  if (k === 'hot') { sun(c, x - R - 2, cy + 6, 15 + Math.sin(t / 260) * 1.5, t * 1.6, '#ff8a2a', '#ff6a00');
    c.strokeStyle = 'rgba(255,150,60,.55)'; c.lineWidth = 2; c.lineCap = 'round'; for (let i = 0; i < 3; i++){ const bx = x - 24 + i * 24, o = (t / 28 + i * 13) % 26; c.globalAlpha = (1 - o / 26) * .8; c.beginPath(); c.moveTo(bx, y - R - 4 - o); c.bezierCurveTo(bx + 5, y - R - 10 - o, bx - 5, y - R - 16 - o, bx, y - R - 22 - o); c.stroke(); }
    const sy = (t / 22) % 34; c.globalAlpha = 1 - sy / 34; c.fillStyle = '#a8e4ff'; c.beginPath(); c.moveTo(x + R * .78, y - R * .5 + sy - 5); c.quadraticCurveTo(x + R * .78 + 4, y - R * .5 + sy + 3, x + R * .78, y - R * .5 + sy + 5); c.quadraticCurveTo(x + R * .78 - 4, y - R * .5 + sy + 3, x + R * .78, y - R * .5 + sy - 5); c.fill(); }
  if (k === 'fog') { for (let i = 0; i < 3; i++){ const fx = x - 70 + ((t / (40 + i * 14) + i * 60) % 60), fy = y - R * .5 + i * 26; c.globalAlpha = .28; c.fillStyle = '#e9eef5'; c.beginPath(); c.roundRect(fx, fy, 130, 12, 6); c.fill(); } }
  if (k === 'wind') { c.strokeStyle = 'rgba(230,240,255,.8)'; c.lineWidth = 2; c.lineCap = 'round'; for (let i = 0; i < 4; i++){ const o = (t / (5 + i) + i * 70) % 300, wy = cy + 8 + i * 30; c.globalAlpha = .7; c.beginPath(); c.moveTo(o - 40, wy); c.quadraticCurveTo(o - 10, wy - 8, o + 14, wy); c.arc(o + 14, wy - 5, 5, Math.PI / 2, -Math.PI * .7, true); c.stroke(); } }
  if (k === 'night') { c.fillStyle = '#ffeaa0'; c.shadowColor = '#fff3b0'; c.shadowBlur = 14; c.beginPath(); c.arc(x - R, cy + 6, 12, 0, 7); c.fill(); c.shadowBlur = 0; c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x - R + 6, cy + 2, 10.5, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#fff'; for (let i = 0; i < 4; i++){ c.globalAlpha = .5 + Math.sin(t / 400 + i * 2) * .45; c.beginPath(); c.arc(x - 30 + i * 30, cy - 4 + (i % 2) * 14, 1.6, 0, 7); c.fill(); } }
  c.restore();
}
function set(d){ const changed = d.kind !== W.kind; Object.assign(W, { kind: d.kind, temp: d.temp, mode: d.mode || W.mode }); if (d.show || changed) W.until = performance.now() + 12000; }
window.WEATHER = { draw, set, state: W };
try { window.buddy?.on?.weather?.(set); } catch (_) {}
})();
