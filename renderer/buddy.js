/* Minds Buddy — the talking head. Glossy blue Minds head, big eyes, headset with an orange mic,
   three-node antenna. All drawn on a canvas so it can bounce, wink, nap and lip-sync. */
const B = window.buddy || mockBridge();          // mockBridge = for trying the page in a normal browser
const cv = document.getElementById('cv'), cx = cv.getContext('2d');
const bubble = document.getElementById('bubble'), tail = document.getElementById('tail'), chip = document.getElementById('chip');
const askBox = document.getElementById('ask'), askIn = document.getElementById('askIn');
function fitCanvas(){ const d = Math.max(1, window.devicePixelRatio || 1); cv.width = Math.round(280 * d); cv.height = Math.round((230 + HEADROOM) * d); cx.setTransform(d, 0, 0, d, 0, HEADROOM * d); }
const HEADROOM = 64;                           // extra canvas above the head, so tall hats are not cut off (drawing coordinates stay the same)
fitCanvas(); addEventListener('resize', fitCanvas);
const HX = 140, HY = 130, R = 64;               // head centre + radius (CSS px)
let INFO = { name: 'Buddy', quiet: false };

// ---------- state ----------
const S = {
  mood: 'happy', action: null, actionT: 0, asleep: false, thinking: false, listening: false, level: 0,
  look: { x: 0, y: 0 }, lookT: { x: 0, y: 0 }, mouth: 0, talking: false, blinkAt: 0, nextBlink: performance.now() + 2500,
  bob: 0, slip: 0, slipT: 0, ring: 0, wobble: 0, antV: 0, antA: 0, fx: [], hand: 0, handT: 0, poke: 0, idleFidget: performance.now() + 40000,
};
const now = () => performance.now();
// which hand gesture goes with which action (the 3D hand stickers in renderer/hands)
const GESTURE = { wave: 'five', hi: 'five', cheer: 'fist', jump: 'fist', ok: 'ok',   // (no hand for plain nods: it nods along to music)
  yes: 'ok', agree: 'ok', love: 'shaka', giggle: 'shaka', cool: 'shaka',
  point: 'point', show: 'point', offer: 'offer', welcome: 'offer', dance: 'spread', shrug: 'spread', ta_da: 'spread' };
function act(a, ms = 1100){ if (!a) return; if (a === 'wave') setPose('wave', 2000); if (a === 'kiss') { setPose('kiss', 2600); kissSound(.1); burst(['💕', '💗'], 6); } window.PET?.onAct?.(a); S.action = a; S.actionT = now() + ms; if (GESTURE[a]) { S.gesture = GESTURE[a]; S.handT = 1; }
  if (a === 'cheer') burst(['🎉', '✨', '⭐'], 14); if (a === 'jump' || a === 'dance') S.antV += 0.5; }
function burst(chars, n, opts = {}){ for (let i = 0; i < n; i++) S.fx.push({ ch: chars[i % chars.length], x: HX + (Math.random() - .5) * 90, y: HY - 20 + (Math.random() - .5) * 30,
  vx: (Math.random() - .5) * 2.4, vy: -1.5 - Math.random() * 2.5, g: opts.g ?? .07, life: 1, size: opts.size || 15 + Math.random() * 6, rot: (Math.random() - .5) * .6 }); }
function floaty(ch, x, y){ S.fx.push({ ch, x, y, vx: .25, vy: -.45, g: 0, life: 1, size: 15, rot: 0, slow: true }); }

// ---------- drawing ----------
const C = { blue: '#2f7dff', blue2: '#0d47c9', blueHi: '#9cd0ff', ink: '#0d1033', band: '#3a3f4f', band2: '#202431', cup: '#2a2e3b', ring: '#c9ced8', foam: '#ff7a1a' };
window.BUDDY_COLORS = C;
function draw(){
  const t = now();
  cx.clearRect(0, -HEADROOM, 280, 230 + HEADROOM);
  // springy antenna + breathing
  S.antV += (-S.antA * .08) - S.antV * .08; S.antA += S.antV;
  S.bob = Math.sin(t / (S.asleep ? 1300 : 700)) * (S.asleep ? 2.2 : 1.6);
  S.slip += (S.slipT - S.slip) * .06;
  S.look.x += (S.lookT.x - S.look.x) * .15; S.look.y += (S.lookT.y - S.look.y) * .15;
  S.hand += (S.handT - S.hand) * .2; if (S.handT && t > S.actionT) S.handT = 0;
  S.poke *= .9;
  let x = HX, y = HY + S.bob, sx = 1, sy = 1, rot = 0;
  const a = t < S.actionT ? S.action : null, p = a ? 1 - (S.actionT - t) / 1100 : 0;
  if (a === 'jump' || a === 'cheer') y -= Math.sin(Math.min(1, p * 1.2) * Math.PI) * 26;
  if (a === 'dance') { x += Math.sin(t / 110) * 9; rot = Math.sin(t / 110) * .12; }
  if (a === 'spin') rot = p * Math.PI * 2;
  if (a === 'roll') { const q = Math.sin(p * Math.PI); x += q * 40; rot = (p < .5 ? p : 1 - p) * Math.PI * 4; y += Math.abs(Math.sin(p * Math.PI * 4)) * -5; }   // rolls out like a ball and rolls back
  if (a === 'nod') y += Math.sin(p * Math.PI * 4) * 4;
  if (a === 'shrug') rot = Math.sin(p * Math.PI * 2) * .1;
  if (S.ring > 0) { rot += Math.sin(t / 28) * .07 * S.ring; S.ring = Math.max(0, S.ring - .004); }
  const PZ = poseNow(t); if (S.asleep) rot = PZ === 'sleep' ? 0 : -.16;
  if (PZ === 'sleep') sy *= 1 + Math.sin(t / 1300) * .018;                                  // slow breathing on the pillow
  if (PZ === 'wave') rot += Math.sin(t / 110) * .06;
  if (PZ === 'shy') x += Math.sin(t / 60) * .9;
  if (PZ === 'coffee') { const sp = sipAt(t); rot -= sp * .05; y -= sp * 2; }
  if (S.poke > .05) { sx += S.poke * .12; sy -= S.poke * .12; }
  if (S.mood === 'curious' && !a) rot += .08;
  if (S.walking) { y -= Math.abs(Math.sin(t / 95)) * 6; rot += S.walking * .09 + Math.sin(t / 95) * .05; }
  if (a === 'flip') rot = -p * Math.PI * 2, y -= Math.sin(p * Math.PI) * 34;
  if (a === 'love' || a === 'giggle') { x += Math.sin(t / 45) * 2.5; sy += Math.sin(t / 80) * .04; }
  if (S.dizzy > now()) rot += Math.sin(t / 120) * .18;
  const m2 = S.mood;
  if (m2 === 'shy' || m2 === 'peekaboo') { rot += .12; sy -= .02; }
  if (m2 === 'giggle') { x += Math.sin(t / 45) * 2.5; y += Math.abs(Math.sin(t / 90)) * -3; }
  if (m2 === 'hide') { y += 10; sx *= .94; sy *= .9; }
  if (m2 === 'teary' || m2 === 'sob' || m2 === 'nervous') x += Math.sin(t / 38) * (m2 === 'sob' ? 1.6 : .8);
  if (m2 === 'beaming' || m2 === 'starstruck' || m2 === 'lovestruck') y -= Math.abs(Math.sin(t / 180)) * 4;
  if (m2 === 'pout') { sx *= 1.04; sy *= .97; }
  // floor shadow
  cx.fillStyle = '#0005'; cx.beginPath(); cx.ellipse(HX, 222, 52 - (HY - y) * .4, 7, 0, 0, 7); cx.fill();
  cx.save(); cx.translate(x, y); cx.rotate(rot); cx.scale(sx, sy);
  window.PET?.drawBack(cx, t, R);
  const cup2 = PZ === 'coffee' && ART.ready() && poseImg(POSE.imgs, 'coffee2-cup', 'poses/coffee2-cup.png');   // new coffee: her real buddy (face, hat, headset colour) holding the cup
  if (ART.ready() && PZ && !cup2 && drawPose(PZ)) { /* a hand-painted pose: sleeping on a pillow, shy, coffee, waving */ }
  else {
  if (ART.ready()) { drawArt(t); drawRealFace(t); drawFaceAcc(t); }       // the 3D-rendered buddy, with live eyes and mouth
  else { drawAntenna(t); drawHead(); drawFace(t); drawHeadset(t); }   // simple drawing until the artwork loads
  drawLit(lx => window.PET?.drawFront(lx, t, R));          // outfits get light, shading and a soft shadow
  if (cup2) drawCup2(cup2, t);
  }
  cx.restore();
  window.PET?.drawProps(cx, t, x, y, R);
  window.SCENES?.drawOnBuddy(cx, t, x, y, R);
  window.WEATHER?.draw(cx, t, x, y, R);
  if (S.hand > .02 && !PZ) drawHand(x, y, t);
  if (S.walking) drawWalkHand(x, y, t);
  drawFX(t);
  if (S.asleep && Math.random() < .012) floaty(Math.random() < .5 ? 'z' : 'Z', HX + 52, HY - 48);
  // idle fidgets so it feels alive
  if (!S.asleep && !S.talking && !S.thinking && t > S.idleFidget){ S.idleFidget = t + 30000 + Math.random() * 40000;
    const f = ['hum', 'look', 'wobble', 'adjust'][Math.floor(Math.random() * 4)];
    if (f === 'hum') { floaty('♪', HX + 50, HY - 40); setTimeout(() => floaty('♫', HX + 60, HY - 50), 500); }
    if (f === 'look') { S.lookT = { x: (Math.random() - .5) * 2, y: -.4 }; }
    if (f === 'wobble') S.antV += .6;
    if (f === 'adjust') { S.slipT = .25; setTimeout(() => S.slipT = 0, 700); } }
  requestAnimationFrame(draw);
}
// ---------- the realistic buddy: a 3D render (eyes and mouth painted out) + live face ----------
// Geometry measured on the 800 px render: head centre (372, 398), radius 248 → scaled so the head radius is R.
const ART = { img: new Image(), hs: new Image(), mic: new Image(), hsFull: new Image(), n: 0, ready(){ return this.n >= 3; } };
[['img', 'buddy-base.png'], ['hs', 'buddy-mask-headset.png'], ['mic', 'buddy-mask-mic.png'], ['hsFull', 'buddy-mask-headset-full.png']].forEach(([k, f]) => { ART[k].onload = () => { ART.n++; tintKey = ''; };
  // all come in as data URLs so skins and headsets can read their pixels (a file:// image would lock the canvas)
  if (B.art) B.art(f).then(u => { ART[k].src = u || f; }).catch(() => { ART[k].src = f; }); else ART[k].src = f; });
const AK = R / 248, P8 = (x, y) => [(x - 372) * AK, (y - 398) * AK];   // 800-px render coords → head coords
const FACE = window.FACE = {
  L: { c: P8(225, 401), rx: 52 * AK, ry: 67 * AK, pupil: [1 * AK, 9 * AK], pr: 36 * AK },
  R: { c: P8(379, 392), rx: 65 * AK, ry: 67 * AK, pupil: [-1 * AK, 12 * AK], pr: 41 * AK },
  mouth: P8(295, 511), mic: P8(290, 628), tips: [P8(640, 178), P8(748, 257), P8(728, 398)],
};
let tinted = null, tintKey = '';
const CLASSIC_BAND = '#3a3f4f', CLASSIC_FOAM = '#2a2e3b';
// ---------- skins: a new body colour or pattern that keeps the 3D shading and shine ----------
// Patterns are wrapped onto the sphere (each pixel → longitude/latitude), so dots and stripes curve with the head.
const SKIN_COLORS = { pink: '#ff6fb0', mint: '#3fd1ab', sky: '#4fb6ff', sunset: '#ff8a3d', gold: '#f2bd3a', lavender: '#a78bfa', cherry: '#ff4d6d', ocean: '#2563eb',
  lime: '#84cc16', mono: '#e8ecf4', peach: '#ffb38a', coral: '#ff7a6b', teal: '#14b8a6', cream: '#fff1d6', midnight: '#1e2a5e', blush: '#ffc4d6', grape: '#7c3aed', sand: '#e7c79a' };
