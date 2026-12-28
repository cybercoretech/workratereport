"""Strikes a badge from its die (badge_die.py) and photographs it, on a clear background. Run by make_badges.py.

    blender -b -P badge.py -- WORKDIR OUTDIR size samples name:enamel ...      (enamel: purple, green or blue)
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R
from render import *

ENAMEL = {'purple': (.062, .006, .24), 'green': (.0, .085, .03), 'blue': (.004, .035, .21)}
STEP, DEEP = 2, .40

def metal(name, enamel):
    m = Mat((1, 1, 1), 1, .2); N, K, b = m.N, m.K, m.b; img = m.img(f'{name}-mask', True); sp = N.new('ShaderNodeSeparateColor'); K.new(img.outputs[0], sp.inputs[0]); isgold, isenamel, grime = sp.outputs
    def mix(f, a, c, kind='RGBA'):
        x = N.new('ShaderNodeMix'); x.data_type = kind; i, j, o = (6, 7, 2) if kind == 'RGBA' else (2, 3, 0); K.new(f, x.inputs[0])
        for at, v in ((i, a), (j, c)):
            if hasattr(v, 'links'): K.new(v, x.inputs[at])
            else: x.inputs[at].default_value = (*v, 1) if kind == 'RGBA' else v
        return x.outputs[o]
    def times(v, k): t = N.new('ShaderNodeMath'); t.operation = 'MULTIPLY'; K.new(v, t.inputs[0]); t.inputs[1].default_value = k; return t.outputs[0]
    plate = mix(isgold, (.78, .79, .82), (1., .70, .28)); old = mix(isgold, (.05, .05, .06), (.13, .055, .012)); struck = mix(times(grime, .86), plate, old)
    ink = m.img(f'{name}-ink', True).outputs[0]; dark = tuple(c * .16 + .002 for c in ENAMEL[enamel]); K.new(mix(ink, mix(isenamel, struck, ENAMEL[enamel]), dark), b.inputs['Base Color'])
    both = N.new('ShaderNodeMath'); both.operation = 'MAXIMUM'; K.new(isenamel, both.inputs[0]); K.new(ink, both.inputs[1]); isenamel = both.outputs[0]; K.new(mix(isenamel, 1., 0., 'FLOAT'), b.inputs['Metallic'])
    wear = N.new('ShaderNodeMapRange'); K.new(m.noise(7., 10, .7), wear.inputs['Value']); wear.inputs['From Min'].default_value = .3; wear.inputs['From Max'].default_value = .7; wear.inputs['To Min'].default_value = .17; wear.inputs['To Max'].default_value = .36
    K.new(mix(isenamel, mix(grime, wear.outputs[0], .55, 'FLOAT'), .10, 'FLOAT'), b.inputs['Roughness']); m.bump(m.noise(140., 4), .05, .004); return m

def strike(name, enamel):
    studio((-1.0, -8.3, .45), (0, 0, 0), 92, key=1.25, cards=1.0, sky=.5)
    for o in list(R.sc.collection.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o)
    # The colored stage lights are for the avatars. A badge is photographed in white light, with big soft boxes to reflect.
    for o in list(R.sc.collection.objects):
        if o.type == 'LIGHT' and max(o.data.color) - min(o.data.color) > .5: o.data.color = (1, 1, 1); o.data.energy = 200
    lamp((-3.5, -9, 4.5), (5, 5), 420, (1, .98, .95)); lamp((5, -7, 0), (1.6, 6), 200, (.94, .97, 1))
    R.sc.render.film_transparent = True; R.sc.render.image_settings.color_mode = 'RGBA'; R.sc.cycles.max_bounces = 8
    z = np.load(f'{D}/{name}.npz'); h, body = z['h'][::STEP, ::STEP], z['body'][::STEP, ::STEP]; H, W = h.shape; k = 2.0 / W
    jj, ii = np.meshgrid(np.arange(W), np.arange(H)); v = np.stack([(jj - W / 2) * k, -h * DEEP, (H / 2 - ii) * k], -1).reshape(-1, 3); idx = np.arange(H * W).reshape(H, W)
    ok = body[:-1, :-1] & body[1:, :-1] & body[1:, 1:] & body[:-1, 1:]; f = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1)[ok]
    used = np.unique(f); new = np.full(H * W, -1); new[used] = np.arange(len(used)); uv = np.stack([(jj + .5) / W, 1 - (ii + .5) / H], -1).reshape(-1, 2)[used].astype(np.float32); f = new[f]
    # the edge: every open side runs straight back
    e = np.concatenate([f[:, [a, (a + 1) % 4]] for a in range(4)]); key = np.sort(e, 1); _, at, many = np.unique(key, axis=0, return_index=True, return_counts=True); rim = e[at[many == 1]]
    pts = v[used]; side = np.unique(rim); back = np.full(len(pts), -1); back[side] = np.arange(len(side)) + len(pts); far = pts[side].copy(); far[:, 1] = .085
    pts = np.concatenate([pts, far]); uv = np.concatenate([uv, uv[side]]); f = np.concatenate([f, np.stack([rim[:, 1], rim[:, 0], back[rim[:, 0]], back[rim[:, 1]]], -1)])
    me = bpy.data.meshes.new('badge'); me.vertices.add(len(pts)); me.vertices.foreach_set('co', pts.astype(np.float32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.ravel().astype(np.int32))
    me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 4, dtype=np.int32)); me.uv_layers.new(name='UV').data.foreach_set('uv', uv[f.ravel()].ravel()); me.update(calc_edges=True); me.validate()
    o = link(me, metal(name, enamel)); group([o], (0, 0, 0), (0, 0, -.16), .98)


if __name__ == '__main__':
    for job in names:
        name, enamel = job.split(':'); strike(name, enamel); bpy.context.scene.render.filepath = f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
