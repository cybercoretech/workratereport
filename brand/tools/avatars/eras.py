"""The era pictures on the About page and /eras/. Run by make_eras.py, one texture folder per era."""
import math
import os
import random
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import scenes as S, render as R, characters as C
from render import *
from scenes import scene, put, ropes_behind, X, WIDE


CORES = int(os.environ.get('CORES', 4))
def tint(a, b):
    """Swap the studio's red and blue side lights for the era's own colors."""
    R.sc.render.threads = CORES
    L = [o for o in R.sc.collection.objects if o.type == 'LIGHT']
    for o in L:
        if abs(o.location.y - 2.6) < .01: o.data.color = a if o.location.x < 0 else b; o.data.energy = 620
def can():
    al = Mat((.80, .81, .84), 1, .20, var=.05); blue = Mat((.02, .10, .42), .7, .24, .4)
    lathe([(0, -.46), (.19, -.46), (.235, -.40), (.25, -.36), (.25, .32), (.20, .43), (.20, .46), (.18, .45), (.17, .42), (0, .42)], al, 64)
    lathe([(.2515, -.24), (.2515, .20)], blue, 64); box(.10, .05, .012, al, .004).location = (0, -.05, .435)
def cage(y=1.2):
    m = Mat((.42, .43, .46), 1, .32)
    for i in range(-14, 15):
        x = i * .52; rod((x, y, -1.4), (x, y, 2.6), .016, m)
    for j in range(8): rod((-7.5, y, -1.2 + j * .52), (7.5, y, -1.2 + j * .52), .016, m)
    for x in (-3.4, 0.2, 3.8): rod((x, y, -1.4), (x, y, 2.6), .055, m)
def attitude():
    scene((-.6, -8, .9), (0, 0, -.02), -1.10); tint((1, .03, .04), (1, .10, .06)); cage()
    put(R.ladder, (X + .55, .55, .02), -.22, .62); put(R.chair, (X - .62, -.35, -.22), .34, .76); put(can, (X + .42, -1.0, -.84), .2, .56)
def nwo():
    scene(); tint((.9, .92, 1), (.9, .92, 1)); w = (.75, .75, .77); k = (.02, .02, .022)
    for z, c in zip((.95, .12, -.71), (w, k, w)): rope((-7, 2.1, z), (7, 1.3, z), c, .075)
    put(R.mic, (X, 0, -.05), 0, .72)
def wire(a, b, turns=26, r=.012):
    m = Mat((.50, .47, .43), 1, .42).worn((.30, .11, .04), 14, .8); a, b = Vector(a), Vector(b); d = b - a
    for ph in (0, pi): tube([a + d * (i / 90) + Vector((0, .028 * math.cos(ph + i * .9), .028 * math.sin(ph + i * .9))) for i in range(91)], r, m)
    for i in range(1, turns):
        p = a + d * (i / turns)
        for q in (.6, 2.2): v = Vector((.03, .075 * math.cos(q + i), .075 * math.sin(q + i))); rod(p - v, p + v, r * .8, m, .002)
def iwams():
    scene(); tint((1, .35, .05), (.35, .02, .02)); put(lambda: R.pad(1.72, 1.72, .95, (.03, .03, .032), .9), (X, .2, 0), -.16, .82)
    rod((X, 1.1, -3), (X, 1.1, 3), .2, Mat((.05, .052, .06), .9, .28))
    for z in (.62, .02, -.6): wire((-6, .2, z + .08), (6, -.75, z - .05), 44)
def streamers(cols, n=26, seed=3, back=False):
    rnd = random.Random(seed)
    for i in range(n):
        x, z, y = rnd.uniform(-4.4, 4.4), rnd.uniform(.9, 1.9), (rnd.uniform(1.0, 1.5) if back else rnd.uniform(-.6, 1.4)); P = []
        for k in range(9): P.append((x + .05 * math.sin(k * 1.1 + i) + rnd.uniform(-.05, .05), y, z - k * .36))
        o = tube(P, .001, Mat(rnd.choice(cols), 0, .55, sheen=.2)); o.data.bevel_depth = 0; o.data.extrude = .013
def roh():
    scene((-.6, -8, .7), (0, 0, -.06), -1.10); tint((1, .04, .05), (.85, .88, 1)); ropes_behind(1.7); streamers(((.75, .75, .77), (.55, .01, .02)), 46, 3, True); put(R.boots, (X, .1, -.13), .36, .86)
def njpw():
    scene(); tint((1, 1, 1), (1, .05, .05)); ropes_behind(1.6); streamers(((.8, .8, .8), (.62, .42, .08)), 44, 9, True); put(R.belt, (X - .45, -.2, 0), -.12, .58)
def antenna(): S.scene((-.6, -8, .9), (0, 0, -.14), -1.10); tint((1, .55, .16), (.95, .42, .10)); put(S.tv, (X, .2, -.36), -.22, .86)
def lucha(): S.scene(); tint((.05, .75, .2), (1, .04, .08)); ropes_behind(1.8, (.72, -.1, -.92)); put(C.luchador, (X, -.1, .12), -.16, 1)
def cable():
    scene((-.6, -8, .9), (0, 0, -.14), -1.10); tint((.35, .1, 1), (.05, .5, 1)); put(S.tv, (X + .35, .55, -.42), -.26, .72)
    for i in range(5): put(lambda: S.tape(((.02, .12, .60), (.65, .01, .03), (.85, .45, .04))[i % 3]), (X - 1.35 + .03 * (i % 2), -.55, -1.03 + i * .135), (.1, -.14, .05, -.3, .12)[i], .8)
def today(): S.current(); tint((.05, .35, 1), (1, .72, .25))


if __name__ == '__main__':
    base = R.D
    for n in list(R.names):
        R.D = f'{base}/{n}'; R.names[:] = [n]; R.render(globals())
