# Turns a costume artwork of the buddy (same character, any outfit, transparent background) into a costume
# the app can wear: paints out the artwork's own eyes and mouth (the live face draws there), lines it up with
# the buddy, and writes renderer/costumes/<id>.png plus its face points into renderer/costumes/costumes.json.
# usage: python3 tools/make-costume.py <image.png> <id> "<Name>"
import sys, json, os, numpy as np, cv2
from PIL import Image

src_path, cid, name = sys.argv[1], sys.argv[2], sys.argv[3]
HIDE = '--hide-eyes' in sys.argv     # eyes covered by the outfit (sunglasses): keep the lenses, the live eyes stay hidden
OUT = os.path.join(os.path.dirname(__file__), '..', 'renderer', 'costumes'); os.makedirs(OUT, exist_ok=True)
src = np.array(Image.open(src_path).convert('RGBA')); H, W = src.shape[:2]
f = src.astype(np.float32) / 255; r, g, b, a = f[..., 0], f[..., 1], f[..., 2], f[..., 3]
lum = .3 * r + .59 * g + .11 * b

# the blue face: the biggest strongly blue region
blue = ((b > r + .25) & (b > g + .1) & (a > .5)).astype(np.uint8)
n, lab, st, cen = cv2.connectedComponentsWithStats(blue)
face_id = 1 + int(np.argmax(st[1:, 4])); face = (lab == face_id).astype(np.uint8)
hull = cv2.convexHull(cv2.findNonZero(face)); fx0, fy0, fw, fh = cv2.boundingRect(hull)
inside = np.zeros_like(face); cv2.fillConvexPoly(inside, hull, 1)

# its painted eyes: big white blobs that sit inside the face
white = ((r > .8) & (g > .8) & (b > .8) & (a > .5)).astype(np.uint8)
nw, lw, sw, cw = cv2.connectedComponentsWithStats(white)
eyes = [k for k in range(1, nw) if sw[k, 4] > 6000 and inside[int(cw[k][1]), int(cw[k][0])]]
if HIDE:   # the two dark lenses stand in for the eyes; the glasses split the face, so join its big blue parts
    allface = np.isin(lab, [k for k in range(1, n) if st[k, 4] > 20000]).astype(np.uint8)
    hull = cv2.convexHull(cv2.findNonZero(allface)); fx0, fy0, fw, fh = cv2.boundingRect(hull)
    inside = np.zeros_like(face); cv2.fillConvexPoly(inside, hull, 1); face = allface
    lens = ((lum < .18) & (a > .5)).astype(np.uint8)
    nw, lw, sw, cw = cv2.connectedComponentsWithStats(lens)
    blocks = cv2.morphologyEx(lens, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (45, 45)))   # thin arms / bridge vanish
    nw, lw, sw, cw = cv2.connectedComponentsWithStats(blocks)
    eyes = sorted([k for k in range(1, nw) if sw[k, 4] > 3000], key=lambda k: -sw[k, 4])[:2]
eyes = sorted(eyes, key=lambda k: -sw[k, 4])[:2]; eyes = sorted(eyes, key=lambda k: cw[k][0])
assert len(eyes) == 2, 'could not find both eyes'
mask = np.zeros_like(face)
for k in eyes: mask |= (lw == k).astype(np.uint8)
mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((41, 41), np.uint8))
lensmask = mask.copy() if HIDE else None
ff = mask.copy(); m2 = np.zeros((H + 2, W + 2), np.uint8); cv2.floodFill(ff, m2, (0, 0), 1); mask |= (1 - ff)   # pupils
(ex1, ey1), (ex2, ey2) = cw[eyes[0]], cw[eyes[1]]
eye_mid = ((ex1 + ex2) / 2, (ey1 + ey2) / 2); eye_d = ex2 - ex1

# its painted mouth: a small dark blob below the eyes, inside the face
dark = ((lum < .22) & (a > .5)).astype(np.uint8); nd, ld, sd, cd = cv2.connectedComponentsWithStats(dark)
mouth = [k for k in range(1, nd) if 300 < sd[k, 4] < 9000 and inside[int(cd[k][1]), int(cd[k][0])]
         and eye_mid[1] + eye_d * .3 < cd[k][1] < eye_mid[1] + eye_d * 1.0 and abs(cd[k][0] - eye_mid[0]) < eye_d * .5]
mouth = sorted(mouth, key=lambda k: abs(cd[k][0] - eye_mid[0]) + abs(cd[k][1] - (eye_mid[1] + eye_d * .65)))[:1]   # nearest to where a mouth sits (not a bow-tie knot)
for k in mouth: mask |= (ld == k).astype(np.uint8)
mouth_pt = (float(cd[mouth[0]][0]), float(cd[mouth[0]][1])) if mouth else (eye_mid[0], eye_mid[1] + eye_d * .65)
if HIDE: mask = np.zeros_like(mask); [mask.__ior__((ld == k).astype(np.uint8)) for k in mouth]   # paint out only the mouth
mask = cv2.dilate(mask, np.ones((25, 25), np.uint8)) & (a > .2).astype(np.uint8)