const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const fract = v => v - Math.floor(v), hash2 = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453);
function vnoise(x, y){ const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (hash2(i, j) * (1 - u) + hash2(i + 1, j) * u) * (1 - v) + (hash2(i, j + 1) * (1 - u) + hash2(i + 1, j + 1) * u) * v; }
function heartSdf(x, y){ x = Math.abs(x); y = -y + .25; return Math.hypot(x - .25, y - .25) < .28 || (y < .25 && y > -.45 && x < .5 * (y + .45)) ? 1 : 0; }
function starIn(x, y, r){ const a = Math.atan2(y, x), d = Math.hypot(x, y), k = Math.cos(Math.PI / 5) / Math.cos((a % (2 * Math.PI / 5) + 2 * Math.PI / 5) % (2 * Math.PI / 5) - Math.PI / 5); return d < r * (.45 + .55 * Math.max(0, (k - .81) / .19)); }
// pattern(lon, lat, nz) → 0 = base colour, 1 = accent, or [r,g,b] for special looks
const PATTERNS = {
  none: () => 0,
  dots: (lo, la) => { const u = lo * 7 / Math.PI + 10, v = la * 7 / Math.PI + 10; return Math.hypot(fract(u) - .5, fract(v) - .5) < .24 ? 1 : 0; },
  stripes: (lo, la) => Math.sin(la * 13) > .35 ? 1 : 0,
  diagonal: (lo, la) => Math.sin((lo + la) * 9) > .3 ? 1 : 0,
  checker: (lo, la) => (Math.floor(lo * 4 / Math.PI * 2 + 20) + Math.floor(la * 4 / Math.PI * 2 + 20)) % 2,
  hearts: (lo, la) => { const u = lo * 5 / Math.PI + 10, v = la * 5 / Math.PI + 10; return heartSdf((fract(u) - .5) * 2.4, (fract(v) - .5) * 2.4); },
  stars: (lo, la) => { const u = lo * 4.5 / Math.PI + 10, v = la * 4.5 / Math.PI + 10, ci = Math.floor(u), cj = Math.floor(v);
    return hash2(ci, cj) > .35 && starIn(fract(u) - .5, fract(v) - .5, .32 + .1 * hash2(cj, ci)) ? 1 : 0; },
  sprinkles: (lo, la) => { const u = lo * 9 / Math.PI + 10, v = la * 9 / Math.PI + 10, ci = Math.floor(u), cj = Math.floor(v); if (hash2(ci, cj) < .45) return 0;
    const a = hash2(cj, ci) * Math.PI, x = fract(u) - .5, y = fract(v) - .5, along = x * Math.cos(a) + y * Math.sin(a), across = -x * Math.sin(a) + y * Math.cos(a);
    return Math.abs(along) < .28 && Math.abs(across) < .07 ? [[1, .35, .6], [1, .85, .3], [.4, .85, 1], [.5, 1, .6]][Math.floor(hash2(ci + 3, cj) * 4)] : 0; },
  gradient: (lo, la) => -1 - (la + 1.2) / 2.4,                                 // negative = blend amount toward the accent
  marble: (lo, la) => { const v = Math.sin(lo * 4 + la * 2 + vnoise(lo * 3 + 5, la * 3 + 5) * 6); return Math.abs(v) < .12 ? 1 : 0; },
  camo: (lo, la) => { const n = vnoise(lo * 2.6 + 7, la * 2.6 + 3) + .5 * vnoise(lo * 6, la * 6); return n > .95 ? 1 : n > .72 ? -1.5 : 0; },
  galaxy: (lo, la, nz) => { const n = vnoise(lo * 2.5 + 1, la * 2.5 + 2) * .7 + vnoise(lo * 7, la * 7) * .3, st = hash2(Math.floor(lo * 60), Math.floor(la * 60)) > .985 ? 1 : 0;
    return st ? [1, 1, 1] : [.08 + .5 * n * n, .06 + .15 * n, .25 + .55 * n]; },
  holo: (lo, la, nz) => { const h = (lo * 1.6 + la * 1.2 + (1 - nz) * 2) % 1, c = q => .72 + .28 * Math.cos(6.283 * (h + q)); return [c(0), c(.33), c(.67)]; },
};
function applySkin(g, N, skin){
  const base = hex2rgb(SKIN_COLORS[skin.base] || skin.base || '#4fb6ff'), acc = hex2rgb(SKIN_COLORS[skin.accent] || skin.accent || '#ffffff');
  const pat = PATTERNS[skin.pattern] || PATTERNS.none, cxp = 372 * N / 800, cyp = 398 * N / 800, rr = 248 * N / 800;
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){
    const i = (y * N + x) * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255; if (d[i + 3] < 8) continue;
    const blue = Math.min(1, Math.max(0, (b - Math.max(r, gg) - .04) / .2)); if (!blue) continue;
    const lum = .3 * r + .59 * gg + .11 * b, k = lum / .36;                    // the render's own light and shade
    let col = base; const nx = (x - cxp) / rr, ny = (y - cyp) / rr, q = nx * nx + ny * ny;
    if (q < .97) { const nz = Math.sqrt(1 - q), lo = Math.atan2(nx, nz), la = Math.asin(-ny), v = pat(lo, la, nz);
      if (Array.isArray(v)) col = v; else if (v === 1) col = acc; else if (v < 0) { const m = v <= -1.4 ? .45 : -v - 1; col = base.map((c, j) => c * (1 - m) + acc[j] * m); } }
    const shade = Math.min(1, k), spec = Math.max(0, k - 1) * .9;
    for (let j = 0; j < 3; j++){ const out = Math.min(1, col[j] * (.18 + .9 * shade) + spec); d[i + j] = 255 * ((1 - blue) * [r, gg, b][j] + blue * out); }
  }
  g.putImageData(img, 0, 0);
}
function artCanvas(){
  const skin = window.PET?.skin?.(), hs = window.PET?.headsetStyle?.() || '', key = C.band + C.cup + (skin ? skin.id : '') + '|' + hs;
  if (tinted && tintKey === key) return tinted;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.drawImage(ART.img, 0, 0, N, N);
  const hsM = ART.hsFull.naturalWidth ? ART.hsFull : ART.hs;
  if (skin) try { if (!(skin.material && window.MAT?.paintSkin(g, N, skin, hsM, ART.mic))) applySkin(g, N, skin); } catch (e) { console.warn('skin', e); }
  const hsDone = hs && (() => { try { return window.MAT?.paintHeadset(g, N, hs, hsM); } catch (e) { console.warn('headset', e); } })();
  const recolour = (mask, col, lift) => { const l = document.createElement('canvas'); l.width = l.height = N; const q = l.getContext('2d');
    q.drawImage(ART.img, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(mask, 0, 0, N, N);
    q.globalCompositeOperation = 'color'; q.fillStyle = col; q.fillRect(0, 0, N, N);
    q.globalCompositeOperation = 'screen'; q.globalAlpha = lift; q.fillStyle = col; q.fillRect(0, 0, N, N);
    q.globalCompositeOperation = 'destination-in'; q.globalAlpha = 1; q.drawImage(mask, 0, 0, N, N); g.drawImage(l, 0, 0); };
  if (!hsDone && C.band !== CLASSIC_BAND) recolour(ART.hs, C.band, .38);
  if (C.cup !== CLASSIC_FOAM) recolour(ART.mic, C.band, .15);
  tinted = c; tintKey = key; return c;
}
// ---------- costumes: a full outfit artwork replaces the picture, and the live face moves to match it ----------
const FACE0 = JSON.parse(JSON.stringify(FACE));                    // the plain buddy's face, to restore
const COSTUME = { specs: {}, imgs: {}, on: null };
(B.costumes ? B.costumes() : Promise.resolve([])).then(list => (list || []).forEach(c => { COSTUME.specs[c.id] = c; })).catch(() => {});
window.COSTUME_SPECS = COSTUME.specs; window.REMAKES = {};
const loadRemakes = () => (B.remakes ? B.remakes() : Promise.resolve({})).then(m => { window.REMAKES = m || {}; }).catch(() => {}); loadRemakes();
function costumeImg(id){
  const spec = COSTUME.specs[id]; if (!spec) return null;
  let im = COSTUME.imgs[id]; if (!im) { im = COSTUME.imgs[id] = new Image(); if (spec.dataUrl) im.src = spec.dataUrl; else (B.art ? B.art(spec.file) : Promise.resolve(null)).then(u => { im.src = u || spec.file; }).catch(() => { im.src = spec.file; }); }
  return im.complete && im.naturalWidth ? im : null;
}
// her headset colour (pink, mint…) also applies to costume art: each costume carries a mask of where its headset is
const TINT = { masks: {}, cache: {} };
const FLOORK = .52, bandFloor = () => { const m = /^#?([0-9a-f]{6})$/i.exec(C.band || ''); if (!m) return '#000'; const n = parseInt(m[1], 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(v * FLOORK)).join(',')})`; };
function costumeTinted(id, im){
  const spec = COSTUME.specs[id]; if (!spec?.hsMask || C.band === CLASSIC_BAND) return im;
  let mk = TINT.masks[id]; if (!mk) { mk = TINT.masks[id] = new Image(); if (spec.hsMaskUrl) mk.src = spec.hsMaskUrl; else (B.art ? B.art(spec.hsMask) : Promise.resolve(null)).then(u => { mk.src = u || spec.hsMask; }).catch(() => { mk.src = spec.hsMask; }); }
  if (!mk.complete || !mk.naturalWidth) return im;
  const key = id + '|' + C.band; if (TINT.cache[key]) return TINT.cache[key];
  const N = 896, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N);
  const l = document.createElement('canvas'); l.width = l.height = N; const q = l.getContext('2d');
  q.drawImage(im, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(mk, 0, 0, N, N);
  q.globalCompositeOperation = 'color'; q.fillStyle = C.band; q.fillRect(0, 0, N, N);
  q.globalCompositeOperation = 'screen'; q.globalAlpha = .38; q.fillStyle = C.band; q.fillRect(0, 0, N, N); q.globalCompositeOperation = 'lighten'; q.globalAlpha = .85; q.fillStyle = bandFloor(); q.fillRect(0, 0, N, N); q.fillStyle = C.band;   // no near-black strips: on a dark desktop they made one band look like two
  q.globalCompositeOperation = 'destination-in'; q.globalAlpha = 1; q.drawImage(mk, 0, 0, N, N); q.drawImage(im, 0, 0, N, N); g.drawImage(l, 0, 0);
  return (TINT.cache[key] = c);
}
function wearCostume(id){                                           // move eyes, mouth, mic and antenna glow to the costume's face
  const spec = id && COSTUME.specs[id]; COSTUME.on = spec ? id : null;
  const src = spec ? { L: { ...FACE0.L, c: P8(...spec.L.c), rx: spec.L.rx * AK, ry: spec.L.ry * AK, pr: (spec.L.rx + spec.L.ry) * .35 * AK },
                       R: { ...FACE0.R, c: P8(...spec.R.c), rx: spec.R.rx * AK, ry: spec.R.ry * AK, pr: (spec.R.rx + spec.R.ry) * .335 * AK },
                       mouth: P8(...spec.mouth), mic: P8(...spec.mic), tips: spec.tips.map(p => P8(...p)) } : JSON.parse(JSON.stringify(FACE0));
  Object.assign(FACE.L, src.L); Object.assign(FACE.R, src.R); FACE.mouth = src.mouth; FACE.mic = src.mic; FACE.tips = src.tips;
  FACE.hideEyes = !!spec?.hideEyes;
}
// ---------- face accessories: worn over the live face (works with or without a costume) ----------
const ACC = { specs: {}, imgs: {} };
(B.accessories ? B.accessories() : Promise.resolve([])).then(list => (list || []).forEach(a => { ACC.specs[a.id] = a; })).catch(() => {});
window.ACC_SPECS = ACC.specs;
function accImg(id){
  const spec = ACC.specs[id]; if (!spec) return null;
  let im = ACC.imgs[id]; if (!im) { im = ACC.imgs[id] = new Image(); (B.art ? B.art(spec.file) : Promise.resolve(null)).then(u => { im.src = u || spec.file; }).catch(() => { im.src = spec.file; }); }
  return im.complete && im.naturalWidth ? im : null;
}
function drawFaceAcc(t){
  const id = window.PET?.faceAcc?.(), spec = id && ACC.specs[id], im = id && accImg(id); if (!im || S.asleep) return;
  const eyeD = Math.hypot(FACE.R.c[0] - FACE.L.c[0], FACE.R.c[1] - FACE.L.c[1]), w = eyeD * spec.width, h = w * im.naturalHeight / im.naturalWidth;
  const [mx, my] = FACE.mouth, flap = S.talking && spec.talk === 'flap' ? .82 + S.mouth * .36 : 1, tilt = S.talking ? Math.sin(t / 90) * .03 : 0;
  cx.save(); cx.translate(mx, my + eyeD * spec.dy); cx.rotate(tilt - .04); cx.scale(1, flap);
  cx.shadowColor = 'rgba(0,20,70,.35)'; cx.shadowBlur = 6; cx.shadowOffsetY = 3; cx.drawImage(im, -w / 2, -h / 2, w, h); cx.restore();
}
// try a costume on for a few seconds (from the costume studio), then back to what she's wearing
B.on?.tryCostume?.(spec => { const id = '__try_' + spec.id; if (spec.layer) { LAYER.specs[id] = { ...spec.layer, id, dataUrl: spec.layerUrl }; delete LAYER.imgs[id]; } COSTUME.specs[id] = { ...spec, id, ...(spec.layer ? { layerTry: id } : {}) }; delete COSTUME.imgs[id]; COSTUME.tryOn = { id, until: now() + (spec.ms || 12000) }; act('jump'); show('Ta-da! How do I look? 🪞', { ms: 3000, force: true }); });
B.on?.costumesChanged?.(ch => { if (ch?.id) { delete LAYER.imgs[ch.id]; delete COSTUME.imgs[ch.id]; for (const k of Object.keys(TINT.cache)) if (k.startsWith(ch.id + '|')) delete TINT.cache[k]; }   // she fixed it: show the new picture now
  B.costumes?.().then(list => (list || []).forEach(c => { COSTUME.specs[c.id] = c; })); loadRemakes(); loadLayers(); });
B.on?.studioOffer?.(o => { S.mood = 'excited'; act('offer'); show(`<span class="tag q">🎨 costume studio</span><br>${o.mine ? `Your picture is ready: <b>${esc(o.name)}</b>! Check it before it goes in the blind boxes?` : o.name ? `I designed a new costume just for you: <b>${esc(o.name)}</b>! Check it before it goes in the blind boxes?` : 'I designed a <b>secret costume</b> just for you 🤫 It passed my checks. Approve it without peeking to keep the surprise?'}<div class="btns"><button data-studio="1">🎨 Show me</button><button class="alt" data-pet="later">Later</button></div>`, { stick: true, force: true }); });
// ---------- merch layers: one shared body (costumes/base.png), merch drawn on top, so the character never changes ----------
const LAYER = { specs: {}, imgs: {}, masks: {}, cut: {} };
const loadLayers = () => (B.layers ? B.layers() : Promise.resolve([])).then(list => { LAYER.specs = {}; (list || []).forEach(l => { LAYER.specs[l.id] = l; }); window.LAYER_SPECS = LAYER.specs; }).catch(() => {});
window.LAYER_SPECS = LAYER.specs; loadLayers();
const artImg = (store, key, file, url) => { let im = store[key]; if (!im) { im = store[key] = new Image(); if (url) im.src = url; else (B.art ? B.art(file) : Promise.resolve(null)).then(u => { im.src = u || file; }).catch(() => { im.src = file; }); } return im.complete && im.naturalWidth ? im : null; };
const layerImg = id => { const l = LAYER.specs[id]; return l ? artImg(LAYER.imgs, id, l.file, l.dataUrl) : null; };
function bodyPart(body, which){                                     // the headset+mic (front) or ear cups+mic (cups) of the tinted body
  const spec = COSTUME.specs.base, mk = spec?.[which] && artImg(LAYER.masks, which, spec[which]); if (!mk) return null;
  const key = which + '|' + C.band; if (LAYER.cut[key]) return LAYER.cut[key];
  const c = document.createElement('canvas'); c.width = c.height = 896; const g = c.getContext('2d');
  g.drawImage(body, 0, 0, 896, 896); g.globalCompositeOperation = 'destination-in'; g.drawImage(mk, 0, 0, 896, 896);
  return (LAYER.cut[key] = c);
}
const isUnder = l => !l.top && l.slot !== 'head' && l.slot !== 'halo';       // glasses, bow ties: under the headset; hats: over the headband
// ---------- poses: her hand-painted pictures (sleep on a pillow, shy hands, coffee, wave + wink), fitted to the shared body ----------
const POSE = { imgs: {}, masks: {}, cut: {}, until: 0, name: null };
const poseImg = (store, key, file) => artImg(store, key, file);
function poseNow(t){
  const worn = window.PRESENT_WEAR ? (window.PRESENT_WEAR.costume || 'base') : (window.PET?.costume?.() || 'base');
  if (worn !== 'base' || COSTUME.tryOn) return null;                // full costumes keep their own look
  if (S.asleep) return 'sleep';
  if (POSE.name && now() < POSE.until) { if (POSE.name === 'shy' && S.talking) { POSE.name = null; return null; } return POSE.name; }
  POSE.name = null;
  // working quietly next to her. Not while music plays (it bops to the beat), and only after a calm few seconds, so it never flickers in and out
  const calm = S.focusIdle && !S.talking && !S.thinking && !window.PET?.musicPlaying?.() && !SHORT_MOODS.has(S.mood) && !keepOpen();
  if (!calm || t < S.actionT) POSE.calmAt = 0; else if (!POSE.calmAt) POSE.calmAt = t;
  if (calm && POSE.calmAt && t - POSE.calmAt > 2500) return 'coffee';
  return null;
}
function keepOpen(){ try { return typeof bubble !== 'undefined' && bubble.classList?.contains('show'); } catch { return false; } }
function setPose(name, ms){ POSE.name = name; POSE.until = now() + ms; }
// ---------- kisses: a shy blown kiss (quiet), and the BIG one that squishes against the whole screen ----------
function kissSound(vol = .1){ try { ac ||= new AudioContext(); const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(700, t); o.frequency.exponentialRampToValueAtTime(2300, t + .09); o.frequency.exponentialRampToValueAtTime(900, t + .16);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .2); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + .22); } catch (_) {} }
function blowKiss(){ if (S.asleep) { B.wakeMe?.(); S.asleep = false; S.slipT = 0; undim(); }
  setMood('shy', 3000); act('kiss'); speak(pick(['Mwah.', 'Mwah. Don\'t tell anyone.', 'Okay, just a little one. Mwah.']), 'shy', { important: true, soft: true }); window.PET?._bump?.(); }
function bigKiss(){ if (S.asleep) { B.wakeMe?.(); S.asleep = false; S.slipT = 0; undim(); }
  setMood('lovestruck', 4000); act('jump'); burst(['💖', '💋', '💗'], 14); B.bigKiss?.(); }
