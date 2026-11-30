import sys
p=sys.argv[1]; s=open(p).read()
o="    const rg = regions(hs, S, S); const mk = canvas(S, S)"
assert s.count(o)==1
n='''    // WHAT SHOWS OF THE HEADSET IS OUR REAL HEADSET: copy our base's own headset there (the picture is lined up with it), so every outfit's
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
'''
s=s.replace(o,n+o)
open(p,'w').write(s)
