import sys, os
d=sys.argv[1]
p=os.path.join(d,'research.js'); s=open(p).read()
def rep(o,n,cnt=1):
    global s
    assert s.count(o)==cnt,(o[:60],s.count(o)); s=s.replace(o,n)
# one scrolling area for everything between the header and the ask box: nothing gets squashed, at any window size, for every kind of page
rep('  b.innerHTML = `<div id="q">','  b.innerHTML = `<div id="sc"><div id="q">')
a=s.index('      <div id="note">'); e=s.index("</div></div>\n    ${remindFor", a)
note=s[a:e+6]  # the note div
s=s[:a]+s[e+6:]
rep('    <div id="ft">${r.followups.length','    '+note.strip()+'</div>\n    <div id="ft">${r.followups.length')
# header buttons: label can fold away on narrow windows
rep("$('pin').textContent = pg ? '📌 Saved' : '📌 Save page';","$('pin').innerHTML = pg ? '📌<span class=\"lbl\"> Saved</span>' : '📌<span class=\"lbl\"> Save page</span>';")
open(p,'w').write(s)
p=os.path.join(d,'research.html'); s=open(p).read()
rep('title="Search again for the latest prices">🔄 Refresh</button>','title="Search again for the latest prices">🔄<span class="lbl"> Refresh</span></button>')
rep("  #list{flex:1;overflow-y:auto;padding:10px 12px 6px;display:flex;flex-direction:column;gap:9px}",
"""  #sc{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scroll-behavior:smooth}
  #sc::-webkit-scrollbar{width:7px} #sc::-webkit-scrollbar-thumb{background:#7fe3ff33;border-radius:4px}
  #list{padding:10px 12px 6px;display:flex;flex-direction:column;gap:9px}
  #list > *, #sc > *{flex-shrink:0}                             /* cards keep their full height; the area scrolls instead */
  #list.k-rates{grid-auto-rows:max-content}
  #sc > #note{padding:6px 16px 12px}
  /* responsive: the frame adapts, whatever the page shows */
  #hd{min-width:0} #hd .hb{flex:none;white-space:nowrap}
  #ft #fu{flex-wrap:nowrap;overflow-x:auto;padding-bottom:2px;scrollbar-width:thin;-webkit-mask:linear-gradient(90deg,#000 90%,transparent)} #ft #fu .tg{flex:none}
  #fu::-webkit-scrollbar{height:4px} #fu::-webkit-scrollbar-thumb{background:#7fe3ff33;border-radius:4px}
  @media (max-width:760px){ #upd{display:none} }
  @media (max-width:620px){ .hb .lbl{display:none} #hd{gap:6px;padding:12px 12px 6px} #q,#sum,#bar{padding-left:12px;padding-right:12px} #list.k-rates{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))} .cmp{grid-auto-flow:row;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));overflow:visible} }
  @media (max-width:560px){ #list.k-rates{grid-template-columns:1fr} }
  .conv span{white-space:nowrap}
  .cmp{grid-auto-flow:row;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));overflow:visible}   /* comparison columns wrap instead of being cut off */
  @media (max-width:460px){ #hd .badge{display:none} #sum{font-size:13px} .big{font-size:28px} #list.k-rates{grid-template-columns:1fr} }
  @media (max-height:520px){ #sum{font-size:13px;padding-bottom:4px} #q{display:none} #note{font-size:10.5px} }""")
rep("  #list::-webkit-scrollbar{width:7px} #list::-webkit-scrollbar-thumb{background:#7fe3ff33;border-radius:4px}","")
open(p,'w').write(s)
