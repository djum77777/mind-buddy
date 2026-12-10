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

// ---- merch drawn on the GREEN MANNEQUIN (magenta background): everything green or magenta goes, what is left is the item.
// No guessing which pixels are "buddy": nothing of the buddy is in the picture. Lined up with our body by the mannequin's outline.
// An outfit is fitted to OUR body instead of trusting painter.buddy's alignment:
//  1. its drawing is used only OUTSIDE our buddy's silhouette (hood shape, ears, fabric); everything it drew over the buddy is dropped
//  2. the app draws the hood's rim itself, along our real outline, in the hood's own colour, with a soft shadow onto the headset
//  3. the space between hood and head is filled with the hood's shaded inside; no gaps, no pink or green fringe
//  4. the face, microphone, mic arm and antennae always stay in front
function fitOutfit(lc, bd, S){
  const g = lc.getContext('2d', { willReadFrequently: true }), img = g.getImageData(0, 0, S, S), d = img.data, M = S * S;
  const B = new Uint8Array(M), notB = new Uint8Array(M);
  for (let i = 0; i < M; i++) { if (bd[i * 4 + 3] > 150) B[i] = 1; else notB[i] = 1; }   // the body's faint outer glow is not body
  let bx0 = S, bx1 = 0, by0 = S, by1 = 0;
  for (let i = 0; i < M; i++){ if (!B[i]) continue; const r = bd[i * 4], b = bd[i * 4 + 2]; if (b > r + 70 && b > 150) { const x = i % S, y = (i / S) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; } }
  const R = Math.min(bx1 - bx0, by1 - by0) / 2, cx = bx0 + R, cy = by0 + R;
  const prot = new Uint8Array(M);
  for (let i = 0; i < M; i++){ if (!B[i]) continue; const x = i % S, y = (i / S) | 0, r = bd[i * 4], gg = bd[i * 4 + 1], b = bd[i * 4 + 2], dist = Math.hypot(x - cx, y - cy);
    if ((r > 170 && gg > 60 && gg < 190 && b < 110) || (y > cy + R * .55 && x > cx - R * .2) || (x > cx + R * .3 && y < cy + R * .1 && dist > R * 1.03 && b > r + 60 && b > 120)) prot[i] = 1; }   // the antennae themselves (blue), not the headset around them
  const P = grow(prot, S, S, 6), nearOut = grow(notB, S, S, 4), B2 = grow(B, S, S, 2);
  // 1. drop the drawing over and right around our buddy, and its leftover green
  for (let i = 0; i < M; i++){ if (d[i * 4 + 3] < 8) continue; const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
    if ((B[i] && P[i]) || gg > Math.max(r, b) + 22) d[i * 4 + 3] = 0; }
  // crumbs: little pieces of hood cut off by the antennae or the mic are dropped
  { const on = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] > 40) on[i] = 1;
    const rg = regions(on, S, S); let top = 0; for (let k = 1; k < rg.comps.length; k++) top = Math.max(top, rg.comps[k].n);
    for (let i = 0; i < M; i++){ const k = rg.lab[i]; if (k && rg.comps[k].n < top * .03) d[i * 4 + 3] = 0; } }
  // pink edge left by the magenta background
  for (let pass = 0; pass < 2; pass++) for (let i = S; i < M - S; i++){ if (d[i * 4 + 3] < 10) continue; const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], tint = Math.min(r, b) - gg;
    const edge = d[(i - 1) * 4 + 3] < 40 || d[(i + 1) * 4 + 3] < 40 || d[(i - S) * 4 + 3] < 40 || d[(i + S) * 4 + 3] < 40;
    if (tint > 28 && edge) d[i * 4 + 3] = 0; else if (tint > 10) { d[i * 4] = Math.min(r, gg + 22); d[i * 4 + 2] = Math.min(b, gg + 14); } }
  // the hood's own colour, spread inwards (blur of what is left, alpha-normalised)
  const t = canvas(S, S); t.getContext('2d').putImageData(img, 0, 0);
  const col = (px) => { const c = canvas(S, S), cg = c.getContext('2d', { willReadFrequently: true }); cg.filter = `blur(${px}px)`; cg.drawImage(t, 0, 0); return cg.getImageData(0, 0, S, S).data; };
  const c1 = col(6), c2 = col(22);
  const pick = (i, k) => { const A = c1[i * 4 + 3] > 60 ? c1 : c2; return [A[i * 4] * k, A[i * 4 + 1] * k, A[i * 4 + 2] * k, A[i * 4 + 3]]; };   // canvas data is not premultiplied
  const hood = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] > 160) hood[i] = 1;
  // 3. inside of the hood: empty pixels the hood closes in, around our buddy
  const open = new Uint8Array(M), st = [];
  for (let x = 0; x < S; x++) st.push(x, M - S + x); for (let y = 0; y < S; y++) st.push(y * S, y * S + S - 1);
  while (st.length){ const p = st.pop(); if (open[p] || hood[p] || B[p]) continue; open[p] = 1; const x = p % S; if (x > 0) st.push(p - 1); if (x < S - 1) st.push(p + 1); if (p >= S) st.push(p - S); if (p < M - S) st.push(p + S); }
  // everything inside the hoodie's outline that isn't our buddy is hoodie fabric: close the outline of hood + buddy, fill it,
  // and paint what's left over in the hood's own colour (slightly shaded, it's the inside of the hood). Not between the antennae.
  const HB = new Uint8Array(M); for (let i = 0; i < M; i++) HB[i] = hood[i] || B[i] ? 1 : 0;
  const closed = (() => { const gr = grow(HB, S, S, 22), inv = new Uint8Array(M); for (let i = 0; i < M; i++) inv[i] = gr[i] ? 0 : 1; const gi = grow(inv, S, S, 22), out = new Uint8Array(M); for (let i = 0; i < M; i++) out[i] = gi[i] ? 0 : 1; return out; })();
  const opn = new Uint8Array(M), st2 = []; for (let x = 0; x < S; x++) st2.push(x, M - S + x); for (let y = 0; y < S; y++) st2.push(y * S, y * S + S - 1);
  while (st2.length){ const p = st2.pop(); if (opn[p] || closed[p]) continue; opn[p] = 1; const x = p % S; if (x > 0) st2.push(p - 1); if (x < S - 1) st2.push(p + 1); if (p >= S) st2.push(p - S); if (p < M - S) st2.push(p + S); }
  const antZone = i => { const x = i % S, y = (i / S) | 0; return x > cx + R * .45 && y < cy + R * .2 && Math.hypot(x - cx, y - cy) > R * .95; };
  const slitH = grow(hood, S, S, 9), slitB = grow(B, S, S, 9);
  const meanC = (() => { let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < M; i += 3) if (hood[i]) { r += d[i * 4]; gg += d[i * 4 + 1]; b += d[i * 4 + 2]; n++; } return n ? [r / n, gg / n, b / n] : [90, 70, 60]; })();
  // holes inside our buddy's own outline (the see-through gaps of the base picture between the ball and the headset)
  const deepHole = (() => { const o2 = new Uint8Array(M), st3 = []; for (let x = 0; x < S; x++) st3.push(x, M - S + x); for (let y = 0; y < S; y++) st3.push(y * S, y * S + S - 1);
    while (st3.length){ const p = st3.pop(); if (o2[p] || B[p]) continue; o2[p] = 1; const x = p % S; if (x > 0) st3.push(p - 1); if (x < S - 1) st3.push(p + 1); if (p >= S) st3.push(p - S); if (p < M - S) st3.push(p + S); }
    const h = new Uint8Array(M); for (let i = 0; i < M; i++) if (!o2[i] && !B[i]) h[i] = 1; return h; })();
  for (let i = 0; i < M; i++) if (!hood[i] && !B[i] && (deepHole[i] || !open[i] || (!opn[i] && !antZone(i)) || (slitH[i] && slitB[i]))) { let [r, gg, b, a] = pick(i, .82);
    if (a < 10 || deepHole[i]) { r = meanC[0] * .55; gg = meanC[1] * .55; b = meanC[2] * .55; }      // gaps deep inside the headset (between ball, band and ear cups): the hood's shaded inside
    d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
}
window.cutMannequin = async function(rawUrl, baseUrl, slot, outfit = ''){
  const im = await load(rawUrl), W = im.naturalWidth, H = im.naturalHeight, N = W * H, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data, green = new Uint8Array(N), item = new Uint8Array(N), kk = new Float32Array(N);
  let gx0 = W, gx1 = 0, gy1 = 0, ng = 0, nm = 0;
  for (let i = 0; i < N; i++){ const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], kg = gg - Math.max(r, b), km = Math.min(r, b) > 195 ? Math.min(r, b) - 2.2 * gg : -99; kk[i] = Math.max(kg - 15, km - 25);   // magenta = strong red+blue with almost no green (so lilac, pink and purple items survive)
    if (kg > 45) { green[i] = 1; ng++; const x = i % W, y = (i / W) | 0; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (y > gy1) gy1 = y; } else if (km > 60) nm++;
    else if (kg > 8 && gg < 125 && gg > Math.max(r, b) * 1.7 + 10) kk[i] = 60;   // only a strong pure dark green is the mannequin's shadow; olive or forest-green fabric stays                                    // the mannequin's own dark-green shadow under the item
    else item[i] = 1; }
  if (ng < N * .05) throw new Error('no green mannequin in the picture');
  // green that belongs to the ITEM (an emerald on a crown, a green stripe): small green islands that never touch the background
  // and are not part of the mannequin's big green shape. They stay; only the mannequin and the background are removed.
  { const gr = regions(green, W, H), touch = new Uint8Array(gr.comps.length); let big = 0;
    for (let k = 1; k < gr.comps.length; k++) if (gr.comps[k].n > big) big = gr.comps[k].n;
    for (let i = 0; i < N; i++){ const k = gr.lab[i]; if (!k || touch[k]) continue; const x = i % W;
      for (const j of [x > 0 ? i - 1 : i, x < W - 1 ? i + 1 : i, i >= W ? i - W : i, i < N - W ? i + W : i]) { const r = d[j * 4], gg = d[j * 4 + 1], b = d[j * 4 + 2]; if (Math.min(r, b) > 195 && Math.min(r, b) - 2.2 * gg > 60) { touch[k] = 1; break; } } }
    let bk = 0; for (let k = 1; k < gr.comps.length; k++) if (gr.comps[k].n === big) bk = k;
    const mg = [0, 0, 0]; let mc = 0; for (let i = 0; i < N; i += 7) if (gr.lab[i] === bk) { mg[0] += d[i * 4]; mg[1] += d[i * 4 + 1]; mg[2] += d[i * 4 + 2]; mc++; } for (let c = 0; c < 3; c++) mg[c] /= Math.max(1, mc);
    const isl = new Float64Array(gr.comps.length * 3); for (let i = 0; i < N; i++){ const k = gr.lab[i]; if (k) { isl[k * 3] += d[i * 4]; isl[k * 3 + 1] += d[i * 4 + 1]; isl[k * 3 + 2] += d[i * 4 + 2]; } }
    const likeMannequin = k => { const n = gr.comps[k].n, r = isl[k * 3] / n, g = isl[k * 3 + 1] / n, b = isl[k * 3 + 2] / n; return Math.abs(r - b) < 30 && g > 1.7 * Math.max(r, b, 1); };   // pure chroma green (lit or in shadow) is the stand-in peeking through a gap; an item never has pure green (her brief says so), a gem leans blue or yellow
    for (let i = 0; i < N; i++){ const k = gr.lab[i]; if (k && !touch[k] && gr.comps[k].n < Math.min(big * .03, N * .004) && !likeMannequin(k)) { green[i] = 0; item[i] = 1; kk[i] = -99; } } }
  if (nm < N * .15) throw new Error('the background is not magenta');
  // the item: the big piece plus anything at least 10% of its size (crumbs, sparkles and burst marks go)
  const er = new Uint8Array(N); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++){ const i = y * W + x; if (item[i] && item[i - 2] && item[i + 2] && item[i - 2 * W] && item[i + 2 * W]) er[i] = 1; }
  const rg = regions(er, W, H); let top = 0; for (let k = 1; k < rg.comps.length; k++) top = Math.max(top, rg.comps[k].n);
  if (top < N * .002) throw new Error('no item found on the mannequin');
  const core = new Uint8Array(N); for (let i = 0; i < N; i++){ const k = rg.lab[i]; if (k && rg.comps[k].n >= top * .1) core[i] = 1; }
  const keep = grow(core, W, H, 4), soft = grow(core, W, H, 2); let n = 0;
  // the real background colour (sampled from the corners) and whether the item itself is pink/purple
  const M = [0, 0, 0]; { let c = 0; for (const [x, y] of [[4, 4], [W - 5, 4], [4, H - 5], [W - 5, H - 5], [W >> 1, 4], [W >> 1, H - 5]]) { const i = (y * W + x) * 4; if (Math.min(d[i], d[i + 2]) > 180 && d[i + 1] < 90) { M[0] += d[i]; M[1] += d[i + 1]; M[2] += d[i + 2]; c++; } } if (c) for (let k = 0; k < 3; k++) M[k] /= c; else M.splice(0, 3, 255, 0, 255); }
  let pink = 0, inCore = 0; for (let i = 0; i < N; i++) if (er[i] && core[i]) { inCore++; const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2]; if (Math.min(r0, b0) - g0 > 22 || (b0 - g0 > 12 && r0 - g0 > 30)) pink++; }
  const pinkItem = pink > inCore * .3, pend = new Uint8Array(N);
  const nearM = i => { const a = d[i * 4] - M[0], b = d[i * 4 + 1] - M[1], c = d[i * 4 + 2] - M[2]; return a * a + b * b + c * c < 110 * 110; };
  const magM = new Uint8Array(N); for (let i = 0; i < N; i++) { const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2]; if ((Math.min(r0, b0) > 195 && Math.min(r0, b0) - 2.2 * g0 > 60) || nearM(i)) magM[i] = 1; }
  // pink-tinted pixels joined (through other pink-tinted pixels) to the background or to a near-magenta patch: that is background showing through
  const pk = i => { const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2]; return Math.min(r0, b0) - g0 > 22 || (b0 - g0 > 12 && r0 - g0 > 30); };
  const nearBg = new Uint8Array(N), q = []; for (let i = 0; i < N; i++) if (magM[i]) { nearBg[i] = 1; q.push(i); }
  const depth = new Uint8Array(N);
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W; if (depth[i] >= 5) continue; for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && !nearBg[j] && pk(j)) { nearBg[j] = 1; depth[j] = depth[i] + 1; q.push(j); } }   // a thin edge band only: lavender or pink items keep their colour   // a small pink gem inside the item is neither
  for (let i = 0; i < N; i++){ let a = keep[i] && item[i] ? 1 : keep[i] ? Math.max(0, Math.min(1, 1 - kk[i] / 40)) : 0; if (a && !soft[i]) a *= .6;
    { const r0 = d[i * 4], g0 = d[i * 4 + 1], b0 = d[i * 4 + 2];
      const mixed = Math.min(r0, b0) - g0 > 22 || (b0 - g0 > 12 && r0 - g0 > 30), magentaish = b0 > r0 * .85 && Math.min(r0, b0) - g0 > 30;
      if (a && (nearBg[i] || nearM(i)) && (pinkItem ? magentaish && nearBg[i] : mixed)) pend[i] = 1;   // a pink item keeps its pink; only its magenta-tinted outline is rebuilt   // tinted by the magenta: rebuilt below from the solid colour next to it
      else if (a && Math.min(r0, b0) > 140 && Math.min(r0, b0) - g0 > 45 && !soft[i]) a *= .25; }   // pink item: only trim the outer fringe
    const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; if (kk[i] === -99) { /* the item's own green: leave its colour alone */ } else if (a && gg > Math.max(r, b)) d[i * 4 + 1] = Math.max(r, b);          // take the green glow off the edge
    else if (a && a < 1 && Math.min(r, b) - 2.2 * gg > -40) { const t = Math.max(gg, Math.min(r, b) * .6); d[i * 4] = Math.min(r, Math.max(t, r - 60)); d[i * 4 + 2] = Math.min(b, t); }   // and the magenta one
    d[i * 4 + 3] = Math.round(255 * a); if (a > .5) n++; }
  // MATTING: a pixel mixed with the magenta (soft feather edge, the glow round a halo, the hole inside it) gets the colour of the
  // nearest solid part of the item, and only as much see-through as the mix says. Mixed pixels with no solid part nearby are glow on background: gone.
  { const F = new Float32Array(N * 3), has = new Uint8Array(N); for (let i = 0; i < N; i++) if (d[i * 4 + 3] === 255 && !pend[i]) { has[i] = 1; F[i * 3] = d[i * 4]; F[i * 3 + 1] = d[i * 4 + 1]; F[i * 3 + 2] = d[i * 4 + 2]; }
    for (let it = 0; it < 4; it++) { const add = []; for (let i = 0; i < N; i++) { if (has[i] || !pend[i]) continue; const x = i % W; let c = 0, r = 0, gg = 0, b = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < N && has[j]) { c++; r += F[j * 3]; gg += F[j * 3 + 1]; b += F[j * 3 + 2]; }
        if (c) add.push([i, r / c, gg / c, b / c]); }
      for (const [i, r, gg, b] of add) { has[i] = 2; F[i * 3] = r; F[i * 3 + 1] = gg; F[i * 3 + 2] = b; } if (!add.length) break; }
    for (let i = 0; i < N; i++) { if (!pend[i]) continue; if (!has[i]) { d[i * 4 + 3] = 0; continue; }
      const f = [F[i * 3] - M[0], F[i * 3 + 1] - M[1], F[i * 3 + 2] - M[2]], c = [d[i * 4] - M[0], d[i * 4 + 1] - M[1], d[i * 4 + 2] - M[2]], ff = f[0] * f[0] + f[1] * f[1] + f[2] * f[2];
      let a = ff > 1 ? (c[0] * f[0] + c[1] * f[1] + c[2] * f[2]) / ff : 0; a = Math.max(0, Math.min(1, a)); a = a < .4 ? 0 : Math.min(1, (a - .4) / .5);
      d[i * 4] = F[i * 3]; d[i * 4 + 1] = F[i * 3 + 1]; d[i * 4 + 2] = F[i * 3 + 2]; d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.round(255 * a)); } }
  // LOST CHECK: how much of what painter.buddy drew as the item (not green, not magenta) ended up see-through: holes punched by the cut itself
  let lostN = 0, itemN = 0; for (let i = 0; i < N; i++) if (er[i] && core[i]) { itemN++; if (d[i * 4 + 3] < 128) lostN++; }
  g.putImageData(img, 0, 0);
  // line up: same width as our body, same left edge and bottom
  const S = 896, base = await load(baseUrl), bc = canvas(S, S), bg = bc.getContext('2d', { willReadFrequently: true }); bg.drawImage(base, 0, 0, S, S);
  const bd = bg.getImageData(0, 0, S, S).data; let bx0 = S, bx1 = 0, by1 = 0; for (let i = 0; i < S * S; i++) if (bd[i * 4 + 3] > 60) { const x = i % S, y = (i / S) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y > by1) by1 = y; }
  const s = (bx1 - bx0) / (gx1 - gx0), tx = bx0 - gx0 * s, ty = by1 - gy1 * s;
  let lc = canvas(S, S), lg = lc.getContext('2d'); lg.imageSmoothingQuality = 'high'; lg.drawImage(c, tx, ty, W * s, H * s);
  // SOURCE for the Fix it editor's restore brush: everything painter.buddy drew that is not plainly background or stand-in, uncleaned,
  // lined up exactly like the cut. Restoring paints from this, so a piece the cut wrongly removed can be brought back by hand.
  let srcC = canvas(S, S); { const rc = canvas(W, H), rg2 = rc.getContext('2d', { willReadFrequently: true }); rg2.drawImage(im, 0, 0); const ri = rg2.getImageData(0, 0, W, H), rd = ri.data;
    for (let i = 0; i < N; i++){ const r = rd[i * 4], gg = rd[i * 4 + 1], b = rd[i * 4 + 2]; if (gg - Math.max(r, b) > 45 || (Math.min(r, b) > 195 && Math.min(r, b) - 2.2 * gg > 60)) rd[i * 4 + 3] = 0; }
    rg2.putImageData(ri, 0, 0); const sg0 = srcC.getContext('2d'); sg0.imageSmoothingQuality = 'high'; sg0.drawImage(rc, tx, ty, W * s, H * s); }
  let fitNote = '', fitOff = 0;
  // FIT CHECK (head pieces): measured from the hats she approved. If the drawing came out too small, too big, too low or off-centre,
  // move it, and nudge its size by at most ±12% (a wrongly shaped hat needs a redraw, not a big resize), so its lower edge sits where a hat of that kind belongs on our head.
  if (slot === 'head') {
    const kind = (o => { o = String(o || '').toLowerCase(); if (/glasses|goggles|shades|monocle|visor|\bmask\b/.test(o)) return 'eyewear'; if (/crown|tiara|diadem|circlet|wreath|garland/.test(o)) return 'crown'; if (/party|\bcone\b|birthday|dunce/.test(o)) return 'cone'; if (/wizard|witch|top hat|sombrero|cowboy|stetson|fedora|\bchef|toque blanche|pirate|tricorn|sun ?hat|straw hat/.test(o)) return 'tall'; if (/beanie|bobble|toque|beret|\bcap\b|bonnet|\bhood\b|bucket hat|\bknit|balaclava|turban|\bhat\b|helmet|bandana|headscarf/.test(o)) return 'soft'; return 'accent'; })(outfit);
    const T = { soft: { w: 374, cx: 455, brim: 312 }, crown: { w: 313, cx: 468, brim: 262 }, tall: { w: 402, cx: 458, brim: 330 }, cone: { w: 197, cx: 510, brim: 281 } }[kind];
    if (T) {
      const ld = lg.getImageData(0, 0, S, S).data, on = (x, y) => ld[(y * S + x) * 4 + 3] > 128; let x0 = S, x1 = 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (on(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 > x0) {
        const lows = []; for (let x = Math.round(x0 + (x1 - x0) * .2); x <= x1 - (x1 - x0) * .2; x++) for (let y = S - 1; y >= 0; y--) if (on(x, y)) { lows.push(y); break; }
        lows.sort((a, b) => a - b); const brim = lows[lows.length >> 1] || 0, cx = (x0 + x1) / 2, w = x1 - x0;
        // SMALL NUDGES ONLY: painter.buddy drew it ON our head, so the parts the head hides (the back of a ring, the inside of a hat) were never drawn.
        // Moving it far would show those missing parts as empty gaps, leave it floating, or push it off the picture. So it moves at most
        // MAX_MOVE px; a drawing that sits further from where its kind belongs is reported (fitOff) and the quality gate has it redrawn.
        const MAX_MOVE = 30, clampM = v => Math.max(-MAX_MOVE, Math.min(MAX_MOVE, v));
        const k = Math.max(.88, Math.min(1.12, T.w / w)), dy = clampM(T.brim - brim), dx = clampM(T.cx - cx);
        fitOff = Math.round(Math.max(Math.abs(T.brim - brim), Math.abs(T.cx - cx)) - MAX_MOVE); if (fitOff < 0) fitOff = 0;
        const off = Math.abs(brim - T.brim) > 12 || Math.abs(cx - T.cx) > 25 || Math.abs(k - 1) > .08;
        if (off) { const fc = canvas(S, S), fg = fc.getContext('2d'); fg.imageSmoothingQuality = 'high';
          fg.translate(cx + dx, brim + dy); fg.scale(k, k); fg.translate(-cx, -brim); fg.drawImage(lc, 0, 0); lc = fc; lg = fg;
          { const fs2 = canvas(S, S), q = fs2.getContext('2d'); q.imageSmoothingQuality = 'high'; q.translate(cx + dx, brim + dy); q.scale(k, k); q.translate(-cx, -brim); q.drawImage(srcC, 0, 0); srcC = fs2; }
          fitNote = `${kind} hat nudged: width ${w}→${Math.round(w * k)}, lower edge y ${brim}→${brim + dy}, centre x ${Math.round(cx)}→${Math.round(cx + dx)}` + (fitOff ? ` (drawn ${fitOff + MAX_MOVE} px from the usual spot; not moved further)` : ''); }
        else fitNote = `${kind} hat fits as drawn`;
      }
    }
  }
  if (slot === 'outfit' && !/wings?|halo|cape|cloak/i.test(outfit)) fitOutfit(lc, bd, S);                     // hoodies: no second mic or antennae, and no see-through gaps inside the hood
  const sc = canvas(S, S), sg = sc.getContext('2d'); sg.drawImage(bc, 0, 0); sg.drawImage(lc, 0, 0);
  return { layer: lc.toDataURL('image/png'), sprite: sc.toDataURL('image/png'), pixels: Math.round(n * s * s), scale: Math.round(s * 1000) / 1000, fit: fitNote, fitOff, source: srcC.toDataURL('image/png'), lost: Math.round(lostN / Math.max(1, itemN) * 1000) / 1000 };
};

