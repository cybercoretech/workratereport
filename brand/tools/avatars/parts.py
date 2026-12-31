"""The pieces for a member's own Outlaw Territory wrestler: each one alone, in pale clay the page colors in.

Run by make_parts.py. Whatever sits in front of a piece cuts it out, so the page only has to stack them.
"""
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roster_three import *

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
LIST = json.load(open(ROOT + '/src/data/otw-look.json'))['parts']
ids = lambda k: [p[0] for p in LIST[k]]
WANT = names  # "all", or the start of a name: hair, gear-lean, ...
HEAD = {'broad': dict(jaw=.54, chin=.02, cheek=.03, wide=1.0), 'fine': dict(jaw=.38, chin=.04, cheek=-.02, wide=.92)}
HEAD['soft'] = {**HEAD['fine'], 'lash': True}  # wears the hair made for the narrow head
BUILD = {'lean': (.84, .30, .0), 'solid': (.96, .36, .0), 'big': (1.09, .43, .03), 'giant': (1.24, .52, .06)}
pale = lambda rough=.5, k=.35: clay((.80, .80, .80), rough, k, .0)
wanted = lambda n: 'all' in WANT or any(n.startswith(w) for w in WANT)


def scene():
    set_(88, .0, .03); bpy.data.objects.remove(next(o for o in bpy.context.scene.objects if o.type == 'MESH')); bpy.context.scene.render.film_transparent = True; bpy.context.scene.render.image_settings.color_mode = 'RGBA'


def shoot(name, show, cut=()):
    """Renders `show` alone, with a hole wherever `cut` stands in front of it."""
    if not wanted(name): return
    show, cut = set(show), set(cut) - set(show)
    for o in bpy.context.scene.objects:
        if o.type in ('MESH', 'CURVE'): o.hide_render = o not in show and o not in cut; o.is_holdout = o in cut
    bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)


# ---------- the face ----------
def skull(m, h):
    j, c, k, w = h['jaw'], h['chin'], h['cheek'], h['wide']
    P = [((0, .05, Z + .16), (.62 * w, .62, .60)), ((0, -.06, Z - .28), (j, .50, .40)), ((0, -.26, Z - .52 - c), (j * .62, .26, .18))]
    P += [((s * .33, -.38, Z - .14), (.20 + k, .17 + k, .17 + k)) for s in (-1, 1)] + [((s * .23, -.47, Z + .27), (.24, .11, .085), (0, s * .12, 0)) for s in (-1, 1)]
    P += [((s * .63 * w, .06, Z + .02), (.085, .13, .19), (0, s * .2, s * -.35)) for s in (-1, 1)]
    n = .115 if j > .45 else .080; P += [((0, -.63, Z - .10), (n, .15, n * .92)), ((0, -.57, Z + .05), (n * .62, .10, .17))]
    if j > .45: P += [((s * .40, -.06, Z - .52), (.15, .24, .18)) for s in (-1, 1)]
    return blob(P, m, .026)


def face(kind, h):
    """Returns the skin, the brows, and what never changes color: eyes and teeth."""
    before = set(bpy.context.scene.objects); sk = pale(.48); lip = clay((.62, .24, .24) if h.get('lash') else (.60, .36, .34), .3, .2, .0); br = pale(.6, .5); fine = h['jaw'] < .45
    skull(sk, h); lid, tilt, low, r = {'calm': (-.34, .0, -.42, .150), 'mean': (-.16, -.32, -.28, .146), 'grin': (-.42, .04, -.40, .152), 'loud': (-.62, -.22, -.60, .162)}[kind]
    if fine: lid -= .10; r += .004
    for s in (-1, 1): eye(s, .220, -.455, Z + .085, r, (.10, .085, .045), (.0, .0), lid, tilt, sk, low)
    if h.get('lash'): lashes(Mat((.012, .008, .010), 0, .5))
    a = {'calm': (.33, .40, .33), 'mean': (.19, .31, .31), 'grin': (.36, .44, .36), 'loud': (.24, .38, .39)}[kind]; arch(br, a, a, .034 if fine else .052)
    if kind == 'calm': lips(lip, .16, -.36, .02 if h.get('lash') else .0)
    if kind == 'mean': lips(lip, .17, -.365, -.035)
    if kind == 'grin': grin((0, -.572, Z - .375), .23, sk, None, .0, 8); roll([(-.21, -.500, Z - .40), (0, -.575, Z - .445), (.21, -.500, Z - .40)], .032, lip, (.3, 1.1, .3))
    if kind == 'loud': mouth((0, -.548, Z - .44), .205, .140, lip, 'both', True)
    new = [o for o in bpy.context.scene.objects if o not in before]; of = lambda *ms: [o for o in new if o.data.materials and o.data.materials[0].name in [m.m.name for m in ms]]
    skin, brows = of(sk, lip), of(br); return skin, brows, [o for o in new if o not in skin and o not in brows]


