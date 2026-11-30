// Weekly evolution: once a week your Mind looks at your week and grows the buddy.
// It invents a new outfit (won by finishing a weekly arcade quest), a new dream, and one feature idea for the build.
// Everything it sends is checked against what the app can draw and do.
export const KINDS = ['cap', 'beret', 'headband', 'sweatband', 'halo', 'bow', 'flowers', 'scarf', 'visor'];
export const COLORS = { pink: ['#ff6fb0', '#ffd1e6'], mint: ['#3fd1ab', '#c9fff0'], sky: ['#4fb6ff', '#d6efff'], sunset: ['#ff8a3d', '#ffd84d'], gold: ['#f2bd3a', '#fff1b8'],
  lavender: ['#a78bfa', '#ede4ff'], cherry: ['#ff4d6d', '#ffe0e6'], ocean: ['#2563eb', '#7dd3fc'], lime: ['#84cc16', '#ecfccb'], mono: ['#1f2937', '#f9fafb'] };
export const BADGES = ['⭐', '🌸', '🍀', '🎵', '🎧', '🐾', '🍜', '🧋', '☕', '🏔️', '✈️', '🌙', '☀️', '❄️', '🎄', '🎁', '🔥', '💎', '🍓', '🐉', '🏮', '🎮', '🌊', '🌈', '💫', '🦋', '🐶', '🎀', '⚡', '🍵'];
export const GAMES = { bubbles: 'Bubble Pop', space: 'Space Duel', brawl: 'Desk Brawl' };
const WEEK = 7 * 86400000;

