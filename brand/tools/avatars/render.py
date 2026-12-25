"""blender -b -P render.py -- WORKDIR OUTDIR size samples name ... : models, lights and renders the avatars."""
import bpy, bmesh, sys, os, math, numpy as np
from mathutils import Vector, Matrix, Euler
D, OUT, size, spp, *names = sys.argv[sys.argv.index('--') + 1:]
D, OUT, pi = os.path.abspath(D), os.path.abspath(OUT), math.pi
sc = None

# ---- materials ----
class Mat:
    def __init__(s, col, metal=0., rough=.4, coat=0., grain=0., scale=20., var=0., sheen=0., spec=None):
        s.m = bpy.data.materials.new('m'); s.m.use_nodes = True; s.N, s.K = s.m.node_tree.nodes, s.m.node_tree.links
        s.b = b = s.N['Principled BSDF']; I = b.inputs
        I['Base Color'].default_value = (*col, 1); I['Metallic'].default_value = metal; I['Roughness'].default_value = rough
        I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = .08; I['Sheen Weight'].default_value = sheen
        if grain: s.bump(s.noise(scale), grain)
        if var:
            r = s.N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .3; r.inputs['From Max'].default_value = .7
            r.inputs['To Min'].default_value = max(.02, rough - var); r.inputs['To Max'].default_value = rough + var; s.K.new(s.noise(4.5), r.inputs['Value']); s.K.new(r.outputs[0], I['Roughness'])
    def noise(s, scale, det=8, rough=.65, coord='Object'):
        c = s.N.new('ShaderNodeTexCoord'); t = s.N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = det; t.inputs['Roughness'].default_value = rough
        s.K.new(c.outputs[coord], t.inputs['Vector']); return t.outputs['Fac']
    def bump(s, src, k, dist=.02):
        b = s.N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = k; b.inputs['Distance'].default_value = dist; s.K.new(src, b.inputs['Height'])
        old = s.b.inputs['Normal'].links
        if old: s.K.new(old[0].from_socket, b.inputs['Normal'])
        s.K.new(b.outputs[0], s.b.inputs['Normal']); return s
    def img(s, name, data=False):
        t = s.N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f'{D}/{name}.png'); t.extension = 'CLIP' if name in ('logo', 'paint', 'belt') else 'REPEAT'
        if data: t.image.colorspace_settings.name = 'Non-Color'
        c = s.N.new('ShaderNodeTexCoord'); s.K.new(c.outputs['UV'], t.inputs['Vector']); return t
    def paint(s, name): s.K.new(s.img(name).outputs[0], s.b.inputs['Base Color']); return s
    def worn(s, dark, scale=6., amount=.5):
        x = s.N.new('ShaderNodeMix'); x.data_type = 'RGBA'; r = s.N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .5; r.inputs['From Max'].default_value = .72; r.inputs['To Max'].default_value = amount
        s.K.new(s.noise(scale, 10, .7), r.inputs['Value']); s.K.new(r.outputs[0], x.inputs[0]); x.inputs[6].default_value = s.b.inputs['Base Color'].default_value; x.inputs[7].default_value = (*dark, 1); s.K.new(x.outputs[2], s.b.inputs['Base Color']); return s
steel = lambda: Mat((.62, .63, .66), 1, .24, grain=.05, scale=60, var=.10)
chrome = lambda: Mat((.85, .86, .88), 1, .09, var=.05)
brass = lambda: Mat((.95, .62, .22), 1, .20, grain=.04, scale=50, var=.09).worn((.30, .15, .04), 5, .55)
gold = lambda: Mat((1., .66, .22), 1, .17, grain=.05, scale=45, var=.07)
leather = lambda col, k=.35: Mat(col, 0, .43, .06, grain=k, scale=34, var=.09)
rubber = lambda col=(.012, .012, .014): Mat(col, 0, .55, grain=.15, scale=50)
decal = lambda name, rough=.3, metal=0.: _decal(name, rough, metal)
def _decal(name, rough, metal):
    m = Mat((1, 1, 1), metal, rough); t = m.img(name); m.K.new(t.outputs[0], m.b.inputs['Base Color']); m.K.new(t.outputs[1], m.b.inputs['Alpha']); return m

# ---- shapes ----
def link(me, mat, name='o', smooth=True):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    if mat: me.materials.append(mat.m)
    if smooth and hasattr(me, 'polygons'): me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o
