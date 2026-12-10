import sys, os
d=sys.argv[1]; p=os.path.join(d,'main.js'); s=open(p).read()
def rep(o,n):
    global s
    assert s.count(o)==1,o[:70]; s=s.replace(o,n)
rep("async function makeCandidate(brief, pngBuf){\n  const L = lab();",
"""// QUALITY GATE: before she sees a new drawing, the app looks at it on our buddy the way she will (lookCheck in costume-lab.js):
// white cracks where the item meets the buddy, or a pink rim from the background, and it is quietly drawn again (up to 2 more times).
const GATE = { cracks: 60, pinkRim: .05 };
async function lookOf(id){ const base = costumeList().find(c => c.id === 'base'); if (!base) return null;
  let f = path.join(LAB_DIR, id + '-layer.png'); if (!existsSync(f)) f = path.join(LAB_DIR, id + '.png'); if (!existsSync(f)) return null;
  try { const w = await labWindow(); return await w.webContents.executeJavaScript(`lookCheck(${JSON.stringify({ layer: 'data:image/png;base64,' + readFileSync(f).toString('base64') })}, ${JSON.stringify(dataUrlOf(base.file))})`, true); } catch (e) { log('🎨 look check could not run:', e.message); return null; } }
async function makeCandidate(brief, pngBuf){
  for (let round = 0; ; round++){
    await makeCandidateOnce(round ? { ...brief, fresh: true } : brief, pngBuf, round);
    if (pngBuf) return;                                                   // her own picture: shown as it is
    const q = await lookOf(brief.id); if (!q) return;
    const bad = [q.cracks > GATE.cracks && `${q.cracks} px of white cracks`, q.pinkRim > GATE.pinkRim && `pink rim on ${Math.round(q.pinkRim * 100)}% of the outline`].filter(Boolean);
    log('🎨 look check:', brief.name, `cracks ${q.cracks}, pink rim ${Math.round(q.pinkRim * 100)}%`, bad.length ? '✗ ' + bad.join(', ') : '✓');
    if (!bad.length || round >= 2) { if (bad.length) log('🎨 still not clean after 3 drawings: showing the best try so she can decide'); return finishCandidate(brief, pngBuf); }
    log('🎨 drawing it again before she sees it');
  }
}
async function makeCandidateOnce(brief, pngBuf, round = 0){
  const L = lab();""")
rep(" L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf ? 0 : 1), status: 'drawing',",
    " L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf || round ? 0 : 1), status: 'drawing',")
rep("""  L.pending = { ...L.pending, status: 'ready', spec: conv.spec, fit: conv.fit, peeked: false, layer }; writeJson('settings', settings);
  log('🎨 costume ready for her check:', brief.name, '|', brief.why); toStudio();
  toUI('studio-offer', { name: lab().surprise && !pngBuf ? null : brief.name, mine: !!pngBuf });
}""","""  L.pending = { ...L.pending, status: 'drawing', spec: conv.spec, fit: conv.fit, peeked: false, layer }; writeJson('settings', settings);
}
function finishCandidate(brief, pngBuf){ const L = lab(); if (!L.pending) return;
  L.pending = { ...L.pending, status: 'ready' }; writeJson('settings', settings);
  log('🎨 costume ready for her check:', brief.name, '|', brief.why); toStudio();
  toUI('studio-offer', { name: lab().surprise && !pngBuf ? null : brief.name, mine: !!pngBuf });
}""")
open(p,'w').write(s)
