"""The wrenches on Built with, on a clear background. Run by make_site_art.py."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R
from render import *
from sale_tag import slab


def clear(cam):
    studio(cam, (0, 0, .05), 80, key=1.15, cards=1.2)
    for o in list(R.sc.collection.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    R.sc.render.film_transparent = True; R.sc.render.image_settings.color_mode = 'RGBA'
def rounded(w, h, r, n=10):
    return [Vector((sx * (w - r) + r * math.cos(a), 0, sz * (h - r) + r * math.sin(a))) for sx, sz, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)) for a in np.linspace(q * pi / 2, (q + 1) * pi / 2, n)]
def ring(r, n=48): return [(r * math.cos(t), r * math.sin(t)) for t in np.linspace(0, 2 * pi, n + 1)[:-1]]

def wrenches():
    clear((-1.2, -8.2, .5))
    def one():
        ch, purple = chrome(), Mat((.13, .018, .42), .25, .22, .9, var=.05)
        slab(rounded(.15, 1.02, .10), .13, -.065, ch, .035); slab(rounded(.085, .66, .07), .02, -.075, purple, .008)
        # the box end: a ring with twelve points inside
        out = ring(.36); inn = [((.215 if i % 2 else .250) * math.cos(i * pi / 12), (.215 if i % 2 else .250) * math.sin(i * pi / 12)) for i in range(24)]
        inn = [inn[i // 2] if i % 2 == 0 else tuple((np.array(inn[i // 2]) + np.array(inn[(i // 2 + 1) % 24])) / 2) for i in range(48)]
        v = [(x, y, z - 1.24) for y in (-.11, .11) for P in (out, inn) for x, z in P]; f = []
        for i in range(48):
            j = (i + 1) % 48; f += [(i, 48 + i, 48 + j, j), (96 + i, 96 + j, 144 + j, 144 + i), (i, j, 96 + j, 96 + i), (48 + i, 144 + i, 144 + j, 48 + j)]
        o = mesh(v, f, ch, False); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bevel(o, .025, 3)
        # the open end
        t = .26; jaw = [(.42 * math.cos(a), .42 * math.sin(a)) for a in np.linspace(pi / 2 + .52, 2 * pi + pi / 2 - .52, 30)] + [(.17, .04), (.09, -.06), (-.09, -.06), (-.17, .04)]
        c, s = math.cos(-t), math.sin(-t); slab([Vector((x * c - z * s, 0, x * s + z * c + 1.26)) for x, z in jaw], .20, -.10, ch, .03)
    group(made(one), (0, .16, 0), (0, .72, 0), .98); group(made(one), (0, -.12, 0), (0, -.72, 0), .98)


if __name__ == '__main__':
    render(globals())