rgb = src[..., :3].copy(); fill = cv2.inpaint(rgb, mask, 25, cv2.INPAINT_TELEA)
blur = cv2.GaussianBlur(fill, (0, 0), 14); mk = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 6)[..., None]
clean = (rgb * (1 - mk) + (blur * .6 + fill * .4) * mk).astype(np.uint8)
tone = np.median(clean[(face > 0) & (mask > 0)], axis=0) if (mask & face).any() else np.median(clean[face > 0], axis=0)

# the mic foam: the biggest orange blob
orange = ((r > .85) & (g > .33) & (g < .65) & (b < .28) & (a > .5)).astype(np.uint8)
no, lo, so, co = cv2.connectedComponentsWithStats(orange)
cand = [q for q in range(1, no) if so[q, 4] > 3000 and co[q][1] > eye_mid[1] + eye_d * .6 and abs(co[q][0] - eye_mid[0]) < eye_d * 1.2]
mic = co[max(cand, key=lambda q: so[q, 4])] if cand else (eye_mid[0], eye_mid[1] + eye_d * 1.2)

# ---- line it up with the buddy: the teddy costume sets the reference eye spacing and position ----
C = (238.08, 254.72); RH = 158.72; REF_D = 254.7 * (.92 * RH / 350); REF_MID = (C[0] + (477 - 550) * (.92 * RH / 350), C[1] + (628 - 642.5) * (.92 * RH / 350))
s = REF_D / eye_d
if '--scale' in sys.argv: s *= float(sys.argv[sys.argv.index('--scale') + 1])   # e.g. sunglasses: lenses sit wider than eyes, so size by the headset instead
ys, xs = np.nonzero(a > .1)
def to512(x, y): return (REF_MID[0] + (x - eye_mid[0]) * s, REF_MID[1] + (y - eye_mid[1]) * s)
top = to512(0, ys.min())[1]; bot = to512(0, ys.max())[1]; left = to512(xs.min(), 0)[0]; right = to512(xs.max(), 0)[0]
# the buddy window allows about 2.0 R above the head centre and 1.5 R below; shrink to fit if needed
lim = min(1.0, (2.0 * RH) / max(1, C[1] - top), (1.45 * RH) / max(1, bot - C[1]), (2.15 * RH) / max(1, C[0] - left), (2.15 * RH) / max(1, right - C[0]))
s *= lim
def to512(x, y): return (C[0] + (REF_MID[0] - C[0]) * lim + (x - eye_mid[0]) * s, C[1] + (REF_MID[1] - C[1]) * lim + (y - eye_mid[1]) * s)

# write the 896-px sprite (512-space framing from -192 to 704, like the other costume layers)
img = Image.fromarray(np.dstack([clean, src[..., 3]]))
Wd = round(W * s); ox, oy = to512(0, 0)
canvas = Image.new('RGBA', (896, 896), (0, 0, 0, 0))
canvas.alpha_composite(img.resize((Wd, Wd), Image.LANCZOS), (round(ox + 192), round(oy + 192)))
canvas.save(os.path.join(OUT, cid + '.png'), optimize=True)

P8 = lambda p: [round(p[0] * 1.5625, 1), round(p[1] * 1.5625, 1)]
k = s * 1.5625
def eye(kk):
    return {'c': P8(to512(*cw[kk])), 'rx': round(sw[kk, 2] / 2 * k, 1), 'ry': round(sw[kk, 3] / 2 * k, 1)}
spec = {'id': cid, 'name': name, 'file': f'costumes/{cid}.png', 'L': eye(eyes[0]), 'R': eye(eyes[1]),
        'mouth': P8(to512(*mouth_pt)), 'mic': P8(to512(*mic)), 'tone': '#%02x%02x%02x' % tuple(int(v) for v in tone)}
if HIDE: spec['hideEyes'] = True
# antenna tips: the blue balls outside the face, highest first
nb, lb, sb, cb = cv2.connectedComponentsWithStats(blue)
tips = [cb[q] for q in range(1, nb) if q != face_id and 1500 < sb[q, 4] < 40000 and cb[q][0] > eye_mid[0] + eye_d * .9 and cb[q][1] < eye_mid[1]
        and .6 < sb[q, 2] / max(1, sb[q, 3]) < 1.7]
spec['tips'] = [P8(to512(*t)) for t in sorted(tips, key=lambda t: t[1])[:3]] or [P8(to512(eye_mid[0] + eye_d * 1.6, eye_mid[1] - eye_d))]
man_path = os.path.join(OUT, 'costumes.json')
man = json.load(open(man_path)) if os.path.exists(man_path) else {}
man[cid] = spec; json.dump(man, open(man_path, 'w'), indent=1)
print(json.dumps(spec), 'fit', round(lim, 3))
