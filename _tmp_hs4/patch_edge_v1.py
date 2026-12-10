import sys, os
d=sys.argv[1]; p=os.path.join(d,'renderer','costume-lab.js'); s=open(p).read()
neck=open(os.path.join(d,'_tmp_hs4','lab_neck_v2.js')).read(); edge=open(os.path.join(d,'_tmp_hs4','lab_edge_v1.js')).read()
a=s.index('// ---- NECK ITEMS'); b=s.rindex('})();'); s=s[:a]+neck+'\n'+s[b:]
o="  og.putImageData(img, 0, 0);\n  // the microphone is always our real one"
if 'CLEAN EDGES' not in s:
    assert s.count(o)==1; s=s.replace(o, edge+o)
open(p,'w').write(s)
p=os.path.join(d,'main.js'); s=open(p).read()
o="      L = await w.webContents.executeJavaScript(`layerFromOnBuddy(...${JSON.stringify([r.sprite, baseUrl, hsUrl])})`, true); }"
assert s.count(o)==1   # main already passes the headset outline