def mesh(v, f, mat, smooth=True, uv=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(map(int, p)) for p in f]); me.update()
    if uv is not None:
        u = me.uv_layers.new(name='UV')
        for l in me.loops: u.data[l.index].uv = tuple(map(float, uv[l.vertex_index]))
    return link(me, mat, smooth=smooth)
def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind)
    for a, v in k.items(): setattr(m, a, v)
    return o
def bevel(o, w, seg=4): mod(o, 'BEVEL', width=w, segments=seg, limit_method='ANGLE', angle_limit=.6); return mod(o, 'WEIGHTED_NORMAL')
def place(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    o.location = loc; o.rotation_euler = Euler(rot)
    if scale: o.scale = scale
    return o
def box(sx, sy, sz, mat, b=.02, seg=4):
    v = [(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    return bevel(mesh(v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat), b, seg)
def lathe(prof, mat, n=96):
    """Turns a profile of (radius, height) round the Z axis."""
    v, f, k = [], [], len(prof)
    for i in range(n):
        a = 2 * pi * i / n; v += [(r * math.cos(a), r * math.sin(a), z) for r, z in prof]
    for i in range(n):
        j = (i + 1) % n; f += [(i * k + p, j * k + p, j * k + p + 1, i * k + p + 1) for p in range(k - 1)]
    o = mesh(v, f, mat); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def cyl(r, h, mat, b=.01, n=64): return lathe([(0, -h / 2), (r - b, -h / 2), (r - b * .3, -h / 2 + b * .3), (r, -h / 2 + b), (r, h / 2 - b), (r - b * .3, h / 2 - b * .3), (r - b, h / 2), (0, h / 2)], mat, n)
def rod(a, b, r, mat, bv=.01):
    a, b = Vector(a), Vector(b); o = cyl(r, (b - a).length, mat, min(bv, r * .5), 40); o.location = (a + b) / 2; o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler(); return o
def tube(pts, r, mat, closed=False, smooth=True):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.resolution_u = 16; cu.use_fill_caps = True
    s = cu.splines.new('BEZIER' if smooth else 'POLY')
    if smooth:
        s.bezier_points.add(len(pts) - 1)
        for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    else:
        s.points.add(len(pts) - 1)
        for p, q in zip(s.points, pts): p.co = (*q, 1)
    s.use_cyclic_u = closed; o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); cu.materials.append(mat.m); return o
def bent(corners, r, mat, rad=.15, n=8, closed=False):
    """A tube through square corners, each rounded off like bent pipe."""
    P = [Vector(p) for p in corners]; out = []
    for i, p in enumerate(P):
        if not closed and i in (0, len(P) - 1): out.append(p); continue
        a, b = P[i - 1], P[(i + 1) % len(P)]; u, w = (a - p).normalized() * rad, (b - p).normalized() * rad
        out += [(p + u) * (1 - t) ** 2 + p * 2 * t * (1 - t) + (p + w) * t * t for t in np.linspace(0, 1, n)]
    return tube(out, r, mat, closed, False)
def plane(w, h, mat, nx=1, ny=1, fn=None):
    """A sheet facing the camera (-Y), with UVs; fn(x, z) pushes it in or out."""
    v, uv = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, z = (i / nx - .5) * w, (j / ny - .5) * h; v.append((x, fn(x, z) if fn else 0, z)); uv.append((i / nx, j / ny))
    return mesh(v, [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(ny) for i in range(nx)], mat, uv=uv)
def group(objs, loc=(0, 0, 0), rot=(0, 0, 0), s=1.):
    e = bpy.data.objects.new('e', None); sc.collection.objects.link(e)
    for o in objs:
        if o.parent is None: o.parent = e
    e.location = loc; e.rotation_euler = Euler(rot); e.scale = (s, s, s); return e
def made(fn):
    before = set(sc.collection.objects); fn(); return [o for o in sc.collection.objects if o not in before]

# ---- studio ----
def lamp(p, size, e, col=(1, 1, 1), at=(0, 0, 0)):
    d = bpy.data.lights.new('a', 'AREA'); d.shape = 'RECTANGLE'; d.size, d.size_y = size; d.energy = e; d.color = col
    a = bpy.data.objects.new('a', d); a.location = p; sc.collection.objects.link(a); a.rotation_euler = (Vector(at) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
def studio(cam=(0, -8, .5), at=(0, 0, 0), lens=85, floor=None, key=1., cards=1., sky=.5):
    global sc
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = w.node_tree.nodes['Background']; b.inputs[0].default_value = (.10, .11, .15, 1); b.inputs[0].default_value = (.20, .20, .22, 1) if sky > 1 else (.10, .11, .15, 1); b.inputs[1].default_value = sky
    lamp((-3.2, -5, 5), (2.2, 3), 420 * key, (1, .95, .88)); lamp((4, -4.5, 1.5), (1., 4), 130 * key, (.85, .92, 1))
    lamp((-4.5, 2.6, 1.2), (1, 5), 420, (1, .06, .07)); lamp((4.5, 2.6, 1.6), (1, 5), 420, (.12, .32, 1)); lamp((0, 2.5, 5), (4, .8), 260, (1, .9, .8))
    # Cards behind the camera: what flat metal has to reflect.
    for x, z, w_, h_, e, col in ((-3.4, 1.2, 1.2, 7, 150, (1, .96, .9)), (1.2, 4.2, 5, .9, 120, (1, 1, 1)), (3.6, -1.4, .7, 6, 70, (.8, .9, 1)), (-.6, -4, 4, .7, 50, (1, .8, .6))): lamp((x, -11, z), (w_, h_), e * cards, col)
    c = bpy.data.cameras.new('c'); c.lens = lens; c.sensor_width = 36; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); o.location = cam
    q = (Vector(at) - Vector(cam)).to_track_quat('-Z', 'Y'); o.rotation_euler = q.to_euler(); sc.camera = o
    m = Mat((0, 0, 0), 0, 1); m.b.inputs['Specular IOR Level'].default_value = 0; m.K.new(m.img('bg').outputs[0], m.b.inputs['Emission Color']); m.b.inputs['Emission Strength'].default_value = .8
    far = 16; w_ = 36 / lens * far * 1.02; p = plane(w_, w_, m); p.location = o.location + q @ Vector((0, 0, -far)); p.rotation_euler = (q @ Euler((-pi / 2, 0, 0)).to_quaternion()).to_euler()
    p.visible_diffuse = p.visible_glossy = p.visible_shadow = False
    if floor is not None:
        f = Mat((.018, .019, .026), 0, .30, grain=.12, scale=9, var=.12); g = plane(14, 7, f); place(g, (0, .5, floor), (pi / 2 - pi, 0, 0))
    r = sc.render; r.engine = 'CYCLES'; r.resolution_x = r.resolution_y = int(size); r.image_settings.file_format = 'PNG'; r.threads_mode = 'FIXED'; r.threads = 9
    y = sc.cycles; y.device = 'CPU'; y.samples = int(spp); y.use_denoising = True; y.max_bounces = 6; y.sample_clamp_indirect = 6; sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'

# ---- the objects ----
def bell():
    studio((-1.5, -7.6, 1.1), (0.06, 0, 0), 92)
    wood = Mat((.03, .012, .006), 0, .4, .3); place(box(2.15, .16, 2.15, wood, .05), (0, .165, 0)); wp = Mat((1, 1, 1), 0, .30, .35, var=.08).paint('wood'); wp.bump(wp.img('wood', True).outputs[0], .25, .02); place(plane(2.05, 2.05, wp), (0, .082, 0))
    prof = [(0, .30), (.13, .30), (.135, .27), (.16, .255), (.40, .25), (.44, .235), (.46, .215), (.50, .215), (.66, .195), (.74, .16), (.80, .10), (.84, .02), (.86, -.05), (.885, -.06), (.885, -.09), (.83, -.09)]
    g = lathe(prof, brass(), 128); mod(g, 'SUBSURF', levels=2, render_levels=2); place(g, (0, -.03, 0), (pi / 2, 0, 0))
    bolt = lambda x, z, r: (place(cyl(r * 1.45, .03, steel(), .008), (x, .06, z), (pi / 2, 0, 0)), place(cyl(r, .09, steel(), .015, 6), (x, .02, z), (pi / 2, 0, .3)))
    for x in (-.9, .9):
        for z in (-.9, .9): bolt(x, z, .062)
    place(cyl(.085, .10, steel(), .02, 6), (0, -.36, 0), (pi / 2, 0, .2))
    def ham():
        rod((0, 0, -.95), (0, 0, .42), .045, Mat((.32, .13, .045), 0, .35, .5, grain=.2, scale=12)); h = cyl(.15, .52, steel(), .035); place(h, (0, 0, .46), (0, pi / 2, 0)); place(cyl(.165, .10, brass(), .02), (-.27, 0, .46), (0, pi / 2, 0))
    group(made(ham), (.86, -.62, -.10), (-.12, .42, 0), 1.05)

def chair():
    studio((-2.5, -6.6, 1.5), (.02, .1, .04), 88, -1.12, 1.9, 2.4, 1.5)
    fr = Mat((.055, .058, .066), .85, .30, .2, grain=.06, scale=40, var=.1).worn((.45, .44, .43), 9, .35); pan = Mat((.07, .073, .082), .85, .27, .3, grain=.10, scale=5, var=.1).worn((.42, .41, .40), 7, .30)
    def it():
        for s in (-1, 1):
            tube([(s * .52, -.62, -1.1), (s * .52, .30, .12)], .042, fr, smooth=False)
            tube([(s * .52, .62, -1.1), (s * .52, -.42, .0)], .042, fr, smooth=False)
        bent([(-.52, .28, .10), (-.52, .52, 1.12), (.52, .52, 1.12), (.52, .28, .10)], .042, fr, .2)
        rod((-.52, -.50, -.94), (.52, -.50, -.94), .03, fr); rod((-.52, .52, -.98), (.52, .52, -.98), .03, fr)
        seat = plane(.98, .98, pan, 24, 24, lambda x, z: .05 * (1 - (x / .49) ** 2) * (1 - (z / .49) ** 2)); mod(seat, 'SOLIDIFY', thickness=.035); bevel(seat, .012); place(seat, (0, -.05, .10), (-pi / 2, 0, 0))
        back = lambda x, z: .10 * (1 - (x / .5) ** 2)
        b = plane(1.0, .50, pan, 30, 12, back); mod(b, 'SOLIDIFY', thickness=.03); bevel(b, .012); place(b, (0, .43, .86), (-.23, 0, 0))
        l = plane(.80, .40, decal('paint', .45), 30, 12, lambda x, z: back(x, z) - .022); place(l, (0, .43, .86), (-.23, 0, 0))
        for s in (-1, 1):
            for y in (-.62, .62): place(cyl(.055, .07, rubber(), .015), (s * .52, y, -1.085))
            place(cyl(.05, .12, steel(), .012), (s * .52, 0, -.29), (0, pi / 2, 0))
    group(made(it), (0, 0, 0), (0, 0, -.16))

def ladder():
    studio((-1.15, -6.6, -1.35), (0, 0, .30), 58, -1.55, 1.1)
    al = Mat((.66, .67, .70), 1, .30, grain=.08, scale=35, var=.12).worn((.22, .22, .24), 8, .5); red = Mat((.42, .008, .016), 0, .30, .4, grain=.05, scale=30, var=.08).worn((.10, .02, .02), 9, .5)
    def side(front):
        for s in (-1, 1): 
            o = box(.10, .20, 3.7, al, .012); o.location = (s * .78, 0, 0); o.rotation_euler = (0, -s * .115, 0)
            p = box(.17, .24, .14, rubber(), .03); p.location = (s * .985, 0, -1.80); p.rotation_euler = (0, -s * .115, 0)
        for i in range(6):
            z = -1.45 + i * .56; w = .78 - z * .1155
            if front:
                o = box(w * 2 - .06, .26, .055, al, .012); o.location = (0, 0, z)
                for k in range(4): r = rod((-w + .05, -.105 + k * .07, z + .030), (w - .05, -.105 + k * .07, z + .030), .010, al)
            else: rod((-w, 0, z), (w, 0, z), .032, al)
    a = group(made(lambda: side(True)), (0, -.12, .28), (-.17, 0, 0)); b = group(made(lambda: side(False)), (0, .52, .28), (.19, 0, 0))
    t = box(1.36, .52, .13, red, .035); t.location = (0, .20, 2.12)
    for s in (-1, 1): rod((s * .70, -.02, .55), (s * .72, .42, .55), .018, steel())

def mic():
    studio((0, -8, .3), (0, 0, 0), 92)
    def it():
        black = Mat((.010, .010, .012), .3, .30, .3, grain=.06, scale=70, var=.06)
        body = lathe([(0, -2.05), (.17, -2.05), (.185, -2.02), (.19, -1.9), (.22, -1.0), (.27, -.25), (.31, -.02), (.36, .10), (.37, .14), (.37, .17)], black); mod(body, 'SUBSURF', levels=1, render_levels=2)
        ring = lathe([(.36, .13), (.475, .15), (.50, .17), (.50, .27), (.475, .29), (.40, .30)], chrome()); bevel(ring, .008, 2)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=56, ring_count=30, radius=.52, location=(0, 0, .60)); s = bpy.context.object; s.data.materials.append(chrome().m)
        for v in s.data.vertices: a = v.co.z * 2.1; x, y = v.co.x, v.co.y; v.co.x, v.co.y = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
        w = s.copy(); w.data = s.data.copy(); sc.collection.objects.link(w)
        for v in w.data.vertices: a = -v.co.z * 4.2; x, y = v.co.x, v.co.y; v.co.x, v.co.y = x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a)
        for o in (s, w): mod(o, 'WIREFRAME', thickness=.016); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
        bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=.485, location=(0, 0, .60)); bpy.context.object.data.materials.append(Mat((.02, .02, .022), 0, .95).m)
        place(lathe([(.525, -.02), (.535, -.02), (.535, .02), (.525, .02), (.525, -.02)], chrome()), (0, 0, .60))
        sw = box(.10, .06, .22, Mat((.45, .006, .012), 0, .25, .5), .02); sw.location = (0, -.285, -.35); sw.rotation_euler = (-.06, 0, 0)
        for k in range(3): place(lathe([(.300 - k * .003, 0), (.312 - k * .003, .008), (.300 - k * .003, .016)], chrome()), (0, 0, -.06 - k * .035))
    group(made(it), (-.34, 0, -.40), (.38, .62, .15), 1.42)

