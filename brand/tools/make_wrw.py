"""Draws the WRW brand set (Workrate Report Wrestling) in one metal finish.

    python brand/tools/make_wrw.py [logo] [icons] [og] [belt] [avatars] [name ...]

Needs numpy, opencv-python and Pillow. No arguments = everything.
Masters go to brand/wrw/, site files to public/. Every shape is drawn here;
nothing is traced from a real promotion's logo or belt.
"""
import re
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT, PUB = ROOT / 'brand/wrw', ROOT / 'public'
LETTERS = str(ROOT / 'brand/fonts/SquadaOne-Regular.ttf')
SMALL = str(ROOT / 'brand/fonts/SairaExtraCondensed-Black.ttf')
NAVY = '#060816'

rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
mix = lambda a, b, t: a * (1 - t[..., None]) + b * t[..., None]


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# fill light, fill mid, fill deep, sheen, bevel shadow, bevel light
METAL = {
    'silver': ('#f4f5fd', '#a4abd2', '#6f79b3', '#ffffff', '#747bb0', '#ffffff'),
    'red': ('#ff4a55', '#b80d28', '#5e0416', '#ff9a94', '#4a0211', '#ffc0b8'),
    'gold': ('#ffe08a', '#d08a26', '#8d4d10', '#fff3c4', '#6e3a08', '#fff3c9'),
    'dark': ('#3b4168', '#191c36', '#0c0e1f', '#7780b8', '#060713', '#9aa4e0'),
}


