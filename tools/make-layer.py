# Cuts one piece of merch (a hat, glasses, a bow tie…) out of a costume picture and turns it into a LAYER that is
# drawn on the one shared buddy body (renderer/costumes/base.png). The body never changes, so every look stays the
# same character; only the merch is added on top.
#
#   1. the costume picture is first converted with make-costume.py (sprite + headset outline)
#   2. it is lined up with the body by the headset: ear cup to ear cup, so the head ends up the same size
#   3. only the merch is kept: not the head, headset, mic, antennae, eyes or mouth
#
# usage: python3 tools/make-layer.py <costume-id> <layer-id> "<Name>" <slot> [--remake-of <item>] [--hide-eyes]
#   slot: head (hats), eyes (glasses), neck (bow ties), halo, back (wings, drawn behind the body)
import sys, json, os, numpy as np, cv2
from PIL import Image

src_id, lid, name, slot = sys.argv[1:5]
opt = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
ROOT = os.path.join(os.path.dirname(__file__), '..', 'renderer')
CD, LD = os.path.join(ROOT, 'costumes'), os.path.join(ROOT, 'layers'); os.makedirs(LD, exist_ok=True)
man = json.load(open(os.path.join(CD, 'costumes.json')))
N = 896

def rgba(p): return np.array(Image.open(p).convert('RGBA')).astype(np.float32) / 255
def hs(cid):
    p = os.path.join(CD, cid + '-hs.png')
    return (rgba(p)[..., 3] > .5) if os.path.exists(p) else None
def eye_y(spec): return (spec['L']['c'][1] + spec['R']['c'][1]) / 2 / 1.5625 + 192
def cups(mask, ey):
    """left/right outer edge of the ear cups and their middle height (sprite pixels)"""
    band = mask.copy(); band[:int(ey - 40)] = False; band[int(ey + 110):] = False
    ys, xs = np.nonzero(band); xL, xR = xs.min(), xs.max()
    yl = ys[xs < xL + 25].mean(); yr = ys[xs > xR - 25].mean()
    return float(xL), float(xR), float((yl + yr) / 2)

base_spec, art_spec = man['base'], man[src_id]
base = rgba(os.path.join(CD, 'base.png')); art = rgba(os.path.join(CD, src_id + '.png'))
bh, ah = hs('base'), hs(src_id)
bxL, bxR, by = cups(bh, eye_y(base_spec))
if ah is not None:
    axL, axR, ay = cups(ah, eye_y(art_spec))
    s = (bxR - bxL) / (axR - axL); tx = bxL - axL * s; ty = by - ay * s
else:                                           # no headset outline: line up the eyes instead
    a0, b0 = np.array(art_spec['L']['c']) / 1.5625 + 192, np.array(base_spec['L']['c']) / 1.5625 + 192
    a1, b1 = np.array(art_spec['R']['c']) / 1.5625 + 192, np.array(base_spec['R']['c']) / 1.5625 + 192
    s = np.linalg.norm(b1 - b0) / np.linalg.norm(a1 - a0); tx, ty = (b0 - a0 * s)
M = np.float32([[s, 0, tx], [0, s, ty]])
warp = lambda im: cv2.warpAffine(im, M, (N, N), flags=cv2.INTER_LINEAR, borderValue=0)
A = warp(art); AH = warp(ah.astype(np.float32)) > .5 if ah is not None else np.zeros((N, N), bool)
r, g, b, a = A[..., 0], A[..., 1], A[..., 2], A[..., 3]
lum = .3 * r + .59 * g + .11 * b; mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b); sat = (mx - mn) / (mx + 1e-6)

# what is NOT merch: glossy head blue, the headset, the mic foam, the antenna balls (all belong to the body)
head = (b > r + .45) & (b > g + .08) & (r < .3)
micf = (r > .7) & (g > .28) & (g < .72) & (b < .42)
ey0 = eye_y(base_spec); micf &= np.mgrid[0:N, 0:N][0] > ey0          # the mic foam is low; orange higher up is merch (a cap brim)
if '--textured' in sys.argv:                     # knitted / fabric merch in body blue (a blue beanie): the glossy head is smooth, knit is not
    L8 = (.3 * r + .59 * g + .11 * b).astype(np.float32); mu = cv2.blur(L8, (9, 9)); sd = np.sqrt(np.maximum(cv2.blur(L8 * L8, (9, 9)) - mu * mu, 0))
    head = head & (sd < .035) | (b > r + .45) & (r < .3) & (np.mgrid[0:N, 0:N][0] > ey0 - 30)
