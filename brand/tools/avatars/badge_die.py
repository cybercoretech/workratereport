"""Cuts the die for a struck metal security badge: a height map plus where the gold, nickel and enamel go.

    python badge_die.py OUTDIR name "TOP WORDS" "BOTTOM WORDS" CENTER ...      (CENTER: lock, key, card or short words)

Needs numpy, OpenCV and Pillow. Run by make_badges.py.
"""
import math
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, CX, CY = 1200, 1440, 600, 730
FONT = str(Path(__file__).resolve().parents[2] / 'fonts/Anton-Regular.ttf')
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
R, A = np.hypot(xx - CX, yy - CY), np.arctan2(yy - CY, xx - CX)

def outline():
    """A classic shield: a crest with a point and two shoulders, straight sides, a long pointed foot."""
    right = [(600, 34), (640, 84), (720, 118), (820, 112), (905, 70), (960, 118), (1040, 150), (1098, 146)]
    side = [(1098, 146), (1076, 260), (1090, 420), (1106, 620), (1084, 830), (1010, 1040), (890, 1210), (740, 1330), (600, 1412)]
    def curve(P, n=26):
        P = [np.array(p, float) for p in P]; out = []
        for i in range(len(P) - 1):
            a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
            for t in np.linspace(0, 1, n, endpoint=False): out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
        return out + [P[-1]]
    half = curve(right) + curve(side)[1:]; pts = half + [np.array((W - x, y)) for x, y in half[-2:0:-1]]
    return np.array(pts, np.float32)