def pad(w=1.5, h=1.5, d=.9, col=(.30, .004, .010), logo=.95):
    """A stuffed vinyl turnbuckle pad with piped seams."""
    vin = Mat(col, 0, .27, .35, grain=.10, scale=30, var=.07); vin.bump(vin.noise(2.2, 5, .55), .55, .10)
    n = 28; v, f = [], []
    b = box(w, d, h, vin, .16, 8); mod(b, 'SUBSURF', levels=2, render_levels=2)
    bpy.context.view_layer.update()
    pip = Mat((.70, .70, .72), 0, .35, .3)
    q = .07
    bent([(-w / 2 + q, -d / 2 + .045, -h / 2 + q), (w / 2 - q, -d / 2 + .045, -h / 2 + q), (w / 2 - q, -d / 2 + .045, h / 2 - q), (-w / 2 + q, -d / 2 + .045, h / 2 - q)], .022, pip, .2, 10, True)
    if logo:
        L = plane(w * logo, w * logo * .62, decal('logo', .25, .15)); L.location = (0, -d / 2 - .012, .0)
def rope(a, b, col, r=.085):
    a, b = Vector(a), Vector(b); m = Mat(col, 0, .42, .15, grain=.10, scale=30)
    w = m.N.new('ShaderNodeTexWave'); w.inputs['Scale'].default_value = 5.; w.inputs['Distortion'].default_value = .6; w.bands_direction = 'DIAGONAL'; c = m.N.new('ShaderNodeTexCoord'); m.K.new(c.outputs['Object'], w.inputs['Vector']); m.bump(w.outputs['Fac'], .45, .02)
    return rod(a, b, r, m)