const pick = a => a[Math.floor(Math.random() * a.length)];
// coffee: the cup + hands lift to the mouth every few seconds, steam curls up between sips
const sipAt = t => { const c = (t % 5600) / 5600; if (c < .58 || c > .9) return 0; const q = (c - .58) / .32; return Math.sin(Math.min(1, q * 1.6) * Math.PI / 2) * (q > .7 ? 1 - (q - .7) / .3 : 1); };
// the cup and both hands as one picture (from her green-mannequin design), drawn over the normal buddy; it lifts and tips for a sip
function drawCup2(cup, t){
  const k = 800 / 512 * AK, X = -372 * AK - 192 * k, Y = -398 * AK - 192 * k, W = 896 * k, P = (px, py) => [X + px * k, Y + py * k];
  const sp = sipAt(t), [pcx, pcy] = P(405, 560);
  cx.save(); cx.translate(pcx - sp * 4 * k, pcy - sp * 16 * k); cx.rotate(-sp * .12); cx.translate(-pcx, -pcy); cx.drawImage(cup, X, Y, W, W);
  const [sx, sy] = P(405, 478), fade = 1 - Math.min(1, sp * 2.2);
  if (fade > .02) { cx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const ph = ((t / 2200) + i / 3) % 1, h = 52 * k * ph, a = Math.sin(ph * Math.PI) * .6 * fade, bx = sx + (i - 1) * 10 * k, by = sy - 4 * k - h * .2;
      cx.strokeStyle = `rgba(255,255,255,${a})`; cx.lineWidth = (7 - ph * 4) * k; cx.filter = 'blur(1px)';
      cx.beginPath(); cx.moveTo(bx, by);
      cx.bezierCurveTo(bx + Math.sin(t / 420 + i) * 7 * k, by - h * .35, bx - Math.sin(t / 520 + i * 2) * 7 * k, by - h * .7, bx + Math.sin(t / 380 + i) * 5 * k, by - h); cx.stroke(); }
    cx.filter = 'none'; }
  cx.restore();
}
function drawCoffee(t){
  const body = poseImg(POSE.imgs, 'coffee-body', 'poses/coffee-body.png'), cup = poseImg(POSE.imgs, 'coffee-cup', 'poses/coffee-cup.png'), mic = poseImg(POSE.imgs, 'coffee-mic', 'poses/coffee-mic.png');
  if (!body || !cup || !mic) return false;
  const k = 800 / 512 * AK, X = -372 * AK - 192 * k, Y = -398 * AK - 192 * k, W = 896 * k, P = (px, py) => [X + px * k, Y + py * k];
  cx.drawImage(tintedPose('coffee-body', body, 'coffee'), X, Y, W, W);
  for (const id of (window.PET?.layers?.() || [])) { const l = LAYER.specs[id], li = l && l.slot !== 'neck' && layerImg(id); if (li) cx.drawImage(li, X, Y, W, W); }   // she keeps her hat and glasses on while sipping
  const sp = sipAt(t), [pcx, pcy] = P(360, 600);
  cx.save(); cx.translate(pcx + sp * 3 * k, pcy - sp * 12 * k); cx.rotate(-sp * .17); cx.translate(-pcx, -pcy); cx.drawImage(cup, X, Y, W, W);
  // steam: three soft wisps rising from the coffee, fading while she sips
  const [sx, sy] = P(352, 552), fade = 1 - Math.min(1, sp * 2.2);
  if (fade > .02) { cx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const ph = ((t / 2200) + i / 3) % 1, h = 46 * k * ph, a = Math.sin(ph * Math.PI) * .6 * fade, bx = sx + (i - 1) * 9 * k, by = sy - 4 * k - h * .2;
      cx.strokeStyle = `rgba(255,255,255,${a})`; cx.lineWidth = (7 - ph * 4) * k; cx.filter = 'blur(1px)';
      cx.beginPath(); cx.moveTo(bx, by);
      cx.bezierCurveTo(bx + Math.sin(t / 420 + i) * 7 * k, by - h * .35, bx - Math.sin(t / 520 + i * 2) * 7 * k, by - h * .7, bx + Math.sin(t / 380 + i) * 5 * k, by - h); cx.stroke(); }
    cx.filter = 'none'; }
  cx.restore();
  cx.drawImage(tintedPose('coffee-mic', mic, 'coffee'), X, Y, W, W); return true;
}
function tintedPose(key, im, maskName){
  const mk = C.band !== CLASSIC_BAND && poseImg(POSE.masks, maskName, `poses/${maskName}-hs.png`); if (!mk) return im;
  const ck = key + '|' + C.band; return POSE.cut[ck] || (POSE.cut[ck] = (() => {
    const N = 896, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N);
    const l = document.createElement('canvas'); l.width = l.height = N; const q = l.getContext('2d');
    q.drawImage(im, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(mk, 0, 0, N, N);
    q.globalCompositeOperation = 'color'; q.fillStyle = C.band; q.fillRect(0, 0, N, N);
    q.globalCompositeOperation = 'screen'; q.globalAlpha = .38; q.fillRect(0, 0, N, N); q.globalCompositeOperation = 'lighten'; q.globalAlpha = .85; q.fillStyle = bandFloor(); q.fillRect(0, 0, N, N); q.fillStyle = C.band;
    q.globalCompositeOperation = 'destination-in'; q.globalAlpha = 1; q.drawImage(mk, 0, 0, N, N); q.drawImage(im, 0, 0, N, N); g.drawImage(l, 0, 0); return c; })());
}
function drawPose(name){
  if (name === 'coffee' && drawCoffee(now())) return true;
  const im = poseImg(POSE.imgs, name, `poses/${name}.png`); if (!im) return false;
  let pic = im; const mk = C.band !== CLASSIC_BAND && poseImg(POSE.masks, name, `poses/${name}-hs.png`);
  if (mk) { const key = name + '|' + C.band; pic = POSE.cut[key] || (POSE.cut[key] = (() => {
      const N = 896, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); g.drawImage(im, 0, 0, N, N);
      const l = document.createElement('canvas'); l.width = l.height = N; const q = l.getContext('2d');
      q.drawImage(im, 0, 0, N, N); q.globalCompositeOperation = 'destination-in'; q.drawImage(mk, 0, 0, N, N);
      q.globalCompositeOperation = 'color'; q.fillStyle = C.band; q.fillRect(0, 0, N, N);
      q.globalCompositeOperation = 'screen'; q.globalAlpha = .38; q.fillRect(0, 0, N, N); q.globalCompositeOperation = 'lighten'; q.globalAlpha = .85; q.fillStyle = bandFloor(); q.fillRect(0, 0, N, N); q.fillStyle = C.band;
      q.globalCompositeOperation = 'destination-in'; q.globalAlpha = 1; q.drawImage(mk, 0, 0, N, N); q.drawImage(im, 0, 0, N, N); g.drawImage(l, 0, 0); return c; })()); }
  const k = 800 / 512 * AK; cx.drawImage(pic, -372 * AK - 192 * k, -398 * AK - 192 * k, 896 * k, 896 * k); return true;
}
function drawArt(t){
  const tr = COSTUME.tryOn && now() < COSTUME.tryOn.until ? COSTUME.tryOn.id : null; if (COSTUME.tryOn && !tr) COSTUME.tryOn = null;
  const trL = tr && COSTUME.specs[tr]?.layerTry;                    // trying on a new layer from the studio
  const ov = window.PRESENT_WEAR;                                   // the presentation's wardrobe show
  const cid = ov ? (ov.costume && COSTUME.specs[ov.costume] ? ov.costume : (COSTUME.specs.base ? 'base' : null)) : trL ? 'base' : tr || window.PET?.costume?.() || null; if (cid !== COSTUME.on) wearCostume(cid);
  const cim = cid && costumeImg(cid);
  if (cim) {
    const k = 800 / 512 * AK, X = -372 * AK - 192 * k, Y = -398 * AK - 192 * k, W = 896 * k, body = costumeTinted(cid, cim);
    cx.drawImage(body, X, Y, W, W);
    if (cid === 'base') {
      const ids = ov ? (ov.layers || []) : trL ? [trL] : (window.PET?.layers?.() || []), ls = ids.map(id => LAYER.specs[id]).filter(Boolean);
      FACE.hideEyes = !!COSTUME.specs.base?.hideEyes || ls.some(l => l.hideEyes);
      const put = l => { const im = layerImg(l.id); if (im) cx.drawImage(im, X, Y, W, W); };
      ls.filter(isUnder).forEach(put);
      if (ls.length) { const f = bodyPart(body, 'front'); if (f) cx.drawImage(f, X, Y, W, W); }
      const over = ls.filter(l => !isUnder(l)); over.forEach(put);
      if (over.some(l => !l.top)) { const c2 = bodyPart(body, 'cups'); if (c2) cx.drawImage(c2, X, Y, W, W); }
    }
    drawGlows(t); return;
  }
  drawPlainArt(t);
}
function drawPlainArt(t){
  const s = 248 / 160 * AK * (800 / 512) * (160 / 248);       // 512-px image → head coords
  const k = 800 / 512 * AK, img = artCanvas();
  cx.drawImage(img, -372 * AK, -398 * AK, 512 * k, 512 * k);
  window.MAT?.overlay(cx, t, window.PET?.skin?.(), window.PET?.headsetStyle?.(), ART.hsFull.naturalWidth ? ART.hsFull : ART.hs, (layer, op, a = 1) => { cx.save(); cx.globalCompositeOperation = op; cx.globalAlpha = a; cx.drawImage(layer, -372 * AK, -398 * AK, 512 * k, 512 * k); cx.restore(); });
  drawGlows(t);
}
function drawGlows(t){
  // antenna tips light up while thinking or listening; the mic glows while it hears you
  const glow = S.thinking ? .5 + .5 * Math.sin(t / 130) : S.listening ? Math.min(1, .3 + S.level * 1.5) : 0;
  cx.save(); cx.globalCompositeOperation = 'lighter';
  if (glow) FACE.tips.forEach(([x, y], i) => { const a = S.thinking ? .5 + .5 * Math.sin(t / 130 + i * 1.3) : glow;
    const gg = cx.createRadialGradient(x, y, 0, x, y, 14); gg.addColorStop(0, `rgba(170,240,255,${.75 * a})`); gg.addColorStop(1, 'rgba(90,200,255,0)'); cx.fillStyle = gg; cx.beginPath(); cx.arc(x, y, 14, 0, 7); cx.fill(); });
  if (S.listening) { const [x, y] = FACE.mic, a = .35 + S.level * 1.2; const gg = cx.createRadialGradient(x, y, 0, x, y, 22); gg.addColorStop(0, `rgba(255,190,110,${Math.min(.8, a)})`); gg.addColorStop(1, 'rgba(255,140,60,0)'); cx.fillStyle = gg; cx.beginPath(); cx.arc(x, y, 22, 0, 7); cx.fill(); }
  cx.restore();
}
function realEye(e, ex, ey, big, t, shape){
  if (FACE.hideEyes) return;                                         // eyes are behind the costume's sunglasses
  const [x, y] = e.c, rx = e.rx * big, ry = e.ry * big;
  cx.save();                                                      // a soft inset shadow where the eye meets the head
  cx.fillStyle = 'rgba(6,30,110,.38)'; cx.filter = 'blur(1.6px)'; cx.beginPath(); cx.ellipse(x + .8, y + 1.6, rx + 1.4, ry + 1.6, 0, 0, 7); cx.fill(); cx.filter = 'none';
  const w = cx.createRadialGradient(x - rx * .35, y - ry * .45, ry * .1, x, y, ry * 1.05);  // glossy white
  w.addColorStop(0, '#ffffff'); w.addColorStop(.55, '#f3f6fb'); w.addColorStop(.85, '#d9e1ef'); w.addColorStop(1, '#b8c5dc');
  cx.fillStyle = w; cx.beginPath(); cx.ellipse(x, y, rx, ry, 0, 0, 7); cx.fill();
  cx.save(); cx.clip();
  const px = x + e.pupil[0] * big + ex, py = y + e.pupil[1] * big + ey, pr = e.pr * (S.mood === 'excited' ? 1.05 : 1) * big;
  cx.fillStyle = 'rgba(20,30,60,.25)'; cx.beginPath(); cx.arc(px + .6, py + 1.2, pr + .8, 0, 7); cx.fill();
  if (shape === 'star' || shape === 'heart') {                       // starstruck / lovestruck pupils
    const s2 = pr * (1.15 + Math.sin(t / 160) * .08); cx.save(); cx.translate(px, py); cx.fillStyle = shape === 'star' ? '#ffc21a' : '#ff3d7f'; cx.shadowColor = cx.fillStyle; cx.shadowBlur = 6; cx.beginPath();
    if (shape === 'star') for (let i = 0; i < 10; i++){ const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s2 * .45 : s2; cx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    else { cx.moveTo(0, s2 * .8); cx.bezierCurveTo(-s2 * 1.3, -s2 * .1, -s2 * .55, -s2 * 1.05, 0, -s2 * .35); cx.bezierCurveTo(s2 * .55, -s2 * 1.05, s2 * 1.3, -s2 * .1, 0, s2 * .8); }
    cx.fill(); cx.restore(); cx.restore(); cx.restore(); return;
  }
  const pg = cx.createRadialGradient(px - pr * .35, py - pr * .4, pr * .05, px, py, pr);  // glossy black pupil
  pg.addColorStop(0, '#5a5f70'); pg.addColorStop(.35, '#1a1c25'); pg.addColorStop(1, '#030306');
  cx.fillStyle = pg; cx.beginPath(); cx.arc(px, py, pr, 0, 7); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.95)'; cx.beginPath(); cx.ellipse(px + pr * .32, py - pr * .42, pr * .26, pr * .18, -.5, 0, 7); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.5)'; cx.beginPath(); cx.arc(px - pr * .38, py + pr * .38, pr * .09, 0, 7); cx.fill();
  if (S.mood === 'excited') { cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(px - pr * .3, py - pr * .1, pr * .12, 0, 7); cx.fill(); }
  const sh = cx.createLinearGradient(x, y - ry, x, y - ry * .2); sh.addColorStop(0, 'rgba(10,40,120,.22)'); sh.addColorStop(1, 'rgba(10,40,120,0)');   // upper-lid shade
  cx.fillStyle = sh; cx.fillRect(x - rx, y - ry, rx * 2, ry);
  cx.restore(); cx.restore();
}
function shutEye(e, happy){
  if (FACE.hideEyes) return;
  const [x, y] = e.c, w = e.rx * .9;
  cx.save(); cx.strokeStyle = '#0a1d5c'; cx.lineWidth = 3.4; cx.lineCap = 'round'; cx.shadowColor = 'rgba(255,255,255,.35)'; cx.shadowOffsetY = 1;
  cx.beginPath(); if (happy) { cx.moveTo(x - w, y + 4); cx.quadraticCurveTo(x, y - 10, x + w, y + 4); } else { cx.moveTo(x - w, y + 1); cx.quadraticCurveTo(x, y + 8, x + w, y + 1); }
  cx.stroke(); cx.restore();
}
function glossyBlob(x, y, rx, ry, fill){                            // the mouth: dark, glossy, slightly inset
  cx.save(); cx.fillStyle = 'rgba(255,255,255,.25)'; cx.beginPath(); cx.ellipse(x, y + 1.2, rx + .8, ry + .8, 0, 0, 7); cx.fill();
  const g = cx.createRadialGradient(x - rx * .3, y - ry * .4, 0, x, y, Math.max(rx, ry)); g.addColorStop(0, fill ? '#3a1622' : '#2b2f3d'); g.addColorStop(1, '#050409');
  cx.fillStyle = g; cx.beginPath(); cx.ellipse(x, y, rx, ry, 0, 0, 7); cx.fill();
  cx.fillStyle = 'rgba(255,255,255,.55)'; cx.beginPath(); cx.ellipse(x - rx * .3, y - ry * .45, rx * .28, ry * .16, -.3, 0, 7); cx.fill(); cx.restore();
}
// ---------- more human expressions ----------
// everyday: shy, giggle, hide, teary, beaming. special (won from blind boxes): starstruck, lovestruck, pout, smug, nervous, peekaboo, sob, mischief
const SPECIAL_EXPR = { starstruck: 'beaming', lovestruck: 'beaming', pout: 'worried', smug: 'happy', nervous: 'worried', peekaboo: 'shy', sob: 'teary', mischief: 'happy' };
const SHORT_MOODS = new Set(['shy', 'giggle', 'hide', 'teary', 'beaming', ...Object.keys(SPECIAL_EXPR)]);
function setMood(m, ms = 4500){
  if (!m) return; if (SPECIAL_EXPR[m] && !window.PET?.hasExpression?.(m)) m = SPECIAL_EXPR[m];   // locked → its everyday cousin
  if (m === 'shy' || m === 'hide' || m === 'peekaboo') setPose('shy', 2600);                 // hands over the eyes
  S.mood = m; S.moodUntil = SHORT_MOODS.has(m) ? now() + ms : 0; S.moodT0 = now();
}
const skinTone = () => { if (COSTUME.on) return COSTUME.specs[COSTUME.on]?.tone || '#2480ed'; const s = window.PET?.skin?.(); return s ? (SKIN_COLORS[s.base] || s.base || '#2f6ff0') : '#2f6ff0'; };
function lid(e, frac, tilt = 0){
  if (FACE.hideEyes) return;                                    // a lid (in the body colour) closing over the top of an eye
  const [x, y] = e.c; cx.save(); cx.beginPath(); cx.ellipse(x, y, e.rx + 1.5, e.ry + 1.5, 0, 0, 7); cx.clip();
  const g = cx.createLinearGradient(x, y - e.ry, x, y - e.ry + e.ry * 2 * frac); g.addColorStop(0, skinTone()); g.addColorStop(1, skinTone());
  cx.fillStyle = g; cx.translate(x, y); cx.rotate(tilt); cx.fillRect(-e.rx - 3, -e.ry - 3, (e.rx + 3) * 2, e.ry * 2 * frac + 3);
  cx.strokeStyle = '#0a1d5c'; cx.lineWidth = 2.4; cx.beginPath(); cx.moveTo(-e.rx - 2, -e.ry + e.ry * 2 * frac); cx.lineTo(e.rx + 2, -e.ry + e.ry * 2 * frac); cx.stroke(); cx.restore();
}
function blush(alpha = .5, big = 1){ cx.save(); cx.filter = 'blur(2.5px)'; cx.fillStyle = `rgba(255,105,160,${alpha})`;
  [[FACE.L.c[0] - 6, 20], [FACE.R.c[0] + 10, 18]].forEach(([x, y]) => { cx.beginPath(); cx.ellipse(x, y, 8 * big, 4.6 * big, 0, 0, 7); cx.fill(); }); cx.restore(); }
