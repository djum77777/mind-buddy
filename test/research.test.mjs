import assert from 'node:assert/strict';
import { researchIntent, wantsResearch, pageAsk, localRules, researchPrompt, parseResearch, applyView, spokenSummary } from '../lib/research.js';
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
for (const t of ['check flight ticket roundway KUL - JKT date 4-6 December budget 200 USD', 'find me a hotel in Bali under 80 USD', 'cari tiket pesawat KUL ke JKT', 'compare noise cancelling headphones under 300', 'research the best laptops for video editing'])
  ok(wantsResearch(t), 'research: ' + t);
for (const t of ['how are you today', 'tell me a joke', 'play some jazz', 'remind me at 3pm', 'you look cute', '[app note] flights'])
  ok(!wantsResearch(t), 'not research: ' + t);
for (const t of ['which hotel is good in Bali?', 'how much is a flight to Tokyo', 'any good cafes near KLCC?', 'best headphones under 300?', 'berapa harga tiket ke Jakarta'])
  ok(researchIntent(t) === 'maybe' || researchIntent(t) === 'yes', 'maybe/yes: ' + t);
for (const t of ['I love flying', 'what is your favourite food', 'you are the best buddy']) ok(researchIntent(t) !== 'yes', 'not a sure job: ' + t);
for (const t of ['Yeah, that\'s better. Stay quiet.', 'You know, buddy, just now my meeting with Jason, he invited me to, to build, to build HelloMinds.ai product together because I created you, so he want me to contribute.',
  'I already ordered nasi lemak with chicken, a fried chicken leg.', 'I watched a movie yesterday', 'the news today made me sad', 'my flight was delayed again']) ok(researchIntent(t) === 'no', 'just chat, no question: ' + t);
{ const P = [{ id: 'fx', title: 'FX tracker · USD → MYR, IDR, THB', query: 'make a live page to track these currencies: USD to MYR, USD to IDR', result: { kind: 'rates', query: { base: 'USD', pairs: 'MYR, IDR, THB' } } },
    { id: 'fl', title: 'KUL ⇄ JKT · 4–6 Dec · nonstop from $153', query: 'Check flights Kuala Lumpur to Jakarta, 4 to 6 December', result: { kind: 'flights', query: { from: 'Kuala Lumpur (KUL)', to: 'Jakarta (CGK)' } } }];
  const id = t => { const r = pageAsk(t, P); return r?.page?.id || (r?.choices ? 'choose' : null); };
  for (const [t, want] of [['open my FX tracker', 'fx'], ['show my currency page', 'fx'], ['buka halaman kurs', 'fx'], ['open the flight page', 'fl'], ['show my KUL JKT flights', 'fl'],
      ['open my saved pages', 'choose'], ['show me flights to Bali', null], ['open the arcade', null], ['open spotify', null], ['how are you', null], ['what are the latest movies', null]]) ok(id(t) === want, `page: "${t}" → ${want}`);
  ok(pageAsk('refresh my FX tracker', P)?.refresh === true && pageAsk('open my FX tracker', P)?.refresh === false, 'refresh is noticed');
  ok(pageAsk('open my FX tracker', []) === null, 'no saved pages: nothing to open'); }
{ const pr = researchPrompt('flights KUL to JKT 4-6 Dec', { city: 'Kuala Lumpur', country: 'Malaysia', timeZone: 'Asia/Kuala_Lumpur' });
  ok(/MYR/.test(pr) && /AirAsia/.test(pr) && /Agoda/.test(pr) && /Asia\/Kuala_Lumpur/.test(pr), 'in Malaysia: prices in MYR, AirAsia and Agoda first, her time zone');
  ok(/unless she names another currency/.test(pr), 'a currency she names still wins');
  ok(!/Where she is/.test(researchPrompt('x')), 'no location known: nothing invented');
  ok(/IDR/.test(localRules({ country: 'Indonesia' })) && /Traveloka/.test(localRules({ country: 'Indonesia' })), 'moves with her: Indonesia gets IDR and Traveloka'); }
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