def turnbuckle():
    studio((-1.7, -7.4, .55), (0, 0, 0), 92)
    rod((0, .95, -3), (0, .95, 3), .24, Mat((.05, .052, .06), .9, .28, .2, var=.08)); pad(1.72, 1.72, .95, logo=.98)
    for s in (-1, 1): rope((s * .45, .15, 0), (s * 3.4, -1.9 if s < 0 else 1.4, .02), (.62, .62, .64) if s < 0 else (.62, .62, .64), .10)
    for s in (-1, 1): bent([(s * .72, .2, .16), (s * 1.0, .2, .16), (s * 1.0, .2, -.16), (s * .72, .2, -.16)], .03, steel(), .08)

def ropes():
    studio((-2.0, -7.4, .9), (0, 0, .06), 90, None, 1.2)
    po = Mat((.05, .052, .06), .9, .26, .2, var=.08); rod((0, .46, -2.4), (0, .46, 2.4), .20, po)
    for z, c in ((.94, (.50, .006, .014)), (0, (.70, .70, .70)), (-.94, (.012, .05, .42))):
        g = made(lambda: pad(.86, .74, .46, (.012, .012, .015) if z else (.30, .004, .010), .94)); group(g, (0, -.06, z), (0, 0, 0))
        for s in (-1, 1): rope((s * .20, .02, z), (s * 4.2, (-3.4 if s < 0 else 1.2), z - .05), c, .082)

