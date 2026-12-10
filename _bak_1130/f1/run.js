// WARDROBE TEST SET: every drawing she approved is cut again with the current code and compared with the approved result.
// A change to the wardrobe code that alters any of them (a pink rim, a missing mic, a white gap) fails the tests.
// After a deliberate improvement, look at the results and approve them: npm run wardrobe:approve
const CASES = [
  { id: 'teddy-hoodie', route: 'hood' }, { id: 'dino-hoodie', route: 'hood' }, { id: 'space-explorer', route: 'hood' },
  { id: 'maltese-scarf', route: 'neck' }, { id: 'beige-scarf', route: 'neck' },
  { id: 'little-angel', route: 'outfit', outfit: 'little white feathered angel wings behind the ball and a glowing golden halo floating above it' },
  { id: 'pink-bunny-ears', route: 'head', outfit: 'pink bunny ears' }, { id: 'lavender-bow', route: 'head', outfit: 'a lavender cloud bow' }, { id: 'bow-with-emerald', route: 'head', outfit: 'a lavender bow with a green gem' }, { id: 'red-bobble-hat', route: 'head', outfit: 'a red knitted bobble hat' },
  { id: 'cherry-wreath', route: 'head', outfit: 'a Cherry Blossom Wreath of pink cherry flowers with a tiny red lantern' }];
const SMALL = 448;
const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('cannot load ' + String(u).slice(0, 80))); i.src = u; });
async function pixels(u){ const i = await img(u), c = document.createElement('canvas'); c.width = c.height = SMALL; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, SMALL, SMALL); return { c, d: g.getImageData(0, 0, SMALL, SMALL).data }; }
// share of pixels that look clearly different (colour or see-through), on a white background so edges count too
async function compare(nowUrl, wantUrl){
  let want; try { want = await pixels(wantUrl); } catch { return { missing: true }; }
  const now = await pixels(nowUrl); let diff = 0, seen = 0;
  for (let i = 0; i < SMALL * SMALL; i++){ const a1 = now.d[i * 4 + 3] / 255, a2 = want.d[i * 4 + 3] / 255; if (a1 < .02 && a2 < .02) continue; seen++;
    let m = Math.abs(a1 - a2) * 255; for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs((now.d[i * 4 + k] * a1 + 255 * (1 - a1)) - (want.d[i * 4 + k] * a2 + 255 * (1 - a2))));
    if (m > 40) diff++; }
  return { share: diff / Math.max(1, seen) };
}
// LOOK CHECK: put the result on our buddy the way the studio and the desktop do, then count what she would see as flaws:
//  holes (see-through spots enclosed by the buddy and the item, the "white cracks") and pink rims left from the magenta background
window.runWardrobe = async ({ update = false } = {}) => {
  const base = '../../renderer/costumes/base.png', hs = '../../renderer/costumes/base-hs.png', out = [];
  for (const c of CASES){
    const raw = 'fixtures/' + c.id + '.png', facts = {}; let pics = {};
    try {
      if (c.route === 'hood' || c.route === 'neck'){ const r = await cutHoodie(raw, base, hs); Object.assign(facts, { match: r.match, scale: r.scale }); pics = { sprite: r.sprite, headset: r.hsMask };
        if (c.route === 'neck'){ const L = await layerFromOnBuddy(r.sprite, base, hs); pics = { layer: L.layer }; facts.itemPx = L.pixels; } }
      else { const r = await cutMannequin(raw, base, c.route, c.outfit); pics = { layer: r.layer }; facts.scale = r.scale; facts.lost = r.lost; facts.fitOff = r.fitOff; }
    } catch (e) { out.push({ id: c.id, error: e.message }); continue; }
    const res = { id: c.id, route: c.route, facts, pics: {}, diffs: {} };
    Object.assign(res.facts, await lookCheck(pics));
    for (const [k, u] of Object.entries(pics)){ if (!u) continue; const p = await pixels(u); res.pics[k] = p.c.toDataURL('image/png'); if (!update) res.diffs[k] = await compare(res.pics[k], 'expected/' + c.id + '-' + k + '.png'); }
    out.push(res);
  }
  return out;
};
// what counts as a pass: the same as the approved picture (under 1.5% of the item's pixels clearly different), and sane facts
window.judge = (r, was = null) => { const why = [];
  if (r.error) why.push('could not be cut: ' + r.error);
  for (const [k, d] of Object.entries(r.diffs || {})){ if (d.missing) why.push(`no approved ${k} picture yet (run npm run wardrobe:approve)`); else if (d.share > .015) why.push(`${k} looks different from the approved one (${(d.share * 100).toFixed(1)}% of it)`); }
  if (r.facts?.match != null && r.facts.match < 45) why.push('does not line up with the buddy');
  if (r.facts?.itemPx != null && r.facts.itemPx < 2500) why.push('the neck item is missing');
  if (r.facts?.lost != null && r.facts.lost > Math.max(.03, (was?.lost ?? 0) + .02)) why.push(`holes in the item: ${(r.facts.lost * 100).toFixed(1)}% of what was drawn went see-through`);
  if (r.facts?.cracks > Math.max(60, (was?.cracks ?? 0) + 30)) why.push(`white cracks: ${r.facts.cracks} see-through pixels between the item and the buddy`);
  if (r.facts?.pinkRim > Math.max(.05, (was?.pinkRim ?? 0) + .02)) why.push(`pink rim on ${(r.facts.pinkRim * 100).toFixed(0)}% of the outline`);
  if (r.facts?.clipped > 0) why.push(`cut off by the picture edge (${r.facts.clipped} px)`);
  return why; };
