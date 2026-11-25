// Materials for the 3D buddy: skins change what the body is MADE of (chrome, jelly, plush, knit, porcelain, lava…),
// headsets change what the real headset is made of (gold, rose gold, crystal, carbon, wood, RGB lights…).
// Everything is painted per pixel onto the 3D render, using the sphere's real surface direction for light,
// reflections and texture, so it looks like part of the model rather than a sticker. A few also move a little.
(() => {
const N0 = 512, CX = 372 * N0 / 800, CY = 398 * N0 / 800, RR = 248 * N0 / 800;           // the head sphere in the 512-px image
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v, mix = (a, b, k) => a + (b - a) * k, mix3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = h => { const n = parseInt(String(h).replace('#', ''), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const fract = x => x - Math.floor(x);
const h2 = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
const h3 = (x, y, z) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function n3(x, y, z){ const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf); let r = 0;
  for (let k = 0; k < 8; k++){ const a = k & 1, b = k >> 1 & 1, c = k >> 2 & 1; r += h3(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w); } return r; }
const fbm = (x, y, z, o = 4) => { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++){ s += a * n3(x * f, y * f, z * f); f *= 2.03; a *= .5; } return s; };
function voro(x, y, z){ const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let d1 = 9, d2 = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++){
    const px = xi + i + h3(xi + i, yi + j, zi + k), py = yi + j + h3(yi + j, zi + k, xi + i + 7), pz = zi + k + h3(zi + k, xi + i, yi + j + 3), d = Math.hypot(px - x, py - y, pz - z);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return d2 - d1; }   // distance to the nearest crack
const L = (() => { const v = [-.45, -.62, .64], m = Math.hypot(...v); return v.map(c => c / m); })();   // key light: top-left, like the render
const H = (() => { const v = [L[0], L[1], L[2] + 1], m = Math.hypot(...v); return v.map(c => c / m); })();
const lit = (s, n, wrap = 0) => { const d = (n[0] * L[0] + n[1] * L[1] + n[2] * L[2] + wrap) / (1 + wrap); return clamp(d) * .78 + .3 * (.6 + .4 * s.ao); };
const spec = (n, p) => Math.pow(clamp(n[0] * H[0] + n[1] * H[1] + n[2] * H[2]), p);
const fres = (n, p = 3) => Math.pow(1 - clamp(n[2]), p);
function studio(n){                                          // a photo-studio room reflected in shiny things
  const rx = 2 * n[2] * n[0], ry = 2 * n[2] * n[1], rz = 2 * n[2] * n[2] - 1, up = -ry;
  let c = up > 0 ? mix3([.55, .6, .7], [.97, .98, 1], sstep(0, .7, up)) : mix3([.5, .47, .46], [.28, .27, .3], sstep(0, .6, -up));
  c = mix3(c, [.08, .09, .12], Math.exp(-(up * up) / .003) * .7);                     // the horizon line every chrome ball has
  const box = sstep(.18, .1, Math.abs(rx + .45)) * sstep(.12, .25, up) * sstep(-.3, .1, rz);  // a big softbox window
  return mix3(c, [1, 1, 1], box * .9); }
const iris = h => [.5 + .5 * Math.cos(6.283 * (h)), .5 + .5 * Math.cos(6.283 * (h - .33)), .5 + .5 * Math.cos(6.283 * (h - .67))];

// ---------- skins (body materials). tint = the main colour when the material takes one ----------
const SKINS = {
  chrome: { name: 'Liquid Chrome', tint: '#dfe6f2', fx: 'glint', f: (s, n, k) => { const e = studio(n); return e.map((c, i) => clamp(c * (.55 + .45 * k[i]) + spec(n, 120) * 1.2)); } },
  gold: { name: 'Golden Idol', tint: '#f2bd3a', fx: 'glint', f: (s, n) => { const e = studio(n), l = .3 * e[0] + .6 * e[1] + .1 * e[2];
    const g = l < .5 ? mix3([.25, .13, .02], [.85, .58, .14], l * 2) : mix3([.85, .58, .14], [1, .95, .72], (l - .5) * 2); return g.map(c => clamp(c + spec(n, 140) * 1.1)); } },
  pearl: { name: 'Opal Pearl', tint: '#fbf3f6', fx: 'glint', f: (s, n, k, P) => { const ir = iris(n[2] * 1.4 + fbm(P[0] * 2, P[1] * 2, P[2] * 2) * .8);
    const c = mix3(k, ir, .22 + .45 * fres(n, 1.6)); const d = lit(s, n, .6); return c.map(v => clamp(v * (.45 + .6 * d) + spec(n, 40) * .35 + spec(n, 300) * .9)); } },
  jelly: { name: 'Gummy Jelly', tint: '#ff4f8b', fx: 'glint', f: (s, n, k, P) => {
    const thick = Math.pow(clamp(n[2]), .7), back = clamp(n[0] * -L[0] * .6 + n[1] * -L[1] * .8 + .1);   // light glowing through from behind
    let c = k.map(v => v * (.38 + .55 * thick) + back * v * .55);
    const b = voro(P[0] * 4.5, P[1] * 4.5, P[2] * 4.5), bub = sstep(.04, 0, Math.abs(b - .22)) * .35 * (1 - fres(n));      // little bubbles inside
    c = c.map((v, i) => clamp(v + bub * (.6 + .4 * k[i]) + fres(n, 2.5) * (.35 + .5 * k[i]) + spec(n, 90) * 1.3 + spec(n, 12) * .12)); return c; } },
  plush: { name: 'Cloud Plush', tint: '#f6c8de', fx: null, f: (s, n, k, P, x, y) => {
    const fur = fbm(P[0] * 16, P[1] * 16, P[2] * 16, 3) * .55 + h2(x * .7, y * .7) * .45;      // soft fuzzy strands
    const d = lit(s, n, .9); return k.map(v => clamp(v * (.55 + .5 * d) * (.82 + .3 * fur) + fres(n, 2) * .22)); } },
  knit: { name: 'Cozy Knit', tint: '#e8554e', accent: '#fff4e0', fx: null, f: (s, n, k, P, x, y, lo, la, A) => {
    const u = lo * 9, v = la * 13, cu = fract(u), row = Math.floor(v), cv = fract(v + Math.abs(cu - .5) * .9);
    const bump = Math.sin(cv * Math.PI), groove = sstep(.08, .0, Math.abs(cu - .5) - .42);
    const band = (row % 7 === 3 || row % 7 === 4) ? 1 : 0, dots = row % 7 === 0 && (Math.floor(u) % 2 === 0);
    const base = band || dots ? A : k, d = lit(s, n, .5) * (.7 + .35 * bump) * (1 - groove * .35);
    return base.map(v => clamp(v * (.25 + .8 * d) + h2(x, y) * .04)); } },
  porcelain: { name: 'Blue Porcelain', tint: '#fbfbf8', accent: '#1d4fa8', fx: 'glint', f: (s, n, k, P, x, y, lo, la, A) => {
    const gu = lo * 3.2, gv = la * 3.2, cu = fract(gu) - .5, cv = fract(gv) - .5, r = Math.hypot(cu, cv), th = Math.atan2(cv, cu) + h2(Math.floor(gu), Math.floor(gv)) * 6;
    const petal = sstep(.02, -.01, r - (.18 + .1 * Math.cos(5 * th))) * (r > .05 ? 1 : 0), ring = sstep(.015, 0, Math.abs(r - .32)) * .7;
    const vine = sstep(.025, 0, Math.abs(Math.sin(gu * 3.1 + Math.sin(gv * 4) * 1.3) * .5 - cv * .6)) * .6, ink = Math.max(petal, ring, vine);
    const c = mix3(k, A, ink * .92), e = studio(n), d = lit(s, n, .3);
    return c.map((v, i) => clamp(v * (.35 + .7 * d) + (e[i] - .5) * .12 * fres(n, 1) + spec(n, 160) * 1.1 + spec(n, 20) * .1)); } },
  lava: { name: 'Lava Core', tint: '#ff6a1a', fx: 'pulse', f: (s, n, k, P) => {
    const e = voro(P[0] * 3.2, P[1] * 3.2, P[2] * 3.2) + (fbm(P[0] * 6, P[1] * 6, P[2] * 6) - .5) * .12;
    const crack = sstep(.09, 0, e), halo = Math.exp(-e * 14) * .55, rock = .07 + .1 * fbm(P[0] * 9, P[1] * 9, P[2] * 9);
    const d = lit(s, n, .2), base = [rock * 1.1, rock * .9, rock * .85].map(v => v * (.5 + d));
    return base.map((v, i) => clamp(v + (crack + halo) * k[i] * (i === 0 ? 1.25 : i === 1 ? .9 : .6) + spec(n, 60) * .25)); } },
  aurora: { name: 'Aurora Night', tint: '#3dffb0', accent: '#b05cff', fx: 'twinkle', f: (s, n, k, P, x, y, lo, la, A) => {
    let c = mix3([.01, .03, .1], [.02, .12, .2], clamp(.5 - la * .6));
    for (let b = 0; b < 2; b++){ const y0 = .15 + b * .35 + .12 * Math.sin(lo * 2.4 + b * 2) + (fbm(lo * 2, b * 3, 1) - .5) * .3;
      const glow = Math.exp(-Math.pow((la - y0) / .13, 2)) * (.55 + .45 * Math.sin(lo * 46 + fbm(lo * 9, la * 3, b) * 8));
      c = c.map((v, i) => v + glow * (b ? A : k)[i] * .95); }
    if (h2(Math.floor(x / 2), Math.floor(y / 2)) > .985) c = c.map(v => v + .7);
    return c.map(v => clamp(v * (.75 + .3 * lit(s, n)) + spec(n, 150) + fres(n, 3) * .18)); } },
  galaxy: { name: 'Deep Space', tint: '#7a3cff', accent: '#ff4fa8', fx: 'twinkle', f: (s, n, k, P, x, y, lo, la, A) => {
    const q = fbm(P[0] * 2.5 + 3, P[1] * 2.5, P[2] * 2.5, 5), w = fbm(P[0] * 4 + q * 2, P[1] * 4, P[2] * 4, 4);
    let c = [.02, .015, .06]; c = c.map((v, i) => v + Math.pow(w, 2.2) * k[i] * 1.6 + Math.pow(q, 3) * A[i] * 1.2);
    const st = h2(Math.floor(x / 1.5), Math.floor(y / 1.5)); if (st > .975) c = c.map(v => v + (st - .975) * 40);
    return c.map(v => clamp(v * (.8 + .25 * lit(s, n)) + spec(n, 160) + fres(n, 3) * .15)); } },
  mochi: { name: 'Strawberry Mochi', tint: '#ffd6e2', fx: null, f: (s, n, k, P, x, y) => {
    const d = lit(s, n, 1.1), sss = fres(n, 1.5) * .25, dust = h2(x * 1.3, y * 1.7) > .93 ? .12 : 0;
    return k.map((v, i) => clamp(v * (.62 + .42 * d) + sss * [1, .55, .6][i] * .5 + dust + spec(n, 18) * .06)); } },
  candy: { name: 'Lollipop Swirl', tint: '#ff4f8b', accent: '#fff8f0', fx: 'glint', f: (s, n, k, P, x, y, lo, la, A) => {
    const a = Math.atan2(n[1], n[0]), r = Math.hypot(n[0], n[1]), sw = fract((a / 6.283) * 3 + r * 1.6);
    const c3 = sw < .33 ? k : sw < .66 ? A : [.45, .8, 1], d = lit(s, n, .3), e = studio(n);
    return c3.map((v, i) => clamp(v * (.3 + .75 * d) + (e[i] - .4) * .25 * fres(n, 1.2) + spec(n, 200) * 1.3 + spec(n, 25) * .15)); } },
  sakura: { name: 'Sakura Bloom', tint: '#ffd3e3', accent: '#ff7fae', fx: 'glint', f: (s, n, k, P, x, y, lo, la, A) => {
    let c = mix3(k, [1, .96, .97], clamp(-la * .5 + .4)); const gu = lo * 4.2, gv = la * 4.2;
    for (let o = 0; o < 2; o++){ const ci = Math.floor(gu + o * .5), cj = Math.floor(gv + o * .5), ox = h2(ci, cj + o * 9) * .5 + .25, oy = h2(cj + 3, ci + o) * .5 + .25;
      const du = gu + o * .5 - ci - ox, dv = gv + o * .5 - cj - oy, r = Math.hypot(du, dv), th = Math.atan2(dv, du) + h2(ci, cj) * 6, sz = .13 + h2(ci + 1, cj) * .1;
      const pet = sstep(.015, -.01, r - sz * (.65 + .35 * Math.abs(Math.cos(2.5 * th)) - .18 * sstep(.9, 1, Math.abs(Math.cos(2.5 * th))))), core = sstep(.03, 0, r - sz * .22);
      c = mix3(c, A, pet * (.55 + .45 * h2(cj, ci))); c = mix3(c, [1, .85, .4], core * .9); }
    const d = lit(s, n, .5); return c.map(v => clamp(v * (.42 + .65 * d) + spec(n, 90) * .7 + fres(n, 2) * .1)); } },
  pixel: { name: 'Arcade Pixels', tint: '#2bd2ff', fx: null, f: (s, n, k, P, x, y, lo, la) => {
    const gu = lo * 7, gv = la * 7, iu = Math.floor(gu), iv = Math.floor(gv), fu = fract(gu), fv = fract(gv);
    const pal = [[1, .25, .45], [1, .8, .2], [.25, .9, .5], k, [.6, .35, 1], [1, .5, .2]], c = pal[Math.floor(h2(iu, iv) * pal.length)];
    const bev = (fu < .1 || fv < .1 ? .28 : 0) - (fu > .9 || fv > .9 ? .3 : 0), d = lit(s, n, .3);
    return c.map(v => clamp(v * (.35 + .72 * d) + bev * .6 + spec(n, 70) * .35)); } },
  synthwave: { name: 'Synthwave', tint: '#ff3fd0', accent: '#29e6ff', fx: 'pulse', f: (s, n, k, P, x, y, lo, la, A) => {
    let c = mix3([.12, .02, .2], [.02, .01, .07], clamp(.5 + la * .7)); const gu = lo * 6, gv = la * 7;
    const lu = Math.exp(-Math.pow((fract(gu) - .5) * 2 - 0, 2) * 0) * 0 + Math.exp(-Math.pow(Math.min(fract(gu), 1 - fract(gu)) * 22, 2)), lv = Math.exp(-Math.pow(Math.min(fract(gv), 1 - fract(gv)) * 22, 2));
    c = c.map((v, i) => v + lu * A[i] * 1.1 + lv * k[i] * 1.1 + (lu + lv) * .12);
    return c.map(v => clamp(v * (.85 + .2 * lit(s, n)) + spec(n, 180) * .9 + fres(n, 2.5) * [.6, .2, .8][0] * .25)); } },
};

// ---------- headsets: what the real headset is made of ----------
const ramp = (stops, l) => { const p = clamp(l) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)); return mix3(stops[i], stops[i + 1], p - i); };
const HEADSETS = {
  gold: { name: 'Gold Plated', f: (l, x, y) => ramp([[.12, .06, .01], [.5, .3, .05], [.88, .64, .18], [1, .9, .55], [1, 1, .9]], l * 1.08) },
  rosegold: { name: 'Rose Gold', f: (l) => ramp([[.14, .05, .05], [.52, .26, .24], [.9, .62, .56], [1, .86, .82], [1, 1, 1]], l * 1.08) },
  bubblegum: { name: 'Bubblegum Gloss', f: (l) => ramp([[.25, .03, .12], [.75, .25, .5], [1, .55, .78], [1, .85, .94], [1, 1, 1]], l * 1.05) },
  mint: { name: 'Mint Matte', f: (l) => ramp([[.08, .22, .18], [.3, .62, .52], [.62, .9, .8], [.88, 1, .95]], .15 + l * .8) },
  pearl: { name: 'Pearl White', f: (l, x, y) => { const c = ramp([[.42, .4, .46], [.8, .78, .84], [.95, .94, .98], [1, 1, 1]], .25 + l * .85), ir = iris(x / 160 + y / 220);
    return mix3(c, ir, .12); } },
  carbon: { name: 'Carbon Fiber', f: (l, x, y) => { const w = ((Math.floor((x + y) / 3) + Math.floor((x - y) / 3)) & 1) ? 1.18 : .82;
    return ramp([[.01, .01, .012], [.06, .065, .08], [.3, .32, .38], [.85, .9, 1]], l).map(v => clamp(v * (l < .6 ? w : 1))); } },
  crystal: { name: 'Crystal Clear', f: (l, x, y) => { const c = ramp([[.2, .42, .6], [.5, .78, .95], [.82, .96, 1], [1, 1, 1]], .2 + l * .9);
    return h2(x, y) > .992 ? [1, 1, 1] : c; }, alpha: .78 },
  walnut: { name: 'Walnut Wood', f: (l, x, y) => { const g = .5 + .5 * Math.sin((x * .09 + fbm(x * .02, y * .02, 0) * 6) * 3.3), w = ramp([[.12, .06, .03], [.36, .2, .1], [.6, .38, .2], [.86, .7, .5]], l * .9 + .05);
    return w.map(v => v * (.82 + .25 * g)); } },
  obsidian: { name: 'Obsidian Glow', f: (l) => ramp([[0, 0, .01], [.04, .03, .08], [.25, .2, .38], [.8, .75, 1]], l), glow: 'neon' },
  rgb: { name: 'Gamer RGB', f: (l) => ramp([[0, 0, 0], [.05, .05, .07], [.28, .3, .36], [.9, .92, 1]], l), glow: 'rgb' },
  galaxy: { name: 'Cosmic', f: (l, x, y) => { const q = fbm(x * .025, y * .025, 3, 4); let c = [.04, .02, .1].map((v, i) => v + Math.pow(q, 2) * [.8, .3, 1.2][i]);
    if (h2(Math.floor(x / 1.5), Math.floor(y / 1.5)) > .975) c = [1, 1, 1]; return c.map(v => clamp(v * (.5 + l * .9))); }, glow: 'twinkle' },
};

