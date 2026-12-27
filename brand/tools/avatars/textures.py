"""python textures.py WORKDIR : paints the pictures that render.py wraps onto the models."""
import sys, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont
W = Path(sys.argv[1]); ROOT = Path(__file__).resolve().parents[3]; S = 1024
rnd = np.random.default_rng(7)

# The arena behind everything: soft, out-of-focus lights over near-black.
bg = Image.new('RGB', (S, S), (5, 6, 12))
haze = Image.new('RGB', (S, S)); d = ImageDraw.Draw(haze)
d.ellipse((-200, 80, 620, 900), fill=(95, 8, 20)); d.ellipse((480, 0, 1250, 800), fill=(10, 32, 92))
bg = Image.fromarray(np.clip(np.asarray(bg, int) + np.asarray(haze.filter(ImageFilter.GaussianBlur(170)), int), 0, 255).astype('uint8'))
for n, r0, r1, soft, k in ((26, 9, 20, 5, .34), (12, 30, 62, 9, .17)):
    lay = Image.new('RGB', (S, S)); d = ImageDraw.Draw(lay)
    for _ in range(n):
        x, y, r = rnd.uniform(0, S), rnd.triangular(0, 300, 860), rnd.uniform(r0, r1)
        c = [(255, 190, 120), (255, 225, 190), (255, 80, 60) if x < S / 2 else (110, 160, 255)][rnd.integers(3)]
        c = tuple(int(v * k * rnd.uniform(.4, 1)) for v in c); d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    bg = Image.fromarray(np.clip(np.asarray(bg, int) + np.asarray(lay.filter(ImageFilter.GaussianBlur(soft)), int), 0, 255).astype('uint8'))
bg.save(W / 'bg.png')

# Lucha mask, seen straight on: colours, and a height map for the raised trim.
c = Image.new('RGB', (S, S), (120, 3, 12)); h = Image.new('L', (S, S), 0); m = Image.new('L', (S, S), 0)
def both(pts, **k): return [pts, [(S - x, y) for x, y in pts]]
def smooth(pts, n=14):
    P = np.array(pts, float); out = []
    for i in range(len(P)):
        a, b, e, f = P[i - 1], P[i], P[(i + 1) % len(P)], P[(i + 2) % len(P)]
        for t in np.linspace(0, 1, n, endpoint=False): out.append(tuple(.5 * (2 * b + (e - a) * t + (2 * a - 5 * b + 4 * e - f) * t * t + (3 * b - a - 3 * e + f) * t ** 3)))
    return out
def patch(pts, col, trim, w, metal=0):
    for im, f in ((c, col), (h, 150), (m, metal)):
        ImageDraw.Draw(im).polygon(pts, fill=f)
    for im, f in ((c, trim), (h, 255), (m, 255)):
        ImageDraw.Draw(im).line(pts + pts[:2], fill=f, width=w, joint='curve')
GOLD, SILVER, BLACK = (214, 150, 48), (205, 208, 216), (6, 6, 9)
patch([(512, 60), (548, 235), (668, 90), (650, 262), (800, 190), (716, 330), (880, 366), (700, 400), (590, 398), (540, 470), (512, 610), (484, 470), (434, 398), (324, 400), (144, 366), (308, 330), (224, 190), (374, 262), (356, 90), (476, 235)], SILVER, GOLD, 13, 200)
eye = smooth([(566, 505), (640, 440), (742, 432), (800, 470), (752, 548), (660, 572), (596, 556)])
for e in both(eye): patch(e, BLACK, GOLD, 22)
patch(smooth([(512, 716), (590, 704), (652, 742), (612, 820), (512, 846), (412, 820), (372, 742), (434, 704)]), BLACK, GOLD, 22)
for s in both([(800, 640), (905, 560), (870, 690), (930, 760), (800, 742), (700, 850), (742, 720)]): patch(s, SILVER, GOLD, 10, 200)
c.filter(ImageFilter.GaussianBlur(1)).save(W / 'mask.png'); h.filter(ImageFilter.GaussianBlur(4)).save(W / 'mask_h.png'); m.filter(ImageFilter.GaussianBlur(1)).save(W / 'mask_m.png')

