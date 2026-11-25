# Finds the headset in a costume sprite (896 px, from make-costume.py) so the buddy can recolour it like the plain buddy.
# Starts at the ear cups beside the blue face, follows the connected silver/black parts. Gives up (no mask) when the
# result is implausible, e.g. when the headset melts into a grey helmet or suit.
# usage: python3 tools/headset-mask.py <id>    → renderer/costumes/<id>-hs.png and "hsMask" in costumes.json
import sys, json, os, numpy as np, cv2
from PIL import Image
cid = sys.argv[1]; JOIN = '--join' in sys.argv; D = os.path.join(os.path.dirname(__file__), '..', 'renderer', 'costumes')
man = json.load(open(os.path.join(D, 'costumes.json'))); spec = man[cid]
im = np.array(Image.open(os.path.join(D, cid + '.png')).convert('RGBA')).astype(np.float32) / 255
r, g, b, a = im[..., 0], im[..., 1], im[..., 2], im[..., 3]
mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); sat = (mx - mn) / (mx + 1e-6)
blue = ((b > r + .25) & (b > g + .1) & (a > .5)).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(blue); face = (lab == 1 + np.argmax(st[1:, 4])).astype(np.uint8)
if spec.get('hideEyes'): face = np.isin(lab, [k for k in range(1, n) if st[k, 4] > 3000]).astype(np.uint8)   # glasses split the face
x0, y0, w, h = cv2.boundingRect(cv2.findNonZero(face)); fa = int(face.sum())
lum = .3 * r + .59 * g + .11 * b
grey = ((sat < .22) & (a > .5) & (blue == 0) & (lum < .84)).astype(np.uint8)          # metal and cushions; not white feathers, helmets or suits
grey = cv2.morphologyEx(grey, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
if spec.get('hideEyes'):   # sunglasses across the face: take the whole frame out before looking for the ear cups
    dk = ((lum < .2) & (a > .5)).astype(np.uint8); nk, lk, sk, ck = cv2.connectedComponentsWithStats(dk)
    eyl = int((spec['L']['c'][1] + spec['R']['c'][1]) / 2 / 1.5625) + 192
    gl = [k for k in range(1, nk) if abs(ck[k][1] - eyl) < 60 and sk[k, 4] > 2000]
    if gl:
        frame = cv2.dilate(np.isin(lk, gl).astype(np.uint8), np.ones((5, 5), np.uint8))
        lx = int((spec['L']['c'][0] - spec['L'].get('rx', 50) * 1.25) / 1.5625) + 192; rx_ = int((spec['R']['c'][0] + spec['R'].get('rx', 50) * 1.25) / 1.5625) + 192
        frame[:, :lx] = 0; frame[:, rx_:] = 0                                      # only around the lenses (the ear cushions stay)
        grey[frame > 0] = 0
ng, lg, sg, _ = cv2.connectedComponentsWithStats(grey)
ey = int((spec['L']['c'][1] + spec['R']['c'][1]) / 2 / 1.5625) + 192           # eye level in sprite pixels
if spec.get('hideEyes'): ey += 60                                               # below the sunglasses arms
picks = set()
for side, x in (('L', x0), ('R', x0 + w)):
    for dx in range(0, 70, 2):                                                    # walk outwards from the face edge
        xx = x - dx if side == 'L' else x + dx
        col = lg[max(0, ey - 30):ey + 30, max(0, min(895, xx))]
        ids = [i for i in np.unique(col) if i and sg[i, 4] > 400]
        if ids: picks.add(max(ids, key=lambda i: sg[i, 4])); break
mask = np.isin(lg, list(picks)).astype(np.uint8) if picks else np.zeros_like(grey)
# --join (for very shiny headsets that break into pieces): join the neighbouring headset pieces (band, cushions, brighter chrome) that touch what was found
shiny = ((sat < .25) & (a > .5) & (blue == 0) & (lum < .995)).astype(np.uint8)
if spec.get('hideEyes') and gl and 'frame' in dir(): shiny[frame > 0] = 0
ns, ls, ss, _ = cv2.connectedComponentsWithStats(cv2.morphologyEx(shiny, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)))
yy0, xx0 = np.mgrid[0:896, 0:896]; near0 = (xx0 > x0 - w * .2) & (xx0 < x0 + w * 1.2) & (yy0 > y0 - h * .16) & (yy0 < y0 + h * 1.25)
taken = set()
for _ in range(12 if JOIN else 0):
    touch = np.unique(ls[(cv2.dilate(mask, np.ones((7, 7), np.uint8)) > 0) & (shiny > 0)])
    new = [i for i in touch if i and i not in taken and ss[i, 4] > 150 and near0[ls == i].mean() > .8]
    if not new: break
    taken.update(new); mask = (mask | np.isin(ls, list(taken))).astype(np.uint8)
yy, xx = np.mgrid[0:896, 0:896]; near = (xx > x0 - w * .2) & (xx < x0 + w * 1.2) & (yy > y0 - h * .35) & (yy < y0 + h * 1.25)   # around the head only (not wings or capes)
mask = (mask & near).astype(np.uint8)

area = int(mask.sum()); ratio = area / max(1, fa)
ok = len(picks) >= 1 and .12 < ratio < (.9 if spec.get('hideEyes') else .5) and not spec.get('noHeadsetTint')        # bigger = it caught part of the outfit
print(cid, 'cups found', len(picks), 'headset/face area', round(ratio, 2), 'OK' if ok else 'SKIP (unreliable)')
if ok:
    mask = cv2.dilate(mask, np.ones((3, 3), np.uint8)); soft = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), .8) * (a > .1)
    out = np.zeros((896, 896, 4), np.uint8); out[..., :3] = 255; out[..., 3] = (np.clip(soft, 0, 1) * 255).astype(np.uint8)
    Image.fromarray(out).save(os.path.join(D, cid + '-hs.png'), optimize=True); spec['hsMask'] = f'costumes/{cid}-hs.png'
else: spec.pop('hsMask', None)
json.dump(man, open(os.path.join(D, 'costumes.json'), 'w'), indent=1)
