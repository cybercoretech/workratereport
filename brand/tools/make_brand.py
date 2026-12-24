"""Generate The Workrate Report brand SVGs. Text is outlined to paths (Anton, OFL)."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from textpath import text_path

FONT = sys.argv[1]
OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# Palette
GOLD = "#D4A537"
GOLD_HI = "#F2D27A"
GOLD_LO = "#8C6A1C"
INK = "#111014"
RED = "#C8102E"
CANVAS = "#F3EEE3"
BLUE = "#1F4E9C"


def star_points(cx, cy, r_out, r_in=None, n=5, rot=-90):
    r_in = r_in if r_in is not None else r_out * 0.40
    pts = []
    for i in range(n * 2):
        r = r_out if i % 2 == 0 else r_in
        a = math.radians(rot + i * 180 / n)
        pts.append(f"{cx + r * math.cos(a):.2f},{cy + r * math.sin(a):.2f}")
    return " ".join(pts)


def star(cx, cy, r, fill, extra=""):
    return f'<polygon points="{star_points(cx, cy, r)}" fill="{fill}" {extra}/>'


def txt(text, size, x, y, fill, tracking=0.0, anchor="start"):
    d, w = text_path(FONT, text, size, x, y, tracking, anchor)
    return f'<path d="{d}" fill="{fill}"/>', w


def save(name, w, h, body, title):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
           f'width="{w}" height="{h}" role="img" aria-label="{title}">'
           f'<title>{title}</title>{body}</svg>\n')
    with open(os.path.join(OUT, name), "w") as fh:
        fh.write(svg)


GRAD = (f'<defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1">'
        f'<stop offset="0" stop-color="{GOLD_HI}"/><stop offset="0.55" stop-color="{GOLD}"/>'
        f'<stop offset="1" stop-color="{GOLD_LO}"/></linearGradient></defs>')


def plate(cx, cy, s):
    """Championship-belt centre plate: a wide, clipped-corner shield. s = half width."""
    w, h = s, s * 0.78
    c = s * 0.28
    pts = [(-w + c, -h), (w - c, -h), (w, -h + c), (w, h - c * 1.6), (0, h + c * 0.9),
           (-w, h - c * 1.6), (-w, -h + c)]
    p = " ".join(f"{cx + x:.2f},{cy + y:.2f}" for x, y in pts)
    inner = " ".join(f"{cx + x * 0.86:.2f},{cy + y * 0.86:.2f}" for x, y in pts)
    return (f'<polygon points="{p}" fill="url(#gold)" stroke="{GOLD_LO}" stroke-width="{s*0.03:.2f}"/>'
            f'<polygon points="{inner}" fill="{INK}"/>'), h


# 4. Rating stars: full, ¾, ½, ¼, empty (24x24, gold on track)
for name, frac in [("full", 1), ("three-quarter", .75), ("half", .5), ("quarter", .25), ("empty", 0)]:
    pts = star_points(12, 12.6, 11.5, 4.8)
    b = (f'<defs><clipPath id="c"><rect width="{4 + 16 * frac:.2f}" height="24"/></clipPath></defs>'
         f'<polygon points="{pts}" fill="#3A3640" opacity="0.35"/>'
         f'<polygon points="{pts}" fill="{GOLD}" clip-path="url(#c)"/>')
    if frac in (0, 1):
        b = b.replace(' clip-path="url(#c)"', "") if frac == 1 else b.split("<polygon")[0] + \
            f'<polygon points="{pts}" fill="none" stroke="{GOLD}" stroke-width="1.4"/>'
    save(f"star-{name}.svg", 24, 24, b, f"{name} star")

# DUD + negative stamps
def stamp(name, label, color, w=120, with_star=False):
    gap = 30 if with_star else 0
    t, tw = txt(label, 30, 0, 0, color, 0.08)
    x0 = (w - tw - gap) / 2
    t, _ = txt(label, 30, x0, 41, color, 0.08)
    if with_star:
        t += star(x0 + tw + 18, 28, 13, color)
    b = (f'<rect x="9" y="6" width="{w-18}" height="42" rx="6" fill="none" stroke="{color}" '
         f'stroke-width="4" transform="rotate(-4 {w/2} 27)"/>'
         f'<g transform="rotate(-4 {w/2} 27)">{t}</g>')
    save(name, w, 54, b, label + (" star" if with_star else ""))

stamp("rating-dud.svg", "DUD", RED)
stamp("rating-negative.svg", "MINUS", RED, 160, with_star=True)

# 6. Ring-rope divider (red / white / blue ropes, turnbuckle pads)
W = 1200
rope = ""
for i, c in enumerate([RED, "#E9E4DA", BLUE]):
    y = 10 + i * 14
    rope += f'<rect x="28" y="{y}" width="{W-56}" height="6" rx="3" fill="{c}"/>'
    rope += f'<rect x="4" y="{y-3}" width="26" height="12" rx="3" fill="{INK}"/>'
    rope += f'<rect x="{W-30}" y="{y-3}" width="26" height="12" rx="3" fill="{INK}"/>'
save("divider-ropes.svg", W, 52, rope, "Ring ropes divider")

print("ok", sorted(os.listdir(OUT)))
