// What you've been into lately, kept on this PC: music you asked for, the kinds of apps you use, games you play.
// No window titles are kept here, only categories (and the songs / stations you played). Used to inspire dreams.
const CATS = [
  ['ai chats', /claude|chatgpt|gemini|copilot|perplexity|hellominds/],
  ['team chat', /slack|teams|discord|whatsapp|telegram|line|wechat|zoom|meet\.google/],
  ['email', /outlook|gmail|thunderbird|\bmail\b/],
  ['coding', /visual studio|vs ?code|\bcode\b|cursor|intellij|pycharm|webstorm|terminal|powershell|cmd\.exe/],
  ['spreadsheets', /excel|google sheets|\.xlsx/],
  ['slides & docs', /powerpoint|google slides|keynote|word|google docs|notion|obsidian/],
  ['design', /figma|canva|photoshop|illustrator|lightroom|capcut|premiere/],
  ['videos', /youtube(?!.*music)|netflix|prime video|disney\+|vlc|twitch|vidio|viu|iqiyi|wetv|bilibili/],
  ['music apps', /spotify|youtube music|apple music|soundcloud|joox|deezer|kkbox|qq music/],
  ['travel planning', /booking\.com|airbnb|agoda|traveloka|skyscanner|tripadvisor|google maps|klook|trip\.com/],
  ['food delivery', /grabfood|\bgrab\b|foodpanda|gofood|gojek|shopeefood|ubereats/],
  ['shopping', /shopee|tokopedia|lazada|amazon|taobao|zalora/],
  ['social media', /instagram|facebook|tiktok|twitter|x\.com|reddit|threads|xiaohongshu|rednote/],
  ['games', /steam|epic games|minecraft|roblox|valorant|genshin|mobile legends|league of legends/],
  ['fitness', /strava|garmin|fitbit|nike run|alltrails|komoot/],
];
export function categorize(app, title){ const s = `${app || ''} ${title || ''}`.toLowerCase(); return (CATS.find(([, re]) => re.test(s)) || [])[0] || null; }

// scripts in a title → a hint for the Mind ("Chinese characters" etc.)
export function scriptOf(t){
  const s = String(t || '');
  if (/[぀-ヿ]/.test(s)) return 'Japanese';
  if (/[가-힯]/.test(s)) return 'Korean';
  if (/[一-鿿]/.test(s)) return 'Chinese';
  if (/[฀-๿]/.test(s)) return 'Thai';
  return null;
}

