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