// ---------- painting ----------
let maskCache = new Map();
function alphaOf(img, N){ const k = img.src + N; if (maskCache.has(k)) return maskCache.get(k);
  const c = document.createElement('canvas'); c.width = c.height = N; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(img, 0, 0, N, N);
  let a = null; try { const d = q.getImageData(0, 0, N, N).data; a = new Float32Array(N * N); for (let i = 0; i < N * N; i++) a[i] = d[i * 4 + 3] / 255; } catch {}
  maskCache.set(k, a); return a; }
const bodyMask = { canvas: null, key: '' };
function paintSkin(g, N, skin, hsImg, micImg){
  const M = SKINS[skin.material]; if (!M) return false;
  const tintHex = c => (c && typeof SKIN_COLORS !== 'undefined' && SKIN_COLORS[c]) || c, k = hex(tintHex(skin.tint) || M.tint), A = hex(skin.accent || M.accent || '#ffffff'), sc = N / N0, cx0 = CX * sc, cy0 = CY * sc, r0 = RR * sc;
  const hs = alphaOf(hsImg, N), mic = alphaOf(micImg, N), img = g.getImageData(0, 0, N, N), d = img.data;
  const bm = document.createElement('canvas'); bm.width = bm.height = N; const bq = bm.getContext('2d'), bimg = bq.createImageData(N, N), bd = bimg.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){
    const i = (y * N + x) * 4; if (d[i + 3] < 8) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, blue = clamp((b - Math.max(r, gg) - .04) / .2);
    const nx = (x - cx0) / r0, ny = (y - cy0) / r0, q = nx * nx + ny * ny, cover = (hs ? hs[y * N + x] : 0) + (mic ? mic[y * N + x] : 0);
    let w = q < .975 ? clamp(1 - cover) : blue * clamp(1 - cover);                      // the whole sphere (highlights too), minus headset + mic
    if (q >= .975 && q < 1.03) w = Math.max(w * (1 - cover), blue);
    if (w <= 0) continue;
    const lum = .3 * r + .59 * gg + .11 * b, s = { ao: clamp(lum / .36) };
    const qq = Math.min(q, .999), nz = Math.sqrt(1 - qq), n = [nx / Math.sqrt(Math.max(q, 1e-6)) * Math.sqrt(qq), ny / Math.sqrt(Math.max(q, 1e-6)) * Math.sqrt(qq), nz];
    const lo = Math.atan2(n[0], n[2]), la = Math.asin(clamp(-n[1] * .5 + .5) * 2 - 1);
    let out = q < 1.03 ? M.f(s, n, k, n, x, y, lo, la, A) : (M.ant ? M.ant(s.ao) : (M.fx === 'twinkle' || M.fx === 'pulse' ? A : k).map(v => clamp(v * (.15 + 1.05 * Math.min(1, lum / .42)) + Math.max(0, lum - .72) * 1.6)));   // antennas match the skin
    for (let j = 0; j < 3; j++) d[i + j] = 255 * mix([r, gg, b][j], out[j], w);
    bd[i] = bd[i + 1] = bd[i + 2] = 255; bd[i + 3] = 255 * (q < 1 ? w : 0);
  }
  g.putImageData(img, 0, 0); bq.putImageData(bimg, 0, 0); bodyMask.canvas = bm; bodyMask.key = skin.id; return true;
}
function paintHeadset(g, N, hsStyle, hsImg){
  const M = HEADSETS[hsStyle]; if (!M) return false; const a = alphaOf(hsImg, N); if (!a) return false;
  const img = g.getImageData(0, 0, N, N), d = img.data;
  for (let i = 0, p = 0; p < N * N; p++, i += 4){ const w = a[p]; if (w < .02 || d[i + 3] < 8) continue;
    const x = p % N, y = (p / N) | 0, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, l = .3 * r + .59 * gg + .11 * b, c = M.f(l, x, y);
    for (let j = 0; j < 3; j++) d[i + j] = 255 * mix([r, gg, b][j], c[j], w);
    if (M.alpha) d[i + 3] *= mix(1, M.alpha, w * (1 - l));
  }
  g.putImageData(img, 0, 0); return true;
}
// ---------- small live touches drawn every frame (cheap: composited, not per pixel) ----------
const lay = document.createElement('canvas'); lay.width = lay.height = N0; const LQ = lay.getContext('2d');
const twinkles = Array.from({ length: 14 }, (_, i) => { const a = h2(i, 3) * 6.283, r = Math.sqrt(h2(i, 9)) * .85; return [CX + Math.cos(a) * r * RR, CY + Math.sin(a) * r * RR, h2(i, 5) * 6]; });
function overlay(cx, t, skin, hsStyle, hsImg, draw){            // draw(layer) puts a 512-px layer onto the head
  const fx = skin && SKINS[skin.material]?.fx;
  if (fx && bodyMask.canvas && bodyMask.key === skin.id) {
    LQ.setTransform(1, 0, 0, 1, 0, 0); LQ.clearRect(0, 0, N0, N0); LQ.globalCompositeOperation = 'source-over';
    if (fx === 'glint') { const ph = (t / 4200) % 1, p = -260 + ph * 900; if (ph < .45) { const gr = LQ.createLinearGradient(p - 70, p - 140, p + 70, p + 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); LQ.fillStyle = gr; LQ.fillRect(0, 0, N0, N0); } }
    if (fx === 'twinkle') twinkles.forEach(([x, y, ph]) => { const a = Math.max(0, Math.sin(t / 380 + ph * 3)); if (a < .2) return; LQ.fillStyle = `rgba(255,255,255,${a})`; LQ.beginPath(); for (let j = 0; j < 8; j++){ const q = j * Math.PI / 4, l = j % 2 ? 1 : 4.5 * a; LQ.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); } LQ.fill(); });
    if (fx === 'pulse') { const a = .12 + .12 * Math.sin(t / 420); LQ.fillStyle = `rgba(255,120,40,${a})`; if (skin.material === 'synthwave') LQ.fillStyle = `rgba(255,80,220,${a})`; LQ.fillRect(0, 0, N0, N0); }
    LQ.globalCompositeOperation = 'destination-in'; LQ.drawImage(bodyMask.canvas, 0, 0, N0, N0); draw(lay, 'lighter');
  }
  const gl = hsStyle && HEADSETS[hsStyle]?.glow; if (!gl || !hsImg?.complete) return;
  LQ.setTransform(1, 0, 0, 1, 0, 0); LQ.clearRect(0, 0, N0, N0); LQ.globalCompositeOperation = 'source-over';
  if (gl === 'rgb') { const off = (t / 9) % N0, gr = LQ.createLinearGradient(-N0 + off, 0, off + N0, N0 * .3); for (let i = 0; i <= 12; i++) gr.addColorStop(i / 12, `hsl(${i * 60},100%,58%)`); LQ.fillStyle = gr; LQ.fillRect(0, 0, N0, N0); }
  if (gl === 'neon') { const a = .55 + .45 * Math.sin(t / 300); LQ.fillStyle = `rgba(140,70,255,${a})`; LQ.fillRect(0, 0, N0, N0); }
  if (gl === 'twinkle') twinkles.forEach(([x, y, ph], i) => { const a = Math.max(0, Math.sin(t / 300 + ph * 4)); LQ.fillStyle = `rgba(255,255,255,${a})`; LQ.fillRect(70 + (i * 37) % 380, 60 + (i * 53) % 260, 2.5, 2.5); });
  LQ.globalCompositeOperation = 'destination-in'; LQ.drawImage(hsImg, 0, 0, N0, N0);
  draw(lay, 'lighter', gl === 'twinkle' ? 1 : .6);
}
window.MAT = { SKINS, HEADSETS, paintSkin, paintHeadset, overlay };
})();
