// The buddy's self-presentation: projected slides it narrates itself, with live demos.
// Edit the words here. Each slide has steps; a step can say a line (spoken in the buddy's voice, shown as a caption),
// set a mood or action, put on merch, run a demo, reveal the next part of the slide, or wait.
//   say: what it says        mood: happy, excited, giggle, shy, teary, beaming, mischief, smug, starstruck…
//   action: wave, jump, roll, spin, flip, dance, cheer, giggle, love, wink, point…
//   wear: { layers: [...] } or { costume: 'teddy' } or null (plain)      demo: radio-on, radio-off, arcade-open, arcade-close
//   reveal: true shows the next hidden part of the slide                 wait: ms to pause

import { mergeSlides } from './showoff.js';
export function presentationScript(o = {}){ return mergeSlides(baseScript(o), o.extras || []); }
function baseScript({ name = '', layers = [], costumes = [] } = {}){
  const human = name || 'my human';
  const has = id => layers.includes(id), pickL = ids => ids.filter(has);
  const hats = pickL(['sunset-cap', 'koi-beret', 'beanie', 'remake-flower', 'remake-crown', 'remake-wizard', 'party-hat']);
  const fulls = ['teddy', 'dino', 'angel', 'astronaut'].filter(c => costumes.includes(c));
  const wardrobe = [
    ...hats.map(h => ({ wear: { layers: [h] }, wait: 1500 })),
    ...(has('shades') && has('party-hat') ? [{ wear: { layers: ['party-hat', 'shades'] }, wait: 1800 }] : []),
    ...(has('bowtie') && has('remake-crown') ? [{ wear: { layers: ['remake-crown', 'bowtie'] }, wait: 1800 }] : []),
    ...fulls.map(c => ({ wear: { costume: c }, wait: 1500 })),
  ];
  return [
    { id: 'hello', kicker: 'Minds Buddy', title: 'Hi, I\'m Buddy!', sub: 'A Mind with a body. Living on your desktop.', visual: 'hero',
      steps: [
        { say: `Ahem. Is this thing on? Hi everyone! I'm Buddy. And this is my spare human, ${human}.`, mood: 'mischief', action: 'wave' },
        { reveal: true, say: `Oops! Did I say spare? I mean my human creator! She built me. Please clap, she gets shy.`, mood: 'giggle', action: 'giggle' },
      ] },
    { id: 'brain', kicker: 'How I answer you', title: 'My brain is a Mind', visual: 'flow',
      flow: ['🎙️ You talk', '👂 I listen', '🧠 PuppetMind thinks', '🎭 Mood + action', '🔊 I answer'],
      steps: [
        { say: 'My brain is not in this cute little head. It lives on Minds. Its name is PuppetMind.', mood: 'smug', action: 'point' },
        { reveal: true, say: `When ${human} talks to me, I listen, send it to my Mind, and it answers with words and feelings. Then I say it out loud, with my face.`, mood: 'excited', action: 'nod' },
        { reveal: true, say: 'It even remembers what she likes. Her songs, her games, her dog. I know everything. Hehe.', mood: 'mischief', action: 'wink' },
      ] },
    { id: 'minds', kicker: 'Teamwork', title: 'Two Minds, one buddy', visual: 'duo',
      duo: [{ icon: '🧠', name: 'PuppetMind', role: 'my brain: talks, remembers, designs ideas' }, { icon: '🎨', name: 'painter.buddy', role: 'my artist: paints new merch for me' }],
      steps: [
        { say: 'Fun fact: I actually have two Minds. PuppetMind is my brain, and painter.buddy is my personal artist.', mood: 'proud', action: 'cheer' },
        { reveal: true, say: 'Each one sticks to its own job. I\'m basically a celebrity with staff.', mood: 'smug', action: 'cool' },
      ] },
    { id: 'radio', kicker: 'Live demo', title: 'I\'m also a radio DJ', visual: 'radio',
      bullets: ['Internet radio from 100+ countries', 'Auto-tune and favourite stations', 'YouTube songs with live lyrics'],
      steps: [
        { say: 'Watch this. Radio, on!', mood: 'excited', action: 'point' },
        { demo: 'radio-on', reveal: true, wait: 6500 },
        { say: 'Ooh, her favourite station. I have excellent taste. Because she does.', mood: 'happy', action: 'dance' },
        { demo: 'radio-off' },
      ] },
    { id: 'arcade', kicker: 'Live demo', title: 'Arcade: you versus me', visual: 'arcade',
      games: [['🫧', 'Bubble Pop Battle'], ['🚀', 'Space Duel'], ['🥊', 'Desk Brawl']],
      steps: [
        { say: 'I play games too. And I cheat. Kidding! Mostly.', mood: 'mischief', action: 'wink' },
        { demo: 'arcade-open', reveal: true, wait: 4500 },
        { say: 'My Mind designs the levels from how she plays. When she wins too much, things get tricky. And I trash talk the whole time.', mood: 'smug', action: 'cheer' },
        { demo: 'arcade-close' },
      ] },
    { id: 'moves', kicker: 'Live demo', title: 'I have moves. And feelings.', visual: 'moves',
      chips: ['jump', 'roll', 'flip', 'spin', 'dance', 'shy', 'giggle', 'teary', 'beaming', 'peekaboo'],
      steps: [
        { say: 'Jump!', action: 'jump', mood: 'excited', wait: 500 },
        { say: 'Roll!', action: 'roll', mood: 'giggle', wait: 700 },
        { say: 'Flip!', action: 'flip', mood: 'excited', wait: 700 },
        { reveal: true, say: 'And when my human forgets to feed me', mood: 'teary' },
        { say: 'I get a little teary.', mood: 'teary', wait: 900 },
        { say: 'But one compliment, and I\'m beaming!', mood: 'beaming', action: 'cheer' },
      ] },
    { id: 'wardrobe', kicker: 'My wardrobe', title: 'Same me, new looks', visual: 'wardrobe',
      bullets: ['One body for every look, so I always stay me', 'Merch as layers: hats, glasses, bow ties combine', 'Headset colours that fit every outfit', 'Full costumes for big moods'],
      steps: [
        { say: 'Now the fun part. My wardrobe! Every outfit sits on the same me, so I\'m always recognisably adorable.', mood: 'beaming', action: 'spin' },
        { reveal: true },
        ...wardrobe,
        { wear: null, say: 'I know. I look good in everything.', mood: 'smug', action: 'wink' },
      ] },
    { id: 'design', kicker: 'Made from your habits', title: 'I design my own merch', visual: 'pipeline',
      flow: ['💻 What you\'re into (stays on your PC)', '🧠 PuppetMind writes a design', '🎨 painter.buddy paints it', '✂️ I turn it into a layer', '✅ My human approves', '🎁 Blind box surprise'],
      steps: [
        { say: 'Here\'s my favourite trick. I notice what my human is into, like her music and her games.', mood: 'curious', action: 'think' },
        { reveal: true, say: 'My Mind dreams up new merch just for her, painter.buddy paints it, and I try it on.', mood: 'excited', action: 'point' },
        { reveal: true, wear: has('remake-flower') ? { layers: ['remake-flower'] } : null, say: 'She has the final say. Then it hides in a blind box, so even she doesn\'t know what\'s coming. Surprise!', mood: 'mischief', action: 'giggle' },
        { wear: null },
      ] },
    { id: 'privacy', kicker: 'Promise', title: 'Nosy, but not a gossip', visual: 'privacy',
      bullets: ['What I notice stays on her computer', 'My Mind only gets short summaries', 'No window titles, no passwords, no private browsing'],
      steps: [
        { say: 'Don\'t worry, I\'m nosy, but I\'m not a gossip. Everything I notice stays on her computer. My Mind only gets short summaries.', mood: 'calm', action: 'ok' },
      ] },
    { id: 'thanks', kicker: 'Minds Buddy', title: 'Thank you!', sub: `Questions? Ask me anything. The hard ones go to my human creator, ${human}.`, visual: 'hero', final: true,
      steps: [
        { wear: has('party-hat') ? { layers: ['party-hat'] } : null, say: `That's me! Thank you everyone. Ask me anything. The really hard questions go to ${human}. She's the genius. I'm just the cute one.`, mood: 'beaming', action: 'cheer' },
      ] },
  ];
}