body = head | cv2.dilate(AH.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) | micf
ey = eye_y(base_spec); exL = base_spec['L']['c'][0] / 1.5625 + 192; exR = base_spec['R']['c'][0] / 1.5625 + 192
eyeD = exR - exL; my = base_spec['mouth'][1] / 1.5625 + 192
yy, xx = np.mgrid[0:N, 0:N]
zone = {                                         # where each kind of merch may be
    'head': (yy < ey - eyeD * .18) & (xx > bxL - 60) & (xx < bxR + 40),
    'halo': (yy < ey - eyeD * .9),
    'eyes': (np.abs(yy - ey) < eyeD * .42) & (xx > bxL + (bxR - bxL) * .16) & (xx < bxR - (bxR - bxL) * .2),   # between the ear cups
    'neck': (yy > my + 8) & (np.abs(xx - (exL + exR) / 2) < eyeD * .9),
    'back': np.ones((N, N), bool),
}[slot]
if opt('--top'): zone &= yy < float(opt('--top'))
if opt('--bottom'): zone &= yy > float(opt('--bottom'))
keep = (a > .35) & zone & ~body
if slot in ('head', 'halo') and '--textured' not in sys.argv:
    keep &= ~((b > r + .1) & (lum > .4))                         # shiny highlights on the head and antennae
    keep &= ~((sat < .15) & (b >= r - .01) & (lum > .35))        # grey / silver metal of the headset
if slot == 'eyes':                                # frames and dark lenses, only on the face (not the arms behind the cups)
    bb = base; bh_ = ((bb[..., 2] > bb[..., 0] + .25) & (bb[..., 3] > .5)).astype(np.uint8)
    n0, l0, s0, _ = cv2.connectedComponentsWithStats(bh_); face0 = (l0 == 1 + np.argmax(s0[1:, 4])).astype(np.uint8)
    hull = np.zeros_like(face0); cv2.fillConvexPoly(hull, cv2.convexHull(cv2.findNonZero(face0)), 1)
    keep = (a > .35) & zone & (lum < .35) & ~micf & (cv2.erode(hull, np.ones((15, 15), np.uint8)) > 0)
if slot == 'neck': keep = (a > .35) & zone & (r > g + .18) & (r > b + .12)   # the red bow
keep = cv2.morphologyEx(keep.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
n, lab, st, _ = cv2.connectedComponentsWithStats(keep)
minpx = int(opt('--min') or (2000 if slot == 'head' else 250))
big = [k for k in range(1, n) if st[k, 4] >= minpx]
keep = np.isin(lab, big).astype(np.uint8)
# fill holes left where the picture's own headset crossed the merch (the body's headset is drawn over it anyway)
filled = keep.copy(); h, w = keep.shape; ff = np.zeros((h + 2, w + 2), np.uint8); inv = filled.copy(); cv2.floodFill(inv, ff, (0, 0), 1)
holes = (1 - inv) & (1 - keep); filled = keep | holes
rgb = (A[..., :3] * 255).astype(np.uint8)
if holes.any(): rgb = cv2.inpaint(rgb, holes.astype(np.uint8), 7, cv2.INPAINT_TELEA)
alpha = cv2.GaussianBlur(filled.astype(np.float32), (0, 0), .9) * np.where(holes > 0, 1, a)
out = np.dstack([rgb, (np.clip(alpha, 0, 1) * 255).astype(np.uint8)])
Image.fromarray(out).save(os.path.join(LD, lid + '.png'), optimize=True)

lp = os.path.join(LD, 'layers.json'); L = json.load(open(lp)) if os.path.exists(lp) else {}
L[lid] = {'id': lid, 'name': name, 'slot': slot, 'file': f'layers/{lid}.png', 'from': src_id}
if opt('--remake-of'): L[lid]['remakeOf'] = opt('--remake-of')
if '--hide-eyes' in sys.argv: L[lid]['hideEyes'] = True
json.dump(L, open(lp, 'w'), indent=1)
print(lid, slot, 'scale', round(s, 3), 'pixels', int(filled.sum()), 'pieces', len(big))