class Art:
    """A canvas measured in units, drawn at `s` pixels per unit."""

    def __init__(self, w, h, s):
        self.w, self.h, self.s = w, h, s
        self.H, self.W = int(h * s), int(w * s)
        y, x = np.mgrid[0:self.H, 0:self.W].astype(np.float32) / s
        self.x, self.y = x, y
        self.rgb = np.zeros((self.H, self.W, 3), np.float32)
        self.a = np.zeros((self.H, self.W), np.float32)
        self.add = np.zeros((self.H, self.W, 3), np.float32)

    # ---- shapes (all return an 8-bit mask)
    def poly(self, *shapes, holes=()):
        m = np.zeros((self.H, self.W), np.uint8)
        fix = lambda p: [np.round(np.array(p, np.float64) * self.s * 16).astype(np.int32)]
        for p in shapes:
            cv2.fillPoly(m, fix(p), 255, cv2.LINE_AA, 4)
        for p in holes:
            z = np.zeros_like(m)
            cv2.fillPoly(z, fix(p), 255, cv2.LINE_AA, 4)
            m = np.minimum(m, 255 - z)
        return m

    def path(self, *ds, holes=()):
        return self.poly(*[curve(d) for d in ds], holes=[curve(d) for d in holes])

    def oval(self, cx, cy, rx, ry=None, rot=0):
        t = np.linspace(0, 2 * np.pi, 160, endpoint=False)
        ry = ry or rx
        c, s = np.cos(np.radians(rot)), np.sin(np.radians(rot))
        px, py = rx * np.cos(t), ry * np.sin(t)
        return self.poly(np.stack([cx + px * c - py * s, cy + px * s + py * c], 1))

    def bar(self, x0, y0, x1, y1, w, w1=None, round_=True):
        """A straight bar, `w` wide at the start and `w1` at the end."""
        w1 = w1 or w
        d = np.array([x1 - x0, y1 - y0], float)
        n = np.array([-d[1], d[0]]) / np.hypot(*d)
        a, b = np.array([x0, y0]), np.array([x1, y1])
        m = self.poly([a + n * w / 2, b + n * w1 / 2, b - n * w1 / 2, a - n * w / 2])
        return np.maximum.reduce([m, self.oval(x0, y0, w / 2), self.oval(x1, y1, w1 / 2)]) if round_ else m

    def box(self, x0, y0, x1, y1, r=0):
        if not r:
            return self.poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
        c = [(x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)]
        return self.poly([(cx + r * np.cos(np.radians(a + t)), cy + r * np.sin(np.radians(a + t)))
                          for cx, cy, a in c for t in range(0, 91, 9)])

    def glyph(self, ch, x0, y0, x1, y1, font=LETTERS):
        t = ImageFont.truetype(font, 900)
        im = Image.new('L', (1800, 1500))
        ImageDraw.Draw(im).text((300, 100), ch, font=t, fill=255)
        g = np.array(im.crop(im.getbbox()))
        h, w = g.shape
        m = cv2.getAffineTransform(np.float32([[0, 0], [w, 0], [0, h]]), np.float32([[x0, y0], [x1, y0], [x0, y1]]) * self.s)
        return cv2.warpAffine(g, m, (self.W, self.H), flags=cv2.INTER_AREA)

    # ---- distance helpers
    def inside(self, m):
        return cv2.distanceTransform((m > 127).astype(np.uint8), cv2.DIST_L2, 5) / self.s

    def outside(self, m):
        return cv2.distanceTransform((m <= 127).astype(np.uint8), cv2.DIST_L2, 5) / self.s

    def inset(self, m, by):
        return (np.clip((self.inside(m) - by) * self.s + .5, 0, 1) * 255).astype(np.uint8)

    def blur(self, a, r):
        k = 8 if r * self.s > 40 else 4 if r * self.s > 12 else 1
        if k == 1:
            return cv2.GaussianBlur(a, (0, 0), r * self.s)
        small = cv2.resize(a, (self.W // k, self.H // k), interpolation=cv2.INTER_AREA)
        return cv2.resize(cv2.GaussianBlur(small, (0, 0), r * self.s / k), (self.W, self.H), interpolation=cv2.INTER_CUBIC)

    # ---- paint
    def over(self, col, a):
        a = np.clip(a, 0, 1).astype(np.float32)
        self.rgb = self.rgb * (1 - a[..., None]) + col * a[..., None]
        self.a = self.a + (1 - self.a) * a

    def halo(self, m, grow, col):
        self.over(rgb(col), np.clip(grow + .5 - self.outside(m), 0, 1))

    def glow(self, m, col='#ff2338', core='#ff9d92', k=1.0, solid=True):
        a = (m / 255.).astype(np.float32)
        for r, w in ((4, .5), (13, .40), (34, .28), (70, .15)):
            self.add += self.blur(a, r)[..., None] * rgb(col) * w * k
        if solid:
            self.over(mix(np.broadcast_to(rgb(col), a.shape + (3,)), rgb(core), np.clip(self.blur(a, 2) ** 2, 0, 1)), a)

    def shadow(self, m, dy=16, r=16, k=.75):
        a = self.blur(np.roll(m, int(dy * self.s), 0).astype(np.float32) / 255, r)
        self.over(rgb('#020309'), a * k)

    def extrude(self, m, depth, vp, near, far, n):
        """Solid sides falling back toward a vanishing point."""
        for i in range(n, 0, -1):
            k = 1 - depth * i / n
            t = np.float32([[k, 0, vp[0] * self.s * (1 - k)], [0, k, vp[1] * self.s * (1 - k)]])
            self.over(rgb(near) * (1 - i / n) + rgb(far) * (i / n), cv2.warpAffine(m, t, (self.W, self.H)) / 255.)

    def metal(self, m, kind='silver', bw=12, gold=None, dome=False):
        """Fill a mask with metal. `dome` rounds the whole shape instead of bevelling its edge."""
        ys, xs = np.where(m > 8)
        if not len(ys):
            return
        y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
        sl = (slice(max(0, y0 - 6), y1 + 6), slice(max(0, x0 - 6), x1 + 6))
        q, X, Y = m[sl], self.x[sl], self.y[sl]
        d = cv2.distanceTransform((q > 127).astype(np.uint8), cv2.DIST_L2, 5) / self.s
        v, u = (Y - y0 / self.s) / ((y1 - y0) / self.s), (X - x0 / self.s) / ((x1 - x0) / self.s)
        t = np.clip(.72 * v + .28 * u, 0, 1)
        P = [rgb(c) for c in METAL[kind]]
        full = lambda c: np.broadcast_to(c, X.shape + (3,))
        sweep = np.exp(-((t - .40) / .085) ** 2) + .5 * np.exp(-((t - .55) / .03) ** 2)
        f = mix(full(P[0]), P[1], smooth(0, .78, t))
        f = mix(f, P[2], smooth(.7, 1.08, t) * .85)
        f = mix(f, P[3], np.clip(sweep * (.25 if dome else .6), 0, 1))
        g = np.zeros_like(t)
        if gold is not None:
            g = gold(X, Y).astype(np.float32)
            gf = mix(full(rgb('#ffd273')), rgb('#d08a2c'), smooth(0, 1.05, v))
            f = mix(f, mix(gf, rgb('#fff2bf'), np.clip(sweep * .45, 0, 1)), g)
        if dome:
            r = np.clip(1 - d / bw, 0, 1)
            z = cv2.GaussianBlur(np.where(q > 127, np.sqrt(np.clip(1 - r * r, 0, 1)) * bw, 0).astype(np.float32), (0, 0), max(1., bw * self.s * .06))
            gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3) * self.s / 8, cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3) * self.s / 8
            nz = 1 / np.sqrt(gx * gx + gy * gy + 1)
            lit = np.clip((gx * .42 + gy * .72 + .56) * nz, 0, 1)
            col = mix(f, P[4], np.clip(.95 - lit * 1.15, 0, 1))
            col = mix(col, P[5], np.clip(lit - .72, 0, 1) * 1.1 + np.clip(lit, 0, 1) ** 40 * .8)
            col = mix(col, P[3], np.clip(1 - np.abs(nz - .34) / .12, 0, 1) * np.clip(-gy, 0, 1) * .45)  # rim light
        else:
            z = cv2.GaussianBlur(np.where(q > 127, d, 0).astype(np.float32), (0, 0), 2.0)
            gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3), cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3)
            lit = (gx * .42 + gy * .9) / (np.sqrt(gx * gx + gy * gy) + 1e-6)
            hi, lo = mix(full(P[5]), rgb('#ffedb0'), g), mix(full(P[4]), rgb('#6e3a0a'), g)
            edge = np.where(lit[..., None] > 0, mix(f, hi, np.clip(lit * 1.05, 0, 1)), mix(f, lo, np.clip(-lit, 0, 1)))
            col = mix(f, edge, np.clip(bw - d + .5, 0, 1))
            col = mix(col, hi, np.clip(1 - np.abs(d - bw) / 1.2, 0, 1) * (.2 + .55 * np.clip(lit, 0, 1)))
            col = mix(col, hi, np.clip(1 - np.abs(d - 1.5) / 1.4, 0, 1) * (.25 + .7 * np.clip(lit + .3, 0, 1)))
        a = (q / 255.).astype(np.float32)
        self.rgb[sl] = self.rgb[sl] * (1 - a[..., None]) + col * a[..., None]
        self.a[sl] = self.a[sl] + (1 - self.a[sl]) * a

    def part(self, m, kind='silver', bw=14, dome=False, gap=9, rim=None):
        """One piece of an object: a dark gap around it, then its metal."""
        if rim:
            self.halo(m, gap + 5, rim)
        self.halo(m, gap, NAVY)
        self.metal(m, kind, bw, dome=dome)

    def text(self, t, cx, cy, h, col='#ffffff', track=.12, font=SMALL):
        f = ImageFont.truetype(font, int(h * self.s * 1.4))
        im = Image.new('L', (self.W, self.H))
        d = ImageDraw.Draw(im)
        w = [d.textlength(c, font=f) for c in t]
        tr = track * h * self.s
        x = cx * self.s - (sum(w) + tr * (len(t) - 1)) / 2
        b = d.textbbox((0, 0), 'H', font=f)
        for c, k in zip(t, w):
            d.text((x, cy * self.s - (b[1] + b[3]) / 2), c, font=f, fill=255)
            x += k + tr
        self.over(rgb(col), np.array(im) / 255.)

    def image(self):
        g = self.add.max(-1)
        a = np.clip(self.a + g * (1 - self.a), 0, 1)
        c = np.clip(self.rgb + self.add, 0, 1) / np.maximum(a, 1e-4)[..., None]
        return Image.fromarray((np.clip(np.dstack([c, a]), 0, 1) * 255).astype(np.uint8), 'RGBA')


