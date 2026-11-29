// Reminders are the buddy's own job: repeating reminders, catching "I'll remind you" promises the Mind didn't keep,
// and turning the Mind's list of today's meetings into the buddy's own alerts. Pure functions (tested in test/reminders.test.mjs).

// "I'll remind you…", "I'll nudge you", "reminder set", "akan aku ingatkan", "nanti aku kabari" — said without a [remind:] tag
const PROMISE = /\b(i'?ll|i will|gonna|going to|i'?m going to)\s+(remind|ping|nudge|alert|poke|buzz|tell)\s+you\b|\b(remind(er)?s?|nudge|alert)\s+(is\s+|are\s+)?(set|locked( in)?|scheduled|on|queued)\b|\blocked in\b[^.]{0,60}\b(remind|rundown|nudge|alert)|\b(nanti|akan)\s+(aku|saya|ku)\s+(ingatkan|ingetin|kabari)|\baku ingetin\b|\b(\d+|ten|five|fifteen)\s*(min(ute)?s?|menit)\s+(before|sebelum)\b/i;
export function promisedReminder(text, done = []){
  if (!text || done.some(d => d.type === 'remind')) return false;
  return PROMISE.test(String(text));
}
// meetings in general ("10 minutes before each meeting", "daily rundown of my meetings")
export const aboutMeetings = text => /\b(meeting|meetings|calendar|rundown|agenda|schedule|rapat|jadwal)\b/i.test(String(text || ''));

// the next time a repeating reminder fires
export function nextRepeat(at, repeat){
  const d = new Date(at);
  if (repeat === 'daily') { d.setDate(d.getDate() + 1); return d.getTime(); }
  if (repeat === 'weekdays') { do d.setDate(d.getDate() + 1); while (d.getDay() === 0 || d.getDay() === 6); return d.getTime(); }
  if (repeat === 'weekly') { d.setDate(d.getDate() + 7); return d.getTime(); }
  return null;
}
export const REPEATS = ['daily', 'weekdays', 'weekly'];

// what the buddy asks the Mind for today's meetings
export function scheduleQuestion(now = new Date()){
  const day = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
  return `[meeting schedule, not a chat — no mood tags] Check my calendar for TODAY (${day}) and list every meeting that has not started yet (now is ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} my local time).\n` +
    `Reply ONLY with lines in this exact format, nothing else:\nMEETING|HH:MM|title\n(24-hour local start time). If there are none, reply exactly: NONE. If you cannot see my calendar, reply exactly: NO_ACCESS`;
}
// "MEETING|14:30|Campaign sync" lines → [{ at: Date, title }]
export function parseSchedule(text, now = new Date()){
  const t = String(text || '');
  if (/\bNO_ACCESS\b/.test(t)) return { access: false, list: [] };
  const list = [];
  for (const m of t.matchAll(/MEETING\s*\|\s*(\d{1,2})[:.](\d{2})\s*\|\s*([^\n|]{1,120})/gi)){
    const h = +m[1], mi = +m[2]; if (h > 23 || mi > 59) continue;
    const at = new Date(now); at.setHours(h, mi, 0, 0); if (at.getTime() < now.getTime() - 60_000) continue;
    const title = m[3].replace(/[*_`#]/g, '').trim(); if (title) list.push({ at, title });
  }
  return { access: true, list };
}
// a meeting becomes two reminders: a heads-up N minutes before, and "starting now"
export function meetingReminders({ at, title }, alertMin = 10, now = Date.now()){
  const k = `meet:${new Date(at).toDateString()}:${new Date(at).getHours()}:${new Date(at).getMinutes()}:${title.toLowerCase().slice(0, 40)}`;
  const out = [], start = new Date(at).getTime(), pre = start - alertMin * 60_000;
  if (pre > now) out.push({ key: k + ':pre', at: pre, kind: 'meeting', text: title, say: `Heads up! ${title} in ${alertMin} minutes.` });
  if (start > now - 60_000) out.push({ key: k + ':now', at: start, kind: 'meeting', text: title, say: `${title} is starting now! Go go go!`, startingNow: true });
  return out;
}
// "[remind:2026-11-27T09:00|Daily rundown|weekdays]" → { when, text, repeat }
export function splitRemind(v){
  const parts = String(v || '').split('|').map(s => s.trim()); const when = parts.shift();
  let repeat = null; if (parts.length > 1 && REPEATS.includes(parts[parts.length - 1].toLowerCase())) repeat = parts.pop().toLowerCase();
  return { when, text: parts.join(' | ').trim(), repeat };
}
// shown in the bubble so she can see the reminder is real
export function setNote(at, repeat){
  const d = new Date(at), time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const today = new Date(); const sameDay = d.toDateString() === today.toDateString();
  const tmr = new Date(today); tmr.setDate(tmr.getDate() + 1);
  const day = sameDay ? '' : d.toDateString() === tmr.toDateString() ? 'tomorrow ' : d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short' }) + ' ';
  return `⏰ set for ${day}${time}${repeat ? ` · ${repeat === 'weekdays' ? 'every weekday' : repeat === 'daily' ? 'every day' : 'every week'}` : ''}`;
}
