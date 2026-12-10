import sys, os
d=sys.argv[1]; p=os.path.join(d,'main.js'); s=open(p).read()
def rep(o,n):
    global s
    assert s.count(o)==1,o[:60]; s=s.replace(o,n)
rep("import { researchIntent, researchPrompt,","import { researchIntent, pageAsk, researchPrompt,")
rep("  const intent = !pres && !/^\\[/.test(text) && RESEARCH_MIND() ? researchIntent(text) : 'no';",
"""  // "open my FX tracker", "refresh the flight page": one of her saved live pages
  if (pendingPages && Date.now() - pendingPages.t < 5 * 60000 && pendingPages.map[text]) { const pg = pages().find(x => x.id === pendingPages.map[text]), rf = pendingPages.refresh; pendingPages = null;
    if (pg) { log('📄 she picked a saved page:', pg.title); openPage(pg.id); if (rf) runResearch('', { refresh: true }); return { text: rf ? 'Opening it and fetching the latest!' : 'Here it is!', mood: 'happy', action: 'wave', done: [] }; } }
  { const pa = !pres && !/^\\[/.test(text) ? pageAsk(text, pages()) : null, short = p => String(p.title || '').split('·')[0].trim();
    if (pa?.page) { log('📄 she asked for a saved page:', pa.page.title, pa.refresh ? '(and the latest prices)' : ''); openPage(pa.page.id); if (pa.refresh) runResearch('', { refresh: true });
      return { text: pa.refresh ? `Opening your ${short(pa.page)} and fetching the latest!` : pickLine([`Here's your ${short(pa.page)}!`, `${short(pa.page)}, coming right up!`]), mood: 'happy', action: 'wave', done: [] }; }
    if (pa?.choices) { pendingPages = { t: Date.now(), refresh: pa.refresh, map: Object.fromEntries(pa.choices.map(p => ['📄 ' + short(p).slice(0, 34), p.id])) };
      log('📄 which saved page? asking:', Object.keys(pendingPages.map).join(' | '));
      setTimeout(() => toUI('say', { text: 'Which page should I open?', mood: 'curious', action: 'think', proactive: true, choices: Object.keys(pendingPages.map) }), 100); return { text: '', mood: 'curious', done: [] }; } }
  const intent = !pres && !/^\\[/.test(text) && RESEARCH_MIND() ? researchIntent(text) : 'no';""")
rep("let researchWin = null, researchJob = 0, pendingResearch = null, chatChosen = 0;","let researchWin = null, researchJob = 0, pendingResearch = null, chatChosen = 0, pendingPages = null;")
open(p,'w').write(s)
