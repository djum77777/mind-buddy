// Research projections: she asks for something to look up ("round-trip flights KUL–JKT 4–6 Dec under 200 USD"),
// the research Mind (RESEARCH_MIND_ID, e.g. scout.mind) searches the web and sends back ONE JSON result,
// and the buddy projects it as a live page with cards, sorting, filters, follow-ups, links and reminders.
// PuppetMind stays the brain: it is not asked to research. The research Mind only returns data.

const LOOKUP = /\b(check|find|search|look ?up|research|compare|show me|get me|any|cari(kan)?|cek|bandingkan)\b/i;
const THINGS = /\b(exchange rates?|currenc(y|ies)|(usd|idr|myr|sgd|eur|jpy|gbp|aud|cny|thb|krw)\b|rates?|stocks?|shares?|crypto|bitcoin|btc|gold price|movies?|films?|box office|concerts?|events?|news|trending|viral|kurs|nilai tukar|saham|film|flights?|tickets?|plane|airfares?|fares?|hotels?|stays|places to stay|airbnb|hostels?|resorts?|rooms?|trains?|bus(es)?|ferr(y|ies)|car rental|rent(al)? car|restaurants?|cafes?|places to eat|prices?|deals?|cheapest|best .{1,30} (under|below|for)|reviews?|products?|laptops?|phones?|headphones|tiket|pesawat|penerbangan|hotel|penginapan|harga|termurah)\b/i;
// a question or a request: needed before the buddy offers to research a topic
const ASKING = /\?|\b(what|which|where|when|how much|how many|is there|are there|can you|could you|tell me|i (want|need)|i'?m looking|looking for|apa|mana|berapa|ada)\b/i;
const ROUTE = /\b[A-Z]{3}\s*(?:-|–|to|→|ke)\s*[A-Z]{3}\b/;
// 'yes' = clearly a look-up job, 'maybe' = could be research or just chat (the buddy asks with two buttons), 'no' = chat
const HINT = /\b(how much|price of|cost of|cheapest|best|top \d+|recommend(ation)?s?|under \d+|below \d+|budget|near me|nearby|where (can|to) (i )?(buy|eat|stay)|berapa( harga)?|rekomendasi|murah|terdekat)\b/i;
export function researchIntent(text){
  const t = String(text || '').trim(); if (!t || t.startsWith('[') || t.length < 6) return 'no';
  if (/^\s*(research|look up|find me|search for|search the web|cari(kan)?)\b/i.test(t)) return 'yes';
  if (/\b(do (a |some )?research|research (on|about|for|these|this|the)|live page|search the web|web search|look (it|this|these|them) up)\b/i.test(t)) return 'yes';   // she asks for research or a live page anywhere in the sentence
  if (ROUTE.test(t) && /\b(flights?|tickets?|fly|round ?trip|roundway|return|one ?way|tiket|pesawat)\b/i.test(t)) return 'yes';
  if (LOOKUP.test(t) && THINGS.test(t)) return 'yes';
  // only ask when it sounds like a request: a topic word on its own ("stay quiet", "build a product") is just chat
  if ((THINGS.test(t) && (ASKING.test(t) || LOOKUP.test(t))) || (LOOKUP.test(t) && HINT.test(t)) || (HINT.test(t) && ASKING.test(t))) return 'maybe';
  return 'no';
}
export const wantsResearch = text => researchIntent(text) === 'yes';
// ---- "open my FX tracker", "show the flight page", "refresh my currency page", "buka halaman kurs": which saved page does she mean?
const OPEN_WORDS = /\b(open|show|bring up|pull up|reopen|display|go to|buka|tunjuk(kan)?|lihat)\b/i;
const REFRESH_WORDS = /\b(refresh|update|reload|latest|newest|perbarui|terbaru)\b/i;
const PAGE_WORDS = /\b(page|pages|live page|tracker|saved|halaman)\b/i;
const KIND_WORDS = { rates: /\b(fx|forex|currenc(y|ies)|exchange|rates?|kurs|usd|myr|idr|thb|sgd|jpy|eur|stocks?|crypto)\b/i, flights: /\b(flights?|tickets?|fly|plane|airfares?|tiket|pesawat|penerbangan)\b/i,
  hotels: /\b(hotels?|stays|rooms?|penginapan)\b/i, places: /\b(places?|cafes?|restaurants?)\b/i, products: /\b(products?|headphones|laptops?|phones?)\b/i };
const FILLER = new Set('the my our a an me please can you could would for to of and with that this these those again now up page pages live tracker saved open show bring pull reopen display refresh update reload latest newest one buka lihat halaman yang ini itu'.split(' '));
const pageText = p => [p.title, p.query, p.result?.title, ...Object.values(p.result?.query || {})].join(' ').toLowerCase();
export function pageAsk(text, pages){
  const t = String(text || '').trim(); if (!t || t.startsWith('[') || !pages?.length) return null;
  const open = OPEN_WORDS.test(t), refresh = REFRESH_WORDS.test(t), named = PAGE_WORDS.test(t) || /\b(my|saved)\b/i.test(t);
  if (!open && !refresh) return null;
  const words = (t.toLowerCase().match(/[a-z0-9]{2,}/g) || []).filter(w => !FILLER.has(w));
  const scored = pages.map(p => { const pt = pageText(p), re = KIND_WORDS[String(p.result?.kind || '').toLowerCase()], kindHit = !!re && re.test(t);
      const hits = words.filter(w => pt.includes(w)), miss = words.filter(w => !pt.includes(w) && !Object.values(KIND_WORDS).some(re => re.test(w)));
      return { p, score: (kindHit ? 3 : 0) + hits.length, kindHit, hits, miss }; }).sort((a, b) => b.score - a.score);
  const best = scored[0];
  // a new search that only shares the topic ("show me flights to Bali") is not her saved page: let research handle it
  const sure = best.score >= 2 && (named || !best.miss.length);
  if (sure) { const tied = scored.filter(x => x.score === best.score); return tied.length === 1 ? { page: best.p, refresh } : { choices: tied.map(x => x.p).slice(0, 4), refresh }; }
  if (named && (open || refresh) && /\b(page|pages|tracker|saved|halaman)\b/i.test(t)) return { choices: pages.slice(0, 4), refresh };   // "open my saved pages": let her pick
  return null;
}

export const RESEARCH_YES = '🔎 Research it', RESEARCH_NO = '💬 Just chat';

// ---- where she is: local currency, time zone and the booking sites people there actually use (Asia first in Southeast Asia)
const LOCAL = {
  Malaysia: { cur: 'MYR', flights: 'AirAsia, Batik Air, Malaysia Airlines, Firefly, Trip.com, Traveloka, Skyscanner Malaysia (skyscanner.com.my)', stays: 'Agoda, Traveloka, Trip.com, Booking.com', shop: 'Shopee, Lazada, official brand stores in Malaysia' },
  Indonesia: { cur: 'IDR', flights: 'Garuda Indonesia, Lion Air / Batik Air, Citilink, AirAsia, Traveloka, tiket.com, Trip.com', stays: 'Traveloka, tiket.com, Agoda, Booking.com', shop: 'Tokopedia, Shopee, Lazada' },
  Singapore: { cur: 'SGD', flights: 'Singapore Airlines, Scoot, Jetstar Asia, AirAsia, Trip.com, Skyscanner Singapore', stays: 'Agoda, Booking.com, Trip.com', shop: 'Shopee, Lazada, Amazon.sg' },
  Thailand: { cur: 'THB', flights: 'Thai Airways, Thai AirAsia, Bangkok Airways, Nok Air, Trip.com, Traveloka', stays: 'Agoda, Traveloka, Booking.com', shop: 'Shopee, Lazada' },
  Philippines: { cur: 'PHP', flights: 'Philippine Airlines, Cebu Pacific, AirAsia, Trip.com, Traveloka', stays: 'Agoda, Traveloka, Booking.com', shop: 'Shopee, Lazada' },
  Vietnam: { cur: 'VND', flights: 'Vietnam Airlines, VietJet, Bamboo Airways, Trip.com, Traveloka', stays: 'Agoda, Traveloka, Booking.com', shop: 'Shopee, Lazada, Tiki' },
};
export function localFor(country = ''){ const k = Object.keys(LOCAL).find(c => new RegExp(c, 'i').test(String(country))); return k ? { country: k, ...LOCAL[k] } : null; }
export function localRules({ country = '', timeZone = '', currency = '' } = {}){
  const L = localFor(country), cur = currency || L?.cur || '';
  const lines = [];
  if (country || timeZone) lines.push(`- She is in ${country || 'her country'}${timeZone ? ` (time zone ${timeZone})` : ''}: search as someone there would. Times, dates and "today" are her local time; flight times are local to each airport.`);
  if (cur) lines.push(`- Show prices in ${cur} unless she names another currency (then use hers). If a site only shows another currency, convert at today's rate and say so in price_note.`);
  if (L) lines.push(`- Flights: check the airlines and sites people in ${L.country} use first: ${L.flights}. Then compare with Skyscanner, Kayak or Google Flights if useful. Prefer the airline's own site link when the price is the same.`,
    `- Hotels and stays: ${L.stays}.`, `- Shopping: ${L.shop}.`);
  else if (country) lines.push(`- Prefer sites and shops people in ${country} use, then well-known international ones.`);
  return lines.length ? '\nWhere she is:\n' + lines.join('\n') + '\n' : '';
}
export function researchPrompt(query, { now = new Date(), city = '', currency = '', country = '', timeZone = '' } = {}){
  const p = n => String(n).padStart(2, '0'), today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  return `[research job, not a chat] Today is ${today}${city ? `; she lives in ${city}${country ? ', ' + country : ''}` : ''}. Search the web NOW for live, real results and answer this request:
"${String(query).slice(0, 600)}"
${localRules({ country, timeZone, currency })}
Reply with ONLY one JSON object in a \`\`\`json code block, nothing before or after it. Shape:
{
 "title": "short title, e.g. KUL ⇄ JKT · 4–6 Dec",
 "kind": "flights" | "hotels" | "products" | "places" | "rates" | "general",
 "summary": "one short sentence with the key finding (cheapest, best pick, or that nothing fits)",
 "query": { "what she asked, as short key: value pairs, e.g. from, to, depart, return, budget, travellers" },
 "currency": "${currency || localFor(country)?.cur ? `the currency she used, else ${currency || localFor(country).cur}` : 'the currency she used, else USD'}",
 "items": [
  { "id": "a1", "title": "e.g. AirAsia AK380 + AK381", "subtitle": "e.g. Round trip · direct",
    "price": 142.5, "price_note": "e.g. per person, round trip, incl. taxes",
    "fields": { "label": "value" }, "tags": ["Direct", "Cheapest", "Morning"],
    "score": 0-100 how good a match it is, "link": "https://… a real page where she can check or book it", "source": "site name" }
 ],
 "sorts": [ { "key": "price", "label": "Cheapest" }, { "key": "duration_min", "label": "Fastest" } ],
 "filters": [ { "tag": "Direct", "label": "Direct only" } ],
 "followups": ["2-4 short next questions she might tap, e.g. Check return on 7 Dec"],
 "notes": "one short line: what you could not verify, or caveats",
 "checked_at": "when you checked, e.g. 2026-11-29 14:50"
}
Rules:
- 3 to 12 items, best matches first. Only real options you found; never invent prices, flight numbers or links. If a price is an estimate, say so in price_note.
- Put numbers you want sortable as plain numbers inside "fields" too (e.g. "duration_min": 135, "depart_hour": 7.5, "stops": 0, "rating": 4.6), and name them in "sorts".
- For exchange rates, stocks or crypto use kind "rates": one item per pair, title like "USD to MYR", price = how much of the second you get for 1 of the first (a plain number, as precise as the source), fields: base, quote, and change_24h_pct if known.
- For flights: in "fields" give depart and return times, airline, duration, stops, baggage if known. For a round trip, one item = the outbound + return pair.
- Respect her budget: include over-budget options only if nothing fits, and tag them "Over budget".
- Links must be real https pages. No markdown outside the code block.`;
}

const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : null; };
const str = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const safeLink = u => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
export function parseResearch(text){
  const t = String(text || '');
  const m = t.match(/```(?:json)?\s*([\s\S]*?)```/i) || t.match(/(\{[\s\S]*\})/);
  if (!m) return null;
  let j; try { j = JSON.parse(m[1]); } catch { try { j = JSON.parse(m[1].replace(/,\s*([}\]])/g, '$1')); } catch { return null; } }
  if (!j || !Array.isArray(j.items)) return null;
  const items = j.items.slice(0, 20).map((it, i) => {
    const fields = {}; for (const [k, v] of Object.entries(it.fields || {}).slice(0, 14)) fields[str(k, 30)] = typeof v === 'number' ? v : str(v, 80);
    return { id: str(it.id || 'i' + (i + 1), 20), title: str(it.title, 90), subtitle: str(it.subtitle, 120), price: num(it.price), price_note: str(it.price_note, 80),
      fields, tags: (Array.isArray(it.tags) ? it.tags : []).slice(0, 6).map(x => str(x, 24)).filter(Boolean),
      score: num(it.score), link: safeLink(it.link), source: str(it.source, 40), rank: i };
  }).filter(it => it.title);
  if (!items.length) return null;
  const sorts = (Array.isArray(j.sorts) ? j.sorts : []).slice(0, 6).map(s => ({ key: str(s.key, 30), label: str(s.label, 24) })).filter(s => s.key && s.label);
  if (items.some(i => i.price != null) && !sorts.some(s => s.key === 'price')) sorts.unshift({ key: 'price', label: 'Cheapest' });
  const filters = (Array.isArray(j.filters) ? j.filters : []).slice(0, 6).map(f => ({ tag: str(f.tag, 24), label: str(f.label || f.tag, 24) })).filter(f => f.tag && items.some(i => i.tags.includes(f.tag)));
  const query = {}; for (const [k, v] of Object.entries(j.query && typeof j.query === 'object' ? j.query : {}).slice(0, 8)) query[str(k, 20)] = str(v, 40);
  return { title: str(j.title, 70) || 'Research', kind: str(j.kind, 12) || 'general', summary: str(j.summary, 220), query, currency: str(j.currency, 8),
    items, sorts, filters, followups: (Array.isArray(j.followups) ? j.followups : []).slice(0, 4).map(f => str(f, 60)).filter(Boolean),
    notes: str(j.notes, 220), checked_at: str(j.checked_at, 30) };
}

// sort and filter on her screen, instantly (no Mind needed)
export function applyView(items, { sort = '', dir = 1, tags = [] } = {}){
  let out = items.filter(i => tags.every(t => i.tags.includes(t)));
  if (sort) { const val = i => sort === 'price' ? i.price : sort === 'score' ? -(i.score ?? -1e9) : num(i.fields[sort]);
    out = [...out].sort((a, b) => { const x = val(a), y = val(b); if (x == null && y == null) return a.rank - b.rank; if (x == null) return 1; if (y == null) return -1; return (x - y) * dir || a.rank - b.rank; }); }
  return out;
}
export function spokenSummary(r){
  if (!r) return 'Hmm, I came back empty-handed. Want me to try different dates?';
  const priced = r.items.filter(i => i.price != null).sort((a, b) => a.price - b.price), c = r.currency ? ' ' + r.currency : '';
  return priced.length ? `Found ${r.items.length}! Cheapest is ${priced[0].title} at ${Math.round(priced[0].price)}${c}. It's all on screen.` : `Found ${r.items.length} options. Have a look!`;
}
