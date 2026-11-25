// The drawing Mind: a separate Mind gets the job, and a picture is found however it comes back.
import assert from 'node:assert/strict';
process.env.MINDS_BUILDER_API_KEY = 'test'; process.env.MIND_ID = 'PuppetMind';
const { findImages, askDrawingMind, _setClientFactory } = await import('../lib/minds.js');
const { costumeDrawMessage } = await import('../lib/evolution.js');
const ok = (n, m) => console.log(`  ✓ ${n}. ${m}`);

assert.deepEqual(findImages({ attachments: [{ type: 'image', url: 'https://cdn.example/x.png' }] }), ['https://cdn.example/x.png']);
assert.deepEqual(findImages({ messageText: 'Here you go! ![costume](https://img.example/a.webp)' }), ['https://img.example/a.webp']);
assert.equal(findImages({ messageText: 'data:image/png;base64,iVBORw0KGgo=' })[0].slice(0, 15), 'data:image/png;');
assert.equal(findImages({ messageText: 'see https://site.example/page and https://cdn.example/p.png' })[0], 'https://cdn.example/p.png');   // the picture link comes first
assert.deepEqual(findImages({ messageText: 'no picture here' }), []);
ok(1, 'pictures are found as attachments, markdown, image data or links');

const sent = [], rows = [];
_setClientFactory(async () => ({
  listMinds: async () => [{ mindId: '11111111-1111-1111-1111-111111111111', name: 'PuppetMind' }, { mindId: '22222222-2222-2222-2222-222222222222', name: 'BuddyArtist' }],
  ensureConversation: async (alias, mindId) => { sent.push({ alias, mindId }); },
  getHistory: async () => rows.slice(),
  sendMessage: async ({ alias, messageText }) => { rows.unshift({ fingerprint: 'u1', senderType: 1, messageText });
    setTimeout(() => rows.unshift({ fingerprint: 'm1', senderType: 0, messageText: 'Done!', attachments: [{ url: 'https://cdn.example/costume.png' }], createdAt: new Date().toISOString() }), 50); },
}));
const r = await askDrawingMind('BuddyArtist', costumeDrawMessage('a cosy green dino hoodie'), { timeoutMs: 20000 });
assert.deepEqual(r.images, ['https://cdn.example/costume.png']);
assert.equal(sent[0].mindId, '22222222-2222-2222-2222-222222222222'); assert.equal(sent[0].alias, 'buddy-costume-artist');      // the drawing Mind, in its own conversation
ok(2, 'the job goes to the drawing Mind (not PuppetMind) in its own conversation, and its picture comes back');

const m = costumeDrawMessage('a striped party hat'); assert.match(m, /orange foam microphone/); assert.match(m, /pure white background/); assert.match(m, /no famous characters/); assert.match(m, /party hat/); assert.match(m, /!\[costume\]\(https:/); assert.match(m, /CANNOT_DRAW/); assert.match(m, /direct public link/);
ok(3, 'the drawing message describes the buddy fully and says exactly how to send the picture back (a direct link or attachment, or CANNOT_DRAW)');
rows.length = 0; _setClientFactory(async () => ({
  listMinds: async () => [{ mindId: '22222222-2222-2222-2222-222222222222', name: 'painter.buddy' }], ensureConversation: async () => {}, getHistory: async () => rows.slice(),
  sendMessage: async ({ messageText }) => { rows.unshift({ fingerprint: 'u2', senderType: 1, messageText }); setTimeout(() => rows.unshift({ fingerprint: 'm2', senderType: 0, messageText: 'CANNOT_DRAW: my image tool is not equipped' }), 50); } }));
const t0 = Date.now(), no = await askDrawingMind('painter.buddy', 'job', { timeoutMs: 20000 });
assert.deepEqual(no.images, []); assert.match(no.text, /image tool is not equipped/); assert.ok(Date.now() - t0 < 15000);
ok(4, 'a CANNOT_DRAW reply is reported straight away, with its reason');
console.log('\nAll 4 drawing checks passed.');
