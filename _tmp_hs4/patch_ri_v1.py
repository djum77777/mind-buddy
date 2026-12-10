import sys, os
d=sys.argv[1]; p=os.path.join(d,'main.js'); s=open(p).read()
def rep(o,n):
    global s
    assert s.count(o)==1,o[:60]; s=s.replace(o,n)
rep("    log('💬 she chose chat for:', first.slice(0, 100)); text = first; }",
    "    log('💬 she chose chat for:', first.slice(0, 100)); text = first; chatChosen = Date.now(); }")
rep("  if (intent === 'maybe') { pendingResearch = { text, t: Date.now() };",
    "  if (intent === 'maybe' && Date.now() - chatChosen > 10 * 60000) { pendingResearch = { text, t: Date.now() };   // she just said \"just chat\": don't ask again for a while (and never loop on the same sentence)")
rep("let researchWin = null, researchJob = 0, pendingResearch = null;","let researchWin = null, researchJob = 0, pendingResearch = null, chatChosen = 0;")
open(p,'w').write(s)