def stars():
    studio((-1.5, -7.8, -.5), (0, 0, 0), 92, key=1.5, cards=3, sky=1.6)
    def star(R, mat, x=0, y=0, z=0, rot=0, d=.30, rim=None):
        v = [(0, -d * R, 0), (0, d * R * .3, 0)]
        for i in range(10): a = pi / 2 + i * pi / 5; r = R if i % 2 == 0 else R * .42; v.append((r * math.cos(a), 0, r * math.sin(a)))
        f = [(0, 2 + (i + 1) % 10, 2 + i) for i in range(10)] + [(1, 2 + i, 2 + (i + 1) % 10) for i in range(10)]
        o = mesh(v, [t[::-1] for t in f], mat, False); mod(o, 'BEVEL', width=.012 * R, segments=3, limit_method='ANGLE', angle_limit=.2); return place(o, (x, y, z), (0, rot, 0))
    star(1.12, Mat((1., .60, .16), 1, .30, grain=.10, scale=30, var=.08), 0, -.25, .06)
    star(1.24, Mat((.30, .004, .010), .6, .22, .6), 0, .05, .06, 0, .10)
    for x, z, r, t in ((-1.08, .74, .33, -.28), (1.08, .74, .33, .28), (-1.05, -.88, .33, .2), (1.05, -.88, .33, -.2)): star(r, Mat((.90, .90, .92), 1, .26, grain=.06, scale=40, var=.06), x, .1, z, t, .34)