// ---- HOODIES as one picture: painter.buddy draws the hoodie ON the real buddy (no face) on magenta. The app only removes the
// magenta, lines the picture up with our real buddy (same size and place, every time), and finds the headset so her colour applies.
window.cutHoodie = async function(rawUrl, baseUrl, baseHsUrl){
  const S = 896, px = async (u, w, h) => { const im = await load(u), c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h); return { c, d: g.getImageData(0, 0, w, h).data, w: im.naturalWidth, h: im.naturalHeight }; };
  const raw = await px(rawUrl, 1024, 1024), base = await px(baseUrl, S, S), bhs = baseHsUrl ? await px(baseHsUrl, S, S) : null;
  // features to line up by: blue ball/antennae, dark ear pads and band, orange mic
  const feat = (d, n, alphaOk) => { const f = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
    for (let i = 0; i < n * n; i++){ if (alphaOk && d[i * 4 + 3] < 150) continue; const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b);
      if (b > r + 70 && b > 140 && b - g > 30) f[0][i] = 1; else if (mx < 70) f[1][i] = 1; else if (r > 180 && g > 70 && g < 170 && b < 90) f[2][i] = 1; } return f; };
  const shrink = (c, n) => { const s = canvas(n, n), g = s.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
  const N = 112, W = [1, 1.5, 2];
  const fb = feat(shrink(base.c, N), N, true);
  const fit = (sc, n, fbN, rawN, x0, x1, y0, y1, step) => {   // best translation for one scale; template = raw features scaled by sc (raw 1024 -> base S)
    const size = Math.round(1024 * sc * n / S), t = canvas(size, size); t.getContext('2d').drawImage(raw.c, 0, 0, size, size);
    const ft = feat(t.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, size, size).data, size, false), pts = [];
    for (let c = 0; c < 3; c++) for (let i = 0; i < size * size; i++) if (ft[c][i]) pts.push(c, i % size, (i / size) | 0);
    let best = [-1, 0, 0]; const np = pts.length / 3;
    for (let ty = y0; ty <= y1; ty += step) for (let tx = x0; tx <= x1; tx += step){ let s = 0;
      for (let k = 0; k < pts.length; k += 3){ const x = pts[k + 1] + tx, y = pts[k + 2] + ty; if (x >= 0 && y >= 0 && x < n && y < n) s += fbN[pts[k]][y * n + x] * W[pts[k]]; }
      s /= Math.sqrt(np + 1); if (s > best[0]) best = [s, tx, ty]; }
    return best; };
  let best = null;
  for (let sc = .55; sc <= .86; sc += .01){ const size = Math.round(1024 * sc * N / S), r = fit(sc, N, fb, null, -size, N, -size, N, 2); if (!best || r[0] > best[0]) best = [r[0], sc, r[1], r[2]]; }
  const N2 = 224, fb2 = feat(shrink(base.c, N2), N2, true); let fine = null;
  for (let sc = best[1] - .012; sc <= best[1] + .012; sc += .003){ const cx = best[2] * 2, cy = best[3] * 2, r = fit(sc, N2, fb2, null, cx - 6, cx + 6, cy - 6, cy + 6, 1); if (!fine || r[0] > fine[0]) fine = [r[0], sc, r[1], r[2]]; }
  const sc = fine[1], tx = fine[2] * S / N2, ty = fine[3] * S / N2;
  // place it, remove the magenta
  const out = canvas(S, S), og = out.getContext('2d', { willReadFrequently: true }); og.fillStyle = '#ff00ff'; og.fillRect(0, 0, S, S); og.imageSmoothingQuality = 'high'; og.drawImage(raw.c, tx, ty, 1024 * sc, 1024 * sc);
  const img = og.getImageData(0, 0, S, S), d = img.data, M = S * S;
  for (let i = 0; i < M; i++){ const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mn = Math.min(r, b), km = mn - 2 * g;
    let a = mn < 150 ? 1 : Math.max(0, Math.min(1, 1 - (km - 20) / 60));
    if (a > 0 && a < 1) { d[i * 4] = Math.min(r, g + 30); d[i * 4 + 2] = Math.min(b, g + 20); }
    d[i * 4 + 3] = Math.round(a * 255); }
  { const on = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] > 128) on[i] = 1; const rg = regions(on, S, S); let top = 0; for (let k = 1; k < rg.comps.length; k++) top = Math.max(top, rg.comps[k].n);
    const keep = new Uint8Array(M); for (let i = 0; i < M; i++){ const k = rg.lab[i]; if (k && rg.comps[k].n >= top * .02) keep[i] = 1; } const kg = grow(keep, S, S, 3); for (let i = 0; i < M; i++) if (!kg[i]) d[i * 4 + 3] = 0; }
  // CLEAN EDGES: where the item's soft edge (knit fuzz, fur, feathers) blends into the magenta, the pixel is part item, part background.
  // Give it the colour of the nearest solid part of the item and only as much see-through as the mix says: no pink or white rim.
  { const bgM = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] < 128) bgM[i] = 1;
    const band = grow(bgM, S, S, 6), Mc = [255, 0, 255], pend = new Uint8Array(M);
    for (let i = 0; i < M; i++){ if (!band[i] || d[i * 4 + 3] < 8) continue;   /* half see-through edge pixels too */ const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (Math.min(r, b) - g > 22 || (b - g > 12 && r - g > 30)) pend[i] = 1; }
    const F = new Float32Array(M * 3), has = new Uint8Array(M);
    for (let i = 0; i < M; i++) if (d[i * 4 + 3] > 200 && !pend[i]) { has[i] = 1; F[i * 3] = d[i * 4]; F[i * 3 + 1] = d[i * 4 + 1]; F[i * 3 + 2] = d[i * 4 + 2]; }
    for (let it = 0; it < 5; it++){ const add = []; for (let i = 0; i < M; i++){ if (has[i] || !pend[i]) continue; const x = i % S; let c = 0, r = 0, g = 0, b = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < M && has[j]) { c++; r += F[j * 3]; g += F[j * 3 + 1]; b += F[j * 3 + 2]; }
        if (c) add.push([i, r / c, g / c, b / c]); } for (const [i, r, g, b] of add) { has[i] = 2; F[i * 3] = r; F[i * 3 + 1] = g; F[i * 3 + 2] = b; } if (!add.length) break; }
    for (let i = 0; i < M; i++){ if (!pend[i]) continue; if (!has[i]) { d[i * 4 + 3] = 0; continue; }
      const f0 = F[i * 3] - Mc[0], f1 = F[i * 3 + 1] - Mc[1], f2 = F[i * 3 + 2] - Mc[2], ff = f0 * f0 + f1 * f1 + f2 * f2;
      let a = ff > 1 ? ((d[i * 4] - Mc[0]) * f0 + (d[i * 4 + 1] - Mc[1]) * f1 + (d[i * 4 + 2] - Mc[2]) * f2) / ff : 0; a = Math.max(0, Math.min(1, a)); if (a < .25) a = 0;
      d[i * 4] = F[i * 3]; d[i * 4 + 1] = F[i * 3 + 1]; d[i * 4 + 2] = F[i * 3 + 2]; d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.round(255 * a)); } }
  og.putImageData(img, 0, 0);
  // the microphone is always our real one: painter.buddy sometimes leaves off the orange foam or draws its own, so the base's mic foam goes back on top
  { const mic = new Uint8Array(M); for (let i = 0; i < M; i++){ const r = base.d[i * 4], g = base.d[i * 4 + 1], b = base.d[i * 4 + 2]; if (base.d[i * 4 + 3] > 150 && r > 170 && g > 60 && g < 190 && b < 110) mic[i] = 1; }
    const rg = regions(mic, S, S); let big = 0, bk = 0; for (let k = 1; k < rg.comps.length; k++) if (rg.comps[k].n > big) { big = rg.comps[k].n; bk = k; }
    if (big > 300) { const one = new Uint8Array(M); for (let i = 0; i < M; i++) if (rg.lab[i] === bk) one[i] = 1; const m = grow(one, S, S, 3);
      const mk = canvas(S, S), mg = mk.getContext('2d'), md = mg.createImageData(S, S);
      for (let i = 0; i < M; i++) if (m[i]) for (let k = 0; k < 4; k++) md.data[i * 4 + k] = base.d[i * 4 + k];
      mg.putImageData(md, 0, 0); og.drawImage(mk, 0, 0); } }
  // the headset, so her headset colour applies: grey/silver/black parts near where our headset is, that are not the hoodie's colour
  let hsMask = null;
  if (bhs) { const zoneSrc = new Uint8Array(M), body = new Uint8Array(M); for (let i = 0; i < M; i++){ if (bhs.d[i * 4 + 3] > 128) zoneSrc[i] = 1; if (base.d[i * 4 + 3] > 150) body[i] = 1; }
    const zone = grow(zoneSrc, S, S, 12), nearBody = grow(body, S, S, 10);
    let hr = 0, hg = 0, hb = 0, hn = 0; for (let i = 0; i < M; i += 2) if (d[i * 4 + 3] > 200 && !nearBody[i]) { hr += d[i * 4]; hg += d[i * 4 + 1]; hb += d[i * 4 + 2]; hn++; }
    hr /= Math.max(1, hn); hg /= Math.max(1, hn); hb /= Math.max(1, hn);
    // HEADSET OR OUTFIT? learned from this very picture, so it works for any outfit colour (white suit, brown teddy, green dino…):
    //  - colours of the outfit: everything outside our buddy, plus outfit parts painted over our buddy (clearly different from our base there)
    //  - colours of the headset: our own base headset
    //  a pixel near our headset is coloured only if its colour is more typical of the headset than of the outfit,
    //  and it is not bright where our headset is dark (an outfit edge covering the band)
    const near = grow(zoneSrc, S, S, 3), zone8 = grow(zoneSrc, S, S, 8), bodyIn = new Uint8Array(M); for (let i = 0; i < M; i++) if (base.d[i * 4 + 3] > 150) bodyIn[i] = 1;
    const body6 = grow(bodyIn, S, S, 6), Q = (r, g, b) => (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4), Hs = new Float32Array(4096), Hh = new Float32Array(4096);
    const lum = (r, g, b) => .3 * r + .59 * g + .11 * b;
    for (let i = 0; i < M; i++){ const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      if (d[i * 4 + 3] > 200 && (!body6[i] || (bodyIn[i] && !zone8[i] && Math.hypot(r - base.d[i * 4], g - base.d[i * 4 + 1], b - base.d[i * 4 + 2]) > 90))) Hs[Q(r, g, b)]++;
      if (zoneSrc[i] && base.d[i * 4 + 3] > 200) Hh[Q(base.d[i * 4], base.d[i * 4 + 1], base.d[i * 4 + 2])]++; }
    const box = H => { const o = new Float32Array(4096); let t = 0; for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++){ let s = 0;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++){ const X = x + a, Y = y + b, Z = z + c; if (X >= 0 && Y >= 0 && Z >= 0 && X < 16 && Y < 16 && Z < 16) s += H[X * 256 + Y * 16 + Z]; }
        o[x * 256 + y * 16 + z] = s; t += s; } for (let k = 0; k < 4096; k++) o[k] /= t || 1; return o; };
    const Ps = box(Hs), Ph = box(Hh), raw0 = new Uint8Array(M);
    for (let i = 0; i < M; i++){ if (!near[i] || d[i * 4 + 3] < 128) continue; const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = (mx - mn) / (mx + 1);
      const ball = b > r + 60 && b - g > 25 && sat > .35, orange = r > 170 && g > 60 && g < 190 && b < 110, q = Q(r, g, b);
      if (!ball && !orange && Ph[q] > Ps[q] && Math.abs(lum(r, g, b) - lum(base.d[i * 4], base.d[i * 4 + 1], base.d[i * 4 + 2])) < 110) raw0[i] = 1; }
    // tidy: majority of the 5×5 neighbourhood (no speckles, no pinholes)
    const I = new Int32Array((S + 1) * (S + 1)); for (let y = 0; y < S; y++){ let row = 0; for (let x = 0; x < S; x++){ row += raw0[y * S + x]; I[(y + 1) * (S + 1) + x + 1] = I[y * (S + 1) + x + 1] + row; } }
    const hs = new Uint8Array(M);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++){ const x0 = Math.max(0, x - 2), y0 = Math.max(0, y - 2), x1 = Math.min(S, x + 3), y1 = Math.min(S, y + 3);
      const s = I[y1 * (S + 1) + x1] - I[y0 * (S + 1) + x1] - I[y1 * (S + 1) + x0] + I[y0 * (S + 1) + x0]; if (s * 2 > (x1 - x0) * (y1 - y0)) hs[y * S + x] = 1; }
    // WHAT SHOWS OF THE HEADSET IS OUR REAL HEADSET: copy our base's own headset there (the picture is lined up with it), so every outfit's
    // headset looks, and takes her colour, exactly like the plain buddy. Start from the parts found above and spread through the rest of
    // our headset only where the picture clearly shows headset (never into the hood, fur, teeth or suit).
    { let vis = new Uint8Array(M); for (let i = 0; i < M; i++) if (hs[i] && zoneSrc[i]) vis[i] = 1;
      const strong = i => { const q = Q(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]); return d[i * 4 + 3] > 128 && Ph[q] > 2 * Ps[q]; };
      for (let it = 0; it < 6; it++){ const add = []; for (let i = 0; i < M; i++){ if (vis[i] || !zoneSrc[i] || !strong(i)) continue; const x = i % S;
          if ((x > 0 && vis[i - 1]) || (x < S - 1 && vis[i + 1]) || (i >= S && vis[i - S]) || (i < M - S && vis[i + S])) add.push(i); } add.forEach(i => vis[i] = 1); if (!add.length) break; }
      const g2 = grow(vis, S, S, 2), inv = new Uint8Array(M); for (let i = 0; i < M; i++) inv[i] = g2[i] ? 0 : 1; const e2 = grow(inv, S, S, 2);   // close small gaps
      for (let i = 0; i < M; i++) vis[i] = !e2[i] && zoneSrc[i] ? 1 : 0;
      const vk = canvas(S, S), vg = vk.getContext('2d', { willReadFrequently: true }), vd = vg.createImageData(S, S); for (let i = 0; i < M; i++) if (vis[i]) vd.data[i * 4 + 3] = 255; vg.putImageData(vd, 0, 0);
      const vb = canvas(S, S), vbg = vb.getContext('2d', { willReadFrequently: true }); vbg.filter = 'blur(.7px)'; vbg.drawImage(vk, 0, 0); const mv = vbg.getImageData(0, 0, S, S).data;
      const cur = og.getImageData(0, 0, S, S), cd = cur.data;
      for (let i = 0; i < M; i++){ const m = mv[i * 4 + 3] / 255; if (!m) continue; for (let k = 0; k < 4; k++) cd[i * 4 + k] = Math.round(cd[i * 4 + k] * (1 - m) + base.d[i * 4 + k] * m); }
      og.putImageData(cur, 0, 0); for (let i = 0; i < M; i++) hs[i] = vis[i]; }
    const rg = regions(hs, S, S); const mk = canvas(S, S), mg = mk.getContext('2d'), md = mg.createImageData(S, S);
    for (let i = 0; i < M; i++){ const k = rg.lab[i]; if (k && rg.comps[k].n > 300) { md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = 255; } }
    mg.putImageData(md, 0, 0); const sm = canvas(S, S), sg = sm.getContext('2d'); sg.filter = 'blur(.8px)'; sg.drawImage(mk, 0, 0); hsMask = sm.toDataURL('image/png'); }
  return { sprite: out.toDataURL('image/png'), hsMask, scale: Math.round(sc * 1000) / 1000, match: Math.round(fine[0] * 1000) / 1000 };
};