def on_skin(skin, fn):
    """Paints the skin where fn(x, z) is above zero. fn takes heights measured from the middle of the face."""
    out = []; dg = bpy.context.evaluated_depsgraph_get()
    for o in skin:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world); n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        nm = np.empty(n * 3, np.float32); me.vertices.foreach_get('normal', nm); d = np.where(co[:, 1] > .45, -1., fn(co[:, 0], co[:, 2] - Z)).astype(np.float32)
        me.vertices.foreach_set('co', (co + nm.reshape(-1, 3) * .006).ravel()); me.attributes.new('d', 'FLOAT', 'POINT').data.foreach_set('value', d)
        m = pale(.38, .2); t = m.N.new('ShaderNodeAttribute'); t.attribute_name = 'd'; q = m.N.new('ShaderNodeMapRange'); q.inputs['From Min'].default_value = -.004; q.inputs['From Max'].default_value = .004; m.K.new(t.outputs['Fac'], q.inputs['Value']); m.K.new(q.outputs[0], m.b.inputs['Alpha'])
        me.materials.clear(); me.materials.append(m.m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); p = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(p); out.append(p)
    return out


oval = lambda x, z, cx, cz, a, b: (1 - np.sqrt(((x - cx) / a) ** 2 + ((z - cz) / b) ** 2)) * min(a, b)
two = lambda f: lambda x, z: f(np.abs(x), z)
inside = lambda *d: np.minimum.reduce([np.broadcast_to(v, d[0].shape) for v in d])
PAINT = {
    'black': two(lambda x, z: oval(x, z, .27, -.115, .15, .050)),
    'stripe': lambda x, z: .165 - np.abs(z - .085),
    'half': lambda x, z: x - .012,
    'bars': two(lambda x, z: inside(x - .27, .56 - x, .055 - np.abs(np.abs(z + .17 - (x - .4) * .25) - .075) - .028)),
    'shadow': two(lambda x, z: inside(oval(x, z, .235, .14, .215, .155), z - .075)),
}
hole = two(lambda x, z: oval(x, z, .222, .085, .195, .165)); lips_hole = lambda x, z: oval(x, z, 0, -.42, .30, .215)
domino = two(lambda x, z: .215 - np.abs(z - .10 - .10 * np.clip(x - .15, 0, 1)) - .10 * np.clip(.14 - x, 0, 1))
FULL = lambda x, z: -np.maximum(hole(x, z), lips_hole(x, z)); EYES = lambda x, z: inside(domino(x, z), -hole(x, z))
trim_full = lambda x, z: inside(FULL(x, z), np.maximum(.050 - FULL(x, z), inside(.055 - np.abs(x), z - .30)))
trim_eyes = lambda x, z: inside(EYES(x, z), .036 - EYES(x, z))
minus = lambda f, g: lambda x, z: inside(f(x, z), -g(x, z))


def faces():
    for hid in ids('head'):
        for f in ids('face'):
            if not any(wanted(f'{k}-{hid}-{f}') for k in ('head', 'face', 'brow', 'paint', 'mask')): continue
            scene(); skin, brows, rest = face(f, HEAD[hid]); shoot(f'head-{hid}-{f}', skin, rest); shoot(f'face-{hid}-{f}', rest, skin); shoot(f'brow-{hid}-{f}', brows, skin + rest)
            for p in ids('paint')[1:]: shoot(f'paint-{hid}-{f}-{p}', on_skin(skin, PAINT[p]), rest)
            for k, a, b in (('eyes', EYES, trim_eyes), ('full', FULL, trim_full)): shoot(f'mask-{hid}-{f}-{k}-a', on_skin(skin, minus(a, b)), rest); shoot(f'mask-{hid}-{f}-{k}-b', on_skin(skin, b), rest)


# ---------- hair ----------
def fan(m, seed, n, spread, L, r, tip=.10):
    g = np.random.default_rng(seed); blob([((0, .18, Z + .46), (.645, .55, .44))], m, .035)
    for i in range(n):
        a = g.uniform(-1.75, 1.75); y = g.uniform(-.34, .36); l = g.uniform(*L); b = (.52 * math.sin(a), y, Z + .40 + .36 * math.cos(a)); q = g.uniform(-spread, spread)
        roll([b, (b[0] + l * .5 * math.sin(a + q), y - .05, b[2] + l * .6 * math.cos(a)), (b[0] + l * math.sin(a + q * 1.6), y - .09, b[2] + l * math.cos(a + q) * .9)], r, m, (1.1, 1.1, tip))
