import assert from 'node:assert/strict';
import { parseEvolution, evolutionPrompt, createEvolution, ideasMarkdown, KINDS } from '../lib/evolution.js';
import { parseDream, dreamFormatPart } from '../lib/dreamspec.js';
await import('../renderer/arcade-design.js'); const TWISTS = globalThis.ArcadeDesign.TWISTS;
const ok = (n, m) => console.log(`  ✓ ${n}. ${m}`);
const reply = 'TITLE: Mandarin Melody Week | OUTFIT: Lantern Cap | KIND: baseball cap | COLOR: Cherry red | BADGE: 🏮 | QUEST: Lantern Rush | GAME: Bubble Pop | TWIST: gold rush | ' +
  'DREAM: Taipei rooftop karaoke | PLACE: rooftop | PROPS: lanterns, notes, microphone, skyline | HER: sing | DOG: play | SKY: night | WEATHER: fireflies | PALETTE: lantern | SIGN: 唱歌 | WHY: so much Mandopop | ' +
  'IDEA: Sing-along mode that shows pinyin under Mandarin lyrics | IDEA_WHY: she played Mandarin songs 12 times | NOTE: I grew a little this week! New outfit, new dream, new idea!';
// 1. the Mind's plan is read and kept to what the app can do
const ev = parseEvolution(reply, { twists: TWISTS });
assert.equal(ev.title, 'Mandarin Melody Week'); assert.deepEqual(ev.outfit, { name: 'Lantern Cap', kind: 'cap', color: 'cherry', badge: '🏮', id: 'evo:lantern-cap' });
assert.equal(ev.quest.game, 'bubbles'); assert.equal(ev.quest.twist, 'goldrush'); assert.match(ev.quest.twistText, /Gold rush/);
assert.equal(ev.idea.text, 'Sing-along mode that shows pinyin under Mandarin lyrics'); assert.match(ev.idea.why, /12 times/);
const d = parseDream(reply); assert.equal(d.title, 'Taipei rooftop karaoke'); assert.equal(d.her, 'sing'); assert.equal(d.why, 'so much Mandopop');
const weird = parseEvolution('TITLE: x | OUTFIT: Laser Wings | KIND: jetpack | COLOR: plaid | BADGE: 🚀 | GAME: chess | TWIST: lava', { twists: TWISTS });
assert.equal(weird.outfit.kind, 'cap'); assert.equal(weird.outfit.color, 'pink'); assert.equal(weird.outfit.badge, ''); assert.equal(weird.quest.game, 'bubbles'); assert.notEqual(weird.quest.twist, 'lava');
assert.equal(parseEvolution('Here is my evolution plan!', { twists: TWISTS }), null);
ok(1, 'evolution plan parsed (outfit, quest, dream, idea); unknown shapes, colours, games and twists fall back safely');