// a slide picture from painter.buddy: cut the plain background away (from the corners) so it floats on the hologram
window.cutBg = async function(src){
  const im = await load(src), W = im.naturalWidth, H = im.naturalHeight, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data, N = W * H; let opaque = 0; for (let i = 0; i < N; i += 97) if (d[i * 4 + 3] > 250) opaque++;
  const gs = (() => { let n = 0; for (const i of [0, W - 1, N - W, N - 1, W >> 1, N - (W >> 1)]) if (d[i * 4 + 1] > 150 && d[i * 4 + 1] > d[i * 4] + 60 && d[i * 4 + 1] > d[i * 4 + 2] + 60) n++; return n >= 4; })();
  if (gs) {                                                    // green screen: key the green out everywhere (also between props), soften the edge, take the green tint off
    for (let i = 0; i < N; i++){ const r = d[i * 4], g2 = d[i * 4 + 1], b = d[i * 4 + 2], k = g2 - Math.max(r, b);
      if (k > 90) d[i * 4 + 3] = 0; else if (k > 25) { d[i * 4 + 3] = Math.round(255 * (1 - (k - 25) / 65)); d[i * 4 + 1] = Math.max(r, b); } else if (k > 0 && g2 > 120) d[i * 4 + 1] = Math.max(r, b) + (k >> 2); }
    g.putImageData(img, 0, 0); }
  else if (opaque / (N / 97) > .95) { const bg = [d[0], d[1], d[2]], near = i => Math.abs(d[i * 4] - bg[0]) + Math.abs(d[i * 4 + 1] - bg[1]) + Math.abs(d[i * 4 + 2] - bg[2]) < 54;
    const seen = new Uint8Array(N), st = [0, W - 1, N - W, N - 1];
    while (st.length){ const p = st.pop(); if (seen[p] || !near(p)) continue; seen[p] = 1; d[p * 4 + 3] = 0; const x = p % W;
      if (x > 0) st.push(p - 1); if (x < W - 1) st.push(p + 1); if (p >= W) st.push(p - W); if (p < N - W) st.push(p + W); }
    g.putImageData(img, 0, 0); }
  const S = 768, o = canvas(S, S), s = Math.min(S / W, S / H); o.getContext('2d').drawImage(c, (S - W * s) / 2, (S - H * s) / 2, W * s, H * s); return o.toDataURL('image/png');
};