def curve(d):
    """Points along an SVG-style path (absolute M, L, Q and C only)."""
    tok = re.findall(r'[MLQC]|-?[\d.]+', d)
    pts, i, cmd = [], 0, None
    while i < len(tok):
        if tok[i] in 'MLQC':
            cmd = tok[i]
            i += 1
        k = {'M': 1, 'L': 1, 'Q': 2, 'C': 3}[cmd]
        p = [(float(tok[i + 2 * j]), float(tok[i + 2 * j + 1])) for j in range(k)]
        i += 2 * k
        if k == 1:
            pts.append(p[0])
            continue
        start = pts[-1]
        for s in np.linspace(0, 1, 40)[1:]:
            q = [start] + p
            while len(q) > 1:
                q = [((1 - s) * a[0] + s * b[0], (1 - s) * a[1] + s * b[1]) for a, b in zip(q, q[1:])]
            pts.append(q[0])
    return pts


def star(cx, cy, r, inner=.42):
    return [(cx + (r if i % 2 == 0 else r * inner) * np.sin(i * np.pi / 5), cy - (r if i % 2 == 0 else r * inner) * np.cos(i * np.pi / 5)) for i in range(10)]


mirror = lambda pts, w=1000: [(w - x, y) for x, y in pts]
fit = lambda im, size: im.resize(size, Image.LANCZOS)