def fill(pts): m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.round(pts * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return m
def inside(m): return cv2.distanceTransform((m > 127).astype(np.uint8), cv2.DIST_L2, 5)
def round_edge(d, r): t = np.clip(d / r, 0, 1); return np.sqrt(1 - (1 - t) ** 2)
def smooth(m, s): return cv2.GaussianBlur(m, (0, 0), s)

def arc_words(text, size, radius, mid, cy=CY, spread=1., inward=False):
    """Words bent round a circle; `mid` is the angle in degrees of their middle."""
    f = ImageFont.truetype(FONT, size); img = np.zeros((H, W), np.uint8); gap = size * .075 * spread
    w = [f.getlength(c) + gap for c in text]; total = sum(w); at = -total / 2
    for c, k in zip(text, w):
        a = math.radians(mid) + (at + k / 2) / radius * (-1 if inward else 1); at += k
        im = Image.new('L', (size * 3, size * 3)); ImageDraw.Draw(im).text((size * 1.5, size * 1.5), c, 255, font=f, anchor='mm'); g = np.array(im)
        turn = -math.degrees(a) + (90 if inward else -90); M = cv2.getRotationMatrix2D((size * 1.5, size * 1.5), turn, 1)
        M[0, 2] += CX + radius * math.cos(a) - size * 1.5; M[1, 2] += cy + radius * math.sin(a) - size * 1.5
        img = np.maximum(img, cv2.warpAffine(g, M, (W, H), flags=cv2.INTER_CUBIC))
    return img
def fit(text, size, radius, degrees):
    f = ImageFont.truetype(FONT, size); wide = f.getlength(text) + len(text) * size * .075; room = radius * math.radians(degrees); return int(size * min(1, room / wide))
def band(cy, r0, r1, a0, a1):
    r, a = np.hypot(xx - CX, yy - cy), np.degrees(np.arctan2(yy - cy, xx - CX)); edge = np.minimum(np.minimum(r - r0, r1 - r), np.minimum(a - a0, a1 - a) * np.pi / 180 * r); return edge
def leaf(h, x, y, turn, size):
    c, s = math.cos(turn), math.sin(turn); u, v = (xx - x) * c + (yy - y) * s, -(xx - x) * s + (yy - y) * c; t = np.clip(u / size, 0, 1)
    wide = size * .23 * np.sin(np.pi * t ** .8); q = np.where((u > 0) & (u < size), 1 - (v / np.maximum(wide, .01)) ** 2, -1)
    g = np.where(q > 0, .13 * np.sqrt(np.clip(q, 0, 1)) - .035 * np.exp(-(v / 2.4) ** 2), 0); return np.maximum(h, g)

def emblem(kind):
    """What stands in the middle: a padlock, a key, a card, or words."""
    im = Image.new('L', (W, H)); g = ImageDraw.Draw(im); box = lambda a, b, c, d, r, f=255: g.rounded_rectangle((CX + a, CY + b, CX + c, CY + d), r, fill=f)
    if kind == 'lock':
        g.ellipse((CX - 60, CY - 118, CX + 60, CY + 2), fill=255); box(-60, -58, 60, 10, 0); g.ellipse((CX - 32, CY - 90, CX + 32, CY - 26), fill=0); box(-32, -58, 32, 10, 0, 0)
        box(-84, -14, 84, 108, 14); g.ellipse((CX - 17, CY + 18, CX + 17, CY + 52), fill=0); g.polygon([(CX - 8, CY + 42), (CX + 8, CY + 42), (CX + 14, CY + 82), (CX - 14, CY + 82)], fill=0)
    elif kind == 'key':
        g.ellipse((CX - 54, CY - 128, CX + 54, CY - 20), fill=255); g.ellipse((CX - 27, CY - 101, CX + 27, CY - 47), fill=0); box(-14, -30, 14, 126, 4); box(8, 86, 58, 112, 3); box(8, 44, 46, 70, 3); box(-24, -26, 24, -8, 5)
    elif kind == 'card':
        box(-122, -78, 122, 78, 16); box(-122, -44, 122, -12, 0, 0); box(-96, 12, -48, 48, 6, 0)
        for i in range(4): box(-20 + i * 32, 36, 2 + i * 32, 48, 0, 0)
    else:
        size = int(168 * min(1, 268 / (ImageFont.truetype(FONT, 168).getlength(kind) * .92))); g.text((CX, CY + 2), kind, 255, font=ImageFont.truetype(FONT, size), anchor='mm')
        return cv2.warpAffine(np.array(im), np.float32([[.92, 0, CX * .08], [0, 1, 0]]), (W, H))
    return np.array(im)

def die(top, bottom, center):
    pts = outline(); m = fill(pts); d = inside(m); body = d > 0
    dome = .30 * np.clip(1 - ((xx - CX) / 760) ** 2 - ((yy - CY) / 980) ** 2, 0, 1)
    gold = np.zeros((H, W), np.float32); enamel = np.zeros((H, W), np.float32); ink = np.zeros((H, W), np.float32)
    # rays from the seal, cut like a coin's
    saw = np.abs(((A / (2 * np.pi) * 84) % 1) - .5) * 2; long_ = np.abs(((A / (2 * np.pi) * 21) % 1) - .5) * 2
    h = .055 * saw + .035 * long_
    # laurel down both sides
    L = np.zeros((H, W), np.float32)
    for s in (-1, 1):
        for i in range(11):
            a = math.radians(52 - i * 10.4); r = 352; x, y = CX + s * r * math.cos(a), CY + r * math.sin(a); along = math.atan2(-math.cos(a), s * math.sin(a)) if s > 0 else math.atan2(-math.cos(a), -math.sin(a))
            for off in (-.55, .55): L = leaf(L, x, y, along + off, 78)
        a = np.arctan2(yy - CY, (xx - CX) * s); stem = np.where((a > math.radians(-56)) & (a < math.radians(58)), .07 * np.sqrt(np.clip(1 - ((R - 352) / 5) ** 2, 0, 1)), 0); L = np.maximum(L, stem)
    h = np.where(L > .004, .05 + L, h); gold[L > .004] = 1
    # the two banners
    for text, cy, r0, r1, a0, a1, mid, inward in ((top, 1150, 800, 940, -116.5, -63.5, -90, False), (bottom, 560, 545, 655, 60, 120, 90, True)):
        e = band(cy, r0, r1, a0, a1); on = e > 0
        plate = .13 * round_edge(e, 12) - .045 * np.clip((e - 13) / 4, 0, 1); h = np.where(on, np.maximum(plate, 0) + .07, h); gold[on] = 1
        rad = (r0 + r1) / 2; size = fit(text, int((r1 - r0) * .70), rad, a1 - a0 - 6); room = rad * math.radians(a1 - a0) * .80; wide = ImageFont.truetype(FONT, size).getlength(text); spread = float(np.clip((room - wide) / (len(text) * size * .075), 1, 3.6)); w = arc_words(text, size, rad, mid, cy, spread, inward)
        cut = smooth(w, .9).astype(np.float32) / 255; h -= .035 * cut; ink = np.maximum(ink, cut)
    # the seal: rope edge, enamel ring with raised words, a nickel middle and the letters
    seal = R < 292; rope = .17 * np.sqrt(np.clip(1 - ((R - 274) / 18) ** 2, 0, 1)) * (.80 + .20 * np.sin(A * 74 + (R - 274) / 18 * 2.0))
    ring = (R < 258) & (R > 176); s_ = np.where(R > 256, .06 + rope, .085); s_ = np.where((R <= 178) & (R > 164), .10 + .07 * np.sqrt(np.clip(1 - ((R - 171) / 7) ** 2, 0, 1)), s_)
    mid = R <= 164; s_ = np.where(mid, .075 + .012 * np.sin(R * .9) + .05 * np.clip(1 - (R / 164) ** 2, 0, 1), s_); h = np.where(seal, s_, h)
    gold[seal] = 1; gold[mid] = 0; words = np.maximum(arc_words('THE WORKRATE REPORT', 54, 217, -90, spread=1.5), arc_words('EST. 1980', 54, 217, 90, spread=1.5, inward=True)); wd = inside(words)
    enamel[ring] = 1; enamel[words > 90] = 0; h = np.where(words > 90, .105 + .035 * round_edge(wd, 5), h)
    for s in (-1, 1): dot = np.hypot(xx - CX - s * 215, yy - CY - 28); h = np.where(dot < 11, .10 + .05 * np.sqrt(np.clip(1 - (dot / 11) ** 2, 0, 1)), h); enamel[dot < 11] = 0
    lt = emblem(center); ld = inside(lt)
    h = np.where(lt > 127, .15 + .085 * round_edge(ld, 13), h); gold[lt > 127] = 1
    # the rim: a rounded edge, a groove, and a row of beads
    rim = d < 30; h = np.where(rim, .12 + .10 * np.sqrt(np.clip(1 - ((d - 15) / 15) ** 2, 0, 1)), h); h = np.where((d >= 30) & (d < 56), .015, h); gold[d < 56] = 1; gold[(d >= 30) & (d < 56)] = 0
    seg = np.linalg.norm(np.diff(np.vstack([pts, pts[:1]]), axis=0), axis=1); run = np.concatenate([[0], np.cumsum(seg)]); n = int(run[-1] / 21); P = np.vstack([pts, pts[:1]])
    gx, gy = cv2.Sobel(smooth(d, 3), cv2.CV_32F, 1, 0), cv2.Sobel(smooth(d, 3), cv2.CV_32F, 0, 1); beads = np.zeros((H, W), np.float32)
    for q in np.linspace(0, run[-1], n, endpoint=False):
        x, y = np.interp(q, run, P[:, 0]), np.interp(q, run, P[:, 1])
        for _ in range(44):
            i, j = int(np.clip(y, 0, H - 1)), int(np.clip(x, 0, W - 1)); g = math.hypot(gx[i, j], gy[i, j]) or 1
            if d[i, j] >= 43: break
            x += gx[i, j] / g; y += gy[i, j] / g
        x0, y0 = int(x), int(y); sl = np.s_[max(y0 - 12, 0):y0 + 13, max(x0 - 12, 0):x0 + 13]; k = np.hypot(xx[sl] - x, yy[sl] - y); beads[sl] = np.maximum(beads[sl], np.sqrt(np.clip(1 - (k / 9.2) ** 2, 0, 1)))
    h = np.where(beads > 0, .03 + .085 * beads, h); gold[beads > 0] = 1
    h = smooth(h.astype(np.float32), 1.1); grime = np.clip((smooth(h, 9) - h) * 15, 0, 1)  # dark settles in the low places
    return pts, (h + dome).astype(np.float32), body, smooth(gold, .8), smooth(enamel, .8), grime, ink

if __name__ == '__main__':
    out, *rest = sys.argv[1:]; Image.new('RGB', (8, 8)).save(f'{out}/bg.png')  # the studio asks for a backdrop; a badge has none
    for name, top, bottom, center in zip(rest[::4], rest[1::4], rest[2::4], rest[3::4]):
        pts, h, body, gold, enamel, grime, ink = die(top, bottom, center); np.savez(f'{out}/{name}.npz', h=h, body=body)
        Image.fromarray((np.dstack([gold, enamel, grime]) * 255).astype(np.uint8)).save(f'{out}/{name}-mask.png'); Image.fromarray((ink * 255).astype(np.uint8)).save(f'{out}/{name}-ink.png')