function tearDrops(t, heavy){
  [FACE.L, FACE.R].forEach((e, i) => { const [x, y] = e.c, bx = x + (i ? e.rx * .35 : -e.rx * .2), by = y + e.ry * .85;
    cx.save(); cx.fillStyle = 'rgba(150,220,255,.85)'; cx.beginPath(); cx.ellipse(x, y + e.ry * .7, e.rx * .8, e.ry * .22, 0, 0, 7); cx.fill();   // welling up
    const n = heavy ? 3 : 1; for (let k = 0; k < n; k++){ const ph = ((t / (heavy ? 420 : 900)) + k / n + i * .37) % 1, dy = ph * (heavy ? 46 : 30);
      cx.globalAlpha = 1 - ph * .7; cx.fillStyle = '#a8e4ff'; cx.beginPath(); cx.moveTo(bx, by + dy - 5); cx.quadraticCurveTo(bx + 3.5, by + dy + 2, bx, by + dy + 4); cx.quadraticCurveTo(bx - 3.5, by + dy + 2, bx, by + dy - 5); cx.fill(); }
    if (heavy) { cx.globalAlpha = .55; cx.fillStyle = '#a8e4ff'; cx.fillRect(bx - 2, by, 4, 40); }
    cx.restore(); });
}
function handsOverEyes(t, which){                                   // hiding / peekaboo with the real hand sticker
  const img = HANDS.five; if (!img?.complete || !img.naturalWidth) return;
  const h = R * .95, w = h * img.naturalWidth / img.naturalHeight;
  [['L', -1], ['R', 1]].forEach(([k, s2]) => { if (which && which !== k) return; const e = FACE[k];
    cx.save(); cx.translate(e.c[0] + s2 * 2, e.c[1] + 6 + Math.sin(t / 260 + s2) * 1.2); cx.rotate(s2 * .18); if (s2 < 0) cx.scale(-1, 1);
    cx.shadowColor = 'rgba(0,15,60,.35)'; cx.shadowBlur = 5; cx.shadowOffsetY = 2; cx.drawImage(img, -w / 2, -h / 2, w, h); cx.restore(); });
}
function sparkles(t, n = 4, col = '255,230,140'){ for (let i = 0; i < n; i++){ const a = t / 700 + i * 6.283 / n, r = R * 1.18, k = .5 + .5 * Math.sin(t / 180 + i * 2);
  const x = Math.cos(a) * r, y = Math.sin(a) * r * .75 - R * .1; cx.fillStyle = `rgba(${col},${k})`; cx.beginPath(); for (let j = 0; j < 8; j++){ const q = j * Math.PI / 4, l = j % 2 ? 1.3 : 4; cx.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); } cx.fill(); } }
function floatHearts(t){ for (let i = 0; i < 3; i++){ const ph = (t / 1400 + i / 3) % 1; cx.save(); cx.globalAlpha = 1 - ph; cx.font = `${12 + ph * 6}px "Segoe UI Emoji",sans-serif`;
  cx.fillText('💗', R * (.55 + i * .15) + Math.sin(t / 300 + i) * 4, -R * .6 - ph * 40); cx.restore(); } }
