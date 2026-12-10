  // CLEAN EDGES: where the item's soft edge (knit fuzz, fur, feathers) blends into the magenta, the pixel is part item, part background.
  // Give it the colour of the nearest solid part of the item and only as much see-through as the mix says: no pink or white rim.
  { const bgM = new Uint8Array(M); for (let i = 0; i < M; i++) if (d[i * 4 + 3] < 128) bgM[i] = 1;
    const band = grow(bgM, S, S, 6), Mc = [255, 0, 255], pend = new Uint8Array(M);
    for (let i = 0; i < M; i++){ if (!band[i] || bgM[i]) continue; const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; if (Math.min(r, b) - g > 22 || (b - g > 12 && r - g > 30)) pend[i] = 1; }
    const F = new Float32Array(M * 3), has = new Uint8Array(M);
    for (let i = 0; i < M; i++) if (d[i * 4 + 3] > 200 && !pend[i]) { has[i] = 1; F[i * 3] = d[i * 4]; F[i * 3 + 1] = d[i * 4 + 1]; F[i * 3 + 2] = d[i * 4 + 2]; }
    for (let it = 0; it < 5; it++){ const add = []; for (let i = 0; i < M; i++){ if (has[i] || !pend[i]) continue; const x = i % S; let c = 0, r = 0, g = 0, b = 0;
        for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < M && has[j]) { c++; r += F[j * 3]; g += F[j * 3 + 1]; b += F[j * 3 + 2]; }
        if (c) add.push([i, r / c, g / c, b / c]); } for (const [i, r, g, b] of add) { has[i] = 2; F[i * 3] = r; F[i * 3 + 1] = g; F[i * 3 + 2] = b; } if (!add.length) break; }
    for (let i = 0; i < M; i++){ if (!pend[i]) continue; if (!has[i]) { d[i * 4 + 3] = 0; continue; }
      const f0 = F[i * 3] - Mc[0], f1 = F[i * 3 + 1] - Mc[1], f2 = F[i * 3 + 2] - Mc[2], ff = f0 * f0 + f1 * f1 + f2 * f2;
      let a = ff > 1 ? ((d[i * 4] - Mc[0]) * f0 + (d[i * 4 + 1] - Mc[1]) * f1 + (d[i * 4 + 2] - Mc[2]) * f2) / ff : 0; a = Math.max(0, Math.min(1, a)); if (a < .25) a = 0;
      d[i * 4] = F[i * 3]; d[i * 4 + 1] = F[i * 3 + 1]; d[i * 4 + 2] = F[i * 3 + 2]; d[i * 4 + 3] = Math.min(d[i * 4 + 3], Math.round(255 * a)); } }