# Referee stripes, and WRW as white paint for the pad and the chair.
st = Image.new('RGB', (S, S), (225, 225, 222)); d = ImageDraw.Draw(st)
for x in range(0, S, 204): d.rectangle((x, 0, x + 102, S), fill=(9, 9, 11))
st.filter(ImageFilter.GaussianBlur(1)).save(W / 'stripes.png')
logo = Image.open(ROOT / 'brand/wrw/wrw-mark.png').convert('RGBA'); logo = logo.crop(logo.getbbox())
# The render washes purple out, so it goes in deeper. The canvas is the shape the models expect, with room at the sides.
rgb = np.asarray(logo.convert('RGB')).astype(float) / 255; purple = np.clip((rgb[..., 2:] - rgb[..., 1:2]) * 3, 0, 1)
rgb = rgb * (1 - purple) + rgb * (.85, .45, .92) * purple
logo = Image.merge('RGBA', (*Image.fromarray((rgb * 255).astype('uint8')).split(), logo.getchannel('A')))
w = round(logo.width * 1.07); pad = Image.new('RGBA', (w, round(w * 810 / 1420))); pad.paste(logo, ((w - logo.width) // 2, (pad.height - logo.height) // 2)); pad.save(W / 'logo.png')
f = ImageFont.truetype(str(ROOT / 'brand/fonts/Anton-Regular.ttf'), 420); p = Image.new('RGBA', (S, 512), (255, 255, 255, 0))
a = Image.new('L', (S, 512), 0); ImageDraw.Draw(a).text((S / 2, 256), 'WRW', font=f, fill=255, anchor='mm')
wear = Image.fromarray((np.clip(np.asarray(Image.fromarray((rnd.random((128, 256)) * 255).astype('uint8')).resize((S, 512), Image.BICUBIC), float) / 255 * 3 - .35, 0, 1) * 255).astype('uint8'))
a = Image.fromarray((np.asarray(a, float) * np.asarray(wear, float) / 255).astype('uint8')); p.putalpha(a); p.save(W / 'paint.png')

# Dark planks for the bell's board.
g = np.zeros((S, S)); yy, xx = np.mgrid[0:S, 0:S] / S
low = np.asarray(Image.fromarray((rnd.random((5, 24)) * 255).astype('uint8')).resize((S, S), Image.BICUBIC), float) / 255
fine = np.asarray(Image.fromarray((rnd.random((14, 420)) * 255).astype('uint8')).resize((S, S), Image.BICUBIC), float) / 255
g = .5 + .5 * np.sin((xx * 34 + low * 9 + .6 * np.sin(yy * 5)) * 2.1); g = .55 * g + .45 * fine
seam = np.minimum.reduce([abs(xx - k) for k in (.25, .5, .75)]) < .003
w = np.array([92, 40, 17]) * (.42 + .75 * g[..., None]); w[seam] = (8, 4, 2); Image.fromarray(np.clip(w, 0, 255).astype('uint8')).save(W / 'wood.png')
belt = Image.open(ROOT / 'brand/wrw/title-belt.png').convert('RGBA'); belt.save(W / 'belt.png')

# The Manager's plaid jacket.
pl = np.zeros((512, 512, 3)); pl[:] = (18, 92, 104)
for ax in (0, 1):
    for at, wide, col, k in ((40, 120, (8, 40, 52), .62), (200, 26, (240, 120, 24), .72), (250, 26, (240, 120, 24), .72), (380, 12, (250, 214, 120), .8)):
        s_ = [slice(None)] * 2; s_[ax] = slice(at, at + wide); pl[tuple(s_)] = pl[tuple(s_)] * (1 - k) + np.array(col) * k
Image.fromarray(pl.astype('uint8')).save(W / 'plaid.png')

# What Darkstar is typing, for the lenses.
co = Image.new('RGB', (S, 640), (7, 2, 16)); d = ImageDraw.Draw(co); f = ImageFont.truetype(str(ROOT / 'brand/fonts/Anton-Regular.ttf'), 150)
for k, (t, y) in enumerate((('> WHOAMI', 60), ('DARKSTAR', 250))): d.text((70, y), t, font=f, fill=((150, 90, 255), (225, 200, 255))[k])
d.rectangle((70, 470, 150, 585), fill=(170, 90, 255))
for y in range(0, 640, 16): d.line((0, y, S, y), fill=(4, 1, 9), width=4)
co.save(W / 'code.png')

# Silas Crowe's royal flush, and the chart on Carter Kingsley's phone.
for i, t in enumerate(('10', 'J', 'Q', 'K', 'A')):
    cd = Image.new('RGBA', (400, 584), (244, 240, 230, 255)); d = ImageDraw.Draw(cd); red = (170, 8, 20)
    f = ImageFont.truetype(str(ROOT / 'brand/fonts/Anton-Regular.ttf'), 120); d.text((26, 10), t, font=f, fill=red)
    def heart(x, y, r): d.ellipse((x - r, y - r, x, y), fill=red); d.ellipse((x, y - r, x + r, y), fill=red); d.polygon([(x - r * .97, y - r * .34), (x + r * .97, y - r * .34), (x, y + r)], fill=red)
    heart(72, 220, 42); heart(230, 380, 120); cd.save(W / f'card{i}.png')
ch = Image.new('RGBA', (400, 880), (4, 20, 14, 255)); d = ImageDraw.Draw(ch); y = [700, 640, 670, 540, 560, 420, 440, 260, 180]
d.line([(20 + 45 * i, v) for i, v in enumerate(y)], fill=(40, 255, 130), width=26, joint='curve'); d.polygon([(400, 120), (300, 170), (385, 240)], fill=(40, 255, 130)); ch.save(W / 'chart.png')
