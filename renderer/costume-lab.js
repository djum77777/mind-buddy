// Costume lab: turns a costume picture of the buddy into a costume the app can wear (same steps as tools/make-costume.py).
// Finds the blue face, paints out the picture's own eyes and mouth (the live face draws there), lines it up with the
// buddy and returns an 896-px sprite plus the face points. Runs in a hidden window: window.convert(dataUrl, id, name).
(() => {
'use strict';
const C = [238.08, 254.72], RH = 158.72, SC = .92 * RH / 350, REF_D = 254.7 * SC, REF_MID = [C[0] + (477 - 550) * SC, C[1] + (628 - 642.5) * SC];

const load = src => new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => bad(new Error('picture would not load')); im.src = src; });
function canvas(w, h){ const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// connected regions of a 0/1 mask: returns { lab, comps: [{ n, x0, y0, x1, y1, cx, cy }] }
function regions(m, W, H){
  const lab = new Int32Array(W * H), comps = [null], stack = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++){
    if (!m[i] || lab[i]) continue;
    const id = comps.length; let sp = 0, n = 0, sx = 0, sy = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; stack[sp++] = i; lab[i] = id;
    while (sp){ const p = stack[--sp], x = p % W, y = (p / W) | 0; n++; sx += x; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && m[p - 1] && !lab[p - 1]) { lab[p - 1] = id; stack[sp++] = p - 1; } if (x < W - 1 && m[p + 1] && !lab[p + 1]) { lab[p + 1] = id; stack[sp++] = p + 1; }
      if (y > 0 && m[p - W] && !lab[p - W]) { lab[p - W] = id; stack[sp++] = p - W; } if (y < H - 1 && m[p + W] && !lab[p + W]) { lab[p + W] = id; stack[sp++] = p + W; } }
    comps.push({ id, n, x0, y0, x1, y1, cx: sx / n, cy: sy / n });
  }
  return { lab, comps };
}
// grow (r > 0) a 0/1 mask by r pixels, using a blurred copy (fast, round)
function grow(m, W, H, r){
  const c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), id = g.createImageData(W, H);
  for (let i = 0; i < W * H; i++){ id.data[i * 4 + 3] = m[i] ? 255 : 0; }
  g.putImageData(id, 0, 0); const c2 = canvas(W, H), g2 = c2.getContext('2d', { willReadFrequently: true }); g2.filter = `blur(${r / 2}px)`; g2.drawImage(c, 0, 0);
  const d = g2.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) out[i] = d[i * 4 + 3] > 8 ? 1 : 0; return out;
}
function hull(points){                                     // convex hull (monotone chain)
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = []; for (const q of p){ while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--){ const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

window.convert = async function(src, id, name){
  const im = await load(src); const W = im.naturalWidth, H = im.naturalHeight, A = (W * H) / (1254 * 1254);
  const cv = canvas(W, H), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data, N = W * H;
  // a picture without transparency (white or flat background): cut the background away from the corners
  let opaque = 0; for (let i = 0; i < N; i += 97) if (d[i * 4 + 3] > 250) opaque++;
  if (opaque / (N / 97) > .95) {
    const bg = [d[0], d[1], d[2]], near = i => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < 60;
    const seen = new Uint8Array(N), st = [0, W - 1, N - W, N - 1];
    while (st.length){ const p = st.pop(); if (seen[p] || !near(p)) continue; seen[p] = 1; d[p * 4 + 3] = 0; const x = p % W;
      if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (p >= W) st.push(p - W); if (p < N - W) st.push(p + W); }
  }
  const R = i => d[i * 4] / 255, G = i => d[i * 4 + 1] / 255, Bl = i => d[i * 4 + 2] / 255, Al = i => d[i * 4 + 3] / 255;
  const blue = new Uint8Array(N), white = new Uint8Array(N), dark = new Uint8Array(N), orange = new Uint8Array(N);
  for (let i = 0; i < N; i++){ const r = R(i), gg = G(i), b = Bl(i), a = Al(i); if (a <= .5) continue;
    if (b > r + .25 && b > gg + .1) blue[i] = 1; if (r > .8 && gg > .8 && b > .8) white[i] = 1; if (.3 * r + .59 * gg + .11 * b < .22) dark[i] = 1;
    if (r > .85 && gg > .33 && gg < .65 && b < .28) orange[i] = 1; }
  // the face = biggest blue region; "inside the face" = its convex hull
  const bl = regions(blue, W, H), face = bl.comps.slice(1).sort((a, b) => b.n - a.n)[0]; if (!face) throw new Error('no blue face found');
  const pts = []; for (let y = face.y0; y <= face.y1; y += 2) { let a = -1, b = -1; for (let x = face.x0; x <= face.x1; x++) if (bl.lab[y * W + x] === face.id) { if (a < 0) a = x; b = x; } if (a >= 0) pts.push([a, y], [b, y]); }
  const hc = canvas(W, H), hg = hc.getContext('2d', { willReadFrequently: true }), hp = hull(pts); hg.beginPath(); hp.forEach(([x, y], k) => k ? hg.lineTo(x, y) : hg.moveTo(x, y)); hg.closePath(); hg.fill();
  const hd = hg.getImageData(0, 0, W, H).data, inside = i => hd[i * 4 + 3] > 128;
  // the picture's own eyes: the two biggest white regions inside the face
  const wl = regions(white, W, H);
  const eyes = wl.comps.slice(1).filter(c => c.n > 6000 * A && inside(Math.round(c.cy) * W + Math.round(c.cx))).sort((a, b) => b.n - a.n).slice(0, 2).sort((a, b) => a.cx - b.cx);
  if (eyes.length < 2) throw new Error('could not find both eyes: the face may be covered');
  let mask = new Uint8Array(N); for (let i = 0; i < N; i++) if (wl.lab[i] === eyes[0].id || wl.lab[i] === eyes[1].id) mask[i] = 1;
  mask = grow(mask, W, H, 6);
  { const out = new Uint8Array(N), st = [0]; while (st.length){ const p = st.pop(); if (out[p] || mask[p]) continue; out[p] = 1; const x = p % W;    // fill the pupils (holes)
      if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (p >= W) st.push(p - W); if (p < N - W) st.push(p + W); }
    for (let i = 0; i < N; i++) if (!out[i]) mask[i] = 1; }
  const mid = [(eyes[0].cx + eyes[1].cx) / 2, (eyes[0].cy + eyes[1].cy) / 2], eyeD = eyes[1].cx - eyes[0].cx;
  // the picture's own mouth: a small dark region below the eyes
  const dl = regions(dark, W, H);
  const mouth = dl.comps.slice(1).filter(c => c.n > 300 * A && c.n < 9000 * A && inside(Math.round(c.cy) * W + Math.round(c.cx)) && c.cy > mid[1] + eyeD * .3 && c.cy < mid[1] + eyeD && Math.abs(c.cx - mid[0]) < eyeD * .5)
    .sort((a, b) => Math.abs(a.cx - mid[0]) - Math.abs(b.cx - mid[0]))[0];
  if (mouth) for (let i = 0; i < N; i++) if (dl.lab[i] === mouth.id) mask[i] = 1;
  mask = grow(mask, W, H, 12); for (let i = 0; i < N; i++) if (d[i * 4 + 3] < 50) mask[i] = 0;
  // paint the holes from their surroundings (push-pull: shrink the picture with holes, grow it back)
  const holes = canvas(W, H), hgc = holes.getContext('2d', { willReadFrequently: true }), hi = new ImageData(new Uint8ClampedArray(d), W, H);
  for (let i = 0; i < N; i++) if (mask[i]) hi.data[i * 4 + 3] = 0;
  hgc.putImageData(hi, 0, 0);
  const levels = [holes]; while (levels[levels.length - 1].width > 8){ const p = levels[levels.length - 1], c = canvas(Math.max(1, p.width >> 1), Math.max(1, p.height >> 1)); c.getContext('2d').drawImage(p, 0, 0, c.width, c.height); levels.push(c); }
  let up = levels[levels.length - 1];
  for (let k = levels.length - 2; k >= 0; k--){ const c = canvas(levels[k].width, levels[k].height), q = c.getContext('2d'); q.filter = 'blur(1px)'; q.drawImage(up, 0, 0, c.width, c.height); q.filter = 'none'; q.drawImage(levels[k], 0, 0); up = c; }
  const fillD = up.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const soft = grow(mask, W, H, 4);
  for (let i = 0; i < N; i++) if (soft[i]) { const k = mask[i] ? 1 : .5; for (let j = 0; j < 3; j++) d[i * 4 + j] = d[i * 4 + j] * (1 - k) + fillD[i * 4 + j] * k; }
  g.putImageData(img, 0, 0);
  // tone of the face (for eyelids), the mic and the antenna tips
  let tr = 0, tg = 0, tb = 0, tn = 0; for (let i = 0; i < N; i += 7) if (bl.lab[i] === face.id) { tr += d[i * 4]; tg += d[i * 4 + 1]; tb += d[i * 4 + 2]; tn++; }
  const tone = '#' + [tr, tg, tb].map(v => Math.round(v / Math.max(1, tn)).toString(16).padStart(2, '0')).join('');
  const ol = regions(orange, W, H), mic = ol.comps.slice(1).filter(c => c.n > 3000 * A && c.cy > mid[1] + eyeD * .6 && Math.abs(c.cx - mid[0]) < eyeD * 1.2).sort((a, b) => b.n - a.n)[0];
  const tips = bl.comps.slice(1).filter(c => c.id !== face.id && c.n > 1500 * A && c.n < 40000 * A && c.cx > mid[0] + eyeD * .9 && c.cy < mid[1] && (c.x1 - c.x0 + 1) / (c.y1 - c.y0 + 1) > .6 && (c.x1 - c.x0 + 1) / (c.y1 - c.y0 + 1) < 1.7).sort((a, b) => a.cy - b.cy).slice(0, 3);
  // line it up with the buddy, shrinking to fit the window if needed
  let ys0 = H, ys1 = 0, xs0 = W, xs1 = 0; for (let i = 0; i < N; i++) if (d[i * 4 + 3] > 25) { const x = i % W, y = (i / W) | 0; if (y < ys0) ys0 = y; if (y > ys1) ys1 = y; if (x < xs0) xs0 = x; if (x > xs1) xs1 = x; }
  let s = REF_D / eyeD; const at = (x, y, sc, lim) => [C[0] + (REF_MID[0] - C[0]) * lim + (x - mid[0]) * sc, C[1] + (REF_MID[1] - C[1]) * lim + (y - mid[1]) * sc];
  const lim = Math.min(1, (2.0 * RH) / Math.max(1, C[1] - at(0, ys0, s, 1)[1]), (1.45 * RH) / Math.max(1, at(0, ys1, s, 1)[1] - C[1]), (2.15 * RH) / Math.max(1, C[0] - at(xs0, 0, s, 1)[0]), (2.15 * RH) / Math.max(1, at(xs1, 0, s, 1)[0] - C[0]));
  s *= lim; const to = (x, y) => at(x, y, s, lim);
  const out = canvas(896, 896), og = out.getContext('2d'); og.imageSmoothingQuality = 'high'; const [ox, oy] = to(0, 0); og.drawImage(cv, ox + 192, oy + 192, W * s, H * s);
  const P8 = p => [Math.round(p[0] * 15.625) / 10, Math.round(p[1] * 15.625) / 10], k = s * 1.5625;
  const eye = c => ({ c: P8(to(c.cx, c.cy)), rx: Math.round((c.x1 - c.x0 + 1) / 2 * k * 10) / 10, ry: Math.round((c.y1 - c.y0 + 1) / 2 * k * 10) / 10 });
  const spec = { id, name, file: `costumes/${id}.png`, L: eye(eyes[0]), R: eye(eyes[1]), mouth: P8(to(...(mouth ? [mouth.cx, mouth.cy] : [mid[0], mid[1] + eyeD * .65]))),
    mic: P8(to(...(mic ? [mic.cx, mic.cy] : [mid[0], mid[1] + eyeD * 1.2]))), tone, tips: tips.length ? tips.map(c => P8(to(c.cx, c.cy))) : [P8(to(mid[0] + eyeD * 1.6, mid[1] - eyeD))] };
  // where its headset is, so her headset colour can be applied to this costume too (same steps as tools/headset-mask.py)
  let hsMask = null;
  try {
    const S = 896, od = og.getImageData(0, 0, S, S).data, M = S * S, bl2 = new Uint8Array(M), gr = new Uint8Array(M);
    for (let i = 0; i < M; i++){ const r = od[i * 4] / 255, g2 = od[i * 4 + 1] / 255, b = od[i * 4 + 2] / 255, al = od[i * 4 + 3] / 255; if (al <= .5) continue;
      const mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), sat = (mx - mn) / (mx + 1e-6), lum = .3 * r + .59 * g2 + .11 * b;
      if (b > r + .25 && b > g2 + .1) bl2[i] = 1; else if (sat < .22 && lum < .84) gr[i] = 1; }
    const fr = regions(bl2, S, S), fc = fr.comps.slice(1).sort((a, b) => b.n - a.n)[0], gl = regions(gr, S, S);
    const ey = Math.round((spec.L.c[1] + spec.R.c[1]) / 2 / 1.5625) + 192, picks = new Set();
    for (const [x, dir] of [[fc.x0, -1], [fc.x1, 1]]) for (let dx = 0; dx < 70; dx += 2) { const xx = Math.max(0, Math.min(S - 1, x + dir * dx)); let best = 0, bn = 0;
      for (let y = Math.max(0, ey - 30); y < Math.min(S, ey + 30); y++){ const id = gl.lab[y * S + xx]; if (id && gl.comps[id].n > 400 && gl.comps[id].n > bn) { best = id; bn = gl.comps[id].n; } }
      if (best) { picks.add(best); break; } }
    const w = fc.x1 - fc.x0, h = fc.y1 - fc.y0, mk = new Uint8Array(M); let area = 0;
    for (let i = 0; i < M; i++){ if (!picks.has(gl.lab[i])) continue; const x = i % S, y = (i / S) | 0;
      if (x > fc.x0 - w * .2 && x < fc.x0 + w * 1.2 && y > fc.y0 - h * .35 && y < fc.y0 + h * 1.25) { mk[i] = 1; area++; } }
    const ratio = area / Math.max(1, fc.n);
    if (picks.size >= 1 && ratio > .12 && ratio < .5) {
      const grown = grow(mk, S, S, 2), mc = canvas(S, S), mg = mc.getContext('2d'), md = mg.createImageData(S, S);
      for (let i = 0; i < M; i++) if (grown[i] && od[i * 4 + 3] > 25) { md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = 255; }
      mg.putImageData(md, 0, 0); hsMask = mc.toDataURL('image/png'); spec.hsMask = `costumes/${id}-hs.png`;
    }
  } catch (e) { /* no headset tint for this one */ }
  return { sprite: out.toDataURL('image/png'), spec, hsMask, fit: Math.round(lim * 1000) / 1000 };
};

// ---- cut the merch out of a converted costume picture, as a LAYER for the one shared body (same steps as tools/make-layer.py)
window.cutLayer = async function(spriteUrl, hsUrl, spec, baseUrl, baseHsUrl, baseSpec, slot){
  const S = 896, M = S * S, px = async u => { if (!u) return null; const im = await load(u), c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, S, S); return { c, d: g.getImageData(0, 0, S, S).data }; };
  let [art, ahs, bhs] = await Promise.all([px(spriteUrl), px(hsUrl), px(baseHsUrl)]);
  const eyeY = sp => (sp.L.c[1] + sp.R.c[1]) / 2 / 1.5625 + 192;
  const cups = (m, ey) => { let xL = S, xR = 0; for (let y = Math.round(ey - 40); y < ey + 110; y++) for (let x = 0; x < S; x++) if (m.d[(y * S + x) * 4 + 3] > 128) { if (x < xL) xL = x; if (x > xR) xR = x; }
    let yl = 0, nl = 0, yr = 0, nr = 0; for (let y = Math.round(ey - 40); y < ey + 110; y++) for (let x = 0; x < S; x++) if (m.d[(y * S + x) * 4 + 3] > 128) { if (x < xL + 25) { yl += y; nl++; } if (x > xR - 25) { yr += y; nr++; } }
    return xR > xL ? [xL, xR, (yl / Math.max(1, nl) + yr / Math.max(1, nr)) / 2] : null; };
  let s, tx, ty; const bc = bhs && cups(bhs, eyeY(baseSpec)); let ac = ahs && cups(ahs, eyeY(spec));
  // no headset outline for this drawing: find its ear cups directly (grey/silver/black, not blue, not orange), the most reliable anchor for hats
  if (!ac) { const ps = { d: new Uint8ClampedArray(art.d.length) };
    for (let i = 0; i < M; i++){ const r = art.d[i * 4], g = art.d[i * 4 + 1], b = art.d[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (art.d[i * 4 + 3] > 128 && (mx - mn) / (mx + 1) < .22) ps.d[i * 4 + 3] = 255; }
    ac = cups(ps, eyeY(spec)); }
  if (bc && ac) { s = (bc[1] - bc[0]) / (ac[1] - ac[0]); tx = bc[0] - ac[0] * s; ty = bc[2] - ac[2] * s; }
  else { const e = (sp, k) => [sp[k].c[0] / 1.5625 + 192, sp[k].c[1] / 1.5625 + 192], a0 = e(spec, 'L'), a1 = e(spec, 'R'), b0 = e(baseSpec, 'L'), b1 = e(baseSpec, 'R');
    s = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / Math.hypot(a1[0] - a0[0], a1[1] - a0[1]); tx = b0[0] - a0[0] * s; ty = b0[1] - a0[1] * s; }
  const al = canvas(S, S), ag = al.getContext('2d', { willReadFrequently: true }); ag.setTransform(s, 0, 0, s, tx, ty); ag.drawImage(art.c, 0, 0);
  const hsA = canvas(S, S), hg = hsA.getContext('2d', { willReadFrequently: true }); if (ahs) { hg.setTransform(s, 0, 0, s, tx, ty); hg.drawImage(ahs.c, 0, 0); }
  const img = ag.getImageData(0, 0, S, S), d = img.data, hd = hg.getImageData(0, 0, S, S).data;
  let hsm = new Uint8Array(M); for (let i = 0; i < M; i++) if (hd[i * 4 + 3] > 128) hsm[i] = 1; hsm = grow(hsm, S, S, 2);
  const ey = eyeY(baseSpec), exL = baseSpec.L.c[0] / 1.5625 + 192, exR = baseSpec.R.c[0] / 1.5625 + 192, eyeD = exR - exL, my = baseSpec.mouth[1] / 1.5625 + 192;
  const xL = bc ? bc[0] : exL - eyeD, xR = bc ? bc[1] : exR + eyeD;
  const keep = new Uint8Array(M);
  let bandZone = null; if (bhs) { bandZone = new Uint8Array(M); for (let i = 0; i < M; i++) if (bhs.d[i * 4 + 3] > 128) bandZone[i] = 1; bandZone = grow(bandZone, S, S, 14); }
  for (let i = 0; i < M; i++){ const a = d[i * 4 + 3] / 255; if (a <= .35 || hsm[i]) continue; const x = i % S, y = (i / S) | 0;
    const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx + 1e-6), lum = .3 * r + .59 * g + .11 * b;
    const hue = (() => { if (mx === mn) return 0; let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h *= 60; return h < 0 ? h + 360 : h; })();
    const bodyBlue = hue >= 196 && hue <= 236;                                     // the buddy's blue (violet, navy-purple, teal hats are not)
    if (bodyBlue && sat > .45 && b > .35) continue;                                  // glossy body blue
    if (r > .7 && g > .28 && g < .72 && b < .42 && y > ey) continue;                 // the mic foam
    if (slot === 'neck') { if (y > my + 8 && Math.abs(x - (exL + exR) / 2) < eyeD * .9) keep[i] = 1; continue; }
    if (slot === 'halo') { if (y < ey - eyeD * .9) keep[i] = 1; continue; }
    if (y >= ey - eyeD * .18 || x < xL - 60 || x > xR + 40) continue;                // hats: above the eyes
    if (bodyBlue && lum > .4 && sat > .12) continue;                                 // shine on the head and antennae
    if (sat < .15 && b >= r - .01 && lum > .35) continue;                            // silver headset metal
    if (slot === 'head' && bandZone && bandZone[i] && lum < .35 && sat < .3) continue;    // the picture's own black headband (ours is drawn instead)
    keep[i] = 1; }
  if (slot === 'head') {                                          // the drawing's own black headband: drop dark grey bits, unless the hat itself is mostly black
    let tot = 0, dk = 0; const isDk = i => { const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); return .3 * r + .59 * g + .11 * b < .32 && (mx - mn) / (mx + 1e-6) < .35; };
    for (let i = 0; i < M; i++) if (keep[i]) { tot++; if (isDk(i)) dk++; }
    if (dk / Math.max(1, tot) < .4) for (let i = 0; i < M; i++) if (keep[i] && isDk(i)) keep[i] = 0; }
  const rg = regions(keep, S, S), big = new Set(rg.comps.slice(1).filter(c => c.n >= (slot === 'head' ? 2000 : 150)).map(c => c.id));
  // fill holes inside the piece (stars, highlights, patterns the rules dropped)
  { const inP = new Uint8Array(M); for (let i = 0; i < M; i++) if (big.has(rg.lab[i])) inP[i] = 1;
    const out = new Uint8Array(M), st = []; for (let x = 0; x < S; x++) st.push(x, M - S + x); for (let y = 0; y < S; y++) st.push(y * S, y * S + S - 1);
    while (st.length){ const p = st.pop(); if (out[p] || inP[p]) continue; out[p] = 1; const x = p % S; if (x > 0) st.push(p - 1); if (x < S - 1) st.push(p + 1); if (p >= S) st.push(p - S); if (p < M - S) st.push(p + S); }
    for (let i = 0; i < M; i++) if (!out[i] && !inP[i] && d[i * 4 + 3] > 60) big.add(rg.lab[i] || -1), rg.lab[i] = rg.lab[i] || -1; }
  let n = 0; for (let i = 0; i < M; i++){ if (big.has(rg.lab[i])) n++; else d[i * 4 + 3] = 0; }
  if (n < 1500) throw new Error('no clear merch piece found in the picture');
  ag.setTransform(1, 0, 0, 1, 0, 0); ag.putImageData(img, 0, 0);
  return { layer: al.toDataURL('image/png'), pixels: n, scale: Math.round(s * 1000) / 1000 };
};
})();
