import sys, os
d=sys.argv[1]
def patch(p, pairs):
    p=os.path.join(d,p); s=open(p).read()
    for o,n in pairs:
        assert s.count(o)==1,(p,o[:70],s.count(o)); s=s.replace(o,n)
    open(p,'w').write(s)
lab=open(os.path.join(d,'_tmp_hs4','lab_neck_v1.js')).read()
p=os.path.join(d,'renderer','costume-lab.js'); s=open(p).read()
if 'layerFromOnBuddy' not in s: k=s.rstrip().rindex('})();'); s=s[:k]+'\n'+lab+'\n})();\n'; open(p,'w').write(s)
patch('main.js',[
 ("const isHoodieJob = (slot, outfit) =>",
  r'''// ---- NECK ITEMS (scarf, necklace, collar, bow tie): drawn on the real buddy like hoodies (her scarf picture is the size example),
// then only the item is kept as a layer under the mic, so it can be worn with a hat. An empty or misplaced drawing is redrawn by itself.
const neckMessage = outfit => `[drawing job, not a chat] NECK ITEM ON THE BUDDY: ${outfit}
Attached: 1) the base buddy on magenta (no face). 2) an example of a correct neck item (the beige scarf).
Copy the base exactly and add only the neck item.
Keep exactly as the base: same size, position and angle, ball not squeezed. No face, plain blue ball. Headset, ear cups, all three blue antennae, the mic arm and the orange mic foam stay exactly as in the base.
Placement, like the example: the item wraps around the bottom of the ball, where a neck would be. It sits BEHIND the mic arm and the orange foam (they stay in front). It never covers the face area or the ear cups, and goes no higher than the mic arm. Any hanging ends go down, inside the picture.
Item colours: never blue, magenta, hot pink, chroma green or orange (so it doesn't blend with the ball, background or mic). Mint, sage, cream, red, navy-free colours are fine.
Our glossy 3D toy style with soft studio light. No sparkles, text, shadows on the background or extra objects.
Output: flat magenta #FF00FF background, one square 1024 PNG attached.`;
async function neckCandidate(brief){
  const base = costumeList().find(c => c.id === 'base'); if (!base) throw new Error('no base body');
  const w = await labWindow(), baseUrl = dataUrlOf(base.file), hsUrl = base.hsMask ? dataUrlOf(base.hsMask) : null; let best = null;
  for (let k = 0; k < 3; k++){
    const buf = await drawWithMind(neckMessage(brief.outfit), 'buddy-costume-artist', { fresh: !!brief.fresh || k > 0, refFile: 'buddy-on-magenta.png', extraRefs: ['fit-neck.png'] });
    writeFileSync(path.join(LAB_DIR, brief.id + '-raw.png'), buf);
    let r = null, L = { pixels: 0 };
    try { r = await w.webContents.executeJavaScript(`cutHoodie(...${JSON.stringify(['data:image/png;base64,' + buf.toString('base64'), baseUrl, hsUrl])})`, true);
      L = await w.webContents.executeJavaScript(`layerFromOnBuddy(...${JSON.stringify([r.sprite, baseUrl, hsUrl])})`, true); } catch (e) { log('🎨 neck item could not be lined up:', e.message); }
    const ok = r && r.match >= 45 && L.pixels >= 2500;
    log('🎨 neck item on the real buddy:', brief.name, r ? `scale ${r.scale} match ${r.match}` : 'not lined up', `| item ${L.pixels}px`, ok ? '✓' : '✗ drawing it again');
    if (r && (!best || L.pixels > best.L.pixels)) best = { r, L };
    if (ok) break;
  }
  if (!best || best.L.pixels < 800) throw new Error('painter.buddy did not draw the item (tried 3 times)');
  writeFileSync(path.join(LAB_DIR, brief.id + '-layer.png'), Buffer.from(best.L.layer.split(',')[1], 'base64'));
  const { id, file, name, hsMask, remakeOf, made, series, why, ...spec } = base;
  return { sprite: best.r.sprite, spec, hsMask: null, fit: 1, layer: { slot: 'neck' } };     // under the mic: not "top"
}
// which way a new picture is drawn: on the real buddy (hoodies, suits, neck items) or on the green mannequin (hats and other head pieces)
const drawMethod = outfit => { const sl = slotFor(outfit); return isHoodieJob(sl, outfit) || sl === 'neck' ? 'on-buddy' : 'mannequin'; };
const isHoodieJob = (slot, outfit) =>'''),
 ("      try { conv = isHoodieJob(slot0, brief.outfit) ? await hoodieCandidate(brief) : await mannequinCandidate(brief, slot0 === 'full' ? 'outfit' : slot0); } catch (e) {",
  "      try { conv = isHoodieJob(slot0, brief.outfit) ? await hoodieCandidate(brief) : slot0 === 'neck' ? await neckCandidate(brief) : await mannequinCandidate(brief, slot0 === 'full' ? 'outfit' : slot0); } catch (e) {"),
 ("  const L = lab(); L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf ? 0 : 1), status: 'drawing', t: Date.now() };",
  "  const L = lab(); L.pending = { ...brief, tries: (L.pending?.id === brief.id ? L.pending.tries : 0) + (pngBuf ? 0 : 1), status: 'drawing', t: Date.now(), method: drawMethod(brief.outfit) };"),
 ("function freshBrief(p){ if (p?.remakeOf && OUTFIT_REMAKES[p.remakeOf] && p.outfit !== OUTFIT_REMAKES[p.remakeOf]) {",
  "function freshBrief(p){\n  if (p && p.status === 'ready' && p.method !== drawMethod(p.outfit)) { p.method = drawMethod(p.outfit); p.tries = 0; writeJson('settings', settings); log('🎨 a better way to draw', p.name, '- tries reset'); }   // drawn the old way: fresh tries with the new way\n  if (p?.remakeOf && OUTFIT_REMAKES[p.remakeOf] && p.outfit !== OUTFIT_REMAKES[p.remakeOf]) {"),
])