# ---- the logo -------------------------------------------------------------
def logo():
    """Tall ends, deep red sides, a red R and one glowing cut."""
    A = Art(1600, 1000, 2)
    box = [A.glyph('W', 130, 0, 590, 100), A.glyph('R', 614, 0, 986, 100), A.glyph('W', 1010, 0, 1470, 100)]
    u = np.clip(np.abs(A.x - 800) / 670, 0, 1.1)
    top, bot = 300 - 190 * u ** 1.7, 640 + 130 * u ** 1.7
    warp = lambda m: cv2.remap(m, (A.x * A.s).astype(np.float32), ((A.y - top) / (bot - top) * 100 * A.s).astype(np.float32), cv2.INTER_LINEAR)
    w1, r, w2 = (warp(m) for m in box)
    allm = np.maximum.reduce([w1, r, w2])
    cut = A.poly([(60, 600), (1540, 392), (1540, 408), (60, 618)])
    A.halo(allm, 14, NAVY)
    A.extrude(cv2.dilate(allm, np.ones((13, 13), np.uint8)), .17, (800, 1250), '#c01030', '#2a0512', 150)
    A.halo(allm, 7, NAVY)
    gold = lambda X, Y: smooth(430, 700, Y)
    w1, r, w2 = (np.minimum(m, 255 - cut) for m in (w1, r, w2))
    A.metal(w1, gold=gold)
    A.metal(r, 'red', 13)
    A.metal(w2, gold=gold)
    A.glow(A.poly([(10, 616), (800, 496), (1590, 390), (800, 511)]), k=.8)
    return fit(A.image(), (1600, 1000))


def make_logo():
    mark = logo()

    def named(col):
        T = Art(1600, 1000, 2)
        T.text('WORKRATE REPORT WRESTLING', 800, 935, 44, col, .6)
        im = mark.copy()
        im.alpha_composite(fit(T.image(), im.size))
        return im
    full, light = named('#ffffff'), named('#14162a')
    full.save(OUT / 'wrw-logo.png', optimize=True)
    light.save(OUT / 'wrw-logo-for-light.png', optimize=True)
    mark = mark.crop((90, 80, 1510, 890))
    mark.save(OUT / 'wrw-mark.png', optimize=True)
    fit(mark, (420, 240)).save(PUB / 'brand/wrw-mark.webp', quality=88, method=6)
    full.crop((60, 70, 1540, 990)).resize((740, 460), Image.LANCZOS).save(PUB / 'brand/wrw-logo.webp', quality=86, method=6)


# ---- square art -----------------------------------------------------------
def tile(s=1):
    """Dark arena square with a red light behind the subject."""
    A = Art(1000, 1000, s)
    r = np.hypot((A.x - 500) / 620, (A.y - 470) / 620)
    A.over(mix(np.broadcast_to(rgb('#4a0d22'), A.x.shape + (3,)), rgb('#080a17'), smooth(0, .95, r)), np.ones_like(A.x))
    beam = np.clip(1 - np.abs((A.x - 500) - (A.y + 200) * .42) / (40 + A.y * .13), 0, 1) + np.clip(1 - np.abs((A.x - 500) + (A.y + 200) * .42) / (40 + A.y * .13), 0, 1)
    A.add += (beam * smooth(900, 0, A.y) * .13)[..., None] * rgb('#ff5a6a')
    return A


