// Presentation studio: showoff.mind (a separate Mind, SLIDES_MIND_ID) turns the features she picks into new slides.
// It only writes slide CONTENT in a checked format; the app decides what's allowed (no code, only known demos/actions/moods).

export const VISUALS = ['list', 'flow', 'duo'];
export const DEMOS = ['radio-on', 'radio-off', 'arcade-open', 'arcade-close'];
export const ACTS = ['wave', 'nod', 'jump', 'spin', 'roll', 'dance', 'wink', 'think', 'cheer', 'shrug', 'flip', 'love', 'giggle', 'ok', 'cool', 'point', 'offer'];
export const MOODS_OK = ['happy', 'excited', 'curious', 'calm', 'focused', 'proud', 'worried', 'shy', 'giggle', 'teary', 'beaming', 'mischief', 'smug', 'starstruck', 'pout', 'nervous'];

// features the app itself knows about (so she can tick them without git); newest first
export const FEATURES = [
  { id: 'poses', name: 'Live poses', note: 'hand-painted poses on the same body: sleeping on a pillow, shy hands over the eyes, sipping coffee with steam, wave + wink' },
  { id: 'focus', name: 'Focus mode', note: 'notices when she is deep in work: stops chatting, sips coffee quietly, gives soft low-volume reminders' },
  { id: 'reminders', name: 'Reminders are my job', note: 'asks PuppetMind for today\'s meetings and alerts 10 minutes before and at the start; keeps every "I\'ll remind you" promise; repeating reminders' },
  { id: 'present', name: 'I present myself', note: 'projected hologram slides, narrated out loud, with live demos' },
  { id: 'layers', name: 'One body, merch as layers', note: 'the same buddy in every look; hats, glasses and bow ties combine' },
  { id: 'painter', name: 'painter.buddy', note: 'a second Mind that paints new merch from her habits; she approves everything' },
  { id: 'arcade-chat', name: 'Chatty arcade', note: 'opens games when asked and commentates out loud while playing' },
  { id: 'research', name: 'Research projections with search.buddy', note: 'a third Mind with web search: ask for flights, hotels or prices and a live hologram page appears with cards, sorting, follow-ups, Open site and Remind me' },
  { id: 'research-pages', name: 'Saved research pages', note: 'keep up to 20 pages in the menu, refresh for the latest prices (price drops marked), delete when done; each page has its own conversation so they never mix' },
  { id: 'mannequin', name: 'Merch on the green mannequin', note: 'painter.buddy draws only the item on a green buddy on magenta, so the cut is perfectly clean; sizes measured from approved hats, an example picture sent with every job' },
  { id: 'weather', name: 'Live weather above me', note: 'clouds, rain, storms with lightning, sun, snow above my head from a free weather service; always on or moments only; she changes city by just saying it' },
  { id: 'voice', name: 'I listen better', note: 'a Listening chip under me, 5 seconds of your-turn after I answer, back to standby when quiet, and punchy sassy replies instead of long ones' },
  { id: 'menu', name: 'A tidy new menu', note: 'short grouped right-click menu in my own colours, with Restart, Weather and Research sections' },
  { id: 'kisses', name: 'Kisses', note: 'a shy blow kiss, or a giant screen-filling MUACCHHH kiss when she asks' },
];

// pictures a slide can show: the buddy's own art (served from renderer/)
export const IMAGES = {
  buddy: 'costumes/hero.png', coffee: 'poses/coffee.png', shy: 'poses/shy.png', sleep: 'poses/sleep.png', wave: 'poses/wave.png',
  'party-hat': 'layers/party-hat.png', crown: 'layers/remake-crown.png', flower: 'layers/remake-flower.png', 'sunset-cap': 'layers/sunset-cap.png', shades: 'layers/shades.png', bowtie: 'layers/bowtie.png',
  teddy: 'costumes/teddy.png', dino: 'costumes/dino.png', angel: 'costumes/angel.png', astronaut: 'costumes/astronaut.png',
};
const PICK = [[/coffee|focus|zone|deep work|quiet|busy|cadence/i, 'coffee'], [/sleep|nap|doze|dream|tired/i, 'sleep'], [/shy|compliment|blush|tease|embarrass/i, 'shy'],
  [/hello|hi\b|wave|greet|wink|welcome|remind|meeting|calendar|alert/i, 'wave'], [/painter|paint|draw|design|merch|blind ?box/i, 'flower'], [/wardrobe|outfit|hat|layer|style|look/i, 'party-hat'],
  [/costume|hoodie|teddy/i, 'teddy'], [/space|astronaut/i, 'astronaut'], [/crown|royal|king|queen/i, 'crown'], [/party|celebrat|birthday/i, 'party-hat']];
