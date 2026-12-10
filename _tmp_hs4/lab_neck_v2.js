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
  for (let i = 0; i < M; i++){ if (sp[i * 4 + 3] < 128) continue; const r = sp[i * 4], g = sp[i * 4 + 1], b = sp[i * 4 + 2], mx = Math.max(r, g, b), sat = (mx - Math.min(r, g, b)) / (mx + 1);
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