// ---- NECK ITEMS (scarf, necklace, collar, bow tie) drawn on the real buddy: after cutHoodie has lined the picture up with our buddy,
// keep only what painter.buddy ADDED around the neck, as a layer that sits under the mic, so it can be worn together with a hat.
window.layerFromOnBuddy = async function(spriteUrl, baseUrl, baseHsUrl){
  const S = 896, M = S * S, px = async u => { const im = await load(u), c = canvas(S, S), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, S, S); return g.getImageData(0, 0, S, S).data; };
  const sp = await px(spriteUrl), bs = await px(baseUrl), bh = baseHsUrl ? await px(baseHsUrl) : null;
  const blue = (d, i) => d[i * 4 + 2] > d[i * 4] + 60 && d[i * 4 + 2] - d[i * 4 + 1] > 25 && d[i * 4 + 2] > 120;
  const orange = (d, i) => d[i * 4] > 170 && d[i * 4 + 1] > 60 && d[i * 4 + 1] < 190 && d[i * 4 + 2] < 110;
  const ball0 = new Uint8Array(M), hs0 = new Uint8Array(M), mic0 = new Uint8Array(M); let n0 = 0, sx = 0, sy = 0;
  for (let i = 0; i < M; i++){ if (bs[i * 4 + 3] > 150 && blue(bs, i)) { ball0[i] = 1; n0++; sx += i % S; sy += (i / S) | 0; } if (bh && bh[i * 4 + 3] > 128) hs0[i] = 1; if (bs[i * 4 + 3] > 150 && orange(bs, i)) mic0[i] = 1; }
  const cy = sy / n0, R = Math.sqrt(n0 / Math.PI), ball = grow(ball0, S, S, 4), hsZ = grow(hs0, S, S, 7), micZ = grow(mic0, S, S, 5), item = new Uint8Array(M);
  // the item's own colour, learned from the clear parts of it (away from our headset): soft colours like mint or grey stay item even next to the headset
  let ir = 0, ig = 0, ib = 0, ic = 0;
  for (let i = 0; i < M; i += 3){ if (sp[i * 4 + 3] < 200 || hsZ[i] || ball[i] || micZ[i] || ((i / S) | 0) < cy + R * .3) continue;
    if (bs[i * 4 + 3] < 60 || Math.hypot(sp[i * 4] - bs[i * 4], sp[i * 4 + 1] - bs[i * 4 + 1], sp[i * 4 + 2] - bs[i * 4 + 2]) > 70) { ir += sp[i * 4]; ig += sp[i * 4 + 1]; ib += sp[i * 4 + 2]; ic++; } }
  const mic1 = grow(mic0, S, S, 1), recol = new Uint8Array(M);
  const itemCol = ic > 200 ? [ir / ic, ig / ic, ib / ic] : null, likeItem = i => itemCol && Math.hypot(sp[i * 4] - itemCol[0], sp[i * 4 + 1] - itemCol[1], sp[i * 4 + 2] - itemCol[2]) < 70;
  const body = grow((() => { const m = new Uint8Array(M); for (let i = 0; i < M; i++) if (bs[i * 4 + 3] > 60) m[i] = 1; return m; })(), S, S, 10);
  for (let i = 0; i < M; i++){ if (sp[i * 4 + 3] < 128) continue;
    if (bs[i * 4 + 3] < 60 && body[i] && ((i / S) | 0) > cy) { item[i] = 1; continue; }   // just outside OUR outline: keep what was drawn there, or a crack shows between the item and our ball
    const r = sp[i * 4], g = sp[i * 4 + 1], b = sp[i * 4 + 2], mx = Math.max(r, g, b), sat = (mx - Math.min(r, g, b)) / (mx + 1);
    if (ball[i] && (blue(sp, i) || (b > r + 25 && b > g + 10 && sat > .35))) continue;   // our ball, its shine and the antennae (not the item's own cool shadows)
    if (hsZ[i] && sat < .25 && !likeItem(i)) continue;                    // the edges of painter.buddy's own headset (not the item's own soft colour)
    if (micZ[i] && orange(sp, i)) { if (mic1[i] || !itemCol) continue; recol[i] = 1; item[i] = 1; continue; }   // painter.buddy's slightly bigger foam: ours covers most of it; the rest becomes the item behind it
    if (bs[i * 4 + 3] < 60 || Math.hypot(r - bs[i * 4], g - bs[i * 4 + 1], b - bs[i * 4 + 2]) > 70) item[i] = 1; }
  // pieces of the item: around the neck (below the middle of the ball), at least 2% of the biggest one
  const rg = regions(item, S, S), cyOf = new Float64Array(rg.comps.length); for (let i = 0; i < M; i++) if (rg.lab[i]) cyOf[rg.lab[i]] += (i / S) | 0;
  let big = 0; for (let k = 1; k < rg.comps.length; k++) { cyOf[k] /= rg.comps[k].n; if (cyOf[k] > cy + R * .2) big = Math.max(big, rg.comps[k].n); }
  const out = new ImageData(S, S); let n = 0;
  for (let i = 0; i < M; i++){ const k = rg.lab[i]; if (!k || cyOf[k] <= cy + R * .2 || rg.comps[k].n < Math.max(150, big * .02)) continue; n++; for (let c = 0; c < 4; c++) out.data[i * 4 + c] = recol[i] && c < 3 ? Math.round(itemCol[c] * .85) : sp[i * 4 + c]; }
  const c = canvas(S, S); c.getContext('2d').putImageData(out, 0, 0);
  return { layer: c.toDataURL('image/png'), pixels: n };
};