def boots():
    studio((-3.6, -7.0, 1.5), (-.02, 0, -.02), 84, -1.13, 1.2, .9, 1.1)
    def one(red):
        # Rings from the toe back to the heel, then up the shaft: centre, half-width, half-height, tilt.
        R = [(-.99, -.90, .06, .06, 1.4), (-.95, -.87, .17, .12, 1.45), (-.84, -.84, .235, .17, 1.5), (-.66, -.80, .265, .215, 1.5), (-.46, -.73, .255, .28, 1.38), (-.25, -.62, .245, .37, 1.15), (-.03, -.46, .25, .44, .80), (.10, -.18, .255, .37, .38), (.13, .10, .25, .325, .10), (.12, .42, .30, .365, .0), (.12, .76, .345, .405, -.02), (.10, 1.10, .355, .41, -.02), (.10, 1.14, .34, .395, -.02), (.10, .98, .31, .36, -.02)]
        n, v, f = 32, [], []
        for (y, z, w, h, t) in R:
            for i in range(n):
                a = 2 * pi * i / n; u, q = math.cos(a), math.sin(a); q2 = q * h
                # tilt 0 = level ring round the leg; pi/2 = upright ring round the foot
                p = [w * u, y - q2 * math.cos(t), z + q2 * math.sin(t)]; p[2] = max(p[2], -.99); v.append(p)
        for k in range(len(R) - 1): f += [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)]
        f.append(tuple(range(n))[::-1]); m = leather((.33, .005, .012) if red else (.012, .012, .015), .30); m.bump(m.noise(2.2, 3, .45), .55, .08); o = mesh(v, f, m); mod(o, 'SUBSURF', levels=2, render_levels=2)
        # sole
        L = [(-1.02, .08), (-.97, .19), (-.85, .255), (-.66, .285), (-.4, .265), (-.1, .235), (.2, .25), (.38, .225), (.47, .11)]; pts = [(-w, y) for y, w in L] + [(w, y) for y, w in L[::-1]]; k = len(pts)
        s = mesh([(x, y, -1.10) for x, y in pts] + [(x, y, -.965) for x, y in pts], [tuple(range(k))[::-1], tuple(range(k, 2 * k))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], Mat((.62, .62, .60), 0, .5, grain=.1)); bevel(s, .03)
        # laces up the front
        F = [(-.50, -.45), (-.40, -.33), (-.33, -.18), (-.285, -.01), (-.235, .17), (-.225, .33), (-.245, .50), (-.27, .67), (-.29, .84), (-.305, 1.0)]
        tongue = tube([(0, y + .03, z - .01) for y, z in F], .085, Mat((.62, .62, .64), 0, .5, grain=.2)); lace = Mat((.80, .80, .80), 0, .7, grain=.3, scale=60); ey = chrome()
        for i, (y, z) in enumerate(F):
            for q in (-1, 1): 
                bpy.ops.mesh.primitive_torus_add(major_radius=.026, minor_radius=.009, location=(q * .125, y + .022, z), rotation=(1.35, 0, q * .5)); bpy.context.object.data.materials.append(ey.m)
            if i + 1 < len(F):
                y2, z2 = F[i + 1]
                for q in (-1, 1): tube([(q * .125, y + .01, z), (0, (y + y2) / 2 - .085 - q * .012, (z + z2) / 2), (-q * .125, y2 + .01, z2)], .017, lace)
        place(lathe([(.345, -.055), (.362, -.045), (.364, .045), (.350, .055), (.335, .06)], leather((.012, .012, .015))), (0, .10, 1.10), (0, 0, 0), (1., 1.145, 1.)) 
    group(made(lambda: one(True)), (.46, -.10, 0), (0, 0, -.86), 1.0); group(made(lambda: one(True)), (-.36, -.22, 0), (0, 0, -1.02), 1.0)