export function autoImage(s){ const t = [s.title, s.kicker, ...(s.bullets || []), ...(s.steps || []).map(x => x.say)].join(' ');
  for (const [re, k] of PICK) if (re.test(t)) return k; return 'buddy'; }
export const imageFile = k => IMAGES[k] || IMAGES.buddy;
const clip = (s, n) => String(s ?? '').replace(/[*_#`\[\]<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

export function slidesPrompt({ current = [], picked = [], name = '' }){
  const outline = current.map(s => `- ${s.id}: ${s.title}`).join('\n');
  return `[presentation writer, not a chat — no mood tags] You write slides for "Buddy", a playful, a-little-naughty-but-adorable desk buddy (a glossy blue round head with a headset) that presents ITSELF on projected slides and narrates them out loud. ` +
    `Its creator is ${name || 'its human'} ("my human creator"; it sometimes jokingly calls her "my spare human"). Its brain is a Mind called PuppetMind; painter.buddy paints its merch.\n` +
    `Current slides:\n${outline}\n\nNew features she wants presented:\n${picked.map((f, i) => `${i + 1}. ${f.name}: ${f.note || ''}`).join('\n')}\n\n` +
    `Write 1 slide per feature (or combine two small ones). Reply with ONLY a JSON array, no other text:\n` +
    `[{"id":"short-kebab-id","kicker":"2-4 words","title":"max 6 words","icon":"one emoji","image":"one of: ${Object.keys(IMAGES).join('|')}","illustration":"one or two sentences for our illustrator: 3-5 BIG props around Buddy that make this feature obvious (objects only, no characters; a Mind is an object, e.g. PuppetMind = a glowing blue brain-orb with puppet strings, painter.buddy = a paint palette and brush, showoff.mind = a spotlight on a tiny stage screen)","visual":"list|flow|duo","bullets":["max 3, max 9 words each"],"flow":["for visual flow: 3-6 steps, each starts with an emoji"],"duo":[{"icon":"emoji","name":"...","role":"max 8 words"}],` +
    `"steps":[{"say":"one short spoken line, max 22 words, playful, plain text","mood":"${MOODS_OK.slice(0, 8).join('|')}|…","action":"${ACTS.slice(0, 8).join('|')}|…","reveal":true}]}]\n` +
    `Rules: 2-4 steps per slide, the first step has no reveal; Buddy speaks in first person; no markdown, no emoji inside "say"; kind, cheeky, never mean; never invent features that are not listed. Layout: use \"duo\" (cards, one card per thing) when the slide is about 2-4 things of the same kind, \"flow\" for a process in order, otherwise \"list\". Pick the "image" = how Buddy appears in front of the scene: coffee (sipping coffee while she works), shy (hands over its eyes), sleep (napping on a pillow), wave (waving and winking), buddy (just itself), or a merch or costume it wears.`;
}

export function parseSlides(text){
  const t = String(text || ''); const a = t.indexOf('['), b = t.lastIndexOf(']'); if (a < 0 || b < a) throw new Error('no slides in the answer');
  let arr; try { arr = JSON.parse(t.slice(a, b + 1)); } catch { throw new Error('the slides were not valid JSON'); }
  if (!Array.isArray(arr)) throw new Error('no slides in the answer');
  const out = [];
  for (const s of arr.slice(0, 6)){
    if (!s || typeof s !== 'object') continue;
    const id = 'x-' + (clip(s.id, 30).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'slide' + out.length);
    const visual = VISUALS.includes(s.visual) ? s.visual : 'list';
    const steps = (Array.isArray(s.steps) ? s.steps : []).slice(0, 5).map((st, i) => {
      const o = {}; const say = clip(st?.say, 200); if (say) o.say = say;
      if (MOODS_OK.includes(st?.mood)) o.mood = st.mood; if (ACTS.includes(st?.action)) o.action = st.action;
      if (st?.reveal && i > 0) o.reveal = true; if (DEMOS.includes(st?.demo)) o.demo = st.demo; return o; }).filter(o => o.say || o.action);
    if (!steps.length) continue;
    const slide = { id, kicker: clip(s.kicker, 30) || 'New!', title: clip(s.title, 48) || 'Something new', icon: clip(s.icon, 4) || '✨', visual, steps, fresh: true };
    if (IMAGES[s.image]) slide.image = s.image;
    const ill = clip(s.illustration, 220); if (ill) slide.illustration = ill;
    if (visual === 'list') slide.bullets = (s.bullets || []).slice(0, 4).map(x => clip(x, 70)).filter(Boolean);
    if (visual === 'flow') { slide.flow = (s.flow || []).slice(0, 6).map(x => clip(x, 40)).filter(Boolean); if (slide.flow.length < 2) { slide.visual = 'list'; slide.bullets = slide.flow; } }
    if (visual === 'duo') { slide.duo = (s.duo || []).slice(0, 4).map(d => ({ icon: clip(d?.icon, 4) || '✨', name: clip(d?.name, 24), role: clip(d?.role, 60) })).filter(d => d.name); if (slide.duo.length < 2) { slide.visual = 'list'; slide.bullets = slide.duo.map(d => `${d.name}: ${d.role}`); } }
    if (slide.visual === 'list' && !slide.bullets?.length) slide.bullets = [slide.title];
    slide.image ||= autoImage(slide); out.push(slide);
  }
  if (!out.length) throw new Error('no usable slides in the answer');
  return out;
}

// her approved extra slides go before the privacy promise and the thank-you
export function mergeSlides(base, extras = []){
  if (!extras.length) return base;
  const ids = new Set(extras.map(e => e.id)), keep = base.filter(s => !ids.has(s.id));
  const at = keep.findIndex(s => s.id === 'privacy'); const i = at < 0 ? keep.length - 1 : at;
  return [...keep.slice(0, i), ...extras.map(e => ({ ...e, fresh: undefined, image: e.image || autoImage(e), imageFile: imageFile(e.image || autoImage(e)) })), ...keep.slice(i)];
}

// recent commit subjects → checklist candidates (merges, version bumps and tiny fixes are left out)
// ---- finding what's new by itself: every feature gets a "## " section in README.md, so the README tells the studio
// what changed since the last refresh (new sections, or sections whose text changed). No hand-kept list to update.
const slugOf = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export function readmeSections(text){
  const out = []; let cur = null;
  for (const line of String(text || '').split('\n')){
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { cur = { name: m[1].replace(/[\u{1F000}-\u{1FFFF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim(), body: '' }; cur.slug = slugOf(cur.name); out.push(cur); continue; }
    if (cur) cur.body += line + '\n';
  }
  for (const c of out) c.body = c.body.trim();
  return out.filter(c => c.slug);
}
const SKIP_SECTIONS = /^(start|hotkeys|files|size|privacy|privacy-defaults|minds-cli-helper|optional|connect-google|what-the-presentation-studio-offers)/;
export function readmeCandidates(oldText, newText){
  const before = new Map(readmeSections(oldText).map(c => [c.slug, c.body]));
  return readmeSections(newText).filter(c => !SKIP_SECTIONS.test(c.slug) && before.get(c.slug) !== c.body)
    .map(c => ({ id: 'readme:' + c.slug, name: c.name, note: c.body.replace(/[`*_>#]/g, '').replace(/\s+/g, ' ').slice(0, 420), src: before.has(c.slug) ? 'updated' : 'new' }))
    .reverse().slice(0, 12);                                                   // newest sections are at the end of the README
}
// a commit line that just repeats a README feature is dropped (same key words)
export function dropRepeats(commits, features){
  const words = t => new Set(String(t).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(with|from|the|and|for|more|fixes?|update[sd]?|new)$/.test(w)));
  const fw = features.map(f => words(f.name + ' ' + f.note));
  return commits.filter(c => { const w = [...words(c.name)]; return !w.length || !fw.some(s => w.filter(x => s.has(x)).length >= Math.max(1, Math.ceil(w.length * .5))); });
}
export function commitCandidates(lines){
  const seen = new Set(), out = [];
  for (const l of String(lines || '').split('\n').flatMap(x => x.length > 60 && x.includes(', ') ? x.split(/,\s+/) : [x])){   // one long commit listing several features: one candidate each
    const t = l.trim(); if (!t || /^(merge|bump|wip|fix typo|update readme|first push)\b/i.test(t) || t.length < 6) continue;
    const k = t.toLowerCase(); if (seen.has(k)) continue; seen.add(k);
    out.push({ id: 'git:' + k.replace(/[^a-z0-9]+/g, '-').slice(0, 40), name: t.slice(0, 80), note: 'from my code updates', src: 'git' });
  }
  return out.slice(0, 15);
}

// The look of the Minds world, shared by showoff.mind (who directs each scene) and painter.buddy (who paints it)
export const WORLD = `Minds are shown as objects, never as people or robots: PuppetMind (Buddy's brain) = a glowing blue brain-shaped orb with thin puppet strings; ` +
  `painter.buddy (the artist) = a glossy paint palette with a brush; showoff.mind (the slide writer) = a small spotlight shining on a tiny stage screen. ` +
  `Radio = a small retro radio with music notes; arcade = a game controller, bubbles, a tiny spaceship; merch = hats, sunglasses, bow ties; reminders = an alarm clock, a calendar page; focus = a latte and a laptop.`;
// painter.buddy paints ONLY the scene and props for a slide, on a green screen. The buddy itself is never drawn by it:
// the app keys the green out and puts her real buddy art in front, so the character is always exactly right.
export function slideArtMessage(scene){
  return `[drawing job, not a chat] Please draw ONE picture with your image tool and reply with the picture only (no questions).\n` +
    `This is the BACKDROP for a presentation slide. Draw ONLY objects and props, NO characters: no people, no mascots, no faces, no animals, no blue ball character. ` +
    `Our own character will stand in front, in the lower middle. So build the props as ONE backdrop around that spot: big objects on the left, on the right and above, close together and overlapping a little; the lower middle stays empty.\n` +
    `Scene: ${String(scene).slice(0, 320)}\n` +
    `The world: ${WORLD}\n` +
    `Style: cute, playful, high-quality glossy 3D render (like soft plastic toys), soft studio lighting. Colours: royal blue, cyan, pink, violet and a little gold; nothing green. 3 to 5 BIG clear props that fill the picture, not many tiny ones. ` +
    `BACKGROUND: one flat, solid, pure bright green (#00FF00) everywhere, like a green screen: no floor, no shadows on the background, no gradient. Square picture; no text, no letters, no numbers, no logos, no brands.\n` +
    `HOW TO SEND IT BACK (an app reads your reply automatically): reply in THIS conversation with ONE message containing the finished picture, attached or as a direct public image link on its own line like ![slide](https://…/picture.png). ` +
    `No empty or "working on it" messages. If you cannot draw it, reply with exactly one line: CANNOT_DRAW: <the reason>`;
}
// showoff.mind is the art director: it turns a slide into one clear scene for painter.buddy
export function scenePrompt({ slide, name = '' }){
  const e = editable(slide);
  return `[art director, not a chat — no mood tags] A presentation slide about "Buddy" (a desk buddy whose brain is a Mind; creator: ${name || 'her human'}) needs a backdrop picture made of props. ` +
    `Slide: ${JSON.stringify({ title: e.title, points: e.list, says: e.says, cards: slide.duo })}\n` +
    `The world: ${WORLD}\n` +
    `Describe the backdrop in ONE or TWO sentences for our illustrator: 3 to 5 big props (objects only, no characters, no text) that make this slide's idea obvious at a glance, and how they are arranged around an empty lower-middle spot. ` +
    `Use the world's objects whenever the slide mentions them. Reply with ONLY one line starting with SCENE:`;
}
export function parseScene(text){ const m = String(text || '').match(/SCENE:\s*([^\n]{12,400})/i); return m ? clip(m[1], 320) : null; }

// ---------- editing: every slide (built-in or added) can be edited, hidden, reordered, revised or combined ----------
// ---- layouts: the layout decides the pictures. A slide has ONE scene or per-item icons, never both.
//   title  = her real buddy only          points = one painted scene for the whole slide
//   cards  = one icon per card, no scene  steps  = one small icon per step, no scene      demo = the live demo is the picture
export function layoutOf(s){ return s.visual === 'hero' ? 'title' : s.visual === 'duo' ? 'cards' : (s.visual === 'flow' || s.visual === 'pipeline') ? 'steps' : (s.visual === 'list' || s.visual === 'privacy') ? 'points' : 'demo'; }
export const LAYOUT_NAMES = { title: 'Title', points: 'Points + one scene', cards: 'Cards with icons', steps: 'Steps', demo: 'Live demo' };
// the shared icon library: one painted icon per named thing, reused on every slide
export const iconKey = name => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const KNOWN_ICONS = { puppetmind: 'a glowing blue brain-shaped orb with thin puppet strings', 'painter-buddy': 'a glossy paint palette with a brush', 'showoff-mind': 'a small spotlight shining on a tiny stage screen',
  radio: 'a small retro radio with music notes', arcade: 'a game controller with bubbles', wardrobe: 'a little wardrobe with a hat and sunglasses', reminders: 'an alarm clock with a calendar page', focus: 'a latte next to a laptop' };
export function iconMessage(name, role = ''){
  const k = iconKey(name), what = KNOWN_ICONS[k] || `one simple object that stands for "${clip(name, 40)}"${role ? ` (${clip(role, 80)})` : ''}`;
  return `[drawing job, not a chat] Please draw ONE picture with your image tool and reply with the picture only (no questions).\n` +
    `This is an ICON for a card on a presentation slide: ${what}. ONE single object, centred, filling about 80% of the picture. Nothing else: no other objects, no characters, no faces, no people, no blue ball character.\n` +
    `Style: cute, playful, high-quality glossy 3D render (like a soft plastic toy), soft studio lighting. Colours: royal blue, cyan, pink, violet and a little gold; nothing green. ` +
    `BACKGROUND: one flat, solid, pure bright green (#00FF00) everywhere, like a green screen: no floor, no shadow, no gradient. Square picture; no text, no letters, no numbers, no logos.\n` +
    `HOW TO SEND IT BACK (an app reads your reply automatically): reply in THIS conversation with ONE message containing the finished picture, attached or as a direct public image link on its own line. ` +
    `No empty or "working on it" messages. If you cannot draw it, reply with exactly one line: CANNOT_DRAW: <the reason>`;
}
export const SYNC_INSTRUCTION = 'Bring every part of this slide in line with its title and spoken lines. If it has cards, there must be exactly one card per thing the slide talks about (add, remove or rename cards as needed). Fix points and lines that no longer fit. Change nothing else.';
export function editable(s){ return { title: s.title || '', kicker: s.kicker || '', sub: s.sub || '', list: (s.bullets || s.flow || []).slice(), says: (s.steps || []).filter(x => x.say).map(x => x.say),
  ...(s.duo ? { cards: s.duo.map(c => ({ icon: c.icon || '✨', name: c.name || '', role: c.role || '' })) } : {}) }; }
export function cleanEdit(e = {}, cur = null){
  const o = {}; if (e.title != null) o.title = clip(e.title, 60); if (e.kicker != null) o.kicker = clip(e.kicker, 34); if (e.sub != null) o.sub = clip(e.sub, 140);
  if (Array.isArray(e.list)) o.list = e.list.map(x => clip(x, 80)).filter(Boolean).slice(0, 6);
  if (Array.isArray(e.cards)) o.cards = e.cards.map(c => ({ icon: clip(c?.icon, 4) || '✨', name: clip(c?.name, 24), role: clip(c?.role, 60) })).filter(c => c.name).slice(0, 4);
  if (Array.isArray(e.says)) o.says = e.says.map(x => clip(x, 220)).slice(0, cur ? editable(cur).says.length : 8);
  return o;
}
export function applyEdit(s, e){
  if (!e) return s; const o = { ...s, steps: s.steps.map(x => ({ ...x })) };
  if (e.title) o.title = e.title; if (e.kicker) o.kicker = e.kicker; if (e.sub && s.sub) o.sub = e.sub;
  if (e.list?.length) { if (s.flow) o.flow = e.list; else if (s.bullets) o.bullets = e.list; }
  if (e.says) { let i = 0; for (const st of o.steps) if (st.say) { const v = e.says[i++]; if (v) st.say = v; } }
  if (e.cards?.length && s.duo) o.duo = e.cards.map(c => ({ ...c }));
  if (e.hidden) o.hidden = true; if (e.title || e.kicker || e.sub || e.list || e.says || e.cards) o.edited = true; return o;
}
export function applyEdits(slides, { edits = {}, order = [] } = {}){
  let out = slides.map(s => applyEdit(s, edits[s.id]));
  if (order.length) { const pos = new Map(order.map((id, i) => [id, i])), res = out.filter(s => pos.has(s.id)).sort((a, b) => pos.get(a.id) - pos.get(b.id));
    out.forEach((s, i) => { if (pos.has(s.id)) return; const prev = out[i - 1], at = prev ? res.findIndex(x => x.id === prev.id) + 1 : 0; res.splice(at, 0, s); }); out = res; }
  const fin = out.findIndex(s => s.final); if (fin >= 0 && fin !== out.length - 1) out.push(...out.splice(fin, 1));   // the thank-you stays last
  return out;
}
const HEAD = name => `[presentation writer, not a chat — no mood tags] You write slides for "Buddy", a playful, a-little-naughty-but-adorable desk buddy (she) that presents HERSELF on projected slides and narrates them out loud. Her creator is ${name || 'her human'}.\n`;
export function revisePrompt({ slide, instruction, name = '' }){
  const e = editable(slide);
  return HEAD(name) + `Revise ONE slide. Current slide:\n${JSON.stringify(e)}\nWhat her creator wants changed: ${String(instruction).slice(0, 400)}\n` +
    `Reply with ONLY a JSON object with the same keys: {"title":"max 6 words","kicker":"2-4 words","sub":"","list":["max ${Math.max(3, e.list.length)} items, max 9 words each"],"says":["EXACTLY ${e.says.length} spoken lines, same order and purpose as now, max 22 words each, plain text"]${e.cards ? ',"cards":[{"icon":"one emoji","name":"the thing\'s name","role":"max 8 words"}] (2-4 cards, exactly one per thing the slide is about)' : ''}}. ` +
    `Keep anything she did not ask to change. Never invent features. No markdown.`;
}
export function parseRevision(text, slide){
  const t = String(text || ''), a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) throw new Error('no revised slide in the answer');
  let o; try { o = JSON.parse(t.slice(a, b + 1)); } catch { throw new Error('the revised slide was not valid JSON'); }
  const e = cleanEdit(o, slide); if (!slide.duo) delete e.cards; if (!e.title && !e.says?.some(Boolean)) throw new Error('the revised slide was empty'); return e;
}
export function combinePrompt({ slides, name = '' }){
  const fmt = slidesPrompt({}); 
  return HEAD(name) + `Combine these ${slides.length} slides into ONE slide that covers all of them, without losing a fact:\n${slides.map(s => JSON.stringify({ ...editable(s), cards: s.duo })).join('\n')}\n` +
    `Reply with ONLY a JSON array holding that ONE slide:\n` + fmt.slice(fmt.indexOf('[{"id"')) + ` For "duo" use 2 to 4 cards, exactly one per thing. 3-5 steps.`;
}