// ---- LOOK CHECK (used by the app before she sees a new drawing, and by the wardrobe test set): the item on our buddy, as she'd see it.
// cracks = see-through slits where the item meets our buddy; pinkRim = share of the outline tinted by the magenta background.
const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load picture')); i.src = u; });
async function holesOf(urls){
  const SMALL = 448, N = SMALL, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d', { willReadFrequently: true });
  for (const u of urls) g.drawImage(await img(u), 0, 0, N, N); return g.getImageData(0, 0, N, N).data; }
// cracks: thin see-through slits and notches (up to ~8 px wide) that closing the outline would fill, compared with our plain buddy alone
function cracksOf(d){ const SMALL = 448, N = SMALL, M = N * N, on = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] >= 128) on[i] = 1;
  const step = (m, grow) => { const o = new Uint8Array(M); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++){ let v = grow ? 0 : 1;
      for (let dy = -2; dy <= 2 && (grow ? !v : v); dy++) for (let dx = -2; dx <= 2; dx++){ const X = x + dx, Y = y + dy; const w = X >= 0 && Y >= 0 && X < N && Y < N ? m[Y * N + X] : 0; if (grow && w) { v = 1; break; } if (!grow && !w) { v = 0; break; } }
      o[y * N + x] = v; } return o; };
  const closed = step(step(on, true), false); const c = new Uint8Array(M); for (let i = 0; i < M; i++) if (closed[i] && !on[i]) c[i] = 1; return c; }
