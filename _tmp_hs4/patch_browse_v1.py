import sys, os
d=sys.argv[1]; p=os.path.join(d,'main.js'); s=open(p).read()
def rep(o,n):
    global s
    assert s.count(o)==1,(o[:70],s.count(o)); s=s.replace(o,n)

rep("import { createHabits } from './lib/habits.js';",
    "import { createHabits } from './lib/habits.js';\nimport { browseIntent, BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT, ALLOW, DENY, CONFIRM_YES, CONFIRM_NO, HANDOVER_DONE, STOP as BROWSE_STOP, STOP_RE as BROWSE_STOP_RE, SNAPSHOT_JS, stepPrompt, parseStep, guard, hostOf, baseSite, siteIn } from './lib/browse.js';")

# answers to browser questions, "stop browsing", and the three-way choice: before anything else looks at the text
rep("  if (text === TAKEOVER_YES) { takeOverHere();",
"""  if (bTask) { const w = bTask.waiting;
    if (text === BROWSE_STOP || BROWSE_STOP_RE.test(text)) { stopBrowse('she said stop'); return { text: 'Stopped the browser task ✋', mood: 'calm', done: [] }; }
    if (w && [ALLOW, DENY, CONFIRM_YES, CONFIRM_NO, HANDOVER_DONE].includes(text)) { bTask.waiting = null; w.res(text); return { text: '', mood: 'happy', done: [] }; }
    if (w?.kind === 'ask' && !/^\\[/.test(text)) { bTask.waiting = null; w.res(text); return { text: 'Got it, carrying on 🌐', mood: 'happy', done: [] }; } }
  if (pendingBrowse && Date.now() - pendingBrowse.t < 5 * 60000 && [BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT].includes(text)) { const first = pendingBrowse.text; pendingBrowse = null;
    if (text === BROWSE_YES) { startBrowseTask(first); return { text: '', mood: 'happy', done: [] }; }
    if (text === BROWSE_RESEARCH) { runResearch(first); return { text: 'Research mode, go! Results coming on screen.', mood: 'excited', action: 'think', done: [] }; }
    text = first; chatChosen = Date.now(); }
  if (text === TAKEOVER_YES) { takeOverHere();""")

# a browser command anywhere in what she says counts as the command
rep("    const isCmd = l => wantsPresentation(l) === 'yes' ||",
    "    const isCmd = l => (BROWSE_MIND() && browseIntent(l) === 'yes') || wantsPresentation(l) === 'yes' ||")

# routing: browser tasks go to browse.buddy (before research, which would otherwise take "go to x.com …")
rep("  const intent = !pres && !/^\\[/.test(text) && RESEARCH_MIND() ? researchIntent(text) : 'no';",
"""  { const bi = !pres && !/^\\[/.test(text) && BROWSE_MIND() ? browseIntent(text) : 'no';
    if (bi === 'yes') { log('🌐 a browser task:', text.slice(0, 100)); startBrowseTask(text); return { text: '', mood: 'curious', done: [] }; }
    if (bi === 'maybe' && Date.now() - chatChosen > 10 * 60000) { pendingBrowse = { text, t: Date.now() }; log('🌐 not sure it is a browser task, asking:', text.slice(0, 100));
      setTimeout(() => toUI('say', { text: 'Want me to do that in the browser, just research it, or chat about it?', mood: 'curious', action: 'think', proactive: true, choices: [BROWSE_YES, BROWSE_RESEARCH, BROWSE_CHAT] }), 100); return { text: '', mood: 'curious', done: [] }; } }
  const intent = !pres && !/^\\[/.test(text) && RESEARCH_MIND() ? researchIntent(text) : 'no';""")

# menu
rep("    { label: '🔎 Research' + (pages().length ?",
"""    ...(BROWSE_MIND() ? [bTask ? { label: '⏹ Stop browsing', click: () => stopBrowse('stopped from the menu') }
      : { label: '🌐 Browser task…', click: () => { win.focus(); toUI('type'); toUI('say', { text: 'Tell me the task, like "use the browser to find the next public holidays on officeholidays.com". I\\'ll ask before I start.', mood: 'curious', silent: true }); } }] : []),
    { label: '🔎 Research' + (pages().length ?""")