def ref():
    studio((0, -8, 0), (0, 0, 0), 92, key=1.15, cards=3, sky=1.8)
    rng = np.random.default_rng(3); K = [(rng.uniform(.6, 2.6), rng.uniform(-.5, .9), rng.uniform(0, 6.3), rng.uniform(.25, 1)) for _ in range(9)]
    fold = lambda x, z: .5 + sum(a * .045 * math.sin(kx * 1.5 * (x + .35 * z) + kz * z * 1.3 + p + .5 * math.sin(z * 1.4 + p)) for kx, kz, p, a in K)
    cl = Mat((1, 1, 1), 0, .78, sheen=.25).paint('stripes'); w = cl.noise(170, 2, .5); cl.bump(w, .25, .008); s = plane(4.4, 4.4, cl, 200, 200, fold); s.rotation_euler = (0, .10, 0)
    def whistle():
        ch = Mat((.88, .88, .90), 1, .20, grain=.03, scale=40, var=.06); n = 40; out = [(.42 * math.cos(a), .42 * math.sin(a)) for a in np.linspace(pi * .5, pi * 2.02, n)] + [(.56, .10), (1.10, .13), (1.10, .42), (.40, .42)]; k = len(out)
        o = mesh([(x, -.21, z) for x, z in out] + [(x, .21, z) for x, z in out], [tuple(range(k)), tuple(range(k, 2 * k))[::-1]] + [(i, k + i, k + (i + 1) % k, (i + 1) % k) for i in range(k)], ch)
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); bevel(o, .035, 5)
        place(lathe([(0, 0), (.30, 0), (.315, .008), (.33, 0)], chrome()), (0, -.212, 0), (pi / 2, 0, 0))
        blk = Mat((.004, .004, .005), 0, .6); b = box(.17, .36, .05, blk, .008); b.location = (.34, 0, .405); b.rotation_euler = (0, 0, 0)
        bpy.ops.mesh.primitive_torus_add(major_radius=.105, minor_radius=.024, major_segments=48, location=(-.50, 0, .20), rotation=(pi / 2, 0, 0)); bpy.context.object.data.materials.append(ch.m); [setattr(p, 'use_smooth', True) for p in bpy.context.object.data.polygons]
        L = plane(.40, .25, decal('logo', .2, .3)); L.location = (0, -.216, 0)
    group(made(whistle), (-.06, -.42, -.22), (.30, .42, -.26), 1.32)
    cord = Mat((.40, .006, .014), 0, .6, grain=.5, scale=45); tube([(-.52, -.25, .22), (-.66, -.12, .62), (-.86, .10, 1.2), (-1.05, .15, 2.4)], .045, cord); tube([(-.52, -.25, .22), (-.42, -.10, .75), (.10, .10, 1.35), (.55, .15, 2.4)], .045, cord)