window.lookCheck = async function(pics, baseUrl = '../../renderer/costumes/base.png'){ const SMALL = 448;
  const plain = cracksOf(await holesOf([baseUrl])), d = await holesOf([baseUrl, pics.layer || pics.sprite]), now = cracksOf(d), M = SMALL * SMALL;
  // only where the item meets OUR buddy (within ~8 px of its outline): a fuzzy outer edge (fur, feathers) is not a crack
  const bd = await holesOf([baseUrl]), near = new Uint8Array(M), N0 = SMALL;
  for (let y = 0; y < N0; y++) for (let x = 0; x < N0; x++){ if (bd[(y * N0 + x) * 4 + 3] < 128) continue; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++){ const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N0 && Y < N0) near[Y * N0 + X] = 1; } }
  let cracks = 0, pink = 0, edge = 0;
  for (let i = 0; i < M; i++){ if (now[i] && !plain[i] && near[i]) cracks++;
    if (d[i * 4 + 3] < 30) continue; const N = SMALL; if (![i - 1, i + 1, i - N, i + N].some(j => j >= 0 && j < M && d[j * 4 + 3] < 30)) continue;
    edge++; const pk = j => Math.min(d[j * 4], d[j * 4 + 2]) - d[j * 4 + 1] > 35 && d[j * 4] > 150 && d[j * 4 + 2] > d[j * 4] * .8;   // magenta-ish: as blue as it is red (a light-pink item is not)
    if (pk(i)) { const x = i % N, y = (i / N) | 0, mg = j => Math.min(d[j * 4], d[j * 4 + 2]) - d[j * 4 + 1]; let inner = 0, sum = 0;   // more magenta than the item just inside it: a rim, not the item's own pink
      for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const j = Y * N + X; if (d[j * 4 + 3] > 240) { inner++; sum += mg(j); } }
      const innerPink = inner ? (mg(i) - sum / inner < 25) : 1; if (inner && !innerPink) { pink++; if (window.__mark) window.__marks.pink.push(i); } } }
  if (window.__mark) { window.__marks = { cracks: [], pink: [] }; for (let i = 0; i < M; i++) if (now[i] && !plain[i] && near[i]) window.__marks.cracks.push(i); }
  // CUT OFF BY THE PICTURE EDGE: solid item pixels on the outermost rows/columns mean part of it is missing (it was drawn or moved off the picture)
  let clipped = 0; for (let t = 0; t < SMALL; t++) for (const i of [t, (SMALL - 1) * SMALL + t, t * SMALL, t * SMALL + SMALL - 1]) if (d[i * 4 + 3] > 128) clipped++;
  return { cracks, pinkRim: pink / Math.max(1, edge), clipped };
}