// returns true when it drew the whole face for this mood
function drawExpression(t){
  const m = S.mood, [mx, my] = FACE.mouth, E = FACE;
  const smile = (w = 9, open = 1) => { cx.save(); const g = cx.createLinearGradient(mx, my - 4, mx, my + 10); g.addColorStop(0, '#2a1220'); g.addColorStop(1, '#050409');
    cx.fillStyle = g; cx.beginPath(); cx.moveTo(mx - w, my - 3); cx.quadraticCurveTo(mx, my + 9 + open * 3, mx + w, my - 3); cx.quadraticCurveTo(mx, my + 1, mx - w, my - 3); cx.fill();
    cx.fillStyle = '#ff6b8b'; cx.beginPath(); cx.ellipse(mx, my + 3 + open * 2, w * .35, 1.8 + open * .6, 0, 0, 7); cx.fill(); cx.restore(); };
  const wavy = (w = 7) => { cx.save(); cx.strokeStyle = '#0a0612'; cx.lineWidth = 2.6; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(mx - w, my);
    for (let i = 1; i <= 4; i++) cx.quadraticCurveTo(mx - w + (i - .5) * w / 2, my + (i % 2 ? -2.5 : 2.5), mx - w + i * w / 2, my); cx.stroke(); cx.restore(); };
  const brows = (tiltL, tiltR, up = 0) => { cx.save(); cx.strokeStyle = '#0a1d5c'; cx.lineWidth = 3.2; cx.lineCap = 'round';
    [[E.L, tiltL], [E.R, tiltR]].forEach(([e, tl]) => { const [x, y] = e.c, top = y - e.ry - 5 - up; cx.beginPath(); cx.moveTo(x - 9, top + tl); cx.lineTo(x + 9, top - tl); cx.stroke(); }); cx.restore(); };
  switch (m) {
    case 'shy': realEye(E.L, -4, 5, .96, t); realEye(E.R, -4, 5, .96, t); lid(E.L, .38); lid(E.R, .38); blush(.65, 1.25); wavy(5); return true;
    case 'giggle': shutEye(E.L, true); shutEye(E.R, true); blush(.5); glossyBlob(mx, my + 1, 6.5, 4.5 + Math.abs(Math.sin(t / 90)) * 3, true);
      cx.save(); cx.font = 'bold 11px system-ui'; cx.fillStyle = '#fff'; cx.globalAlpha = .9; cx.fillText('hehe', R * .62, -R * .55 + Math.sin(t / 120) * 3); cx.restore(); return true;
    case 'hide': glossyBlob(mx, my, 3.2, 3.8); handsOverEyes(t); return true;
    case 'peekaboo': realEye(E.L, 2, 0, 1.05, t); handsOverEyes(t, 'R'); smile(7, .6); blush(.35); return true;
    case 'teary': realEye(E.L, 0, 3, 1.04, t); realEye(E.R, 0, 3, 1.04, t); tearDrops(t, false); brows(3, -3); wavy(6); return true;
    case 'sob': if (!FACE.hideEyes) [E.L, E.R].forEach((e, i) => { const [x, y] = e.c; cx.save(); cx.strokeStyle = '#0a1d5c'; cx.lineWidth = 3.4; cx.lineCap = 'round';
        cx.beginPath(); cx.moveTo(x - 9, y - 6); cx.lineTo(x + (i ? -1 : 1) * 2, y); cx.lineTo(x - 9, y + 6); cx.stroke(); cx.restore(); });
      tearDrops(t, true); glossyBlob(mx, my + 2, 7, 6 + Math.abs(Math.sin(t / 110)) * 2, true); return true;
    case 'beaming': realEye(E.L, 0, -1, 1.1, t); realEye(E.R, 0, -1, 1.1, t); blush(.55, 1.1); smile(11, 1.2); sparkles(t, 5); return true;
    case 'starstruck': realEye(E.L, 0, 0, 1.1, t, 'star'); realEye(E.R, 0, 0, 1.1, t, 'star'); smile(10, 1.3); sparkles(t, 6); return true;
    case 'lovestruck': realEye(E.L, 0, 0, 1.08, t, 'heart'); realEye(E.R, 0, 0, 1.08, t, 'heart'); blush(.6, 1.2); smile(9, .9); floatHearts(t); return true;
    case 'pout': realEye(E.L, 4, 0, 1, t); realEye(E.R, 4, 0, 1, t); brows(-3, 3); cx.save(); cx.fillStyle = 'rgba(255,255,255,.12)';
      [[E.L.c[0] - 8, 24], [E.R.c[0] + 12, 22]].forEach(([x, y]) => { cx.beginPath(); cx.arc(x, y, 10, 0, 7); cx.fill(); }); cx.restore(); blush(.45, 1.3); glossyBlob(mx + 2, my + 1, 3, 2.6); return true;
    case 'smug': realEye(E.L, 5, 1, 1, t); realEye(E.R, 5, 1, 1, t); lid(E.L, .48, -.08); lid(E.R, .48, .08);
      cx.save(); cx.strokeStyle = '#0a0612'; cx.lineWidth = 3; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(mx - 7, my + 1); cx.quadraticCurveTo(mx + 1, my + 5, mx + 9, my - 4); cx.stroke(); cx.restore(); return true;
    case 'nervous': realEye(E.L, Math.sin(t / 90) * 3, 0, .98, t); realEye(E.R, Math.sin(t / 90) * 3, 0, .98, t); brows(3, -3); wavy(8);
      cx.save(); cx.fillStyle = '#a8e4ff'; const sy = -R * .55 + (t / 30 % 14); cx.beginPath(); cx.moveTo(R * .55, sy - 6); cx.quadraticCurveTo(R * .55 + 5, sy + 3, R * .55, sy + 6); cx.quadraticCurveTo(R * .55 - 5, sy + 3, R * .55, sy - 6); cx.fill(); cx.restore(); return true;
    case 'mischief': realEye(E.L, 3, 0, 1, t); realEye(E.R, 3, 0, 1, t); lid(E.L, .42, .12); lid(E.R, .42, -.12); brows(-3, 3, -2); smile(10, .4); sparkles(t, 2, '200,160,255'); return true;
  }
  return false;
}
function drawRealFace(t){
  if (S.moodUntil && now() > S.moodUntil) { S.moodUntil = 0; S.mood = 'happy'; }
  if (!S.asleep && drawExpression(t)) return;
  if (t > S.nextBlink) { S.blinkAt = t; S.nextBlink = t + 2200 + Math.random() * 3500; }
  const blink = t - S.blinkAt < 130, m = S.mood, a = t < S.actionT ? S.action : null;
  const ex = Math.max(-1, Math.min(1, S.look.x)) * 4.5, ey = Math.max(-1, Math.min(1, S.look.y)) * 4 + (S.thinking ? -4 : 0);
  const special = S.dizzy > t ? 'swirl' : S.eyeStyle && S.eyeUntil > t ? S.eyeStyle : null;
  [['L', -1], ['R', 1]].forEach(([k, side]) => {
    const e = FACE[k], big = m === 'excited' ? 1.08 : m === 'curious' && side === 1 ? 1.07 : 1;
    if (special && !S.asleep) { if (FACE.hideEyes) return; realEye(e, 0, 0, 1, t); return window.PET?.drawEye(cx, special, e.c[0], e.c[1], t); }
    const shut = S.asleep || blink || (a === 'wink' && side === 1);
    if (shut) return shutEye(e, false);
    if (m === 'happy' && (a === 'wave' || a === 'cheer') || m === 'proud' && side === 1) return shutEye(e, true);
    realEye(e, ex, ey, big, t);
  });
  if (m === 'worried' || m === 'focused' || m === 'confused') {
    cx.save(); cx.strokeStyle = '#0a1d5c'; cx.lineWidth = 3.4; cx.lineCap = 'round';
    [['L', -1], ['R', 1]].forEach(([k, s2]) => { const [x, y] = FACE[k].c, top = y - FACE[k].ry - 5, tilt = m === 'worried' ? -s2 * 3.5 : m === 'focused' ? s2 * 3.5 : (s2 === 1 ? -4 : 2);
      cx.beginPath(); cx.moveTo(x - 9, top + tilt); cx.lineTo(x + 9, top - tilt); cx.stroke(); }); cx.restore();
  }
  if (m === 'happy' || m === 'proud' || m === 'excited') { cx.save(); cx.filter = 'blur(2.5px)'; cx.fillStyle = 'rgba(255,120,170,.45)';
    [[FACE.L.c[0] - 6, 20], [FACE.R.c[0] + 10, 18]].forEach(([x, y]) => { cx.beginPath(); cx.ellipse(x, y, 8, 4.5, 0, 0, 7); cx.fill(); }); cx.restore(); }
  const [mx, my] = FACE.mouth, open = S.talking ? .25 + S.mouth * .9 : 0;
  if (S.asleep) { const z = 2.6 + Math.sin(t / 650) * 1.2; glossyBlob(mx, my, z, z * .85); }
  else if (S.talking) { glossyBlob(mx, my, 5.5 + open * 3, 2.5 + open * 7.5, true);
    if (open > .45) { cx.save(); cx.fillStyle = '#ff6b8b'; cx.beginPath(); cx.ellipse(mx, my + open * 4.5, 3.8, 2.4, 0, 0, 7); cx.fill(); cx.restore(); } }
  else if (m === 'happy' || m === 'excited' || m === 'proud' || a === 'wave' || a === 'cheer') {
    cx.save(); const g = cx.createLinearGradient(mx, my - 4, mx, my + 8); g.addColorStop(0, '#2a1220'); g.addColorStop(1, '#050409');
    cx.fillStyle = 'rgba(255,255,255,.25)'; cx.beginPath(); cx.moveTo(mx - 9, my - 2); cx.quadraticCurveTo(mx, my + 11, mx + 9, my - 2); cx.closePath(); cx.fill();
    cx.fillStyle = g; cx.beginPath(); cx.moveTo(mx - 9, my - 3); cx.quadraticCurveTo(mx, my + 10, mx + 9, my - 3); cx.quadraticCurveTo(mx, my + 1, mx - 9, my - 3); cx.fill();
    cx.fillStyle = '#ff6b8b'; cx.beginPath(); cx.ellipse(mx, my + 4.5, 3, 1.6, 0, 0, 7); cx.fill(); cx.restore(); }
  else if (m === 'worried' || m === 'confused') { cx.save(); cx.strokeStyle = '#0a0612'; cx.lineWidth = 3; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(mx - 7, my + 2); cx.quadraticCurveTo(mx - 3, my - 3, mx, my + 1); cx.quadraticCurveTo(mx + 4, my + 4, mx + 7, my - 1); cx.stroke(); cx.restore(); }
  else glossyBlob(mx, my, 4.6, 5.7);                                // the signature little "o"
  if (m === 'confused' && !S.talking) { cx.font = 'bold 22px system-ui'; cx.fillStyle = '#ffd84d'; cx.fillText('?', R * .7, -R * .75); }
}
const EDGE = document.createElement('canvas'), EX = EDGE.getContext('2d');
function bevel(){
  if (!window.PET?.isWearing?.()) return;
  if (EDGE.width !== LAY.width || EDGE.height !== LAY.height) { EDGE.width = LAY.width; EDGE.height = LAY.height; }
  const d = Math.max(1, window.devicePixelRatio || 1), W = LAY.width, H = LAY.height;
  const pass = (col, dx, dy, blur) => {
    EX.setTransform(1, 0, 0, 1, 0, 0); EX.globalCompositeOperation = 'source-over'; EX.clearRect(0, 0, W, H);
    EX.fillStyle = col; EX.fillRect(0, 0, W, H);
    EX.globalCompositeOperation = 'destination-out'; EX.filter = `blur(${blur * d}px)`; EX.drawImage(LAY, dx * d, dy * d); EX.filter = 'none';
    LX.save(); LX.setTransform(1, 0, 0, 1, 0, 0); LX.globalCompositeOperation = 'source-atop'; LX.drawImage(EDGE, 0, 0); LX.restore(); };
  pass('rgba(0,12,45,.55)', -2.2, -2.6, 2.4);                       // shade where the light can't reach
  pass('rgba(255,255,255,.55)', 1.6, 2, 1.6);                       // a glossy rim on the lit side
}
// outfits drawn on a layer, then lit like the 3D render: light from the top left, shade bottom right, a soft contact shadow
const LAY = document.createElement('canvas'), LX = LAY.getContext('2d');
function drawLit(fn){
  if (LAY.width !== cv.width || LAY.height !== cv.height) { LAY.width = cv.width; LAY.height = cv.height; }
  LX.setTransform(1, 0, 0, 1, 0, 0); LX.clearRect(0, 0, LAY.width, LAY.height);
  const T = cx.getTransform(); LX.setTransform(T); fn(LX);
  LX.globalCompositeOperation = 'source-atop';
  const g = LX.createRadialGradient(-R * .55, -R * 1.25, R * .05, -R * .1, -R * .3, R * 2);
  g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(.3, 'rgba(255,255,255,.12)'); g.addColorStop(.6, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,10,40,.4)');
  LX.fillStyle = g; LX.fillRect(-R * 3, -R * 3, R * 6, R * 6); LX.globalCompositeOperation = 'source-over';
  bevel();                                                        // rounded edges: light on the top left, shade on the bottom right
  cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); const d = Math.max(1, window.devicePixelRatio || 1);
  cx.shadowColor = 'rgba(0,15,60,.45)'; cx.shadowBlur = 5 * d; cx.shadowOffsetX = 1.5 * d; cx.shadowOffsetY = 3 * d; cx.drawImage(LAY, 0, 0); cx.restore();
}
function drawAntenna(t){
  const sway = S.antA * .5 + Math.sin(t / 900) * .04, droop = S.asleep ? .35 : 0;
  const nodes = [[-.62, 34], [-.98, 42], [-1.32, 30]];          // angles (radians, up-right side) and lengths
  nodes.forEach(([ang, len], i) => {
    const a2 = ang + sway * (1 + i * .3) + droop;
    const x0 = Math.cos(a2) * (R - 6), y0 = Math.sin(a2) * (R - 6), x1 = Math.cos(a2) * (R + len), y1 = Math.sin(a2) * (R + len);
    const nx = -Math.sin(a2), ny = Math.cos(a2);
    cx.fillStyle = C.blue2; cx.beginPath(); cx.moveTo(x0 + nx * 6, y0 + ny * 6); cx.lineTo(x1 + nx * 1.5, y1 + ny * 1.5); cx.lineTo(x1 - nx * 1.5, y1 - ny * 1.5); cx.lineTo(x0 - nx * 6, y0 - ny * 6); cx.fill();
    const glow = S.thinking ? .5 + .5 * Math.sin(t / 130 + i * 1.3) : S.listening ? S.level : 0;
    const g = cx.createRadialGradient(x1 - 2, y1 - 2, 1, x1, y1, 8); g.addColorStop(0, glow ? '#e8fbff' : '#bfe3ff'); g.addColorStop(1, glow ? '#5fd4ff' : C.blue);
    if (glow) { cx.shadowColor = '#7ae3ff'; cx.shadowBlur = 14 * glow; }
    cx.fillStyle = g; cx.beginPath(); cx.arc(x1, y1, 7, 0, 7); cx.fill(); cx.shadowBlur = 0;
  });
}
function drawHead(){
  const g = cx.createRadialGradient(-R * .35, -R * .42, R * .08, 0, 0, R * 1.05);
  g.addColorStop(0, '#bfe2ff'); g.addColorStop(.28, '#4f95ff'); g.addColorStop(.75, C.blue); g.addColorStop(1, C.blue2);
  cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, R, 0, 7); cx.fill();
  cx.fillStyle = '#ffffff70'; cx.beginPath(); cx.ellipse(-R * .38, -R * .55, R * .26, R * .13, -.55, 0, 7); cx.fill();
  cx.fillStyle = '#ffffff30'; cx.beginPath(); cx.ellipse(R * .5, R * .5, R * .2, R * .08, -.8, 0, 7); cx.fill();
}
function drawFace(t){
  if (t > S.nextBlink) { S.blinkAt = t; S.nextBlink = t + 2200 + Math.random() * 3500; }
  const blink = t - S.blinkAt < 130, m = S.mood, a = t < S.actionT ? S.action : null;
  const ex = Math.max(-1, Math.min(1, S.look.x)) * 7, ey = Math.max(-1, Math.min(1, S.look.y)) * 6 + (S.thinking ? -6 : 0);
  const eyeY = -R * .12, gap = R * .27;
  const special = S.dizzy > t ? 'swirl' : S.eyeStyle && S.eyeUntil > t ? S.eyeStyle : null;
  if (special && !S.asleep) [-1, 1].forEach(s => window.PET?.drawEye(cx, special, s * gap, eyeY, t));
  else [-1, 1].forEach(s => {
    const x = s * gap, big = m === 'excited' ? 1.12 : m === 'curious' && s === 1 ? 1.1 : 1;
    const shut = S.asleep || blink || (a === 'wink' && s === 1);
    if (shut || m === 'happy' && (a === 'wave' || a === 'cheer') || m === 'proud' && s === 1){
      cx.strokeStyle = C.ink; cx.lineWidth = 4; cx.lineCap = 'round'; cx.beginPath();
      if (S.asleep || blink) { cx.moveTo(x - 11, eyeY + 2); cx.quadraticCurveTo(x, eyeY + 8, x + 11, eyeY + 2); }
      else { cx.moveTo(x - 11, eyeY + 4); cx.quadraticCurveTo(x, eyeY - 9, x + 11, eyeY + 4); }
      cx.stroke(); return;
    }
    cx.fillStyle = '#fff'; cx.beginPath(); cx.ellipse(x, eyeY, 15 * big, 17 * big, 0, 0, 7); cx.fill();
    cx.strokeStyle = '#0d47c955'; cx.lineWidth = 1.5; cx.stroke();
    const pr = m === 'excited' ? 8.5 : 7.5;
    cx.fillStyle = C.ink; cx.beginPath(); cx.arc(x + ex, eyeY + ey + 2, pr, 0, 7); cx.fill();
    cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x + ex + 2.8, eyeY + ey - 1.5, 2.6, 0, 7); cx.fill();
    if (m === 'excited') { cx.beginPath(); cx.arc(x + ex - 2.5, eyeY + ey + 4, 1.2, 0, 7); cx.fill(); }
  });
  // brows for worried / focused / confused
  if (m === 'worried' || m === 'focused' || m === 'confused'){
    cx.strokeStyle = C.ink; cx.lineWidth = 3.5; cx.lineCap = 'round';
    [-1, 1].forEach(s => { cx.beginPath(); const tilt = m === 'worried' ? -s * 4 : m === 'focused' ? s * 4 : (s === 1 ? -5 : 2);
      cx.moveTo(s * gap - 10, eyeY - 24 + tilt); cx.lineTo(s * gap + 10, eyeY - 24 - tilt); cx.stroke(); });
  }
  // cheeks
  if (m === 'happy' || m === 'proud' || m === 'excited') { cx.fillStyle = '#ff7fb455'; [-1, 1].forEach(s => { cx.beginPath(); cx.ellipse(s * R * .5, R * .2, 9, 5, 0, 0, 7); cx.fill(); }); }
  // mouth
  const my = R * .3, open = S.talking ? .25 + S.mouth * .9 : 0;
  cx.fillStyle = C.ink; cx.strokeStyle = C.ink; cx.lineWidth = 3.5; cx.lineCap = 'round';
  if (S.asleep) { const s = 3 + Math.sin(t / 650) * 1.5; cx.beginPath(); cx.ellipse(0, my, s, s * .8, 0, 0, 7); cx.fill(); }
  else if (S.talking) { cx.beginPath(); cx.ellipse(0, my, 7 + open * 4, 2 + open * 9, 0, 0, 7); cx.fill();
    if (open > .45) { cx.fillStyle = '#ff6b8b'; cx.beginPath(); cx.ellipse(0, my + open * 5, 5, 3, 0, 0, 7); cx.fill(); } }
  else if (m === 'happy' || m === 'excited' || m === 'proud' || (a === 'wave' || a === 'cheer')) { cx.beginPath(); cx.moveTo(-11, my - 3); cx.quadraticCurveTo(0, my + 11, 11, my - 3); cx.closePath(); cx.fill(); }
  else if (m === 'worried' || m === 'confused') { cx.beginPath(); cx.moveTo(-8, my + 2); cx.quadraticCurveTo(-3, my - 3, 0, my + 1); cx.quadraticCurveTo(4, my + 4, 8, my - 1); cx.stroke(); }
  else { cx.beginPath(); cx.ellipse(0, my, 5.5, 6.5, 0, 0, 7); cx.fill(); }   // the signature little "o"
  if (m === 'confused' && !S.talking) { cx.font = 'bold 22px system-ui'; cx.fillStyle = '#ffd84d'; cx.fillText('?', R * .7, -R * .75); }
}
function drawHeadset(t){
  const slip = S.asleep ? 1 : S.slip;                 // when napping the headset slides down around the neck
  cx.save(); cx.translate(0, slip * 34); cx.rotate(slip * .18);
  // band
  cx.lineCap = 'round';
  cx.strokeStyle = C.band2; cx.lineWidth = 13; cx.beginPath(); cx.arc(0, 4, R + 4, Math.PI * 1.04, Math.PI * 1.96); cx.stroke();
  cx.strokeStyle = C.band; cx.lineWidth = 8; cx.beginPath(); cx.arc(0, 4, R + 4, Math.PI * 1.06, Math.PI * 1.94); cx.stroke();
  cx.strokeStyle = '#ffffff22'; cx.lineWidth = 2; cx.beginPath(); cx.arc(0, 1, R + 5, Math.PI * 1.25, Math.PI * 1.6); cx.stroke();
  // ear cups
  [-1, 1].forEach(s => {
    const x = s * (R + 2), y = 6;
    cx.fillStyle = C.cup; cx.beginPath(); cx.ellipse(x, y, 15, 24, 0, 0, 7); cx.fill();
    const rg = cx.createLinearGradient(x - 10, y - 20, x + 10, y + 20); rg.addColorStop(0, '#f2f4f8'); rg.addColorStop(.5, C.ring); rg.addColorStop(1, '#8e94a3');
    cx.strokeStyle = rg; cx.lineWidth = 4.5; cx.beginPath(); cx.ellipse(x + s * 3, y, 10, 18, 0, 0, 7); cx.stroke();
    cx.fillStyle = '#3c4152'; cx.beginPath(); cx.ellipse(x + s * 3, y, 6, 12, 0, 0, 7); cx.fill();
  });
  // mic boom from the left cup to the front, orange foam tip
  const lv = S.listening ? S.level : 0;
  cx.strokeStyle = C.band2; cx.lineWidth = 4.5; cx.beginPath(); cx.moveTo(-R - 4, 22); cx.quadraticCurveTo(-R + 2, R * .72, -R * .42, R * .62); cx.stroke();
  if (lv || S.listening) { cx.shadowColor = '#ffb36b'; cx.shadowBlur = 8 + lv * 22; }
  const fg = cx.createRadialGradient(-R * .42, R * .6, 1, -R * .38, R * .62, 11); fg.addColorStop(0, '#ffb066'); fg.addColorStop(1, C.foam);
  cx.fillStyle = fg; cx.beginPath(); cx.ellipse(-R * .36, R * .62, 11 + lv * 2, 7.5 + lv * 2, -.15, 0, 7); cx.fill(); cx.shadowBlur = 0;
  cx.restore();
}
const HANDS = {}; ['five', 'fist', 'ok', 'shaka', 'point', 'offer', 'spread', 'walk'].forEach(n => { const i = new Image(); i.src = `hands/${n}.png`; HANDS[n] = i; });
window.HANDPOS = { x: HX + R + 16, y: HY + 4 };
// Each gesture is placed the way a real hand would make it. Rule: the wrist (cuff) points DOWN, as if an arm came up from
// below; the hand sits where the gesture means something. rot turns the sticker so its cuff ends up at the bottom.
//   five   wave / hi      beside the head on the right, palm out, waving from the wrist
//   ok     agree          beside the cheek on the right
//   fist   cheer          raised above the head on the right, pumping (sticker's cuff is on its right → turn 90°)
//   shaka  cool / love    beside the head, thumb out, pinky up (cuff on its right → turn 90°)
//   point  show           upper left, finger up toward the speech bubble (cuff on its left → turn −90°)
//   offer  offer help     held out in front, below the chin, palm up
//   spread dance / shrug  jazz hands: one on each side, fingers up
const HAND_POSE = {                       // dx, dy = where the WRIST is (× head radius); rot turns the cuff to the bottom
  five:   { dx: 1.22, dy: 0.22,  rot: 0,                  h: 0.92, anim: 'wave' },
  ok:     { dx: 1.24, dy: 0.50,  rot: -0.08,              h: 0.88, anim: 'bob' },
  fist:   { dx: 1.02, dy: -0.40, rot: Math.PI / 2,        h: 0.74, anim: 'pump' },
  shaka:  { dx: 1.26, dy: 0.34,  rot: Math.PI / 2,        h: 0.80, anim: 'shake' },
  point:  { dx: -1.12, dy: -0.05, rot: -Math.PI / 2 + 0.4, h: 0.80, anim: 'bob', mirror: false },
  offer:  { dx: 0.72, dy: 0.98,  rot: 0.3,                h: 0.62, anim: 'bob', center: true },
  spread: { dx: 1.24, dy: 0.30,  rot: Math.PI / 2 - 0.3,  h: 0.84, anim: 'jazz', both: true },
};
function drawHand(x, y, t){
  const g = S.gesture || 'five', img = HANDS[g], P = HAND_POSE[g] || HAND_POSE.five;
  if (!img?.complete || !img.naturalWidth) return drawHandSimple(x, y, t);
  const k = Math.min(1, S.hand * 1.3), h = R * P.h, w = h * img.naturalWidth / img.naturalHeight;
  const turned = Math.abs(Math.sin(P.rot)) > .7, vert = turned ? w : h;      // height once turned upright
  const one = (side) => {
    const ph = side > 0 ? 0 : 1.5;
    let anim = 0, lift = 0;
    if (P.anim === 'wave') anim = Math.sin(t / 110) * .42;                      // waves from the wrist
    if (P.anim === 'pump') lift = Math.abs(Math.sin(t / 120)) * 10;             // fist pump
    if (P.anim === 'shake') anim = Math.sin(t / 70) * .2;                       // hang-loose wiggle
    if (P.anim === 'jazz') { anim = Math.sin(t / 80 + ph) * .22; lift = Math.abs(Math.sin(t / 160 + ph)) * 4; }
    if (P.anim === 'bob') lift = Math.sin(t / 300) * 1.5;
    const wx = x + R * P.dx * side, wy = y + R * P.dy - lift + (1 - k) * 16;    // the wrist
    const sc = .6 + .4 * k;
    cx.save(); cx.globalAlpha = k; cx.translate(wx, wy); if (side < 0) cx.scale(-1, 1);
    cx.rotate(anim); cx.scale(sc, sc);
    if (!P.center) cx.translate(0, -vert * .46);                               // the hand rises from the wrist
    cx.rotate(P.rot);
    cx.shadowColor = 'rgba(0,15,60,.35)'; cx.shadowBlur = 6; cx.shadowOffsetY = 3;
    cx.drawImage(img, -w / 2, -h / 2, w, h); cx.restore();
    if (side > 0) window.HANDPOS = { x: wx, y: wy - (P.center ? 0 : vert * .46) };
  };
  one(1); if (P.both) one(-1);                                                  // point has a negative dx: it sits on the left
}
function drawWalkHand(x, y, t){                                                  // little finger-walk under it while it strolls
  const img = HANDS.walk; if (!img?.complete || !img.naturalWidth) return;
  const h = 30, w = h * img.naturalWidth / img.naturalHeight;
  cx.save(); cx.translate(x + 6, y + R + 4); cx.rotate(Math.sin(t / 95) * .18); cx.scale(S.walking < 0 ? -1 : 1, 1);
  cx.shadowColor = 'rgba(0,15,60,.35)'; cx.shadowBlur = 5; cx.shadowOffsetY = 2; cx.drawImage(img, -w / 2, -h / 2, w, h); cx.restore();
}
function drawHandSimple(x, y, t){
  cx.save(); cx.globalAlpha = Math.min(1, S.hand * 1.4);
  const hx = x + R + 14, hy = y - 8 - S.hand * 18 + Math.sin(t / 90) * 2, r = Math.sin(t / 110) * .5;
  cx.translate(hx, hy); cx.rotate(r);
  const g = cx.createRadialGradient(-4, -5, 1, 0, 0, 15); g.addColorStop(0, '#bfe2ff'); g.addColorStop(1, C.blue);
  cx.fillStyle = g; cx.beginPath(); cx.arc(0, 0, 13, 0, 7); cx.fill();
  [-1.2, -.5, .2, .9].forEach(a => { cx.beginPath(); cx.ellipse(Math.cos(a - 1.6) * 14, Math.sin(a - 1.6) * 14, 4.5, 7, a, 0, 7); cx.fill(); });
  cx.restore();
}
function drawFX(t){
  cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (let i = S.fx.length - 1; i >= 0; i--){ const f = S.fx[i];
    f.x += f.vx; f.y += f.vy; f.vy += f.g; f.life -= f.slow ? .006 : .014;
    cx.save(); cx.globalAlpha = Math.max(0, f.life); cx.translate(f.x, f.y); cx.rotate(f.rot);
    cx.font = `${f.slow ? 'bold ' : ''}${f.size}px "Segoe UI Emoji",system-ui`; cx.fillStyle = '#d6e7ff'; cx.fillText(f.ch, 0, 0); cx.restore();
    if (f.life <= 0 || f.y > 240) S.fx.splice(i, 1); }
}