def crop(m, h, n, r, w=.55):
    blob([((0, .14, Z + .42), (.640, .565, .36))], m, .03); sides(m, .0, .085)
    for i in range(n): a = (i * 2.39996) % (2 * pi); u = math.sqrt(i / n); x, y = u * math.cos(a) * w, .10 + u * math.sin(a) * .46; roll([(x, y, Z + .64 - .05 * u), (x * 1.03, y - .01, Z + h - .10 * u * u)], r, m, (1, .5))
def crown(m, n=17, lift=.0, tail=True):
    for i in range(n):
        t = (i - (n - 1) / 2) / ((n - 1) / 2); s = 1 if t >= 0 else -1; a = abs(t)
        roll([(t * .12, -.44 + .10 * a, Z + .64), (t * .40 + s * .05, -.53 + .16 * a, Z + .86 + lift - .12 * a), (t * .72 + s * .06, -.38 + .18 * a, Z + .78 + lift - .32 * a), (t * .86 + s * .06, -.16 + .16 * a, Z + .44 - .34 * a)], .084, m, (.7, 1.2, 1.05, .15))
def fringe(m):
    for i in range(13): t = (i - 6) / 6; roll([(t * .34, -.42, Z + .76), (t * .42, -.62 + .18 * t * t, Z + .74), (t * .46, -.645 + .26 * t * t, Z + .54), (t * .44, -.615 + .25 * t * t, Z + .42)], .060, m, (.8, 1.15, 1, .15))
def cap(m, front=.52, r=.080):
    """Hair pulled back tight."""
    blob([((0, .16, Z + .42), (.635, .54, .40))], m, .03)
    for i in range(17): t = (i - 8) / 8; x = t * .54; roll([(x * .86, -.42 + .18 * abs(t), Z + front - .10 * abs(t)), (x * 1.04, -.24, Z + .77 - .20 * t * t), (x * 1.02, .16, Z + .82 - .24 * t * t), (x * .45, .44, Z + .74)], r, m, (.6, 1.1, 1.1, .8))