const short = (s, n) => String(s || '').replace(/^["'“”\s]+|["'“”\s]+$/g, '').replace(/[\[\]<>{}|]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
const pickIn = (v, list, dflt) => { const s = String(v || '').toLowerCase().replace(/[^a-z]/g, ''); if (!s) return dflt;
  return list.find(x => x === s) || [...list].sort((a, b) => b.length - a.length).find(x => s.includes(x)) || dflt; };
const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'outfit';

export function evolutionPrompt({ lately, petLevel = 1, outfits = [], dreams = [], history = [], ideas = [], twists, dreamFormat }){
  const tw = Object.entries(twists).map(([g, t]) => `${g}: ${Object.keys(t).filter(x => x !== 'none').join('/')}`).join('; ');
  return `[weekly evolution, not a chat — no tags] Once a week you, the buddy's Mind, evolve the buddy so it keeps growing with her and stays fresh. ` +
    `Look at her week and create: a NEW outfit for the buddy (she wins it by finishing a weekly arcade quest you design), a NEW dream about her, and ONE idea for a new feature of the buddy app itself.\n` +
    `Her week:\n${lately}\nBuddy level ${petLevel}. Outfits it already has: ${outfits.join(', ') || 'none yet'}.\n` +
    (dreams.length ? `Recent dreams (don't repeat): ${dreams.slice(-5).join('; ')}\n` : '') +
    (history.length ? `Past evolutions: ${history.slice(-4).join('; ')}\n` : '') +
    (ideas.length ? `Past ideas and her answers (learn from them, don't repeat): ${ideas.slice(-6).join('; ')}\n` : '') +
    `Reply ONLY in this exact format on one line, nothing else: TITLE: name of this evolution, max 5 words | OUTFIT: outfit name, max 3 words | KIND: one of ${KINDS.join(', ')} | ` +
    `COLOR: one of ${Object.keys(COLORS).join(', ')} | BADGE: one of ${BADGES.join(' ')} or none | QUEST: quest name, max 4 words | GAME: one of ${Object.keys(GAMES).join(', ')} | ` +
    `TWIST: a twist for that game (${tw}) | ${dreamFormat} | IDEA: one new feature for the buddy app, max 16 words | IDEA_WHY: how her week inspired it, max 14 words | ` +
    `NOTE: a cheerful one-line announcement of this evolution, max 22 words`;
}

export function parseEvolution(text, { twists }){
  const t = String(text || ''), get = k => (t.match(new RegExp('(?:^|[|\\s])' + k + ':\\s*([^|\\n]+)', 'i')) || [])[1];
  const title = get('TITLE'), outfitName = get('OUTFIT'); if (!title || !outfitName) return null;
  const game = pickIn(get('GAME'), Object.keys(GAMES), 'bubbles');
  const twistList = Object.keys(twists[game] || {}).filter(x => x !== 'none');
  const twist = pickIn(get('TWIST'), twistList, twistList[0] || 'none');
  const badge = BADGES.find(b => String(get('BADGE') || '').includes(b)) || '';
  const outfit = { name: short(outfitName, 24), kind: pickIn(get('KIND'), KINDS, 'cap'), color: pickIn(get('COLOR'), Object.keys(COLORS), 'pink'), badge };
  outfit.id = 'evo:' + slug(outfit.name);
  const idea = short(get('IDEA'), 140);
  return {
    title: short(title, 40), outfit,
    quest: { name: short(get('QUEST'), 32) || 'Weekly Challenge', game, twist, twistText: twists[game]?.[twist] || '' },
    idea: idea ? { text: idea, why: short(get('IDEA_WHY'), 120) } : null,
    note: short(get('NOTE'), 160),
  };
}

// the state kept in evolution.json
export function createEvolution({ read, write, now = () => Date.now() }){
  const E = Object.assign({ first: now(), last: 0, history: [], ideas: [], quest: null }, read() || {});
  const save = () => write(E);
  return {
    data: E,
    due(){ const from = E.last || (E.first + 86400000 - WEEK); return now() - from >= WEEK; },   // first one a day after install, then weekly
    add(ev){ const id = now().toString(36);
      E.last = now(); E.quest = { ...ev.quest, outfit: ev.outfit, id, done: false, until: now() + WEEK };
      E.history.push({ t: now(), id, title: ev.title, outfit: ev.outfit.name, quest: ev.quest.name, dream: ev.dream || '', idea: ev.idea?.text || '' }); E.history = E.history.slice(-20);
      if (ev.idea) { E.ideas.push({ id, t: now(), text: ev.idea.text, why: ev.idea.why, status: 'new' }); E.ideas = E.ideas.slice(-30); }
      save(); return id; },
    quest(){ const q = E.quest; return q && !q.done && now() < q.until ? q : null; },
    completeQuest(){ const q = this.quest(); if (!q) return null; q.done = true; q.doneAt = now(); save(); return q; },
    answerIdea(id, yes){ const i = E.ideas.find(x => x.id === id); if (!i || i.status !== 'new') return null; i.status = yes ? 'approved' : 'skipped'; save(); return i; },
    ideasText(){ return E.ideas.map(i => `"${i.text}" → ${i.status}`); },
    historyText(){ return E.history.map(h => `${h.title} (outfit ${h.outfit}, quest ${h.quest})`); },
  };
}

// IDEAS.md in the project folder: the approved ideas, for the next build session
export function ideasMarkdown(ideas){
  const row = i => `- [${i.status === 'built' ? 'x' : ' '}] **${i.text}**  \n  _${i.why || ''}_ (${new Date(i.t).toLocaleDateString('en-CA')}, ${i.status})`;
  const ok = ideas.filter(i => i.status === 'approved' || i.status === 'built'), wait = ideas.filter(i => i.status === 'new'), no = ideas.filter(i => i.status === 'skipped');
  return `# Buddy upgrade ideas from your Mind\n\nEvery week your Mind suggests one new feature for the buddy, based on your week. ` +
    `The ones you approved are listed first: bring this file to your next build session.\n\n## Approved\n${ok.map(row).join('\n') || '_none yet_'}\n\n` +
    `## Waiting for your answer\n${wait.map(row).join('\n') || '_none_'}\n\n## Skipped\n${no.map(row).join('\n') || '_none_'}\n`;
}

// ---------- blind boxes: a surprise outfit your Mind designs from your habits ----------
export const RARITY = { common: { label: 'Common', stars: '★' }, rare: { label: 'Rare', stars: '★★' }, super: { label: 'Super Rare', stars: '★★★' }, secret: { label: 'Secret', stars: '✦' } };
export function rollRarity(r = Math.random()){ return r < .03 ? 'secret' : r < .15 ? 'super' : r < .45 ? 'rare' : 'common'; }
export const SKIN_BASES = ['pink', 'mint', 'sky', 'sunset', 'gold', 'lavender', 'cherry', 'ocean', 'lime', 'mono', 'peach', 'coral', 'teal', 'cream', 'midnight', 'blush', 'grape', 'sand'];
export const SKIN_PATTERNS = ['none', 'dots', 'stripes', 'diagonal', 'checker', 'hearts', 'stars', 'sprinkles', 'gradient', 'marble', 'camo', 'galaxy', 'holo'];
export const HEADSETS = { gold: 'Gold Plated', rosegold: 'Rose Gold', bubblegum: 'Bubblegum Gloss (glossy pink)', mint: 'Mint Matte', pearl: 'Pearl White (soft rainbow sheen)',
  carbon: 'Carbon Fiber', crystal: 'Crystal Clear (icy see-through)', walnut: 'Walnut Wood', obsidian: 'Obsidian Glow (dark, pulsing purple light)', rgb: 'Gamer RGB (flowing rainbow lights)', galaxy: 'Cosmic (night sky with twinkling stars)' };
export const SKIN_MATERIALS = { chrome: 'Liquid Chrome (mirror ball)', gold: 'Golden Idol (solid gold)', pearl: 'Opal Pearl (rainbow sheen)', jelly: 'Gummy Jelly (see-through candy with bubbles)',
  plush: 'Cloud Plush (soft fuzzy toy)', knit: 'Cozy Knit (sweater)', porcelain: 'Blue Porcelain (painted china)', lava: 'Lava Core (glowing cracks)', aurora: 'Aurora Night (northern lights)',
  galaxy: 'Deep Space (nebula + stars)', mochi: 'Strawberry Mochi (powdery soft)', candy: 'Lollipop Swirl', sakura: 'Sakura Bloom (cherry blossoms)', pixel: 'Arcade Pixels (8-bit tiles)', synthwave: 'Synthwave (neon grid)' };
export const TINTABLE = ['jelly', 'plush', 'knit', 'mochi', 'candy', 'sakura', 'pixel'];
export const EXPRESSIONS = { starstruck: 'star eyes, totally amazed', lovestruck: 'heart eyes, adoring', pout: 'puffed cheeks, playfully sulky', smug: 'half-lidded, smirking',
  nervous: 'sweat drop, wobbly smile', peekaboo: 'one hand over an eye, peeking', sob: 'dramatic waterfall tears', mischief: 'sly grin, up to something' };
// costumes = full outfit artworks of the buddy (renderer/costumes); the app passes the ones she doesn't own yet
export function blindboxPrompt({ lately, rarity, owned = [], exprs = [], costumes = [], faces = [] }){
  const cos = (costumes.length ? `, a costume (a full cute outfit, the biggest prize: ${costumes.map(c => `${c.id} = ${c.name}`).join(', ')})` : '') +
    (faces.length ? `, a face piece (a funny piece worn over its mouth, it moves when it talks: ${faces.map(c => `${c.id} = ${c.name}`).join(', ')})` : '');
  return `[blind box designer, not a chat — no tags] The user just earned a blind box for her desk buddy. Design ONE surprise inside, part of a collectible "series" with a fun name. ` +
    `It must feel made for HER: base it on her personality and wording style, how she plays with the buddy, what she uses her Mind for (her real use case), and her preferences. ` +
    `Pick the TYPE that suits her best right now: an outfit (a hat or accessory to wear), a headset (a new style for its headset), an expression (a new emotion it can show)${cos}. ` +
    `Rarity: ${RARITY[rarity].label}${rarity === 'secret' ? ' (the rarest: make it extra special and personal; a costume or a rare expression fits here)' : rarity === 'super' ? ' (very special)' : ''}.\n` +
    `About her:\n${lately}\n` +
    (owned.length ? `Things she owns (don't repeat): ${owned.slice(-14).join(', ')}\n` : '') + (exprs.length ? `Expressions already unlocked: ${exprs.join(', ')}\n` : '') +
    `Reply ONLY in this exact format on one line, nothing else: TYPE: outfit, headset, expression${costumes.length ? ', costume' : ''}${faces.length ? ', face' : ''} | SERIES: series name, max 3 words | NAME: item name, max 3 words | ` +
    `KIND: (outfit only) one of ${KINDS.join(', ')} | COLOR: (outfit only) one of ${Object.keys(COLORS).join(', ')} | BADGE: (outfit only) one of ${BADGES.join(' ')} or none | ` +
    `STYLE: (headset only) one of ${Object.entries(HEADSETS).map(([k, v]) => `${k} (${v})`).join(', ')} | ` +
    `EXPRESSION: (expression only) one of ${Object.entries(EXPRESSIONS).filter(([k]) => !exprs.includes(k)).map(([k, v]) => `${k} (${v})`).join(', ')} | ` +
    (costumes.length ? `COSTUME: (costume only) one of ${costumes.map(c => c.id).join(', ')} | ` : '') + (faces.length ? `FACE: (face only) one of ${faces.map(c => c.id).join(', ')} | ` : '') +
    `LINE: a cheerful reveal line, max 14 words | WHY: which of her habits or traits inspired it, max 14 words`;
}
export function parseBlindbox(text, rarity, { costumes = [], faces = [] } = {}){
  const t = String(text || ''), get = k => (t.match(new RegExp('(?:^|[|\\s])' + k + ':\\s*([^|\\n]+)', 'i')) || [])[1];
  const name = get('NAME') || get('OUTFIT'); if (!name) return null;
  let type = pickIn(get('TYPE'), ['outfit', 'headset', 'expression', 'costume', 'face'], 'outfit');
  const series = short(get('SERIES'), 24) || 'Surprise Series', id = slug(name) + '-' + Math.random().toString(36).slice(2, 6);
  let item;
  if (type === 'costume') { const c = pickIn(get('COSTUME'), costumes.map(x => x.id), null);
    if (c) item = { id: 'costume:' + c, costume: c, name: short(name, 24), rarity, series }; else type = 'outfit'; }
  if (type === 'face') { const a = pickIn(get('FACE'), faces.map(x => x.id), null);
    if (a) item = { id: 'face:' + a, acc: a, name: short(name, 24), rarity, series }; else type = 'outfit'; }
  if (type === 'expression') { const ex = pickIn(get('EXPRESSION'), Object.keys(EXPRESSIONS), null); if (ex) item = { id: ex, expr: ex, name: short(name, 24), rarity, series }; else type = 'outfit'; }
  if (type === 'headset') { const st = pickIn(get('STYLE'), Object.keys(HEADSETS), null);
    if (st) item = { id: 'hs:' + id, name: short(name, 24), style: st, rarity, series }; else type = 'outfit'; }
  if (type === 'outfit') item = { id: 'evo:' + id, name: short(name, 24), kind: pickIn(get('KIND'), KINDS, 'cap'), color: pickIn(get('COLOR'), Object.keys(COLORS), 'pink'),
    badge: BADGES.find(b => String(get('BADGE') || '').includes(b)) || '', rarity, series };
  return { type, item, outfit: type === 'outfit' ? item : null, line: short(get('LINE'), 120), why: short(get('WHY'), 110) };
}
// when the Mind is busy: still a surprise, from a few habits
export function localBlindbox(rarity, hint = '', exprs = [], costumes = [], faces = []){
  const pick = a => a[Math.floor(Math.random() * a.length)], h = String(hint).toLowerCase(), roll = Math.random();
  const id = Math.random().toString(36).slice(2, 6);
  if (costumes.length && (roll < .3 || rarity === 'secret')) {
    const want = /travel|space|science|research/.test(h) ? 'astronaut' : /playful|jokey|game|arcade/.test(h) ? 'dino' : /affectionate|praise|polite/.test(h) ? 'angel' : 'teddy';
    const c = costumes.find(x => x.id === want) || pick(costumes);
    return { type: 'costume', item: { id: 'costume:' + c.id, costume: c.id, name: c.name, rarity, series: 'Costume Party' }, line: 'Costume time! Do I look adorable or what? 🧸', why: '' }; }
  if (faces.length && roll < .4) { const a = /playful|jokey|laugh/.test(h) ? (faces.find(x => x.id === 'duckbill') || pick(faces)) : pick(faces);
    return { type: 'face', item: { id: 'face:' + a.id, acc: a.id, name: a.name, rarity, series: 'Silly Faces' }, line: 'Quack quack! Did someone order a silly face? 🦆', why: '' }; }
  if (roll < .5) { const left = Object.keys(EXPRESSIONS).filter(e => !exprs.includes(e));
    if (left.length) { const ex = /playful|jokey/.test(h) ? (left.includes('mischief') ? 'mischief' : pick(left)) : /affectionate/.test(h) && left.includes('lovestruck') ? 'lovestruck' : pick(left);
      return { type: 'expression', item: { id: ex, expr: ex, name: ex[0].toUpperCase() + ex.slice(1), rarity, series: 'Surprise Series' }, line: 'A brand new face, just for you!', why: '' }; } }
  if (roll < .75) { const st = /music|radio/.test(h) ? pick(['rgb', 'galaxy', 'obsidian']) : /game|arcade/.test(h) ? pick(['rgb', 'carbon']) : /affectionate|praise/.test(h) ? pick(['bubblegum', 'rosegold', 'pearl']) : rarity === 'secret' ? pick(['gold', 'crystal', 'galaxy']) : pick(Object.keys(HEADSETS));
    return { type: 'headset', item: { id: 'hs:surprise-' + id, name: HEADSETS[st].replace(/ \(.*/, ''), style: st, rarity, series: 'Surprise Series' }, line: 'New headset! I can hear the vibes already 🎧', why: '' }; }
  const badge = /chinese|mandarin|cantonese/.test(h) ? '🏮' : /music|radio/.test(h) ? '🎵' : /travel/.test(h) ? '✈️' : /game|arcade/.test(h) ? '🎮' : pick(BADGES);
  const kind = pick(KINDS), color = pick(Object.keys(COLORS));
  const outfit = { id: 'evo:' + slug(color + '-' + kind) + '-' + id, name: `${color[0].toUpperCase() + color.slice(1)} ${kind[0].toUpperCase() + kind.slice(1)}`, kind, color, badge, rarity, series: 'Surprise Series' };
  return { type: 'outfit', item: outfit, outfit, line: 'Ta-da! A little surprise, just for you!', why: '' };
}

// ---------- weekly costume design: the Mind writes a brief, an image service draws it, she approves it ----------
export function costumeBriefPrompt({ lately, have = [], history = [] }){
  return `[costume designer, not a chat — no tags] Design ONE new costume for her desk buddy (a cute glossy blue round character with a headset, an orange foam mic and three ball-tipped antennae). ` +
    `It must feel made for HER: base it on her personality and wording style, what she uses her Mind for (her real use case), her music, games and how she plays with the buddy. ` +
    `The buddy is ONLY a round head (no body, arms or legs), so design something worn ON or AROUND the head: a hat, cap, beanie, crown, headband, ears, glasses, a hood that frames the head, a scarf or bow tie at the neck, or wings and a halo. No vests, shirts, jackets, backpacks or body suits: on a head with no body they look like a pedestal. ` +
    `Seasonal and hobby themes are great. Keep it ORIGINAL: no brands, logos, team names or famous characters. ` +
    `The face (eyes and mouth) must stay fully visible.\nAbout her:\n${lately}\n` +
    (have.length ? `Costumes she already has (make something different): ${have.join(', ')}\n` : '') +
    (history.length ? `Her past answers: ${history.slice(-6).map(h => `${h.name} → ${h.decision}`).join('; ')}\n` : '') +
    `Reply ONLY in this exact format on one line: NAME: costume name, max 3 words | SERIES: series name, max 3 words | WHY: which of her habits inspired it, max 14 words | ` +
    `OUTFIT: what the buddy wears, described for an illustrator in one or two sentences (materials, colours, small details)`;
}
const BANNED = /\b(disney|mickey|minnie|donald|pok[eé]mon|pikachu|pok[eé] ?ball|snoopy|hello kitty|sanrio|doraemon|marvel|spider-?man|batman|superman|star wars|nintendo|mario|sonic|barbie|lego|nike|adidas|gucci|coca-?cola|one piece|naruto|inuyasha)\b/i;
export function parseCostumeBrief(text){
  const t = String(text || ''), get = k => (t.match(new RegExp('(?:^|[|\\s])' + k + ':\\s*([^|\\n]+)', 'i')) || [])[1];
  const name = short(get('NAME'), 28), outfit = short(get('OUTFIT'), 400);
  if (!name || !outfit || outfit.length < 12) return null;
  if (BANNED.test(name) || BANNED.test(outfit)) return null;                   // keep it original
  return { id: slug(name).slice(0, 24) + '-' + Math.random().toString(36).slice(2, 5), name, series: short(get('SERIES'), 24) || 'Made For You', why: short(get('WHY'), 110), outfit };
}
// the full instruction for the image service: same character, same pose, new clothes
export function costumeImagePrompt(outfit, { transparent = true } = {}){
  return `Edit this picture of a cute glossy blue round 3D character. Keep EXACTLY the same character and framing: the same glossy blue ball head, the same big white eyes with black pupils, ` +
    `the same small open mouth, the same silver over-ear headset with black cushions, the same orange foam microphone on its boom arm, the same three blue antennae on the right (round shiny ball tips; top and bottom stalks the same length, the middle one the longest; the bottom ball fully round, just clear of the ear cup), ` +
    `the same front-facing pose, size and position, the same soft 3D render style and lighting. Remove the halo, the wings and the sparkles. ` +
    `Now dress the character in: ${outfit} ` +
    `The face must stay fully visible and uncovered: nothing over the eyes or mouth. ${transparent ? 'Transparent background.' : 'Plain solid pure white background with nothing else on it, no shadow on the ground.'} No text, no letters, no logos, no brands, no famous characters.`;
}
// for a drawing Mind that can't see the reference picture: the buddy described in full, plus the outfit
export function costumeDrawMessage(outfit){
  return `[drawing job, not a chat] Please draw ONE picture with your image tool and reply with the picture only (no questions).\n` +
    `REFERENCE: the picture "buddy-reference.png" (attached to this message, and saved in your knowledge) IS the character. Copy it exactly: same pose, size, framing, colours, ` +
    `glossy finish, headset, mic and antennae. Change NOTHING about the character; only add the item below. If you can see the reference, use it as the image input of your tool (image-to-image / edit) rather than drawing from scratch.\n` +
    `The app keeps ONLY the new item and places it on its own copy of the character, so draw the item clearly, at a natural size for this head, sitting where it would really be worn.\n` +
    `The character: a cute round 3D mascot. Its head IS its whole body: a glossy, shiny royal-blue ball, like a polished plastic toy, with soft white highlights. ` +
    `Two big round white eyes with large black pupils, side by side in the middle of the ball, and a small round open dark mouth below them. ` +
    `It wears a chunky silver over-ear headset with black leather cushions, the band over the top of the head, and a black boom arm from the right ear cup ` +
    `ending in a fluffy orange foam microphone in front of the mouth. Three blue antennae with shiny round blue ball tips fan out from the upper right of the head: the top and bottom stalks are short and the same length, the middle one is the longest, and the bottom ball is fully round and visible just beside the right ear cup. ` +
    `Facing the viewer, centred, the whole character in frame, soft studio lighting, high-quality 3D render, Pixar-like cute style.\n` +
    `Dress the character in: ${outfit}\n` +
    `Rules: the eyes and mouth must stay fully visible and uncovered; keep the headset, mic and antennae; plain solid pure white background with nothing else; square picture; ` +
    `no text, no letters, no logos, no brands, no famous characters.\n` +
    `HOW TO SEND IT BACK (important — an app reads your reply automatically, not a person):\n` +
    `- Reply in THIS conversation with ONE message that contains the finished PNG picture.\n` +
    `- Put the picture's direct public link on its own line in markdown image form, exactly like: ![costume](https://…/picture.png) ` +
    `— a direct link to the image file itself (ending .png/.jpg/.webp or a file/CDN link), not a web page, not a preview page, not a private or login link. ` +
    `If your tool gives you the picture as an attachment instead, attach it to that same reply.\n` +
    `- Do not send an empty message, a "working on it" message, or a reply with only text. Wait until the picture is finished, then send it once.\n` +
    `- If you cannot draw it (no image tool, refused, error), reply with exactly one line: CANNOT_DRAW: <the reason>`;
}