// 2. weekly timing, quest and ideas
let now = Date.parse('2026-11-20T12:00:00Z'), saved = null; const E = createEvolution({ read: () => null, write: v => saved = v, now: () => now });
assert.equal(E.due(), false); now += 86400000 + 1; assert.equal(E.due(), true);
const id = E.add(ev); assert.equal(E.due(), false); assert.equal(E.quest().name, 'Lantern Rush');
assert.equal(E.completeQuest().outfit.id, 'evo:lantern-cap'); assert.equal(E.quest(), null); assert.equal(E.completeQuest(), null);
assert.equal(E.answerIdea(id, true).status, 'approved'); assert.equal(E.answerIdea(id, false), null);
now += 7 * 86400000; assert.equal(E.due(), true);
const md = ideasMarkdown(E.data.ideas); assert.match(md, /## Approved\n- \[ \] \*\*Sing-along mode/);
ok(2, 'first evolution a day after install, then weekly; quest wins once; approved ideas go to IDEAS.md');

// 3. the prompt carries her week, the past, and the allowed choices
const p = evolutionPrompt({ lately: 'Music this week: 12 plays (titles in Chinese ×9)', petLevel: 4, outfits: ['Lantern Cap'], dreams: ['Sakura lake'], history: E.historyText(), ideas: E.ideasText(), twists: TWISTS, dreamFormat: dreamFormatPart() });
assert.match(p, /Chinese ×9/); assert.match(p, /Lantern Cap/); assert.match(p, /approved/); assert.ok(KINDS.every(k => p.includes(k))); assert.match(p, /goldrush/); assert.match(p, /PALETTE:/);
ok(3, 'the weekly message includes her week, past evolutions and her answers to past ideas');
// 4. blind boxes
{ const { parseBlindbox, localBlindbox, rollRarity, blindboxPrompt } = await import('../lib/evolution.js');
  const bb = parseBlindbox('SERIES: Night Market | OUTFIT: Lantern Cap | KIND: baseball cap | COLOR: cherry | BADGE: 🏮 | LINE: Mandopop week, lantern cap! | WHY: Mandarin songs', 'super');
  assert.equal(bb.outfit.kind, 'cap'); assert.equal(bb.outfit.series, 'Night Market'); assert.equal(bb.outfit.rarity, 'super'); assert.match(bb.outfit.id, /^evo:lantern-cap-/);
  assert.equal(parseBlindbox('a surprise!', 'rare'), null);
  for (let i = 0; i < 40; i++){ const lb = localBlindbox('rare', 'Music this week: titles in Chinese ×4'); assert.equal(lb.item.rarity, 'rare'); assert.ok(['outfit', 'headset', 'expression'].includes(lb.type)); if (lb.type === 'outfit') assert.equal(lb.outfit.badge, '🏮'); if (lb.type === 'skin') assert.ok(lb.item.material); if (lb.type === 'headset') assert.ok(lb.item.style); }
  const COS = [{ id: 'teddy', name: 'Teddy Hoodie' }, { id: 'dino', name: 'Dino Hoodie' }];
  const cs = parseBlindbox('TYPE: costume | SERIES: Cozy Crew | NAME: Snuggle Bear | COSTUME: teddy | LINE: Hug time! | WHY: you pet the buddy every day', 'super', { costumes: COS });
  assert.equal(cs.type, 'costume'); assert.equal(cs.item.costume, 'teddy'); assert.equal(cs.item.id, 'costume:teddy');
  const cs2 = parseBlindbox('TYPE: costume | NAME: Mystery | COSTUME: pirate', 'rare', { costumes: COS }); assert.equal(cs2.type, 'outfit');   // unknown costume never slips through
  const sk = parseBlindbox('TYPE: skin | NAME: Old Idea | MATERIAL: aurora', 'rare'); assert.equal(sk.type, 'outfit');                        // skins are paused
  assert.match(blindboxPrompt({ lately: 'x', rarity: 'rare', costumes: COS }), /COSTUME: \(costume only\) one of teddy, dino/); assert.doesNotMatch(blindboxPrompt({ lately: 'x', rarity: 'rare' }), /MATERIAL|COSTUME:/);
  const FACES = [{ id: 'duckbill', name: 'Duck Bill' }];
  const fp = parseBlindbox('TYPE: face | SERIES: Silly Faces | NAME: Quackers | FACE: duckbill | LINE: Quack! | WHY: you laugh a lot', 'rare', { faces: FACES });
  assert.equal(fp.type, 'face'); assert.equal(fp.item.acc, 'duckbill');
  assert.equal(parseBlindbox('TYPE: face | NAME: X | FACE: moustache', 'rare', { faces: FACES }).type, 'outfit');
  assert.match(blindboxPrompt({ lately: 'x', rarity: 'rare', faces: FACES }), /FACE: \(face only\) one of duckbill/);
  let gotCostume = false; for (let i = 0; i < 30; i++){ const b = localBlindbox('secret', 'Her style: playful', [], COS); if (b.type === 'costume') { gotCostume = true; assert.ok(['teddy', 'dino'].includes(b.item.costume)); } } assert.ok(gotCostume);
  const ex = parseBlindbox('TYPE: expression | SERIES: Giggle Gang | NAME: Up To Something | EXPRESSION: mischief | LINE: hehe | WHY: you joke a lot', 'super');
  assert.equal(ex.type, 'expression'); assert.equal(ex.item.expr, 'mischief');
  const hs = parseBlindbox('TYPE: headset | SERIES: Lo-fi Nights | NAME: Night Radio | STYLE: rgb | LINE: spin it! | WHY: you play radio all day', 'rare');
  assert.equal(hs.type, 'headset'); assert.equal(hs.item.style, 'rgb');
  const bad = parseBlindbox('TYPE: expression | NAME: Weird | EXPRESSION: dancing', 'common'); assert.equal(bad.type, 'outfit');
  assert.match(blindboxPrompt({ lately: 'Her style: playful', rarity: 'rare', exprs: ['smug'] }), /expression/); assert.doesNotMatch(blindboxPrompt({ lately: 'x', rarity: 'rare', exprs: ['smug'] }), /smug \(/);
  assert.equal(rollRarity(.01), 'secret'); assert.equal(rollRarity(.1), 'super'); assert.equal(rollRarity(.3), 'rare'); assert.equal(rollRarity(.9), 'common');
  assert.match(blindboxPrompt({ lately: 'x', rarity: 'secret', owned: ['Lantern Cap'] }), /rarest/);
  ok(4, 'blind boxes: outfits, headsets, expressions and costumes parsed from the Mind; skins paused; a built-in surprise when the Mind is busy'); }
{ const { parseCostumeBrief, costumeImagePrompt, costumeBriefPrompt } = await import('../lib/evolution.js'); // costume studio: the Mind's brief, kept original, turned into one strict instruction for the image service
  const b = parseCostumeBrief('NAME: Passport Hoodie | SERIES: Wanderlust | WHY: she plans trips every week | OUTFIT: a cosy sand-coloured hoodie covered in little passport stamps, with a tiny suitcase charm');
  assert.ok(b && b.name === 'Passport Hoodie' && /stamps/.test(b.outfit) && /^passport-hoodie-/.test(b.id));
  assert.equal(parseCostumeBrief('NAME: Mouse Ears | OUTFIT: a red bow with Minnie mouse ears and polka dots'), null);       // famous characters are refused
  assert.equal(parseCostumeBrief('NAME: Pika Cap | OUTFIT: a cap with a Poke Ball logo on the front'), null);
  assert.equal(parseCostumeBrief('nothing useful here'), null);
  const ip = costumeImagePrompt(b.outfit); assert.match(ip, /same silver over-ear headset/); assert.match(ip, /Transparent background/); assert.match(ip, /passport stamps/);
  assert.match(costumeImagePrompt(b.outfit, { transparent: false }), /pure white background/);
  const cp = costumeBriefPrompt({ lately: 'Her style: playful', have: ['Teddy Hoodie'], history: [{ name: 'Rain Coat', decision: 'declined' }] });
  assert.match(cp, /ORIGINAL/); assert.match(cp, /Teddy Hoodie/); assert.match(cp, /Rain Coat → declined/);
  ok(5, 'costume studio: briefs parsed, famous characters and logos refused, the image instruction keeps the buddy\'s pose'); }
console.log('\nAll 5 evolution checks passed.');