def mullet(m):
    crop(m, .84, 120, .050); g = np.random.default_rng(5)
    blob([((0, .34, Z - .42), (.66, .28, .62))], m, .04)
    for i in range(34): s = -1 if i % 2 else 1; t = (i // 2) / 16; j = g.uniform(-.04, .04); roll([(s * .58, .16 + .2 * t, Z + .30), (s * (.62 + j), .12 + .2 * t, Z - .16), (s * (.70 - .1 * t + j), .06 + .2 * t, Z - .62), (s * (.74 - .2 * t + 2 * j), .0 + .2 * t, Z - 1.00 + 2 * j)], .080, m, (.8, 1.1, 1.05, .15))
def mohawk(m):
    for i in range(17):
        a = -.95 + 2.3 * i / 16; b = (0, .05 - .60 * math.cos(a + pi / 2 - .0) * -1 * -1, 0); y, z = -.60 * math.sin(.95 - 2.3 * i / 16) + .05, Z + .16 + .60 * math.cos(.95 - 2.3 * i / 16); d = ((y - .05) / .6, (z - Z - .16) / .6)
        for x in (-.05, .05): roll([(x, y - d[0] * .05, z - d[1] * .05), (x * .8, y + d[0] * .20, z + d[1] * .20), (x * .1, y + d[0] * .40, z + d[1] * .42)], .085, m, (1.1, 1., .12))
def pony(m):
    cap(m); sides(m, .16, .060); g = np.random.default_rng(4)
    for i in range(16): j = g.uniform(-.07, .07); roll([(0, .24, Z + .88), (.18 + j, .24, Z + 1.10 + j), (.60 + j, .20, Z + .92 + j), (.84 + j, .14, Z + .34), (.86 + 1.4 * j, .08, Z - .28 + j)], .070, m, (.8, 1.2, 1.2, 1., .12))
def braids(m):
    cap(m)
    for s in (-1, 1):
        for i in range(9): ball((s * (.63 + .05 * math.sin(i * .5) + (.035 if i % 2 else -.035)), -.10 - .025 * i, Z + .02 - .125 * i), (.105 - .003 * i, .095, .100), (0, s * (.5 if i % 2 else -.5), 0), m, 24)
        roll([(s * .66, -.33, Z - 1.06), (s * .68, -.36, Z - 1.30)], .070, m, (1, .15))
HAIR = {
    'crew': lambda m: crop(m, .80, 150, .044), 'flat': lambda m: (crop(m, 1.02, 170, .056), blob([((0, .10, Z + .72), (.54, .47, .20))], m, .03)),
    'slick': lambda m: (blob([((0, .20, Z + .42), (.61, .52, .38))], m, .03), swept(m, 15, .53, .74, .82, .04, .092), sides(m, .02, .080)),
    'spiky': lambda m: fan(m, 8, 100, .35, (.22, .42), .078), 'curls': lambda m: curls(m, 260, 3, .52, (.085, .125), .70, .62),
    'afro': lambda m: curls(m, 520, 9, .50, (.10, .14), .88, .86), 'mullet': mullet, 'mohawk': mohawk,
    'long': lambda m: strands(m, 60, .84, .62, .085, 21, -1.05, .42, .02), 'wild': lambda m: (strands(m, 64, .92, .68, .100, 12, -1.0, .42, .20), crown(m, 13, .06)),
    'feather': lambda m: (strands(m, 50, .86, .64, .092, 33, -.80, .42, .10), crown(m)), 'bangs': lambda m: (strands(m, 56, .86, .62, .090, 44, -1.02, .40, .10), fringe(m)),
    'pony': pony, 'braids': braids,
}
# ---------- beards: (under the mouth, over it) ----------
def horseshoe(m):
    tash(m, .070, .16, 3, .30)
    for s in (-1, 1): roll([(s * .33, -.555, Z - .34), (s * .33, -.545, Z - .52), (s * .29, -.500, Z - .72)], .075, m, (1.1, 1.1, .5))
def whiskers(m):
    for s in (-1, 1): blob([((s * .585, -.14, Z - .05), (.075, .14, .24)), ((s * .53, -.25, Z - .32), (.10, .15, .17))], m, .022, 4)
BEARD = {
    'tash': (None, lambda m: tash(m, .066, .08, 3, .29)), 'horseshoe': (None, horseshoe), 'burns': (whiskers, None),
    'goatee': (lambda m: blob([((0, -.44, Z - .66), (.20, .13, .17)), ((0, -.47, Z - .80), (.11, .09, .14))], m, .025), lambda m: tash(m, .048, .05, 2, .20)),
    'full': (lambda m: beard(m, 17, -.10, .53, 4, .075), lambda m: tash(m, .070, .10, 3, .30)), 'long': (lambda m: beard(m, 17, -.46, .53, 4, .085), lambda m: tash(m, .078, .14, 3, .32)),
}


def squeeze(objs, k): group(objs, (0, 0, 0)).scale = (k, 1, 1); bpy.context.view_layer.update()
def hairs():
    for hid in ('broad', 'fine'):
        jobs = [(f'hair-{hid}-{k}', HAIR[k], .94) for k in ids('hair')[1:]] + [(f'{n}-{hid}-{k}', fn, .80) for k in ids('beard')[1:] for n, fn in zip(('beard', 'tash'), BEARD[k]) if fn]
        for name, fn, k in jobs:
            if not wanted(name): continue
            scene(); before = set(bpy.context.scene.objects); skull(pale(), HEAD[hid])
            if name.startswith('hair'): blob([((0, .12, -.72), (.34, .34, .50))], pale()); torso(pale(), .96)
            cut = [o for o in bpy.context.scene.objects if o not in before]; m = pale(.36, .6); new = made(lambda: fn(m))
            if hid == 'fine': squeeze(new, k)
            shoot(name, new, cut)


# ---------- bodies and gear ----------
def bust(b):
    w, n, sh = BUILD[b]; m = pale(.48); return [torso(m, w, sh), blob([((0, .10, -.72), (n, n, .52)), ((0, .14, -.98), (n * 1.5, .30, .18))], m, .03)]
def singlet(a, b, w):
    blob([((0, -.10, -1.74), (.78 * w, .46, .54)), ((0, -.20, -1.40), (.44 * w, .32, .26))], a, .03)
    for s in (-1, 1): roll([(s * .46 * w, .20, -.76), (s * .50 * w, -.14, -.86), (s * .45 * w, -.44, -1.18), (s * .38 * w, -.50, -1.62)], .105, a, (.9, 1, 1.05, 1.5)); roll([(s * .335 * w, .10, -.72), (s * .37 * w, -.24, -.86), (s * .315 * w, -.51, -1.12), (s * .18 * w, -.545, -1.25), (0, -.55, -1.28)], .026, b)
def strap(a, b, w):
    blob([((0, -.10, -1.76), (.80 * w, .46, .54)), ((.12 * w, -.20, -1.42), (.46 * w, .32, .26)), ((.34 * w, -.26, -1.20), (.24 * w, .26, .24))], a, .03); roll([(.50 * w, .20, -.74), (.52 * w, -.16, -.86), (.44 * w, -.44, -1.14), (.30 * w, -.50, -1.5)], .150, a, (.9, 1, 1.1, 1.4))
    roll([(.36 * w, .06, -.72), (.36 * w, -.28, -.88), (.20 * w, -.53, -1.16), (-.16 * w, -.55, -1.34), (-.56 * w, -.42, -1.50)], .034, b)
def tank(a, b, w):
    blob([((0, .06, -1.56), (.80 * w, .55, .62)), ((0, -.10, -1.26), (.50 * w, .40, .28))], a, .03)
    for s in (-1, 1): roll([(s * .44 * w, .24, -.80), (s * .46 * w, -.12, -.84), (s * .43 * w, -.38, -1.08), (s * .38 * w, -.44, -1.4)], .150, a, (.9, 1, 1.1, 1.4))
    roll([(-.32 * w, .06, -.72), (-.30 * w, -.30, -.86), (-.17 * w, -.50, -1.05), (0, -.535, -1.10), (.17 * w, -.50, -1.05), (.30 * w, -.30, -.86), (.32 * w, .06, -.72)], .036, b)
def collar(m, under, w, r):
    n = next(n for w_, n, _ in BUILD.values() if abs(w_ - w) < .001); d = n - .36
    roll([(-n - .05, .12, -.73), (-n * .84, -.24 - d, -.84), (0, -.41 - d, -.92), (n * .84, -.24 - d, -.84), (n + .05, .12, -.73)], r, m); blob([((0, .10, -.94), (n + .13, n + .10, .10)), ((0, .10, -1.04), (n + .07, n + .06, .24))], m if r < .06 else under, .03)
rise = lambda w: next(s for w_, _, s in BUILD.values() if abs(w_ - w) < .001)
def shirt(m, w): torso(m, w * 1.015, rise(w)); collar(m, m, w, .055)
def tshirt(a, b, w): torso(a, w * 1.02, rise(w)); collar(b, a, w, .060)
def vest(a, b, w):
    shirt(b, w)
    for s in (-1, 1): blob([((s * .58 * w, -.15, -1.62), (.34 * w, .40, .62)), ((s * .58 * w, .02, -1.02), (.25 * w, .42, .22), (0, s * .45, 0))], a, .03); roll([(s * .40 * w, -.10, -.82), (s * .33 * w, -.48, -1.10), (s * .27 * w, -.58, -1.9)], .050, a); [place(cyl(.032, .03, b, .008), (s * .335 * w, -.595, z), (pi / 2, 0, 0)) for z in (-1.36, -1.60)]
def ring_jacket(a, b, w):
    shirt(b, w); jacket(a, w * 1.02)
    for s in (-1, 1): [roll([(s * (.70 + .10 * k) * w, -.20 + .03 * k, -.99 - .03 * k), (s * (.84 + .09 * k) * w, -.33 + .05 * k, -1.24), (s * (.88 + .10 * k) * w, -.35 + .06 * k, -1.62)], .034, b) for k in (0, 1)]
GEAR = {'singlet': singlet, 'strap': strap, 'tank': tank, 'tee': tshirt, 'vest': vest, 'jacket': ring_jacket}
def bodies():
    for b in ids('build'):
        if wanted(f'body-{b}'): scene(); shoot(f'body-{b}', bust(b))
        for g in ids('gear')[1:]:
            if not wanted(f'gear-{b}-{g}'): continue
            scene(); body = bust(b); one, tr = pale(.55, .5), pale(.45, .3); new = made(lambda: GEAR[g](one, tr, BUILD[b][0])); up = BUILD[b][2]
            if g not in ('tee', 'vest', 'jacket'):
                for o in new: o.location.z += up * .5
            bpy.context.view_layer.update(); A = [o for o in new if o.data.materials[0].name == one.m.name]; B = [o for o in new if o not in A]; under = body[1:] if g in ('tee', 'vest', 'jacket') else body  # a shirt covers the chest, so only the neck cuts it
            shoot(f'gear-{b}-{g}-a', A, under + B); shoot(f'gear-{b}-{g}-b', B, under + A)


if __name__ == '__main__':
    if wanted('bg'): set_(88, .0, .03); bpy.context.scene.render.filepath = f'{OUT}/bg.png'; bpy.ops.render.render(write_still=True)
    bodies(); hairs(); faces()
