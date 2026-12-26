"""The section pictures: the avatars' models, set in wide scenes. Run by make_sections.py.

    blender -b -P scenes.py -- WORKDIR OUTDIR WIDTHxHEIGHT samples name ...

Wider than 2.4:1 = the top of a page. Otherwise = the picture shown when a link is shared.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R
import characters as C
from render import *

W, H = [int(x) for x in R.size.split('x')]
R.size, real = W, R.studio
WIDE = W / H > 2.4
X = 2.05 if WIDE else 1.38  # where the main object stands, right of the title


def scene(cam=(-.5, -8, .35), at=(0, 0, -.02), floor=None):
    """One studio for the whole scene; the models' own cameras and lights are switched off."""
    R.studio = real; real(cam, at, 41 if WIDE else 50, floor); r = R.sc.render; r.resolution_x, r.resolution_y = W, H
    R.studio = C.studio = lambda *a, **k: None
def made(fn):
    before = set(R.sc.collection.objects); fn(); return [o for o in R.sc.collection.objects if o not in before]
def put(fn, loc, turn=0., s=1.): return R.group(made(fn), loc, (0, 0, turn), s)
def ropes_behind(y=1.7, zs=(.95, .12, -.71)):
    for z, c in zip(zs, ((.50, .006, .014), (.70, .70, .70), (.012, .05, .42))): rope((-7, y + .5, z), (7, y - .3, z), c, .075)
def person(fn, s=1., dx=0., dz=0.):
    scene(); ropes_behind(1.8, (.72, -.1, -.92)); put(fn, (X + dx, -.1, (.12 if WIDE else .18) + dz), -.16, s * (1. if WIDE else 1.1))


def matches(): scene(); ropes_behind(1.6); put(R.bell, (X - .08, 0, -.02), -.30, .90)
def wrestlers(): person(C.luchador)
def now(): person(C.announcer)
def forum(): person(C.fan, .96, -.12)
def join(): person(C.the_ref)
def help(): person(C.the_manager, .96, -.08)
def current():
    # The model's own left rope stops short of the edge here, so it gets a longer one.
    scene(); put(lambda: (R.turnbuckle(), rope((-3.3, -1.83, .02), (-6.35, -3.95, .04), (.62, .62, .64), .10)), (X - .1, .2, 0), -.10, .95)
def champions(): scene(); ropes_behind(1.6); put(R.belt, (X - .45, -.2, 0), -.12, .58 if WIDE else .54)
def lists(): scene(); put(R.stars, (X, 0, -.02), -.12, .82)
def columns(): scene(); ropes_behind(1.6); put(R.mic, (X, 0, -.05), 0, .72)
def watch(): scene((-.6, -8, 1.3), (0, 0, -.14 if WIDE else -.02), -1.10); put(R.chair, (X, .2, -.10), .30, .88)
def dna(): scene((-.6, -8, 1.1), (0, 0, -.14 if WIDE else -.02), -1.10); put(R.boots, (X, .2, -.13), .36, .86)
def vault():
    scene((-.6, -8, .9), (0, 0, -.14 if WIDE else -.02), -1.10)
    put(tv, (X + .1, .35, -.42), -.22, .78)
    for i, (label, turn, x) in enumerate((((.65, .01, .03), .10, 0), ((.02, .12, .60), -.14, .05), ((.85, .45, .04), .05, -.04), ((.65, .01, .03), -.30, .03))):
        put(lambda: tape(label), (X - 1.72 + x * .8, -.55, -1.03 + i * .135), turn, .76)


def tv():
    dark = Mat((.02, .02, .022), 0, .35, .3)
    box(2.3, 1.3, 1.72, Mat((.20, .075, .025), 0, .38, .4, grain=.25, scale=10, var=.08), .10, 6)
    box(2.12, .06, 1.54, dark, .04).location = (0, -.64, 0); box(1.56, .08, 1.28, Mat((.10, .10, .105), .6, .3), .12, 8).location = (-.24, -.67, 0)
    glass = Mat((.012, .05, .16), 0, .10, .6); glass.b.inputs['Emission Color'].default_value = (.03, .16, .62, 1); glass.b.inputs['Emission Strength'].default_value = .55
    plane(1.40, 1.12, glass, 30, 24, lambda x, z: .06 * (x * x / .49 + z * z / .31)).location = (-.24, -.80, 0)
    logo = decal('logo', .3, 0); t = next(n for n in logo.N if n.type == 'TEX_IMAGE'); logo.K.new(t.outputs[0], logo.b.inputs['Emission Color']); logo.b.inputs['Emission Strength'].default_value = .9
    plane(1.12, 1.12 * 810 / 1420, logo).location = (-.24, -.83, .02)
    for z, turn in ((.46, .5), (.08, -.7)):
        place(cyl(.15, .12, steel(), .03), (.82, -.72, z), (pi / 2, 0, 0)); place(box(.035, .05, .24, dark, .01), (.82, -.80, z), (0, turn, 0))
    for i in range(6): box(.40, .03, .028, dark, .008).location = (.82, -.68, -.26 - i * .075)
    for s in (-1, 1): rod((s * .08, .1, .86), (s * .85, .2, 1.75), .016, chrome()); C.ball((s * .85, .2, 1.75), .035, mat=chrome())
    C.ball((0, .1, .86), (.22, .16, .10), mat=dark)
def tape(color):
    box(1.25, .72, .17, Mat((.014, .014, .016), 0, .42, .1, grain=.15, scale=40), .018)
    box(.92, .012, .105, Mat((.86, .83, .74), 0, .6), .004).location = (0, -.363, 0); box(.92, .014, .032, Mat(color, 0, .5), .003).location = (0, -.365, .030)
    for i in (-1, 0, 1): box(.20 if i else .28, .016, .012, Mat((.05, .05, .07), 0, .7), .002).location = (i * .27, -.367, -.018)


if __name__ == '__main__':
    render(globals())