def big_w(A, x0=110, y0=190, x1=890, y1=800, cut=True):
    w = A.glyph('W', x0, 0, x1, 100)
    u = np.clip(np.abs(A.x - 500) / 390, 0, 1.2)
    h = y1 - y0
    top, bot = y0 + h * .17 * (1 - u ** 1.6), y1 - h * .1 * (1 - u ** 1.6)
    w = cv2.remap(w, (A.x * A.s).astype(np.float32), ((A.y - top) / (bot - top) * 100 * A.s).astype(np.float32), cv2.INTER_LINEAR)
    A.halo(w, 24, NAVY)
    A.extrude(cv2.dilate(w, np.ones((9, 9), np.uint8)), .13, (500, 1150), '#d01436', '#2a0512', 80)
    A.halo(w, 10, NAVY)
    if cut:
        w = np.minimum(w, 255 - A.poly([(0, 600), (1000, 430), (1000, 462), (0, 632)]))
    A.metal(w, bw=22, gold=lambda X, Y: smooth(y0 + h * .5, y1, Y))
    if cut:
        A.glow(A.poly([(0, 618), (500, 519), (1000, 446), (500, 543)]), k=.9)


def make_icons():
    A = tile()
    big_w(A)
    im = A.image().convert('RGB')
    im.save(OUT / 'icon-1000.png', optimize=True)
    fit(im, (180, 180)).save(PUB / 'apple-touch-icon.png', optimize=True)
    fit(im, (192, 192)).save(PUB / 'favicon-192.png', optimize=True)
    # Tiny sizes: no cut, tighter crop, transparent corners left dark for contrast.
    B = tile()
    big_w(B, 40, 130, 960, 860, cut=False)
    fit(B.image().convert('RGB'), (32, 32)).save(PUB / 'favicon-32.png', optimize=True)


def make_og():
    A = Art(1200, 630, 2)
    r = np.hypot((A.x - 600) / 640, (A.y - 270) / 420)
    A.over(mix(np.broadcast_to(rgb('#560f28'), A.x.shape + (3,)), rgb('#070914'), smooth(0, 1, r)), np.ones_like(A.x))
    for cx, lean in ((140, .5), (420, .2), (780, -.2), (1060, -.5)):
        b = np.clip(1 - np.abs(A.x - cx - A.y * lean) / (14 + A.y * .13), 0, 1) * smooth(560, 0, A.y)
        A.add += (b * .16)[..., None] * rgb('#ff7a86')
    im = A.image()
    mark = Image.open(OUT / 'wrw-mark.png')
    mark = fit(mark, (1520, 868))
    im.alpha_composite(mark, (440, 40))
    B = Art(1200, 630, 2)
    B.text('WORKRATE REPORT WRESTLING', 600, 497, 38, '#ffffff', .46)
    B.text('BY A FAN. FOR THE FANS. SINCE 1980.', 600, 563, 25, '#ffcf6b', .34)
    im.alpha_composite(B.image())
    fit(im, (1200, 630)).convert('RGB').save(PUB / 'brand/og-card.png', optimize=True)


# ---- the belt -------------------------------------------------------------
def belt(A, cx=500, cy=500, k=1.0):
    p = lambda pts: [(cx + x * k, cy + y * k) for x, y in pts]
    strap = A.poly(p(curve('M-440 -70 Q-220 -118 0 -118 Q220 -118 440 -70 L440 74 Q220 122 0 122 Q-220 122 -440 74 L-440 -70')))
    A.shadow(strap, 26, 22)
    A.part(strap, 'dark', 12 * k, gap=10 * k)
    for sx in (-1, 1):
        for x, w, h in ((345, 58, 74), (232, 50, 92)):
            q = [(sx * (x + a * w), b * h) for a, b in ((-1, -.62), (-.55, -1), (.55, -1), (1, -.62), (1, .62), (.55, 1), (-.55, 1), (-1, .62))]
            m = A.poly(p(q))
            A.part(m, 'gold', 11 * k, gap=7 * k)
            A.part(A.inset(m, 24 * k), 'red', 9 * k, gap=3 * k)
    plate = curve('M0 -236 L70 -196 L150 -206 L176 -120 L214 -60 L196 0 L214 60 L176 124 L142 204 L70 206 L0 256 L-70 206 L-142 204 L-176 124 L-214 60 L-196 0 L-214 -60 L-176 -120 L-150 -206 L-70 -196')
    m = A.poly(p(plate))
    A.part(m, 'gold', 18 * k, gap=13 * k)
    A.part(A.inset(m, 36 * k), 'dark', 8 * k, gap=4 * k)
    A.part(A.poly(p(star(0, -118, 46))), 'gold', 10 * k, gap=5 * k)
    w = A.glyph('W', cx - 128 * k, cy - 60 * k, cx + 128 * k, cy + 122 * k)
    A.halo(w, 12 * k, '#e01233')
    A.halo(w, 6 * k, NAVY)
    A.metal(w, 'silver', 10 * k)