// ---- FOOD ART: one item painter.buddy drew on flat magenta → a clean see-through picture, cropped to the item, 256 px square
window.cutFood = async function(rawUrl){
  const im = await load(rawUrl), W = im.naturalWidth, H = im.naturalHeight, N = W * H, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const img = g.getImageData(0, 0, W, H), d = img.data, M = [0, 0, 0]; let mc = 0;
  for (const [x, y] of [[3, 3], [W - 4, 3], [3, H - 4], [W - 4, H - 4]]) { const i = (y * W + x) * 4; M[0] += d[i]; M[1] += d[i + 1]; M[2] += d[i + 2]; mc++; } for (let k = 0; k < 3; k++) M[k] /= mc;
  if (!(Math.min(M[0], M[2]) > 170 && M[1] < 110)) throw new Error('the background is not magenta');
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++){ const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2], dist = Math.hypot(r - M[0], gg - M[1], b - M[2]);
    let a = dist < 40 ? 0 : dist > 120 ? 1 : (dist - 40) / 80;
    if (a > 0 && a < 1) { for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.max(0, Math.min(255, Math.round((d[i * 4 + k] - (1 - a) * M[k]) / a))); }   // take the magenta out of soft edges
    d[i * 4 + 3] = Math.round(a * 255); if (a > .9) solid[i] = 1; }
  // the item: the biggest piece plus anything at least 10% of it (crumbs and sparkles go)
  const rg = regions(solid, W, H); let big = 0; for (let k = 1; k < rg.comps.length; k++) big = Math.max(big, rg.comps[k].n);
  if (big < N * .02) throw new Error('no item in the picture');
  const keep = new Uint8Array(N); for (let i = 0; i < N; i++){ const k = rg.lab[i]; if (k && rg.comps[k].n >= big * .1) keep[i] = 1; }
  const near = grow(keep, W, H, 3); let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let i = 0; i < N; i++){ if (!near[i]) { d[i * 4 + 3] = 0; continue; } if (d[i * 4 + 3] > 20) { const x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  g.putImageData(img, 0, 0);
  const side = Math.max(x1 - x0, y1 - y0) * 1.08, S = 256, o = canvas(S, S), og = o.getContext('2d'); og.imageSmoothingQuality = 'high';
  og.drawImage(c, (x0 + x1) / 2 - side / 2, (y0 + y1) / 2 - side / 2, side, side, 0, 0, S, S);
  return o.toDataURL('image/png');
};

})();