// ---------- bubble ----------
let hideT = null, typeT = null, sticky = false;
// While a question is with your Mind, play reactions don't wipe the "thinking" bubble:
// they appear as an extra line under it, and the bubble goes back to "thinking" until the answer arrives.
let pending = 0, thinkingHTML = '', noteT = null;
const THINKING = '<span class="tag q">🧠 thinking about your question</span><br><span class="dots"><span>.</span><span>.</span><span>.</span></span>';
let keepUntil = 0;                                                 // an answer / catch-up on screen: don't let chatter replace it
// any update for her wakes the buddy up first (eyes open, not dim, not dozing), unless it's about sleeping or dreaming
function wakeForUpdate(){
  if (!S.asleep) { undim(); return; }
  S.asleep = false; S.slipT = 0; undim(); B.wakeMe?.(); if (S.mood === 'sleepy') S.mood = 'excited'; act('jump'); S.antV += .9;
}
function show(html, { ms, stick = false, force = false } = {}){
  if ((stick || force) && S.asleep) wakeForUpdate();
  if (!force && !stick && now() < keepUntil && bubble.classList.contains('show')) {
    const plain = String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (plain) chipFlash(plain.slice(0, 46));
    return false;
  }
  if (pending > 0 && !force){
    clearTimeout(hideT); clearTimeout(noteT); clearInterval(typeT); sticky = true;
    bubble.innerHTML = thinkingHTML + `<div style="margin-top:6px;padding-top:6px;border-top:1.5px dashed #1d224033;font-size:13.5px">${html}</div>`;
    bubble.classList.add('show'); tail.classList.add('show');
    if (!stick) noteT = setTimeout(() => { if (pending > 0) bubble.innerHTML = thinkingHTML; }, ms ? Math.min(ms, 4000) : 2800);
    return;
  }
  clearTimeout(hideT); clearTimeout(noteT); clearInterval(typeT); sticky = stick;
  document.getElementById('needs')?.classList.remove('show');
  bubble.innerHTML = html; bubble.classList.add('show'); tail.classList.add('show'); bubble.scrollTop = 0;
  if (!stick) hideT = setTimeout(hide, ms || 6000);
  return true;
}
// a bubble with answer buttons stays until she answers (or 2 minutes pass): timers and "nothing heard" never close it
let choicesAt = 0; const openChoices = () => !!bubble.querySelector('.btns button[data-reply]') && bubble.classList.contains('show') && now() - choicesAt < 120000;
function hide(force = false){ if (sticky || (!force && openChoices())) return; keepUntil = 0; bubble.classList.remove('show'); tail.classList.remove('show'); }
function forceHide(){ choicesAt = 0; if (pending > 0) { clearTimeout(noteT); bubble.innerHTML = thinkingHTML; bubble.classList.add('show'); tail.classList.add('show'); sticky = true; return; } sticky = false; hide(); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function typewrite(text, prefix = '', ms, force = false){
  if (show(prefix + '<span id="tw"></span>', { ms: ms || Math.max(5500, text.length * 75 + 2500), force }) === false) return false;
  const el = document.getElementById('tw'); let i = 0;
  typeT = setInterval(() => { i += 2; el.textContent = text.slice(0, i); if (i >= text.length) clearInterval(typeT); }, 22);
}

// ---------- voice out ----------
let audio = null, ac = null, an = null, data = null;
// Voice rule: ElevenLabs speaks what matters (answers to you, reminders, meeting alerts, its own conversation starters,
// welcome back, evolution day). Everything else (pet chatter, game lines, status) is a bubble only. No robot voice.
// medium length out loud: whole sentences up to ~260 characters; the full answer stays in the bubble
function spokenPart(text){
  const t = String(text || '').trim(); const sents = t.match(/[^.!?…]+[.!?…]+[\s"”')]*|[^.!?…]+$/g) || [t];
  if (sents.length > 2 && t.length > 180) return sents.slice(0, 2).join('').trim();   // punchy: the voice reads the first 2 sentences; the bubble keeps it all
  if (t.length <= 300) return t;
  const parts = t.match(/[^.!?…]+[.!?…]+[\s"”')]*|[^.!?…]+$/g) || [t]; let out = '';
  for (const p of parts) { if (out && (out + p).length > 260) break; out += p; }
  return out.trim() || t.slice(0, 260);
}
async function speak(text, mood, { silent = false, answer = false, important = false, kind = '', soft = false } = {}){
  const voiced = !silent && text && !INFO.quiet && !INFO.voiceOff && !window.PET?.muted() && (answer || important);
  if (voiced) duck();
  stopSpeaking();
  if (!voiced) { if (!silent && text) setTimeout(afterSpeaking, Math.min(6000, 1500 + text.length * 45)); return; }
  if ((kind === 'meeting' || kind === 'reminder') && window.ANN) await ANN.chime(ANN.cfg.chime === 'none' ? 'dingdong' : ANN.cfg.chime, 'open', soft ? .07 : .2);   // a little ding first
  const bytes = await B.tts(answer ? spokenPart(text) : text, mood).catch(() => null);
  if (bytes && bytes.byteLength){
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
    audio = new Audio(url); if (soft) audio.volume = .35;                         // soft spoken while she's focused
    try { ac ||= new AudioContext(); const src = ac.createMediaElementSource(audio); an = ac.createAnalyser(); an.fftSize = 512; data = new Uint8Array(an.fftSize); src.connect(an); an.connect(ac.destination); } catch (_) { an = null; }
    S.talking = true; audio.onended = audio.onerror = () => { S.talking = false; S.mouth = 0; URL.revokeObjectURL(url); afterSpeaking(); };
    audio.play().catch(() => { S.talking = false; });
    return;
  }
  setTimeout(afterSpeaking, Math.min(6000, 1500 + text.length * 45));   // ElevenLabs unavailable: the bubble carries it
}
function stopSpeaking(){ try { audio?.pause(); } catch (_) {} audio = null; window.ANN?.stop(); S.talking = false; }
setInterval(() => {                                     // mouth follows the real loudness
  if (!S.talking) return;
  if (an && audio){ an.getByteTimeDomainData(data); let s = 0; for (const v of data) s += (v - 128) ** 2; S.mouth = Math.min(1, Math.sqrt(s / data.length) / 28); }
  else S.mouth = Math.max(0, S.mouth * .7 + (Math.random() < .3 ? .5 : 0));
}, 50);

// ---------- what the buddy says ----------
function say({ text, mood, action, silent, interim, welcome, answer, choices, proactive, scene, show: showList, fx }){
  if (!text) return;
  if (mood !== 'sleepy') wakeForUpdate();                         // it's telling her something: be awake for it
  if (!interim) S.busyUntil = Math.max(S.busyUntil || 0, now() + Math.max(4000, text.length * 65) + (silent ? 0 : 3000));
  S.thinking = interim ? true : pending > 0;
  if (mood) setMood(mood); if (action) act(action); else if (showList?.length) act('point');   // points at what it shows you
  let extra = '';
  if (welcome?.recent) extra = `<div><span class="more" onclick="this.nextElementSibling.hidden=!this.nextElementSibling.hidden">📋 where you left off</span><pre class="recent" hidden>${esc(welcome.recent)}</pre></div>`;
  if (interim) { const h = esc(text) + ' <span class="dots"><span>.</span><span>.</span><span>.</span></span>'; if (pending > 0) thinkingHTML = h; show(h, { stick: true, force: true }); speak(text, mood, { silent: true }); return; }   // "let me check…" while the Mind works: shown, not spoken
  typewrite(text, '', welcome ? 14000 : undefined, !!(answer || proactive || welcome));
  if (answer || proactive || welcome) keepUntil = now() + (welcome ? 14000 : Math.max(8000, text.length * 75 + 2500));
  if (proactive) {
    window.SCENES?.react({ text, scene, show: showList, fx }, '');
    const list = (choices && choices.length ? choices : ['Sure!', 'Not now']).slice(0, 3);
    setTimeout(() => { if (!bubble.querySelector('#tw') || bubble.querySelector('.btns')) return;   // once only (no doubled buttons)
      choicesAt = now(); bubble.insertAdjacentHTML('beforeend', `<div class="btns">${list.map((c, i) => `<button ${i === list.length - 1 && /not now|later|nope|no thanks|nanti|skip/i.test(c) ? 'class="alt" ' : ''}data-reply="${esc(c)}">${esc(c)}</button>`).join('')}</div>`);
      sticky = true; clearTimeout(hideT); hideT = setTimeout(() => { sticky = false; choicesAt = 0; hide(true); }, 120000); }, 400);
    if (now() - lastVoiceUse < 30 * 60000) convo = true;                 // you've been talking by voice: just answer out loud
  }
  if (extra) setTimeout(() => bubble.insertAdjacentHTML('beforeend', extra), 30);
  speak(text, mood, { silent, answer: !!answer, important: !!(proactive || welcome) });
  setTimeout(() => { if (!S.talking && S.mood !== 'sleepy') S.mood = 'happy'; }, 9000);
}
async function askMind(text, { spoken = false } = {}){
  if (window.PRESENT_DEAF) return;
  if (openChoices()) { const norm = v => String(v).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(), said = norm(text);
    const hit = [...bubble.querySelectorAll('.btns button[data-reply]')].find(b => { const l = norm(b.dataset.reply); return l && (said === l || (said.length > 3 && (said.includes(l) || (l.includes(said) && said.split(' ').length >= 2)))); });
    if (hit) { uiLog('answer matched the button: ' + hit.dataset.reply); text = hit.dataset.reply; } choicesAt = 0; }                                 // presenting: nothing she or the audience says is a command
  if (S.asleep) { B.wakeMe?.(); undim(); S.asleep = false; S.slipT = 0; }
  if (!spoken) { followups = 0; convo = false; }
  // light talk + a command at the end ("…blah blah. Play some radio."): the command wins, the light talk is skipped
  // light talk + a command anywhere ("play the radio, I'm so tired" / "…blah. Here's a cookie. …"): the command runs, the light talk is skipped;
  // a real question in the same breath is still answered after it
  { const parts = String(text).split(/(?<=[.!?])\s+|,\s+(?:and\s+)?(?=(?:then|now|so|anyway|just|please|pls|can you|could you|let'?s|play|open|start|feed|present|turn|put|show|stop|pause|next|skip|lalu|terus|tolong|ayo)\b)|\s+(?:and then|then|lalu|terus)\s+/i).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1 && window.PET) for (let k = 0; k < parts.length; k++) { const c = parts[k].replace(/[.!,]+$/, '');
      if (await PET.local(c, { spoken })) { const rest = parts.filter((_, j) => j !== k).filter(p => /\?\s*$|^(what|which|where|when|why|how|who|can you|could you|do you|is it|are you|apa|kenapa|bagaimana|berapa)\b/i.test(p));
        uiLog?.('command found: "' + c + '", light talk skipped' + (rest.length ? '; then answering: ' + rest.join(' ') : '')); if (rest.length) setTimeout(() => askMind(rest.join(' '), { spoken }), 1500); return; } } }
  if (window.PET && await PET.local(text, { spoken })) return;
  convo = spoken; S.thinking = true; stopSpeaking();
  // it reacts to how you talk to it before the Mind even answers
  const feel = String(text).toLowerCase();
  if (/\b(cute|adorable|so smart|love you|you'?re the best|best buddy|good job|well done|proud of you|you nailed|amazing|genius|i like your|thank you so much)\b/.test(feel)) { setMood(Math.random() < .5 ? 'shy' : 'beaming', 3500); window.PET?.sfx?.('giggle'); }
  else if (/(ha){2,}|he(he)+|lol|lmao|wkwk|😂|🤣|so funny/.test(feel)) setMood('giggle', 3000);
  else if (/\b(i'?m sad|so sad|i miss|lonely|crying|i cried|bad day|heartbroken|passed away|rip|sakit|sedih)\b/.test(feel)) setMood('teary', 4000);
  else if (/\b(hide|peekaboo|peek a boo|cilukba|ciluk ba)\b/.test(feel)) setMood('hide', 3500);
  else S.mood = 'curious';
  pending++; thinkingHTML = THINKING;
  show(THINKING, { stick: true, force: true });
  const slow1 = setTimeout(() => { if (pending > 0) { thinkingHTML = '<span class="tag q">🧠 still working on it</span><br>Looking things up takes a moment <span class="dots"><span>.</span><span>.</span><span>.</span></span>'; if (!bubble.querySelector('button')) bubble.innerHTML = thinkingHTML; } }, 20000);
  const slow2 = setTimeout(() => { if (pending > 0) { thinkingHTML = '<span class="tag q">🧠 almost…</span><br>Your Mind is digging deep on this one <span class="dots"><span>.</span><span>.</span><span>.</span></span>'; if (!bubble.querySelector('button')) bubble.innerHTML = thinkingHTML; } }, 70000);
  const r = await B.ask(text).catch(e => ({ text: 'Oops: ' + e.message, mood: 'confused' }));
  clearTimeout(slow1); clearTimeout(slow2);
  pending = Math.max(0, pending - 1); clearTimeout(noteT);
  S.thinking = pending > 0; sticky = false;
  if (!r) return hide();
  say({ ...r, answer: !(r.late || r.error) }); window.PET?.chatted(r); if (r.andThen) setTimeout(() => askMind(r.andThen, { spoken }), 2500);   // a question she asked together with a command   // only a real reply uses ElevenLabs; "still working" / errors use the free voice window.SCENES?.react(r, text);
  for (const d of r.done || []){
    if (d.type === 'remind') { burst(['⏰'], 3); chipFlash('⏰ reminder set'); }
    if (d.type === 'event') { burst(['📅'], 3); chipFlash('📅 added to calendar'); }
    if (d.type === 'note') { burst(['📝'], 3); chipFlash('📝 saved to Drive'); }
  }
}
function chipFlash(t){ chip.textContent = t; chip.classList.add('show'); setTimeout(() => chip.classList.remove('show'), 3500); }

// ---------- events from the app ----------
B.on.info(i => { INFO = i; window.ANN?.set(i.announce); if (i.handsfree !== undefined && i.handsfree !== HF.on) setHandsFree(i.handsfree); });
B.on.announce?.(c => { INFO.announce = c; window.ANN?.set(c); });
B.on.say(say);
B.on.bubbleOnly?.(on => document.body.classList.toggle('bubble-only', !!on));
// ---------- presentation: speak each line with lip-sync, tell main when it's done ----------
async function presentSpeak(text, mood){
  stopSpeaking(); duck();
  const bytes = (INFO.quiet || INFO.voiceOff) ? null : await B.tts(text, mood).catch(() => null);
  if (!bytes || !bytes.byteLength) { show(esc(text), { ms: Math.min(9000, 1500 + text.length * 60) }); return new Promise(r => setTimeout(r, Math.min(9000, 1200 + text.length * 55))); }
  return new Promise(res => { const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' })); audio = new Audio(url);
    try { ac ||= new AudioContext(); const src = ac.createMediaElementSource(audio); an = ac.createAnalyser(); an.fftSize = 512; data = new Uint8Array(an.fftSize); src.connect(an); an.connect(ac.destination); } catch (_) { an = null; }
    S.talking = true; audio.onended = audio.onerror = () => { S.talking = false; S.mouth = 0; URL.revokeObjectURL(url); res(); };
    audio.play().catch(() => { S.talking = false; res(); }); });
}
B.on?.presentLine?.(async L => {
  if (S.asleep) { S.asleep = false; S.slipT = 0; undim(); }
  if (L.mood) setMood(L.mood, 6000); if (L.action) act(L.action, 1100);
  if (!L.text) return; S.busyUntil = now() + 8000;
  await presentSpeak(L.text, L.mood); if (L.id) B.presentDone?.(L.id);
});
B.on?.presentWear?.(w => { window.PRESENT_WEAR = w?.clear ? undefined : (w || { layers: [] }); });
B.on?.presentStop?.(() => stopSpeaking());
B.on?.kiss?.(k => k === 'big' ? bigKiss() : blowKiss());
B.on?.presentDeaf?.(v => { window.PRESENT_DEAF = !!v; });
B.on.cursor(({ x, y }) => { if (!S.asleep) S.lookT = { x: x / 500, y: y / 400 }; });
B.on.thinking(() => { S.thinking = true; });
B.on.thinkingDone?.(() => { if (pending === 0) S.thinking = false; });
B.on.sleep(() => { S.asleep = true; convo = false; dimLater(); window.DREAMS?.start(); S.mood = 'sleepy'; stopSpeaking(); if (!sticky) hide(); floaty('z', HX + 50, HY - 46); });
B.on.wake(() => { undim(); if (!S.asleep) return; S.asleep = false; S.mood = 'excited'; S.slipT = 0; act('jump'); S.antV += .9; floaty('!', HX + 40, HY - 70); });
B.on.working(({ mode }) => { S.thinking = true; S.mood = 'focused'; show(`<span class="tag fix">✏️ ${mode === 'improve' ? 'polishing' : 'fixing'}</span><br>On it <span class="dots"><span>.</span><span>.</span><span>.</span></span>`, { stick: true }); });
B.on.fixed(({ changes, mode }) => { S.thinking = false; sticky = false;
  if (!changes) { S.mood = 'proud'; act('nod'); typewrite('Looks perfect already! 👌', '<span class="tag fix">✏️ checked</span><br>', 3500); return; }
  S.mood = 'proud'; act('cheer'); burst(['✨', '✏️'], 10);
  typewrite(mode === 'improve' ? 'Polished and pasted back! ✨' : `Fixed ${changes} ${changes === 1 ? 'thing' : 'things'} and pasted it back!`, '<span class="tag fix">✏️ done</span><br>', 4000); });
let alertSeq = 0;
B.on.alert(al => {
  const soft = !!al.soft, seq = ++alertSeq; ALERT.open = seq;
  undim(); S.asleep = false; S.slipT = 0;
  if (soft) { S.mood = 'calm'; act('nod'); }                                  // she's focused: no jumping, no confetti
  else { S.ring = 1; S.mood = al.mood || 'excited'; act('jump'); burst([al.kind === 'meeting' ? '🔔' : '⏰'], 6); }
  const tag = al.kind === 'meeting' ? '<span class="tag meet">📅 meeting</span>' : '<span class="tag rem">⏰ reminder</span>';
  const btns = al.kind === 'meeting'
    ? (al.join ? `<button data-join="${esc(al.join)}">🎥 Join</button>` : al.link ? `<button data-join="${esc(al.link)}" class="alt">Open</button>` : '') + '<button class="alt" data-ok>Got it</button>'
    : `<button data-ok>✅ Done</button><button class="alt" data-snooze="${esc(al.id)}">😴 10 min</button>`;
  const hfBtn = al.kind === 'meeting' && al.startingNow && HF.on ? `<div class="btns"><button data-hf="meeting" data-until="${al.endsAt || ''}">🔇 Hands-free off till it ends</button></div>` : '';
  if (hfBtn) HF.asked.meeting = now();
  show(`${tag}<br><b>${esc(al.text)}</b>${al.repeat ? ` <span class="tag rem">🔁 ${esc(al.repeat)}</span>` : ''}<div class="btns">${btns}</div>${hfBtn}`, { stick: true });
  if (!al.mute) speak(al.say, S.mood, { kind: al.kind, important: true, soft });
  setTimeout(() => { if (al.mute || ALERT.open !== seq || !bubble.querySelector('[data-ok]')) return;        // no answer after 2 minutes: once more
    S.ring = soft ? 0 : .6; act(soft ? 'nod' : 'wave'); speak((soft ? 'Psst, ' : 'Hey, ') + 'just checking: ' + al.text + '?', S.mood, { kind: al.kind, important: true, soft }); }, 120000);
});
const ALERT = { open: 0 };
B.on?.focusMode?.(on => { S.focusIdle = !!on; });
B.on?.reminderSet?.(({ note }) => { setTimeout(() => { if (!bubble.classList.contains('show')) show(esc(note), { ms: 4500 }); else bubble.insertAdjacentHTML('beforeend', `<div class="setnote" style="margin-top:6px;font-size:12px;opacity:.85">${esc(note)}</div>`); }, 400); });
B.on.confirm(({ id, question }) => {
  undim(); S.asleep = false; S.slipT = 0; S.mood = 'curious'; act('think');
  show(`<span class="tag q">🤔 quick check</span><br>${esc(question)}<div class="btns"><button data-yes="${id}">👍 Yes</button><button class="alt" data-no="${id}">Nope</button></div>`, { stick: true });
  speak(question, 'curious', { answer: true });
});
B.on.type(openAsk);
B.on.listenToggle(micPressed);
B.on.handsfree(on => setHandsFree(on));
B.on.scale?.(() => setTimeout(fitCanvas, 60));
B.on.lateAnswer?.(r => { if (S.asleep) { B.wakeMe?.(); undim(); } S.asleep = false; S.slipT = 0; burst(['💡', '✨'], 8); say({ ...r, text: 'Got it! ' + r.text, answer: true }); window.SCENES?.react(r, 'weather food'); });
B.on.help(() => show(`<span class="tag q">⌨️ hotkeys</span><br>🎤 click my orange mic, <b>Ctrl+Alt+M</b> or <b>Ctrl+Alt+Space</b> talk<br><b>Ctrl+Alt+H</b> hands-free ("Hey ${esc(INFO.name || 'Buddy')}") · <b>Ctrl+Alt+T</b> type<br><b>Ctrl+Alt+F</b> fix selected text<br><b>Ctrl+Alt+I</b> improve selected text<br><b>Ctrl+Alt+Q</b> quiet · <b>Ctrl+Alt+P</b> off the record<br><b>Ctrl+Alt+B</b> hide/show<br>Drag me around · double-click to type · right-click for the menu · drop a file on me to save it to Drive`, { ms: 15000 }));

bubble.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-ok') || b.dataset.snooze || b.dataset.join) ALERT.open = 0;
  if (b.dataset.hf) { sticky = false; hide(); const v = b.dataset.hf;
    if (v === 'keep') { HF.keepUntil = now() + 10 * 60000; hfResume('👂 listening again'); return; }
    hfOff();                                                                   // off / hour / meeting
    if (v === 'hour') { HF.backAt = now() + 3600000; chipFlash('👂 hands-free off for 1 hour'); }
    else if (v === 'meeting') { HF.backAt = Number(b.dataset.until) || 0; HF.afterCall = true; chipFlash('👂 hands-free off until the meeting ends'); }
    else chipFlash('👂 hands-free off');
    return; }
  if (b.dataset.reply) { const c = b.dataset.reply; convo = false; sticky = false; choicesAt = 0;
    if (/^(not now|later|maybe later|nope|no thanks|nah|nanti|nanti aja|skip|no)\b/i.test(c)) { B.initiativeFeedback?.('no'); hide(); S.mood = 'happy'; act('nod'); show('No worries! I\'ll be right here. 👍', { ms: 2200 }); }
    else { B.initiativeFeedback?.('yes'); askMind(c); }
    return; }
  if (b.dataset.rps || b.dataset.quiz || b.dataset.wyr || (b.dataset.pet && b.dataset.pet !== 'later')) return;   // game buttons: pet.js handles them
  if (b.dataset.studio) { B.studio?.(); forceHide(); return; }
  if (b.dataset.join) B.open(b.dataset.join);
  if (b.dataset.yes) B.answer(b.dataset.yes, true);
  if (b.dataset.no) B.answer(b.dataset.no, false);
  if (b.dataset.snooze) { B.snooze(b.dataset.snooze, 10); chipFlash('😴 snoozed 10 min'); }
  S.ring = 0; forceHide();
  if (b.dataset.yes) { S.mood = 'happy'; act('nod'); }
});

// ---------- typing box ----------
function openAsk(){ if (S.asleep) { B.wakeMe?.(); undim(); S.asleep = false; S.slipT = 0; } askBox.style.display = 'block'; askIn.value = ''; askIn.focus(); B.hover(true); }
function closeAsk(){ askBox.style.display = 'none'; askIn.blur(); }
askIn.addEventListener('keydown', e => {
  if (e.key === 'Escape') closeAsk();
  if (e.key === 'Enter' && askIn.value.trim()) { const t = askIn.value.trim(); closeAsk(); askMind(t); }
});

// ---------- listening ----------
// 1) push to talk: Ctrl+Alt+Space / Ctrl+Alt+M, or click the orange mic
// 2) follow-up: after it answers a spoken question it listens a few seconds for your reply (just keep talking)
// 3) hands-free (menu / Ctrl+Alt+H): it hears "Hey <name>" or "Hey Buddy" and answers, no keys needed
let rec = null, stream = null, chunks = [], vad = null, stopTimer = null, discard = false, lastSpokeEnd = 0, followupNow = false, followups = 0;
const FOLLOWUP_WAIT = 5000;          // after my answer I keep listening this long for her next sentence
const uiLog = m => { try { B.uiLog?.(m); } catch (_) {} };
async function micStream(){
  if (stream && stream.getAudioTracks().some(t => t.readyState === 'live')) return stream;
  stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  return stream;
}
function releaseMic(){ if (!HF.on && stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
// while music plays: quiet it while you talk to the buddy and while it answers, then bring it back
let ducked = false, unduckT = null;
let muted = false;
function duck(){ if (!window.PET?.musicPlaying?.()) return; clearTimeout(unduckT); if (!ducked || muted) { ducked = true; muted = false; B.music?.({ op: 'duck' }); } }
// while you speak: music fully silent, so the microphone only hears you
function muteForMic(){ if (!window.PET?.musicPlaying?.()) return false; clearTimeout(unduckT); ducked = true; muted = true; B.music?.({ op: 'mute' }); return true; }
function unduckSoon(ms = 1200){ if (!ducked) return; clearTimeout(unduckT);
  unduckT = setTimeout(() => { if (S.listening || S.talking || S.thinking || pending > 0) return unduckSoon(800); ducked = false; B.music?.({ op: 'unduck' }); }, ms); }
async function startListening({ followup = false } = {}){
  if (S.listening || S.thinking || micStarting) { duck(); if (!S.listening) unduckSoon(); return; }
  micStarting = true; setTimeout(() => { micStarting = false; }, 4000);
  const hadMusic = muteForMic();
  stopSpeaking(); if (!followup) forceHide();
  let st; try { st = await micStream(); }
  catch (e) { micStarting = false; unduckSoon(300); say({ text: 'Hmm, I can\'t reach the microphone. Check Windows Settings → Privacy → Microphone.', mood: 'worried', silent: true }); return; }
  micStarting = false; const myChunks = []; try { if (rec && rec.state !== 'inactive') { rec._dead = true; rec.stop(); } } catch (_) {}
  S.listening = true; S.mood = 'curious'; chunks = myChunks; discard = false; followupNow = followup; listenT0 = now();
  if (followup && bubble.classList.contains('show')) { sticky = true; clearTimeout(hideT); bubble.querySelector('.yourturn')?.remove();
    bubble.insertAdjacentHTML('beforeend', '<div class="yourturn" style="margin-top:6px;padding-top:6px;border-top:1.5px dashed #1d224033;font-weight:700">🎧 Your turn, I\'m listening <span class="dots"><span>.</span><span>.</span><span>.</span></span></div>'); }
  else show(followup ? '<span class="tag q">🎧 listening</span><br>Your turn! <span class="dots"><span>.</span><span>.</span><span>.</span></span>'
                : '<span class="tag q">🎧 listening</span><br>Go ahead, I\'m all ears! <span class="dots"><span>.</span><span>.</span><span>.</span></span>', { stick: true });
  rec = new MediaRecorder(st, { mimeType: 'audio/webm' });
  const myRec = rec;
  rec.ondataavailable = e => e.data.size && myChunks.push(e.data);          // each recording keeps its own pieces
  rec.onstop = async () => {
    if (myRec._dead || sess !== listenSession) return;                      // an older recording that was replaced: never touch the new one or the mic
    S.listening = false; S.level = 0; bubble.querySelector('.yourturn')?.remove(); clearInterval(vad); clearTimeout(stopTimer); releaseMic(); if (muted) duck(); unduckSoon(2500);
    const blob = new Blob(myChunks, { type: 'audio/webm' });
    if (discard || blob.size < 2500 || now() - recAt < 700) { sticky = false; hide(); return; }   // too short to be speech: don't send it
    show('<span class="tag q">🎧 got it</span><br><span class="dots"><span>.</span><span>.</span><span>.</span></span>', { stick: true });
    const r = await B.stt(new Uint8Array(await blob.arrayBuffer()));
    if (r?.error) { sticky = false; convo = false; return say({ text: r.error, mood: 'confused', silent: true }); }
    if (!r?.text || r.text.replace(/[^\p{L}\p{N}]/gu, '').length < 2) { sticky = false; const wasFollow = followupNow; convo = false; if (wasFollow) { hide(); return; } return say({ text: 'Hmm, I didn\'t catch that. Click my mic to try again!', mood: 'confused', silent: true }); }
    if (/^(bye|stop|that'?s all|thanks?,? (that'?s|bye)|sudah|udah|makasih)\W*$/i.test(r.text.trim())) { sticky = false; convo = false; return say({ text: 'Okie dokie! I\'ll be right here.', mood: 'happy', action: 'wave' }); }
    askMind(r.text, { spoken: true });
  };
  if (hadMusic) await new Promise(r => setTimeout(r, 180));            // let the music fade out first
  const sess = ++listenSession, recAt = now(); rec._sess = sess; rec._at = recAt;
  rec.start(250);
  const ctx = new AudioContext(), src = ctx.createMediaStreamSource(st), a = ctx.createAnalyser(); a.fftSize = 512; src.connect(a);
  const buf = new Uint8Array(512), t0 = now(); let spoke = false, quietSince = now(), floor = 0, floorN = 0, peak = 0;
  if (followup) uiLog('follow-up: listening for her next sentence (' + FOLLOWUP_WAIT / 1000 + ' s)');
  // the room's own background level (other apps, fans, a TV): "quiet" means quieter than you, not total silence
  const myVad = vad = setInterval(() => { if (sess !== listenSession || !S.listening) { clearInterval(myVad); try { ctx.close(); } catch (_) {} return; }
    a.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; const lv = Math.min(1, Math.sqrt(s / 512) / 20); S.level = lv;
    if (now() - t0 < 350) { floor = (floor * floorN + lv) / ++floorN; return; }
    const talkLv = Math.max(.12, Math.min(.3, floor * 1.6 + .05)); if (lv > peak) peak = lv;   // her mic is quiet: a normal voice must count as talking   // follow-up used .28: a normal speaking voice often never reached it
    if (lv > talkLv) { spoke = true; quietSince = now(); }
    else if (spoke && now() - quietSince > (followup ? 1800 : 2200)) stopListening();   // you can pause to think
    else if (!spoke && now() - t0 > FOLLOWUP_WAIT) {                                   // 5 s of silence, after a press or after my answer: back to standby
      if (peak > floor * 1.3 + .03) { uiLog('heard something quiet (peak ' + peak.toFixed(2) + ', room ' + floor.toFixed(2) + '), sending it'); stopListening(); }       // maybe she spoke softly: let the transcriber decide
      else { uiLog((followup ? 'follow-up' : 'mic') + ': nothing heard in ' + FOLLOWUP_WAIT / 1000 + ' s (peak ' + peak.toFixed(2) + ', room ' + floor.toFixed(2) + '), back to standby'); discard = true; convo = false; stopListening(); } }
    }, 60);
  stopTimer = setTimeout(() => { if (sess === listenSession) stopListening(); }, 25000);
}
function stopListening(){ if (rec && rec.state !== 'inactive') rec.stop(); }
function cancelListening(){ discard = true; convo = false; stopListening(); }
let lastVoiceUse = -1e9, lastTouchUI = now();
function micPressed(){ lastVoiceUse = now(); lastTouchUI = now();
  uiLog('mic pressed (' + (['listening', 'thinking', 'talking', 'asleep'].filter(k => S[k]).join(', ') || 'idle') + (followupNow && S.listening ? ', follow-up' : '') + ')');
  if (S.listening && (!rec || rec.state === 'inactive')) { uiLog('mic: listening state was stuck, resetting'); S.listening = false; }   // a recorder that already stopped can't be stopped again: start fresh
  // she pressed while I was still thinking: say so, and listen the moment my answer is out (before, the press was silently ignored)
  if (S.thinking && !S.listening) { micQueued = true; S.poke = .5; say({ text: 'Hang on, still thinking about your last one. Then I\'m all ears!', mood: 'curious', silent: true }); return; }
  // she pressed during the automatic "still listening" after my reply: she wants to talk, so start a normal listen instead of cancelling it
  if (S.listening && followupNow) { cancelListening(); let n = 0; const go = () => { if (!S.listening || ++n > 20) { followups = 0; startListening(); } else setTimeout(go, 60); }; setTimeout(go, 60); return; }
  if (S.listening) stopListening(); else { followups = 0; startListening(); } }
let micQueued = false, listenT0 = 0, listenSession = 0, micStarting = false;
// always-visible status chip under the buddy while the mic is open (the speech bubble can be busy with my answer)
setInterval(() => { const el = document.getElementById('lis'); if (!el) return; const on = S.listening && !discard;
  if (on) { const left = followupNow ? Math.max(0, Math.ceil((FOLLOWUP_WAIT - (now() - listenT0)) / 1000)) : 0;
    el.lastChild.textContent = followupNow ? `Your turn… ${left}s` : (S.level > .12 ? 'Hearing you…' : 'Listening…'); }
  el.classList.toggle('show', on); }, 150);
let micIdle = 0;   // wait until my answer has been spoken (the voice can take a moment to start), then listen
setInterval(() => { if (!micQueued) return; if (S.thinking || S.listening || S.talking || pending > 0) { micIdle = 0; return; } if ((micIdle += 250) >= 1500) { micQueued = false; micIdle = 0; followups = 0; startListening(); } }, 250);

// follow-up: after a spoken question gets a spoken answer, listen again for a few seconds
let convo = false;
function afterSpeaking(){
  unduckSoon(1500);
  lastSpokeEnd = now();
  S.busyUntil = Math.max(now() + 1800, Math.min(S.busyUntil || 0, now() + 2500));
  if (convo && !S.asleep && followups < 6) { followups++; setTimeout(() => { if (!S.talking && !S.listening && !S.thinking && convo) startListening({ followup: true }); else uiLog('follow-up skipped (busy: ' + ['talking', 'listening', 'thinking'].filter(k => S[k]).join(', ') + ')'); }, 450); }
  else { if (convo) uiLog('follow-up: stopping after ' + followups + ' rounds (asleep or limit)'); convo = false; }
}

// hands-free: always-on mic with a wake phrase. Only short clips that start after you speak are sent to be transcribed.
const HF = { on: false, timer: null, recording: false, paused: false, noise: 0, quietFor: 0, sent: [], keepUntil: 0, secs: [], secT: 0, secLoud: false, asked: {}, backAt: 0, afterCall: false, byMusic: false, offAt: 0 };
// Credit guard: when it's been loud for about a minute (music, TV, people talking), or too many clips went out,
// hands-free pauses itself and asks whether to switch it off.
// why: noise | many | meeting | media
function hfPause(why, extra = ''){
  if (HF.paused) return; HF.paused = true; HF.quietFor = 0; HF.asked[why] = now();
  chip.textContent = '👂 hands-free paused'; chip.classList.add('show');
  S.mood = 'curious'; act('think');
  const msg = { noise: 'It\'s been noisy for a minute, so I paused hands-free to save credits.', many: 'Lots of sounds lately, so I paused hands-free to save credits.',
    meeting: 'Meeting time! Want hands-free off so I don\'t listen in?', media: `Looks like ${esc(extra || 'something')} is playing. Hands-free off while it plays?` }[why];
  const btns = why === 'meeting'
    ? '<button data-hf="meeting">🔇 Off till the meeting ends</button><button data-hf="off">Turn off</button><button class="alt" data-hf="keep">Keep listening</button>'
    : '<button data-hf="off">Turn off</button><button data-hf="hour">Off for 1 hour</button><button class="alt" data-hf="keep">Keep listening</button>';
  show(`<span class="tag q">👂 hands-free</span><br>${msg}<div class="btns">${btns}</div>`, { stick: true, force: true });
  if (why !== 'meeting') window.PET?.sfx?.('boop');
}
function hfOff(){ HF.backAt = 0; HF.afterCall = false; HF.byMusic = false; HF.offAt = now(); setHandsFree(false, { quiet: true }); B.setHandsFree?.(false); hfResume(); }
function hfOn(note){ HF.backAt = 0; HF.afterCall = false; setHandsFree(true, { quiet: true }); B.setHandsFree?.(true); if (note) chipFlash(note); }
// the buddy's own music: hands-free steps aside while it plays, and comes back after
function hfMusic(playing){
  if (playing && HF.on) { HF.byMusic = true; HF.on && (setHandsFree(false, { quiet: true }), B.setHandsFree?.(false)); hfResume(); chipFlash('🎵 hands-free off during music · Ctrl+Alt+Space to talk'); }
  else if (!playing && HF.byMusic) setTimeout(() => { if (HF.byMusic && !window.PET?.musicPlaying?.()) { HF.byMusic = false; if (!HF.on) hfOn('👂 music stopped, hands-free back on'); } }, 5000);
}
// a call app or a meeting that's starting
function hfMeeting(){ if (HF.on && !HF.paused && now() - (HF.asked.meeting || 0) > 20 * 60000) hfPause('meeting'); }
// Spotify, YouTube, Netflix… in front
function hfMedia(app){ if (HF.on && !HF.paused && now() - (HF.asked.media || 0) > 30 * 60000) hfPause('media', app); }
setInterval(() => {                                                          // timed / after-meeting comeback
  if (HF.on || HF.byMusic) return;
  if (HF.backAt && now() > HF.backAt) return hfOn('👂 hands-free back on');
  if (HF.afterCall && !HF.backAt && !window.PET?.muted?.() && now() - (HF.offAt || 0) > 3 * 60000) hfOn('👂 meeting over, hands-free back on');
}, 20000);
function hfResume(note){ HF.paused = false; HF.noise = 0; HF.sent = []; HF.secs = []; chip.classList.remove('show'); if (note) chipFlash(note); }
const wakeRe = () => { const n = (INFO.name || 'buddy').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');
  return new RegExp(`^\\s*(?:(?:hey|hi|hai|halo|hello|ok|okay|yo)[\\s,]+)?(?:${n.replace(/\s+/g, '\\s*')}|buddy)\\b[\\s,.!?]*`, 'i'); };
async function setHandsFree(on, { quiet = false } = {}){
  if (!on) { HF.paused = false; chip.classList.remove('show'); }
  if (!quiet) { HF.backAt = 0; HF.afterCall = false; HF.byMusic = false; }          // you switched it yourself
  if (on && !quiet && window.PET?.musicPlaying?.()) {                              // music on: wait for it to stop
    HF.byMusic = true; B.setHandsFree?.(false); chipFlash('🎵 hands-free will start when the music stops'); return; }
  if (on === HF.on) return;
  HF.on = on; clearInterval(HF.timer);
  if (!on) { releaseMic(); if (!quiet) chipFlash('👂 hands-free off'); return; }
  try { await micStream(); } catch { HF.on = false; return say({ text: 'I can\'t reach the microphone for hands-free mode.', mood: 'worried', silent: true }); }
  if (quiet) chipFlash('👂 hands-free on');
  else { chipFlash('👂 hands-free on'); say({ text: `Hands-free on! Just say "Hey ${INFO.name || 'Buddy'}" and I'm all yours.`, mood: 'excited', action: 'jump' }); }
  const ctx = new AudioContext(), a = ctx.createAnalyser(); a.fftSize = 512; ctx.createMediaStreamSource(stream).connect(a);
  const buf = new Uint8Array(512); let loud = 0, clip = null, clipChunks = [], quietSince = 0, startT = 0;
  HF.timer = setInterval(() => {
    if (!HF.on || !stream) { clearInterval(HF.timer); ctx.close(); return; }
    const busy = HF.paused || !!window.PET?.musicPlaying?.() || !!window.PET?.muted?.() || S.listening || S.thinking || S.talking || now() - lastSpokeEnd < 800 || askBox.style.display === 'block';
    a.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) ** 2; const lv = Math.min(1, Math.sqrt(s / 512) / 20);
    // how much of the last minute was loud (rolling average over ~60 s)
    // how many of the last 60 seconds had sound in them (music, TV and conversation all count)
    HF.secLoud ||= lv > .15;
    if (now() - HF.secT > 1000) { HF.secT = now(); HF.secs.push(HF.secLoud); HF.secLoud = false; if (HF.secs.length > 60) HF.secs.shift(); HF.noise = HF.secs.length >= 55 ? HF.secs.filter(Boolean).length / HF.secs.length : 0; }
    if (HF.paused) { HF.quietFor = lv > .12 ? 0 : HF.quietFor + .06; if (!sticky && HF.quietFor > 180) hfResume('👂 quiet again, hands-free back on'); }
    else if (HF.noise > .75 && now() > HF.keepUntil) { if (clip) { clip.discard = true; clip.stop(); } hfPause('noise'); }
    if (busy && !clip) { loud = 0; return; }
    if (!clip){
      loud = lv > .2 ? loud + 1 : 0;
      if (loud >= 2) { clipChunks = []; clip = new MediaRecorder(stream, { mimeType: 'audio/webm' }); clip.ondataavailable = e => e.data.size && clipChunks.push(e.data);
        clip.onstop = async () => { const c = clip; clip = null; const dur = now() - startT; const blob = new Blob(clipChunks, { type: 'audio/webm' });
          if (c.discard || dur < 700 || blob.size < 3000 || S.listening || S.thinking || window.PRESENT_DEAF) return;   // long sounds (music, chatter) are never sent
          HF.sent = HF.sent.filter(x => now() - x < 600000); HF.sent.push(now()); if (HF.sent.length > 15 && now() > HF.keepUntil) hfPause('many');
          const r = await B.stt(new Uint8Array(await blob.arrayBuffer())); const text = (r?.text || '').trim(); if (!text) return;
          const m = text.match(wakeRe()); if (!m) return;                       // not for me: ignore quietly
          const rest = text.slice(m[0].length).trim();
          S.antV += .8; act('jump');
          if (rest.replace(/[^\p{L}\p{N}]/gu, '').length < 3) { say({ text: ['Yes? I\'m here!', 'Heyyy! What\'s up?', 'You called?'][Math.floor(Math.random() * 3)], mood: 'excited', answer: true }); followups = 0; convo = true; return; }
          followups = 0; askMind(rest, { spoken: true }); };
        clip.start(250); startT = now(); quietSince = now(); S.mood = 'curious'; }
    } else {
      if (lv > .15) quietSince = now();
      if (now() - startT > 15000) { clip.discard = true; clip.stop(); }           // longer than 15 s without a pause: music or chatter, not a question for me
      else if (now() - quietSince > 1600) clip.stop();
    }
  }, 60);
}

// ---------- mouse: hover, drag, poke, menu, drop ----------
const TOP = () => cv.getBoundingClientRect().top + HEADROOM;      // canvas sits at the bottom of the window
const overHead = (x, y) => { y -= TOP(); return (x - HX) ** 2 + (y - HY) ** 2 < (R + 22) ** 2 || (x > HX + 20 && x < HX + 125 && y > 20 && y < 110); };
let hovering = false;
// the minimize button: shows at the top-left of the head while she hovers; the buddy waits in the tray (or Ctrl+Alt+B)
const minBtn = document.getElementById('minBtn');
if (minBtn) { minBtn.addEventListener('mousedown', e => e.stopPropagation()); minBtn.addEventListener('click', e => { e.stopPropagation(); minBtn.classList.remove('show'); B.hideMe?.(); }); }
function placeMin(show){ if (!minBtn) return; if (show) { minBtn.style.left = Math.round(HX - R * .82 - 12) + 'px'; minBtn.style.top = Math.round(TOP() + HY - R * .82 - 12) + 'px'; } minBtn.classList.toggle('show', !!show); }
addEventListener('mousemove', e => {
  const onBox = window.PET?.boxHit?.(e.clientX, e.clientY - TOP()); document.body.style.cursor = onBox || overMic(e.clientX, e.clientY) ? 'pointer' : '';
  const onMin = minBtn?.classList.contains('show') && hit(minBtn, e);
  const over = !!drag || overHead(e.clientX, e.clientY) || onBox || onMin || (bubble.classList.contains('show') && hit(bubble, e)) || askBox.style.display === 'block';
  if (over !== hovering) { hovering = over; B.hover(over); }
  placeMin(!drag && (overHead(e.clientX, e.clientY) || onMin));
});
const hit = (el, e) => { const r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; };
let drag = null;
addEventListener('mousedown', e => { if (e.button === 0 && window.PET?.boxHit?.(e.clientX, e.clientY - TOP())) { window.PET.openBox(); return; }   // click the gift box to open it
  if (e.button !== 0 || !(overHead(e.clientX, e.clientY) || overMic(e.clientX, e.clientY))) return; lastTouchUI = now(); drag = { x: e.screenX, y: e.screenY, moved: 0, hist: [], turns: 0, lastDir: null }; });
addEventListener('mousemove', e => { if (!drag) { window.PET?.hoverMove(e, overHead(e.clientX, e.clientY) && !overMic(e.clientX, e.clientY)); return; }   // the mic is a button, not a tickle spot
  const dx = e.screenX - drag.x, dy = e.screenY - drag.y; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (drag.moved > 8) { (B.dragBeat || (() => B.drag(dx, dy)))(); drag.x = e.screenX; drag.y = e.screenY;
    drag.hist.push({ t: now(), x: e.screenX, y: e.screenY }); if (drag.hist.length > 8) drag.hist.shift();
    const dir = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 2 * Math.sign(dy); if (drag.lastDir !== null && dir !== drag.lastDir && Math.abs(dx) + Math.abs(dy) > 6) drag.turns++; drag.lastDir = dir;
    S.antV += (dx + dy) * .004; } });
// the orange foam mic on the 3D body (FACE.mic is measured from the artwork); a generous oval so it's easy to hit
const overMic = (x, y) => { y -= TOP(); const [mx, my] = FACE.mic; return ((x - HX - mx) / 26) ** 2 + ((y - HY - my) / 20) ** 2 < 1; };
addEventListener('mouseup', e => {
  B.dragEnd?.();
  if (drag && drag.moved > 8 && overMic(e.clientX, e.clientY)) uiLog('mic: press counted as a drag (moved ' + Math.round(drag.moved) + ' px)');
  if (drag && drag.moved <= 8 && overMic(e.clientX, e.clientY) && S.asleep) uiLog('mic: pressed while napping, waking up first');
  if (drag && drag.moved <= 8) { if (overMic(e.clientX, e.clientY) && !S.asleep) micPressed(); else if (window.PET?.overHand(e.clientX, e.clientY - TOP())) PET.highFive(); else poke(); }
  else if (drag) { const h = drag.hist, a = h[0], b = h[h.length - 1]; const dt = b && a ? (b.t - a.t) / 16 : 0;
    const vx = dt > 0 ? (b.x - a.x) / dt : 0, vy = dt > 0 ? (b.y - a.y) / dt : 0;
    if (drag.turns >= 6) window.PET?.dizzy();
    else if (Math.hypot(vx, vy) > 14 && b && now() - b.t < 90) { B.fling?.(vx, vy); window.PET?.flung(); } }
  drag = null; });
addEventListener('dblclick', e => { if (overHead(e.clientX, e.clientY) && !overMic(e.clientX, e.clientY)) openAsk(); });   // two quick mic presses are not "type to me"
addEventListener('contextmenu', e => { e.preventDefault(); if (overHead(e.clientX, e.clientY) || hit(bubble, e)) B.menu(window.PET?.menuState()); });
addEventListener('wheel', e => { if (e.ctrlKey && overHead(e.clientX, e.clientY)) { e.preventDefault(); B.scaleBy?.(-e.deltaY); } }, { passive: false });
function poke(){
  if (S.asleep) { undim(); B.wakeMe?.(); S.asleep = false; S.mood = 'confused'; S.slipT = 0; act('jump'); show('Huh?! I was having the best dream about… keyboards. 😴', { ms: 3500 }); return; }
  S.poke = 1; S.antV += .7; window.PET?.poked();
  const r = [['Hehe, that tickles!', 'happy', 'wink'], ['Boop! 👉', 'excited', 'jump'], ['Need something? Double-click me to type!', 'curious', 'wave'],
    ['I\'m watching your back. And your typos. 👀', 'proud', 'nod'], ['Wheee!', 'excited', 'spin'], ['*adjusts headset* Ready!', 'focused', 'nod']][Math.floor(Math.random() * 6)];
  S.mood = r[1]; act(r[2]); show(esc(r[0]), { ms: 2600 });
}
addEventListener('dragover', e => { e.preventDefault(); B.hover(true); S.mood = 'excited'; });
addEventListener('drop', async e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; act('jump'); burst(['📄'], 3);
  const r = await B.dropFile(f); if (r) say(r); });

// ---------- dim while napping: after DIM_AFTER_MINUTES of sleep it fades to DIM_OPACITY ----------
let dimT = null;
document.body.style.transition = 'opacity 2.5s ease';
const dimTo = () => String(INFO.dreams !== false ? Math.max(.6, INFO.dimOpacity ?? .35) : (INFO.dimOpacity ?? .35));   // dreams stay visible
function dimLater(){ clearTimeout(dimT); dimT = setTimeout(() => { if (S.asleep) document.body.style.opacity = dimTo(); }, (INFO.dimAfterMin ?? 2) * 60000); }
function undim(){ clearTimeout(dimT); document.body.style.opacity = '1'; }
addEventListener('mouseenter', () => { if (S.asleep) document.body.style.opacity = '.8'; });   // peek when you hover
addEventListener('mouseleave', () => { placeMin(false); if (S.asleep && document.body.style.opacity === '.8') document.body.style.opacity = dimTo(); });

// tell the app when you're busy with the buddy, so it doesn't pop in at a bad moment
setInterval(() => {
  const lt = Math.max(lastTouchUI, window.PET?.lastTouch?.() || 0);
  B.status?.({ busy: pending > 0 || S.listening || S.talking || sticky || askBox.style.display === 'block' || !!document.querySelector('#bubble .btns'),
    focus: !!window.PET?._state?.focus, inCall: !!window.PET?.muted?.(), touched: Date.now() - (now() - lt) });
}, 3000);

// ---------- start ----------
B.info().then(i => { INFO = i;
  const first = !i.hadEnv ? 'Hi! I need a .env file before my brain works. Copy .env.example to .env and fill it in!'
    : i.provider === 'mock' ? `Hi, I'm ${i.name}! I'm on my practice brain for now. Right-click me for the menu.`
    : `Heyyy, it's me, ${i.name}! Click my orange mic or press Ctrl+Alt+M to chat. Let's crush today!`;
  setTimeout(() => { act('wave'); say({ text: first, mood: 'happy', silent: !i.hadEnv }); }, 700);
});
requestAnimationFrame(draw);

// Lets you open renderer/index.html in a normal browser to preview the character.
function mockBridge(){
  const noop = () => {}, h = {};
  const on = new Proxy({}, { get: (_, k) => fn => (h[k] ||= []).push(fn) });
  window.__buddy = new Proxy({}, { get: (_, k) => d => (h[k] || []).forEach(f => f(d)) });
  return { info: async () => ({ name: 'Buddy', provider: 'mock', hadEnv: true, quiet: true }), ask: async t => ({ text: 'Preview mode: ' + t, mood: 'happy', action: 'wave', done: [] }),
    tts: async () => null, stt: async () => ({ error: 'preview' }), dropFile: async () => null, hover: noop, drag: noop, menu: noop, open: noop, answer: noop, snooze: noop,
    storeGet: async () => null, storeSet: noop, petNote: noop, fling: noop, walk: noop, scaleBy: noop, on };
}