# the browser mode itself
rep("const timers = [];\napp.on(",
r"""// ---------- BROWSER MODE: browse.buddy drives a separate browser (its own logins, not her Chrome), one step at a time ----------
// she allows the task and every new website; anything final (pay, submit, send, delete…) asks again; passwords and card numbers she types herself
const BROWSE_MIND = () => (E.BROWSE_MIND_ID || '').trim();
let browseWin = null, bTask = null, pendingBrowse = null;
const bSleep = ms => new Promise(r => setTimeout(r, ms));
const bSay = (text, choices) => toUI('say', { text, mood: 'curious', action: 'think', silent: true, ...(choices ? { proactive: true, choices } : {}) });
const waitFor = kind => new Promise(res => { if (bTask) bTask.waiting = { kind, res }; else res(BROWSE_STOP); });
function stopBrowse(why){ if (!bTask) return; bTask.stopped = true; const w = bTask.waiting; bTask.waiting = null; w?.res(BROWSE_STOP); log('🌐 browser task stopped:', why); }
function browserWindow(){
  if (browseWin && !browseWin.isDestroyed()) return browseWin;
  browseWin = new BrowserWindow({ width: 1150, height: 820, title: 'browse.buddy', autoHideMenuBar: true, show: true,
    webPreferences: { partition: 'persist:buddy-browser', contextIsolation: true, nodeIntegration: false, sandbox: true } });   // a separate browser: her own logins stay in her Chrome
  browseWin.webContents.setWindowOpenHandler(({ url }) => { browseWin.loadURL(url); return { action: 'deny' }; });          // pop-ups open in the same window
  browseWin.on('page-title-updated', e => e.preventDefault());
  browseWin.on('closed', () => { browseWin = null; if (bTask) stopBrowse('she closed the browser window'); });
  return browseWin;
}
async function bAct(w, kind, step){
  const js = `(() => { const el = document.querySelector('[data-bb="${Number(step.el)}"]'); if (!el) return 'missing';
    el.scrollIntoView({ block: 'center' }); el.style.outline = '3px solid #ff7a2f'; el.style.outlineOffset = '2px'; setTimeout(() => { el.style.outline = ''; }, 1500);
    ${kind === 'click' ? `el.click(); return 'ok';` : kind === 'type' ? `el.focus(); const v = ${JSON.stringify(String(step.text ?? ''))};
      if (el.isContentEditable) { el.textContent = v; } else { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v); }
      el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return 'ok';`
    : `const want = ${JSON.stringify(String(step.option ?? '').toLowerCase())}, o = [...el.options].find(o => o.text.trim().toLowerCase() === want) || [...el.options].find(o => o.text.toLowerCase().includes(want));
      if (!o) return 'no such option'; el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); return 'ok';`} })()`;
  await bSleep(350); let r = 'failed'; try { r = await w.webContents.executeJavaScript(js, true); } catch (e) { r = e.message; }
  await bSleep(kind === 'click' ? 1500 : 400); return r;
}
async function startBrowseTask(task){
  if (bTask) { bSay('I\'m already busy with a browser task. Say "stop browsing" first.'); return; }
  bTask = { id: Date.now().toString(36), task, allowed: [], history: [], stopped: false, waiting: null };
  const site = siteIn(task);
  bSay(`🌐 Can I use the browser to: “${task.slice(0, 140)}”${site ? ` on ${site}` : ''}?`, [ALLOW, DENY]);
  if (await waitFor('allow') !== ALLOW) { log('🌐 she did not allow the browser task'); bTask = null; return; }
  if (site) bTask.allowed.push(baseSite(hostOf('https://' + site)) || site);
  log('🌐 browser task allowed:', task.slice(0, 120), '| sites:', bTask.allowed.join(', ') || '(none yet)');
  try { await browseLoop(); }
  catch (e) { log('🌐 browser task failed:', e.message); toUI('say', { text: '🌐 The browser task stopped: ' + e.message, mood: 'worried', silent: true }); }
  finally { bTask = null; }
}
async function browseLoop(){
  const w = browserWindow(), note = s => bTask.history.push(s); let answer = null, retries = 0;
  if (bTask.allowed[0]) { try { await w.loadURL('https://' + bTask.allowed[0]); } catch (_) {} note('opened https://' + bTask.allowed[0]); }
  for (let k = 0; k < 30; k++){
    if (bTask.stopped) return; await bSleep(700);
    let page = null; try { if (w.webContents.getURL()) page = await w.webContents.executeJavaScript(SNAPSHOT_JS, true); } catch (_) {}
    const raw = await askNamedMind(BROWSE_MIND(), stepPrompt({ task: bTask.task, allowed: bTask.allowed, page, history: bTask.history, answer }), { alias: 'buddy-browse-' + bTask.id, timeoutMs: Number(E.BROWSE_TIMEOUT_MS || 180000) });
    if (bTask.stopped) return; answer = null;
    if (!raw) throw new Error('browse.buddy did not answer in time');
    const step = guard(parseStep(raw), page, bTask.allowed);
    log('🌐 step', k + 1 + ':', step.do, step.el ?? step.url ?? '', '|', (step.why || step.reason || step.what || '').slice(0, 120));
    if (step.say) { try { w.setTitle('browse.buddy · ' + step.say + '   (say "stop browsing" or close this window to stop)'); } catch (_) {} toUI('say', { text: '🌐 ' + step.say, mood: 'happy', silent: true }); }
    switch (step.do){
      case 'retry': note(`that did not work: ${step.reason}`); if (++retries > 3) throw new Error(step.reason); break;
      case 'open': try { await w.loadURL(step.url); note('opened ' + step.url); } catch (e) { note('could not open ' + step.url + ': ' + e.message); } break;
      case 'click': note(`clicked [${step.el}]: ${await bAct(w, 'click', step)}`); break;
      case 'type': note(`typed into [${step.el}]: ${await bAct(w, 'type', step)}`); break;
      case 'select': note(`chose "${step.option}" in [${step.el}]: ${await bAct(w, 'select', step)}`); break;
      case 'scroll': try { await w.webContents.executeJavaScript(`scrollBy(0, ${step.dir === 'up' ? -1 : 1} * innerHeight * .8)`); } catch (_) {} note('scrolled ' + (step.dir || 'down')); break;
      case 'back': try { w.webContents.navigationHistory?.goBack ? w.webContents.navigationHistory.goBack() : w.webContents.goBack(); } catch (_) {} await bSleep(1200); note('went back'); break;
      case 'wait': await bSleep(Math.min(5, Number(step.secs) || 2) * 1000); note('waited'); break;
      case 'ask': bSay('🌐 ' + (step.question || 'Quick question?'), Array.isArray(step.choices) && step.choices.length ? step.choices.slice(0, 3).map(String) : null);
        answer = await waitFor('ask'); if (answer === BROWSE_STOP) return; note(`asked her: ${step.question} → ${answer}`); break;
      case 'confirm': { w.show(); bSay(`🌐 Ready to ${step.what || 'do the final step'}. Go ahead?`, [CONFIRM_YES, CONFIRM_NO]);
        const a = await waitFor('confirm'); if (a !== CONFIRM_YES) { note('she said no to: ' + step.what); toUI('say', { text: '🌐 Okay, I stopped before that. Nothing was sent.', mood: 'calm', silent: true }); return; }
        note(`she confirmed; pressed [${step.el}]: ${step.el != null ? await bAct(w, 'click', step) : 'nothing to press'}`); break; }
      case 'handover': { w.show(); w.focus(); bSay(`🌐 Your turn: ${step.what || 'type it in the browser window'} 🔒 I won't look. Tell me when you're done.`, [HANDOVER_DONE, BROWSE_STOP]);
        if (await waitFor('handover') !== HANDOVER_DONE) return; note('she did it herself: ' + (step.what || '')); break; }
      case 'site': { const h = baseSite(hostOf(step.url)) || hostOf(step.url); bSay(`🌐 Can I also use ${h}? ${step.why ? '(' + step.why + ')' : ''}`, [ALLOW, DENY]);
        if (await waitFor('allow') === ALLOW) { bTask.allowed.push(h); note('she allowed ' + h); } else note(`she did NOT allow ${h}: find another way, or fail`); break; }
      case 'done': log('🌐 done:', String(step.result || '').slice(0, 200)); toUI('say', { text: '🌐 Done! ' + (step.result || ''), mood: 'beaming', action: 'cheer' }); return;
      case 'fail': log('🌐 could not finish:', step.reason); toUI('say', { text: '🌐 I couldn\'t finish: ' + (step.reason || 'something went wrong'), mood: 'worried' }); return;
    }
  }
  toUI('say', { text: '🌐 That took too many steps, so I stopped. The browser window is still open for you.', mood: 'worried', silent: true });
}
const timers = [];
app.on(""")
open(p,'w').write(s)
p=os.path.join(d,'package.json'); s=open(p).read()
if 'browse.test.mjs' not in s: s=s.replace('node test/memory.test.mjs &&','node test/memory.test.mjs && node test/browse.test.mjs &&'); open(p,'w').write(s)
