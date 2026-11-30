import assert from 'node:assert/strict';
import { researchIntent, wantsResearch, researchPrompt, parseResearch, applyView, spokenSummary } from '../lib/research.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
for (const t of ['check flight ticket roundway KUL - JKT date 4-6 December budget 200 USD', 'find me a hotel in Bali under 80 USD', 'cari tiket pesawat KUL ke JKT', 'compare noise cancelling headphones under 300', 'research the best laptops for video editing'])
  ok(wantsResearch(t), 'research: ' + t);
for (const t of ['how are you today', 'tell me a joke', 'play some jazz', 'remind me at 3pm', 'you look cute', '[app note] flights'])
  ok(!wantsResearch(t), 'not research: ' + t);
for (const t of ['which hotel is good in Bali?', 'how much is a flight to Tokyo', 'any good cafes near KLCC?', 'best headphones under 300?', 'berapa harga tiket ke Jakarta'])
  ok(researchIntent(t) === 'maybe' || researchIntent(t) === 'yes', 'maybe/yes: ' + t);
for (const t of ['I love flying', 'what is your favourite food', 'you are the best buddy']) ok(researchIntent(t) !== 'yes', 'not a sure job: ' + t);
ok(researchIntent('which hotel is good in Bali?') === 'maybe' && researchIntent('you are the best buddy') === 'no', 'maybe vs no');
ok(researchIntent('can you do research and create a live page to check for these: 1. USD to IDR 2. USD to MYR') === 'yes', 'research + live page anywhere');
ok(researchIntent('check USD to IDR rate') === 'yes', 'exchange rate');
ok(researchIntent('what is the recent viral movie in Malaysia?') !== 'no', 'viral movie asks');
ok(researchPrompt('x', { now: new Date(2026, 10, 29) }).includes('2026-11-29'), 'prompt has today');
const raw = 'Here you go\n```json\n' + JSON.stringify({ title: 'KUL ⇄ JKT', kind: 'flights', summary: 'Cheapest 142', currency: 'USD',
  items: [ { id: 'a', title: 'AirAsia', price: '142', fields: { duration_min: 140, depart: '07:10' }, tags: ['Direct'], link: 'https://airasia.com/x' },
           { id: 'b', title: 'Batik Air', price: 168, fields: { duration_min: 125 }, tags: ['Direct'], link: 'javascript:alert(1)' },
           { id: 'c', title: 'Garuda', price: 230, fields: { duration_min: 150 }, tags: ['Over budget'] } ],
  sorts: [{ key: 'duration_min', label: 'Fastest' }], filters: [{ tag: 'Direct', label: 'Direct only' }, { tag: 'Nope', label: 'x' }], followups: ['Check 7 Dec'] }) + '\n```';
const r = parseResearch(raw);
ok(r && r.items.length === 3, 'parsed 3 items'); ok(r.items[0].price === 142, 'price as number'); ok(r.items[1].link === null, 'unsafe link dropped');
ok(r.sorts[0].key === 'price', 'cheapest sort added'); ok(r.filters.length === 1, 'filter without matching items dropped');
ok(applyView(r.items, { sort: 'duration_min' })[0].title === 'Batik Air', 'fastest first');
ok(applyView(r.items, { sort: 'price', dir: -1 })[0].title === 'Garuda', 'price desc');
ok(applyView(r.items, { tags: ['Direct'] }).length === 2, 'direct only');
ok(parseResearch('no json here') === null && parseResearch('```json\n{"items":[]}\n```') === null, 'bad replies rejected');
ok(/Cheapest is AirAsia at 142 USD/.test(spokenSummary(r)), 'spoken summary');
console.log(`All ${n} research checks passed.`);