def make_belt():
    A = Art(1000, 600, 1)
    belt(A, 500, 296, 1.1)
    im = A.image()
    im.save(OUT / 'belt.png', optimize=True)
    fit(im.crop(im.getbbox()), (192, 108)).save(PUB / 'brand/belt.webp', quality=88, method=6)


# ---- member avatars -------------------------------------------------------
def av_belt(A):
    belt(A, 500, 495, 1.04)


def av_mask(A):
    face = curve('M500 120 C690 120 800 250 800 440 C800 560 770 680 700 780 C650 850 580 890 500 890 C420 890 350 850 300 780 C230 680 200 560 200 440 C200 250 310 120 500 120')
    m = A.poly(face)
    A.shadow(m, 26, 24)
    A.halo(m, 18, '#e01233')
    A.part(m, 'red', 90, dome=True, gap=10)
    flame = curve('M500 118 L548 250 L640 176 L628 300 L752 290 L664 392 L800 440 L664 452 Q590 420 540 470 L500 590 L460 470 Q410 420 336 452 L200 440 L336 392 L248 290 L372 300 L360 176 L452 250')
    A.part(np.minimum(A.poly(flame), A.inset(m, 6)), 'silver', 13, gap=6)
    for f in (lambda p: p, mirror):
        eye = f(curve('M560 500 Q640 420 742 470 Q726 570 640 580 Q576 574 560 500'))
        e = A.poly(eye)
        A.part(e, 'gold', 12, gap=7)
        A.over(rgb('#05060f'), A.inset(e, 22) / 255.)
        A.glow(A.oval(*((648, 516) if f is not mirror else (352, 516)), 13, 9), k=.5)
    mouth = A.poly(curve('M396 706 Q500 656 604 706 Q590 800 500 806 Q410 800 396 706'))
    A.part(mouth, 'gold', 12, gap=7)
    A.over(rgb('#05060f'), A.inset(mouth, 22) / 255.)
    A.part(A.poly([(500, 612), (530, 660), (500, 690), (470, 660)]), 'gold', 9, gap=5)


def av_bell(A):
    board = A.path('M150 210 L210 150 L790 150 L850 210 L850 850 L790 910 L210 910 L150 850')
    A.shadow(board, 26, 22)
    A.part(board, 'dark', 20, gap=12)
    for x in (215, 785):
        for y in (215, 845):
            A.part(A.oval(x, y, 24), 'silver', 22, dome=True, gap=5)
    bell = A.oval(500, 540, 292)
    A.shadow(bell, 26, 20)
    A.halo(bell, 20, '#e01233')
    A.part(bell, 'gold', 120, dome=True, gap=11)
    ring = np.minimum(A.oval(500, 540, 196), 255 - A.oval(500, 540, 178))
    A.over(rgb('#7a430c'), ring / 255. * .55)
    A.part(A.oval(500, 540, 62), 'silver', 58, dome=True, gap=9)
    A.over(rgb('#1a1d38'), A.bar(476, 556, 524, 524, 12) / 255.)
    handle = A.bar(955, 95, 700, 350, 44)
    A.shadow(handle, 20, 14)
    A.part(handle, 'silver', 22, dome=True)
    head = A.bar(590, 262, 760, 432, 128)
    A.shadow(head, 18, 14)
    A.part(head, 'red', 56, dome=True, gap=11)


def av_mic(A):
    A.shadow(A.bar(470, 540, 300, 870, 150), 22, 22)
    body = A.bar(498, 500, 320, 850, 176, 104)
    A.halo(body, 18, '#e01233')
    A.part(body, 'dark', 70, dome=True, gap=11)
    head = A.oval(600, 300, 212)
    A.halo(head, 18, '#e01233')
    A.part(head, 'silver', 205, dome=True, gap=11)
    u, v = (A.x - A.y) * .7071, (A.x + A.y) * .7071
    for w in (u, v):
        line = np.clip(1.6 - np.abs((w % 34) - 17) / 3.2, 0, 1) * (A.inset(head, 8) / 255.)
        A.over(rgb('#20244a'), line * .62)
    A.part(A.bar(405, 372, 640, 492, 62), 'gold', 31, dome=True)
    A.part(A.bar(436, 590, 470, 607, 62), 'red', 30, dome=True, gap=6)


