import assert from 'node:assert/strict';
import { promisedReminder, aboutMeetings, nextRepeat, parseSchedule, meetingReminders, splitRemind, setNote } from '../lib/remindkit.js';
import { createFocus } from '../lib/focus.js';
const ok = (n, m) => console.log(`  ✓ ${n}. ${m}`);

for (const t of ["I'll remind you 10 minutes before.", 'Locked in - daily meetings rundown every working day', 'Nudge set for 9am!', 'Nanti aku ingatkan ya', "I'll ping you before Minds Weekly"]) assert.ok(promisedReminder(t), t);
for (const t of ['Bubble is on!', 'You have 3 meetings today.', "I can't wait to beat you"]) assert.ok(!promisedReminder(t), t);
assert.ok(!promisedReminder("I'll remind you at 9", [{ type: 'remind' }]), 'a real reminder is not an empty promise');
assert.ok(aboutMeetings('10 minutes before each meeting') && !aboutMeetings('buy the flight'));
ok(1, 'empty "I\'ll remind you" promises are caught (English and Indonesian); real reminders are not');

const fri = new Date(2026, 10, 27, 9, 0).getTime();                    // Friday 27 Nov 2026
assert.equal(new Date(nextRepeat(fri, 'weekdays')).getDay(), 1);       // → Monday
assert.equal(new Date(nextRepeat(fri, 'daily')).getDate(), 28);
assert.equal(nextRepeat(fri, null), null);
assert.deepEqual(splitRemind('2026-11-27T09:00|Daily meetings rundown|weekdays'), { when: '2026-11-27T09:00', text: 'Daily meetings rundown', repeat: 'weekdays' });
assert.deepEqual(splitRemind('2026-11-28T09:00|Buy the KL flight'), { when: '2026-11-28T09:00', text: 'Buy the KL flight', repeat: null });
assert.match(setNote(Date.now() + 3600_000, 'weekdays'), /^⏰ set for .*every weekday$/);
ok(2, 'repeating reminders (daily, weekdays: Friday → Monday) and the visible "⏰ set for…" note');

const now = new Date(2026, 10, 26, 11, 0);
const s = parseSchedule('MEETING|14:30|Campaign sync\nMEETING|17:00|Minds Weekly\nMEETING|09:00|Standup (already over)', now);
assert.equal(s.list.length, 2); assert.equal(s.list[0].title, 'Campaign sync'); assert.equal(s.list[0].at.getHours(), 14);
assert.equal(parseSchedule('NONE', now).list.length, 0); assert.equal(parseSchedule('NO_ACCESS', now).access, false);
const rs = meetingReminders(s.list[0], 10, now.getTime());
assert.equal(rs.length, 2); assert.equal(new Date(rs[0].at).getMinutes(), 20); assert.ok(rs[1].startingNow); assert.notEqual(rs[0].key, rs[1].key);
assert.deepEqual(meetingReminders(s.list[0], 10, now.getTime()).map(r => r.key), rs.map(r => r.key), 'same meeting → same keys (no duplicates)');
ok(3, 'today\'s meetings from PuppetMind become the buddy\'s own alerts: 10 minutes before + starting now, never twice');

const f = createFocus(); let t = 0, st;
for (let i = 0; i < 40; i++) { t += 5000; st = f.update({ idle: 2, app: 'Code.exe', t }); }
assert.ok(st.on, 'typing in an editor for 3+ minutes is focus');
st = f.update({ idle: 150, app: 'Code.exe', t: t += 5000 }); assert.ok(!st.on, 'two minutes away ends it');
const g = createFocus(); t = 0; for (let i = 0; i < 60; i++) { t += 5000; st = g.update({ idle: 1, app: 'chrome.exe', title: 'YouTube - lofi', t }); } assert.ok(!st.on, 'YouTube is not focus');
const h = createFocus(); t = 0; for (let i = 0; i < 20; i++) { t += 5000; st = h.update({ idle: 1, app: 'WINWORD.EXE', t }); } assert.ok(!st.on, 'under 3 minutes is not focus yet');
ok(4, 'focus: 3+ minutes of steady work in a work app; breaks, videos and games are not focus');
console.log('\nAll 4 reminder and focus checks passed.');
