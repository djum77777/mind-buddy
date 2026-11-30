// Research projections: she asks for something to look up ("round-trip flights KUL–JKT 4–6 Dec under 200 USD"),
// the research Mind (RESEARCH_MIND_ID, e.g. scout.mind) searches the web and sends back ONE JSON result,
// and the buddy projects it as a live page with cards, sorting, filters, follow-ups, links and reminders.
// PuppetMind stays the brain: it is not asked to research. The research Mind only returns data.

const LOOKUP = /\b(check|find|search|look ?up|research|compare|show me|get me|any|cari(kan)?|cek|bandingkan)\b/i;
const THINGS = /\b(exchange rates?|currenc(y|ies)|(usd|idr|myr|sgd|eur|jpy|gbp|aud|cny|thb|krw)\b|rates?|stocks?|shares?|crypto|bitcoin|btc|gold price|movies?|films?|box office|concerts?|events?|news|trending|viral|kurs|nilai tukar|saham|film|flights?|tickets?|plane|airfares?|fares?|hotels?|stays?|airbnb|hostels?|resorts?|rooms?|trains?|bus(es)?|ferr(y|ies)|car rental|rent(al)? car|restaurants?|cafes?|places to eat|prices?|deals?|cheapest|best .{1,30} (under|below|for)|reviews?|products?|laptops?|phones?|headphones|tiket|pesawat|penerbangan|hotel|penginapan|harga|termurah)\b/i;
const ROUTE = /\b[A-Z]{3}\s*(?:-|–|to|→|ke)\s*[A-Z]{3}\b/;
// 'yes' = clearly a look-up job, 'maybe' = could be research or just chat (the buddy asks with two buttons), 'no' = chat
const HINT = /\b(how much|price of|cost of|cheapest|best|top \d+|recommend(ation)?s?|under \d+|below \d+|budget|near me|nearby|where (can|to) (i )?(buy|eat|stay)|berapa( harga)?|rekomendasi|murah|terdekat)\b/i;
export function researchIntent(text){
  const t = String(text || '').trim(); if (!t || t.startsWith('[') || t.length < 6) return 'no';
  if (/^\s*(research|look up|find me|search for|search the web|cari(kan)?)\b/i.test(t)) return 'yes';
  if (/\b(do (a |some )?research|research (on|about|for|these|this|the)|live page|search the web|web search|look (it|this|these|them) up)\b/i.test(t)) return 'yes';   // she asks for research or a live page anywhere in the sentence
  if (ROUTE.test(t) && /\b(flights?|tickets?|fly|round ?trip|roundway|return|one ?way|tiket|pesawat)\b/i.test(t)) return 'yes';
  if (LOOKUP.test(t) && THINGS.test(t)) return 'yes';
  if (THINGS.test(t) || (LOOKUP.test(t) && HINT.test(t)) || (HINT.test(t) && /\?|\b(what|which|where|any|apa|mana)\b/i.test(t))) return 'maybe';
  return 'no';
}
export const wantsResearch = text => researchIntent(text) === 'yes';
export const RESEARCH_YES = '🔎 Research it', RESEARCH_NO = '💬 Just chat';

export function researchPrompt(query, { now = new Date(), city = '', currency = '' } = {}){
  const p = n => String(n).padStart(2, '0'), today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
  return `[research job, not a chat] Today is ${today}${city ? `; she lives in ${city}` : ''}. Search the web NOW for live, real results and answer this request:
"${String(query).slice(0, 600)}"

Reply with ONLY one JSON object in a \`\`\`json code block, nothing before or after it. Shape:
{
 "title": "short title, e.g. KUL ⇄ JKT · 4–6 Dec",
 "kind": "flights" | "hotels" | "products" | "places" | "rates" | "general",
 "summary": "one short sentence with the key finding (cheapest, best pick, or that nothing fits)",
 "query": { "what she asked, as short key: value pairs, e.g. from, to, depart, return, budget, travellers" },
 "currency": "${currency || 'the currency she used, else USD'}",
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