def av_chair(A):
    legs = [A.bar(330, 560, 690, 900, 40), A.bar(670, 560, 310, 900, 40)]
    A.shadow(np.maximum(*legs), 20, 18)
    for m in legs:
        A.part(m, 'silver', 20, dome=True)
    A.part(A.bar(405, 760, 595, 760, 28), 'silver', 14, dome=True, gap=6)
    frame = A.path('M268 610 L250 170 Q250 100 320 100 L680 100 Q750 100 750 170 L732 610 L684 610 L700 180 Q700 150 670 150 L330 150 Q300 150 300 180 L316 610')
    A.halo(frame, 18, '#e01233')
    A.part(frame, 'silver', 22, dome=True, gap=10)
    A.part(A.path('M306 176 Q500 140 694 176 L686 420 Q500 388 314 420'), 'red', 16, gap=8)
    w = A.glyph('W', 412, 214, 588, 356)
    A.halo(w, 7, NAVY)
    A.metal(w, 'silver', 10)
    A.part(A.path('M238 540 Q500 500 762 540 L820 640 Q500 690 180 640'), 'silver', 20, gap=11)
    A.part(A.path('M296 562 Q500 534 704 562 L738 618 Q500 650 262 618'), 'dark', 8, gap=2)


def av_ropes(A):
    post = [A.box(x, 130, x + 104, 890, 20) for x in (150, 746)]
    for m in post:
        A.shadow(m, 18, 18)
    for y, kind in ((290, 'red'), (490, 'silver'), (690, 'gold')):
        r = A.path(f'M150 {y - 27} Q500 {y + 13} 850 {y - 27} L850 {y + 27} Q500 {y + 67} 150 {y + 27}')
        A.shadow(r, 16, 12)
        A.part(r, kind, 27, dome=True)
        twist = np.clip(1.4 - np.abs(((A.x + A.y * .9) % 46) - 23) / 4, 0, 1) * (r / 255.)
        A.over(rgb('#0a0c1c'), twist * .42)
    for i, m in enumerate(post):
        A.halo(m, 17, '#e01233')
        A.part(m, 'silver', 52, dome=True, gap=10)
        x = (202, 798)[i]
        A.part(A.oval(x, 126, 62, 40), 'gold', 38, dome=True)
        for y in (285, 485, 685):
            A.part(A.box(x - 66, y - 38, x + 66, y + 38, 14), 'dark', 14, gap=7)
            A.part(A.oval(x, y, 19), 'gold', 18, dome=True, gap=3)


def av_boots(A):
    boot = curve('M300 110 Q440 84 584 110 L590 470 Q606 560 720 600 Q860 648 868 770 L868 800 L286 800 Q270 640 300 480 L300 110')
    m = A.poly(boot)
    A.shadow(m, 28, 24)
    A.halo(m, 18, '#e01233')
    A.part(m, 'red', 110, dome=True, gap=11)
    A.part(np.minimum(A.path('M598 520 Q740 590 800 620 Q880 680 880 810 L660 810 Q700 640 560 560'), A.inset(m, 5)), 'silver', 14, gap=7)
    A.part(A.path('M268 790 L890 790 Q900 880 840 884 L560 884 L540 860 L440 860 L420 884 L300 884 Q262 880 268 790'), 'dark', 18, gap=10)
    A.part(A.path('M286 96 Q440 66 598 96 L600 176 Q440 146 286 176'), 'gold', 24, dome=True, gap=8)
    for i in range(5):
        y = 236 + i * 62
        A.part(A.bar(480, y, 578, y + 46, 20), 'silver', 10, dome=True, gap=5)
        A.part(A.bar(578, y, 480, y + 46, 20), 'silver', 10, dome=True, gap=5)
    A.part(A.poly(star(390, 420, 78)), 'gold', 15, gap=7)


