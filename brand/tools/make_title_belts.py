"""Draws one original belt per title in src/data/title-picks.json.

    ~/.local/share/venvs/osint-libs/bin/python brand/tools/make_title_belts.py [title-id ...]

Same metal finish as the WRW brand (make_wrw.py). These are our own designs: the
plate shape comes from the kind of title and the colours from the promotion. No
real belt is traced or copied. Output: public/titles/<id>.webp
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import make_wrw as W

OUT = W.PUB / 'titles'
# Extra metals and enamels, in make_wrw's order: light, mid, deep, sheen, shadow, bevel light.
W.METAL |= {
    'blue': ('#5aa0ff', '#1b4bb4', '#0a1d56', '#a8cdff', '#071440', '#c2dcff'),
    'green': ('#46d68c', '#0f7a48', '#053a22', '#a4f3c8', '#032817', '#c0ffdc'),
    'purple': ('#b184ff', '#5e2bb8', '#2a0e5e', '#dcc6ff', '#1c0842', '#e6d6ff'),
    'pink': ('#ff86c0', '#c2247a', '#5e0b3a', '#ffc6e2', '#44062a', '#ffd6ea'),
    'teal': ('#59dfe0', '#12808a', '#063c44', '#b8fafa', '#042a30', '#d0ffff'),
    'orange': ('#ffb057', '#c9560f', '#642404', '#ffdcab', '#451802', '#ffe6c4'),
    'black': ('#4a4c56', '#1b1c22', '#0a0a0d', '#8b8e9c', '#050507', '#a9adbd'),
    'white': ('#ffffff', '#dfe2ee', '#a6abc4', '#ffffff', '#8086a6', '#ffffff'),
    'brown': ('#a8734a', '#5d3719', '#2c1808', '#d6ab84', '#1d0f04', '#e2bd9a'),
}
# strap, enamel, gems
COLOR = {
    'wwe': ('black', 'red', 'red'), 'wwf': ('blue', 'blue', 'red'), 'nxt': ('black', 'dark', 'orange'), 'evolve': ('black', 'green', 'green'),
    'aaa': ('black', 'pink', 'pink'), 'aew': ('black', 'black', 'red'), 'mlw': ('blue', 'blue', 'white'), 'nwa': ('red', 'red', 'blue'),
    'tna': ('dark', 'blue', 'teal'), 'roh': ('black', 'red', 'white'), 'njpw': ('black', 'black', 'red'), 'noah': ('green', 'green', 'white'),
    'cmll': ('blue', 'teal', 'blue'), 'wcw': ('black', 'blue', 'red'), 'ecw': ('black', 'purple', 'purple'), 'awa': ('brown', 'red', 'blue'),
    'world-class': ('brown', 'orange', 'red'), 'mid-south': ('brown', 'green', 'red'), 'memphis': ('red', 'purple', 'blue'),
}
# Straps, enamels and gems a promotion's other titles rotate through.
MORE = ('red', 'blue', 'green', 'purple', 'orange', 'teal', 'pink', 'white')


def ring(fn, n=240):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    r = np.array([fn(a) for a in t])
    return np.stack([r[:, 0] * np.sin(t), -r[:, 1] * np.cos(t)], 1)


def mirrored(d):
    r = W.curve(d)
    return r + [(-x, y) for x, y in r[::-1]]


# Main plates, centred on 0,0. Several per kind, so neighbours differ.
PLATES = {
    'world': [
        lambda: mirrored('M0 -262 L46 -214 L124 -226 L150 -168 L222 -150 L212 -72 L262 0 L212 72 L222 150 L150 168 L124 226 L46 214 L0 262'),
        lambda: ring(lambda a: (232 + 16 * np.cos(12 * a), 236 + 16 * np.cos(12 * a))),
        lambda: mirrored('M0 -240 Q80 -262 120 -204 Q214 -206 220 -110 Q276 0 220 110 Q214 206 120 204 Q80 262 0 240'),
        lambda: mirrored('M0 -268 L58 -196 L190 -206 L206 -90 L250 -20 L196 120 L96 206 L0 262'),
    ],
    'second': [
        lambda: mirrored('M0 -226 L150 -206 L238 -96 L238 96 L150 206 L0 226'),
        lambda: ring(lambda a: (252, 198)),
        lambda: mirrored('M0 -232 L40 -190 L196 -190 L226 -60 L196 60 L160 176 L40 190 L0 238'),
    ],
    'women': [
        lambda: ring(lambda a: (214 + 20 * np.cos(8 * a), 220 + 20 * np.cos(8 * a))),
        lambda: mirrored('M0 -196 Q70 -274 160 -214 Q250 -140 206 -20 Q174 110 0 252'),
        lambda: mirrored('M0 -246 Q34 -176 110 -190 Q206 -196 206 -84 Q196 -26 246 0 Q196 26 206 84 Q206 196 110 190 Q34 176 0 246'),
    ],
    'tag': [
        lambda: mirrored('M0 -190 L70 -226 L236 -190 L262 0 L236 190 L70 226 L0 190'),
        lambda: mirrored('M0 -214 L210 -214 L250 -150 L226 0 L250 150 L210 214 L0 214'),
    ],
    'junior': [lambda: mirrored('M0 -252 L92 -150 L244 -96 L176 26 L156 168 L0 238'), lambda: ring(lambda a: (218 + 26 * np.cos(6 * a), 224 + 26 * np.cos(6 * a)))],
    'hardcore': [lambda: mirrored('M0 -210 L40 -240 L96 -188 L170 -224 L180 -130 L246 -92 L200 -16 L252 60 L176 104 L170 200 L82 176 L30 232 L0 196')],
}


def wings(A, p, kind):
    """The emblem above the lettering."""
    if kind == 'tag':
        for x in (-62, 62):
            A.part(A.poly(p(W.star(x, -108, 44))), 'gold', 9, gap=5)
    elif kind == 'women':
        crown = [(-92, -70), (-108, -150), (-52, -112), (0, -176), (52, -112), (108, -150), (92, -70)]
        A.part(A.poly(p(crown)), 'gold', 9, gap=5)
    elif kind == 'second':
        eagle = [(0, -152), (18, -126), (112, -152), (88, -112), (106, -106), (70, -86), (78, -74), (22, -78), (0, -58)]
        A.part(A.poly(p(eagle + [(-x, y) for x, y in eagle[::-1]])), 'gold', 8, gap=5)
    elif kind == 'junior':
        A.part(A.poly(p([(-14, -178), (58, -178), (22, -122), (66, -122), (-34, -44), (-6, -100), (-48, -100)])), 'gold', 8, gap=5)
    elif kind == 'hardcore':
        for s in (-1, 1):
            A.part(A.bar(*p([(s * 78, -158)])[0], *p([(-s * 78, -66)])[0], 24), 'silver', 8, gap=5)
    else:
        c = [(-118, -66), (-134, -160), (-66, -118), (0, -196), (66, -118), (134, -160), (118, -66)]
        A.part(A.poly(p(c)), 'gold', 10, gap=6)
        A.part(A.oval(*p([(0, -98)])[0], 17), 'red', 7, dome=True, gap=4)


def draw(t, n):
    strap, enamel, gem = COLOR[t['promotion']]
    if t['kind'] != 'world':
        enamel, gem = [c for c in MORE if c != enamel and c != 'white'][(n * 2 + len(t['promotion'])) % 6], MORE[(n * 3 + 1) % 8]
        strap = {0: 'white', 4: 'brown'}.get(n % 7, strap) if t['kind'] in ('women', 'second') else strap
    kind, silver = t['kind'], t['kind'] == 'hardcore' or n % 5 == 3
    metal = 'silver' if silver else 'gold'
    A = W.Art(1200, 640, 1)
    cx, cy = 600, 312
    p = lambda pts: [(cx + x, cy + y) for x, y in pts]
    s = A.poly(p(W.curve('M-572 -78 Q-280 -132 0 -132 Q280 -132 572 -78 L572 82 Q280 136 0 136 Q-280 136 -572 82 L-572 -78')))
    A.shadow(s, 26, 22)
    A.part(s, strap, 12, gap=10)
    for sx in (-1, 1):
        for x, w, h in ((494, 48, 78), (352, 74, 104)):
            if n % 3 == 0:
                m = A.oval(cx + sx * x, cy, w, h * .92)
            elif n % 3 == 1:
                m = A.poly(p([(sx * (x + a * w), b * h) for a, b in ((-1, -.62), (-.55, -1), (.55, -1), (1, -.62), (1, .62), (.55, 1), (-.55, 1), (-1, .62))]))
            else:
                m = A.poly(p([(sx * (x + a * w), b * h) for a, b in ((-1, -.8), (0, -1), (1, -.8), (.8, 0), (1, .8), (0, 1), (-1, .8), (-.8, 0))]))
            A.part(m, metal, 10, gap=7)
            A.part(A.inset(m, 20), gem, 9, gap=3)
            if w > 50:
                A.part(A.poly(p(W.star(sx * x, 0, 30))), metal, 7, gap=3)
    m = A.poly(p(PLATES[kind][n % len(PLATES[kind])]()))
    A.shadow(m, 18, 16, .6)
    A.part(m, metal, 18, gap=13)
    A.part(A.inset(m, 30), enamel, 9, gap=4)
    A.part(A.inset(m, 46), 'dark' if enamel != 'dark' else 'black', 6, gap=2)
    wings(A, p, kind)
    band = A.poly(p(W.curve('M-196 -34 Q0 -58 196 -34 L186 62 Q0 38 -186 62 L-196 -34')))
    band = np.minimum(band, A.inset(m, 6))
    A.part(band, enamel if enamel not in ('dark', 'black') else 'red', 9, gap=6)
    word = t['plate']
    A.text(word, cx, cy + 3, {5: 60, 6: 58, 7: 54, 8: 50, 9: 46, 10: 42, 11: 38, 12: 36, 13: 33, 14: 31}.get(len(word), 60 if len(word) < 5 else 27), '#fff3cf' if not silver else '#ffffff', .1)
    A.text('CHAMPIONS' if kind == 'tag' else 'CHAMPION', cx, cy + 96, 32, '#ffd98a' if not silver else '#dfe2f2', .16)
    A.part(A.poly(p(W.star(0, 152, 22))), metal, 6, gap=4)
    im = A.image()
    return W.fit(im.crop(im.getbbox()), (720, 380))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    seen = {}
    for t in json.loads((W.ROOT / 'src/data/title-picks.json').read_text()):
        n = seen.get(t['kind'], 0)
        seen[t['kind']] = n + 1
        if len(sys.argv) > 1 and t['id'] not in sys.argv[1:]:
            continue
        draw(t, n).save(OUT / f"{t['id']}.webp", quality=86, method=6)


if __name__ == '__main__':
    main()