// what she uses her Mind for (keywords → a use case); kept as counts only, never the messages themselves
const TOPICS = [
  ['travel planning', /\b(flight|trip|travel|hotel|visa|itinerary|airport|ticket|bali|jakarta|bangkok|kl|tokyo|holiday|vacation)\b/],
  ['deep research', /\b(research|compare|analy[sz]e|explain|difference|why|how does|pros and cons|study|report|sources?)\b/],
  ['content & writing', /\b(post|caption|content|write|draft|reply|tweet|linkedin|article|blog|script|email|wording)\b/],
  ['building & coding', /\b(build|code|coding|app|bug|deploy|api|website|prompt|agent|feature|script|repo|npm)\b/],
  ['work & meetings', /\b(meeting|calendar|deadline|task|project|client|team|presentation|deck|huddle|weekly)\b/],
  ['pet care', /\b(dog|puppy|maltese|vet|walk her|her food|pet|stones?|bark)\b/],
  ['music & fun', /\b(play|song|music|radio|fm|game|arcade|dance|joke)\b/],
  ['health & wellbeing', /\b(sleep|tired|stress|sad|anxious|headache|exercise|hike|gym|diet|mood)\b/],
  ['food & cafés', /\b(eat|food|lunch|dinner|coffee|cafe|café|snack|recipe|restaurant)\b/],
];
export function createHabits({ read, write, now = () => Date.now() }){
  const H = Object.assign({ music: [], apps: {}, games: {}, dreams: [], talk: { n: 0, voice: 0, emoji: 0, laugh: 0, exclaim: 0, slang: 0, words: 0, praise: 0, thanks: 0, topics: {} }, touch: {} }, read() || {});
  H.talk ||= { n: 0, voice: 0, emoji: 0, laugh: 0, exclaim: 0, slang: 0, words: 0, praise: 0, thanks: 0, topics: {} }; H.touch ||= {};
  let saveT = null; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => write(H), 3000); };
  const day = (t = now()) => new Date(t).toLocaleDateString('en-CA');
  const trimApps = () => { const keep = new Set(Array.from({ length: 7 }, (_, i) => day(now() - i * 86400000))); for (const d of Object.keys(H.apps)) if (!keep.has(d)) delete H.apps[d]; };

  return {
    data: H,
    // called every few seconds with the window in front (skip when off the record)
    app(appName, title, seconds = 5){ const c = categorize(appName, title); if (!c) return; const d = day(); (H.apps[d] ||= {})[c] = Math.round(((H.apps[d][c] || 0) + seconds / 60) * 10) / 10; trimApps(); save(); },
    // a song or station you asked for / that played
    music({ kind, query, title }){
      const text = String(title || query || '').slice(0, 90); if (!text) return;
      const last = H.music[H.music.length - 1]; if (last && last.text === text) return;
      H.music.push({ t: now(), kind: kind || '', text, query: String(query || '').slice(0, 60), script: scriptOf(text) || scriptOf(query) }); H.music = H.music.slice(-60); save();
    },
    game(name){ if (!name) return; H.games[name] = (H.games[name] || 0) + 1; save(); },
    // how she talks (style only: counts, no text kept)
    talk(text, voice = false){
      const t = String(text || ''), l = t.toLowerCase(), T = H.talk; if (!t || t.startsWith('[')) return;
      T.n++; if (voice) T.voice++; T.words += t.split(/\s+/).length;
      if (/\p{Extended_Pictographic}/u.test(t)) T.emoji++; if (/(ha){2,}|he(he)+|hihi|lol|lmao|wkwk|😂|🤣/i.test(t)) T.laugh++;
      if (/!/.test(t)) T.exclaim++; if (/\b(dong|yuk|lah|deh|sih|nih|kan|gonna|wanna|btw|omg|yay|ooh|aww|hehe)\b/i.test(t)) T.slang++;
      if (/\b(cute|smart|love you|best buddy|good job|great|amazing|clever|well done|you nailed|you're the best|good boy|good girl)\b/i.test(l)) T.praise++;
      if (/\b(thanks|thank you|makasih|terima kasih)\b/i.test(l)) T.thanks++;
      for (const [k, re] of TOPICS) if (re.test(l)) T.topics[k] = (T.topics[k] || 0) + 1;
      save(); },
    // feeding, petting, games… (counts)
    touch(kind){ if (!kind) return; H.touch[kind] = (H.touch[kind] || 0) + 1; save(); },
    personality(){
      const T = H.talk, L = []; if (!T.n) return '';
      const pct = k => Math.round(100 * T[k] / T.n), style = [];
      if (pct('laugh') + pct('emoji') + pct('slang') > 40) style.push('playful and jokey'); else if (pct('exclaim') > 30) style.push('enthusiastic'); else style.push('calm and to the point');
      if (T.words / T.n > 22) style.push('writes long, detailed messages'); else if (T.words / T.n < 9) style.push('short and snappy');
      if (pct('praise') > 8) style.push('affectionate, often praises the buddy'); if (pct('thanks') > 15) style.push('very polite');
      L.push(`Her style: ${style.join(', ')}. She talks by voice ${pct('voice')}% of the time (${T.n} messages so far).`);
      const top = Object.entries(T.topics).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (top.length) L.push(`What she uses her Mind for most: ${top.map(([k, n]) => `${k} ×${n}`).join(', ')}.`);
      const tc = Object.entries(H.touch).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (tc.length) L.push(`How she plays with the buddy: ${tc.map(([k, n]) => `${k} ×${n}`).join(', ')}.`);
      return L.join('\n');
    },
    addDream(d){ H.dreams.push({ ...d, t: now() }); H.dreams = H.dreams.slice(-16); save(); },
    dreams(){ return H.dreams.slice(); },
    lastDreamAt(){ return H.dreams.length ? H.dreams[H.dreams.length - 1].t : 0; },
    dreamsToday(){ return H.dreams.filter(d => day(d.t) === day()).length; },
    // a short "lately" summary for the Mind
    summary({ facts = [], dogName = '' } = {}){
      const L = [], since = now() - 7 * 86400000, mus = H.music.filter(m => m.t > since);
      if (mus.length){
        const scripts = {}; mus.forEach(m => m.script && (scripts[m.script] = (scripts[m.script] || 0) + 1));
        const words = {}; mus.forEach(m => String(m.query || '').toLowerCase().split(/\s+/).filter(w => w.length > 3 && !/^(play|some|radio|music|songs?|from|with)$/.test(w)).forEach(w => words[w] = (words[w] || 0) + 1));
        const top = Object.entries(words).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, n]) => `${w} ×${n}`).join(', ');
        L.push(`Music this week: ${mus.length} plays${Object.keys(scripts).length ? ' (titles in ' + Object.entries(scripts).map(([s, n]) => `${s} ×${n}`).join(', ') + ')' : ''}${top ? '. Most asked: ' + top : ''}. Recent: ${[...new Set(mus.slice(-6).map(m => m.text))].join(' · ')}.`);
      }
      const tot = {}; Object.values(H.apps).forEach(d => Object.entries(d).forEach(([c, m]) => tot[c] = (tot[c] || 0) + m));
      const topApps = Object.entries(tot).sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (topApps.length) L.push(`Time on the PC this week: ${topApps.map(([c, m]) => `${c} ${m >= 60 ? Math.round(m / 60) + ' h' : Math.round(m) + ' min'}`).join(', ')}.`);
      const g = Object.entries(H.games).sort((a, b) => b[1] - a[1]); if (g.length) L.push(`Arcade favourite: ${g[0][0]} (${g[0][1]} games).`);
      const per = this.personality(); if (per) L.push(per);
      if (facts.length) L.push(`Things she told you: ${facts.slice(-10).join('; ')}.`);
      const d = new Date(now()); L.push(`It's ${d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.${dogName ? ` Her dog is called ${dogName}.` : ''}`);
      return L.join('\n');
    },
  };
}