def av_turnbuckle(A):
    post = A.box(415, 70, 585, 940, 18)
    A.shadow(post, 20, 20)
    A.part(post, 'silver', 80, dome=True, gap=11)
    for y in (300, 700):
        for x in (60, 940):
            A.part(A.bar(500, y, x, y - 10, 40), ('gold' if y > 500 else 'silver'), 20, dome=True, gap=8)
    pad = A.path('M270 210 Q500 160 730 210 Q790 220 792 290 Q812 500 792 710 Q790 780 730 790 Q500 840 270 790 Q210 780 208 710 Q188 500 208 290 Q210 220 270 210')
    A.shadow(pad, 28, 24)
    A.halo(pad, 18, '#ffcf6b')
    A.part(pad, 'red', 90, dome=True, gap=12)
    w = A.glyph('W', 310, 350, 690, 650)
    A.halo(w, 13, NAVY)
    A.metal(w, 'silver', 16, gold=lambda X, Y: smooth(500, 650, Y))


def av_emblem(A):
    mark = Image.open(OUT / 'wrw-mark.png')
    k = 930 * A.s / mark.width
    A.stamp = (fit(mark, (int(mark.width * k), int(mark.height * k))), int(35 * A.s), int(235 * A.s))


def av_ladder(A):
    rails = [A.bar(360, 90, 210, 910, 54, 78), A.bar(640, 90, 790, 910, 54, 78)]
    A.shadow(np.maximum(*rails), 22, 20)
    for i in range(6):
        y = 200 + i * 126
        dx = 150 * (y - 90) / 820
        A.part(A.bar(362 - dx, y, 638 + dx, y, 34 + i * 4), 'gold', 19, dome=True, gap=8)
    for m in rails:
        A.halo(m, 17, '#e01233')
        A.part(m, 'silver', 16, gap=10)
    A.part(A.box(318, 62, 682, 126, 16), 'red', 16, gap=9)


def av_ref(A):
    shirt = curve('M360 150 Q500 240 640 150 L760 196 L910 400 L786 500 L738 436 L744 880 L256 880 L262 436 L214 500 L90 400 L240 196')
    m = A.poly(shirt)
    A.shadow(m, 26, 24)
    A.halo(m, 18, '#e01233')
    A.part(m, 'silver', 18, gap=11)
    core = A.inset(m, 16)
    for x in range(290, 760, 116):
        s = np.minimum(A.box(x, 100, x + 58, 900), core)
        A.metal(s, 'dark', 8)
    A.part(A.path('M352 146 Q500 330 648 146 L690 164 Q500 420 310 164'), 'dark', 12, gap=7)
    A.part(A.bar(500, 330, 500, 470, 12, round_=False), 'gold', 6, gap=4)
    A.part(np.maximum(A.oval(480, 540, 72), A.box(480, 470, 610, 520)), 'gold', 36, dome=True, gap=9)
    A.over(rgb('#05060f'), A.oval(480, 540, 24) / 255.)


def av_stars(A):
    for x, y, r, k in ((190, 250, 110, 'silver'), (810, 250, 110, 'silver'), (170, 745, 90, 'silver'), (830, 745, 90, 'silver')):
        A.part(A.poly(star(x, y, r)), k, 22, gap=9)
    m = A.poly(star(500, 515, 400))
    A.shadow(m, 28, 26)
    A.halo(m, 19, '#e01233')
    A.part(m, 'gold', 190, gap=11)
    A.halo(A.poly(star(500, 515, 178)), 8, NAVY)
    A.metal(A.poly(star(500, 515, 178)), 'red', 80)


AVATARS = {n[3:]: f for n, f in list(globals().items()) if n.startswith('av_')}


def make_avatar(name):
    A = tile()
    AVATARS[name](A)
    im = A.image()
    if hasattr(A, 'stamp'):
        art, x, y = A.stamp
        im.alpha_composite(art, (x, y))
    fit(im.convert('RGB'), (320, 320)).save(PUB / f'avatars/{name}.webp', quality=86, method=6)


if __name__ == '__main__':
    cv2.setNumThreads(3)
    OUT.mkdir(parents=True, exist_ok=True)
    want = sys.argv[1:] or ['logo', 'icons', 'og', 'belt', 'avatars']
    for w in want:
        if w == 'avatars':
            for n in AVATARS:
                make_avatar(n)
        elif w in AVATARS and w != 'belt':
            make_avatar(w)
        else:
            {'logo': make_logo, 'icons': make_icons, 'og': make_og, 'belt': make_belt}[w]()