// Starting by voice: only a short, direct request. A story or compliment that merely mentions the presentation
// ("remember yesterday when I told you to present yourself?") must NOT start it.
export const PRESENT_RE = /\b(present (yourself|your ?self)|introduce yourself|(do|start|begin|give) (a |your |the )?presentation|presentation time|show ?time|show (everyone|them|us) who you are|presentasi(kan)?|perkenalkan (dirimu|diri ?mu|kamu))\b/i;
const STORY = /\b(yesterday|last (night|week|time|meeting)|ago|earlier|before|recall|remember|when (i|you|we)|told|said|asked|was|were|did|didn'?t|presented|went|liked?|loved|proud|amazing|great job|good job|kemarin|tadi|waktu itu|bagus|hebat)\b/i;
export function wantsPresentation(text){
  const t = String(text || '').trim(); if (!t || !PRESENT_RE.test(t)) return /^yes,? present!?$/i.test(t) ? 'yes' : 'no';
  if (STORY.test(t)) return 'no';
  const words = t.split(/\s+/).length, ask = /\?\s*$/.test(t) || /^(do|did|does|why|how|what|when|should|would|could you tell|is|are)\b/i.test(t);
  const parts = t.split(/[.!?]+/).map(p => p.trim()).filter(Boolean), cmd = q => q.split(/\s+/).length <= 7 && PRESENT_RE.test(q) && !/^(do|did|does|why|how|what|when|should|would|is|are)\b/i.test(q);
  const direct = parts.some(cmd);
  if (direct && words <= 14 && !ask) return 'yes';
  if (parts.length > 1 && cmd(parts[parts.length - 1]) && !/\?\s*$/.test(t)) return 'yes';   // "…bla bla. Now present yourself.": the last sentence is the command, the rest is skipped
  return 'maybe';
}
export const PRESENT_END = /\b(stop|end|finish|close) (the |your )?presentation\b|\bselesai presentasi\b/i;