def mask():
    studio((-1.55, -7.8, .15), (0, 0, 0), 92, key=.85)
    n, m = 260, 300; T = np.linspace(-1, 1, n); G = lambda x, z, x0, z0, sx, sz: np.exp(-((x - x0) / sx) ** 2 - ((z - z0) / sz) ** 2)
    v, uv, f = [], [], []
    # A head: rows from chin to crown, each a deep half-ellipse, then the features pushed in or out.
    for j in range(m):
        z = -1.18 + 2.36 * j / (m - 1); t = z / 1.18; w = .86 * (1 - abs(t) ** 2.6) ** .5 * (1 + .10 * t) if abs(t) < 1 else 0; w *= 1 - .16 * max(0, -t) ** 1.5
        for a in T:
            th = a * pi * .62; x = w * math.sin(th); d = w * 1.12 * math.cos(th); front = max(0, math.cos(th))
            d += front * (.17 * G(x, z, 0, -.10, .13, .26) + .10 * G(x, z, 0, -.22, .16, .10) + .05 * G(x, z, 0, .28, .55, .13) - .085 * G(x, z, .30, .08, .19, .13) - .085 * G(x, z, -.30, .08, .19, .13) + .05 * G(x, z, .42, -.18, .22, .2) + .05 * G(x, z, -.42, -.18, .22, .2) + .08 * G(x, z, 0, -.62, .30, .17) + .10 * G(x, z, 0, -.98, .28, .16))
            v.append((x, -d, z)); uv.append((.5 + x / 2.05, .5 + z / 2.36 * .98))
    f = [(j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i) for j in range(m - 1) for i in range(n - 1)]
    s = Mat((1, 1, 1), 0, .30, .35, sheen=.1).paint('mask'); mt = s.img('mask_m', True); r = s.N.new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = .85; s.K.new(mt.outputs[0], r.inputs[0]); s.K.new(r.outputs[0], s.b.inputs['Metallic'])
    s.bump(s.noise(90, 2, .5), .12, .01); s.bump(s.noise(2.6, 4, .5), .25, .05); s.bump(s.img('mask_h', True).outputs[0], 1., .045)
    o = mesh(v, f, s, uv=uv); group([o], (0, .3, .0), (0, 0, -.10), 1.12)
    place(cyl(.62, 1.2, Mat((.010, .010, .013), 0, .6), .1), (0, .45, -1.75))

def belt():
    studio((-1.1, -7.9, .5), (0, 0, 0), 92, cards=0)
    m = Mat((0, 0, 0), 0, 1); m.b.inputs['Specular IOR Level'].default_value = 0; t = m.img('belt'); m.K.new(t.outputs[0], m.b.inputs['Emission Color']); m.K.new(t.outputs[1], m.b.inputs['Alpha']); m.b.inputs['Emission Strength'].default_value = 1.15
    w = 6.3; place(plane(w, w * 834 / 1800, m, 60, 1, lambda x, z: .055 * x * x), (0, 0, 0), (0, -.10, 0))

def emblem():
    studio((-1.2, -7.8, .5), (0, 0, 0), 92, key=1.1, cards=1.5)
    e = Mat((.006, .006, .010), 0, .22, .6, var=.05); place(cyl(1.16, .16, e, .03, 128), (0, .10, 0), (pi / 2, 0, 0))
    rim = lathe([(1.00, 0), (1.02, .09), (1.06, .125), (1.16, .13), (1.20, .10), (1.24, .02), (1.24, -.14)], gold(), 160); mod(rim, 'SUBSURF', levels=1, render_levels=2); place(rim, (0, .02, 0), (pi / 2, 0, 0))
    g = gold()
    for i in range(72):
        a = 2 * pi * i / 72; bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.040, location=(1.11 * math.cos(a), -.112, 1.11 * math.sin(a))); o = bpy.context.object; o.data.materials.append(g.m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    L = plane(1.86, 1.86 * 810 / 1420, decal('logo', .18, .35)); L.location = (0, -.02, .03)
    star = lambda x, z, r: mesh([(x, -.075, z)] + [(x + (r if i % 2 == 0 else r * .42) * math.cos(pi / 2 + i * pi / 5), .015, z + (r if i % 2 == 0 else r * .42) * math.sin(pi / 2 + i * pi / 5)) for i in range(10)], [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)], g, False)
    for x, z in ((-.30, .72), (0, .78), (.30, .72), (-.30, -.70), (0, -.76), (.30, -.70)): star(x, z, .115)


def render(models):
    for name in names:
        models[name.replace('-', '_')](); bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    render(globals())
