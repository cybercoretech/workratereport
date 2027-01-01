"""blender -b -P cut_faces.py -- TEXDIR OUTDIR size samples slug ... : a clay face with nothing behind it. Run by make_bucks.py."""
import sys, os, importlib
A=os.environ['AV']; sys.path.insert(0,A); sys.dont_write_bytecode=True
import bpy
M=importlib.import_module(os.environ['MOD'])
OUT,names=M.OUT,M.names
for n in names:
    getattr(M,n.replace('-','_'))(); s=bpy.context.scene
    for o in list(s.objects):
        if o.type=='MESH' and any(nd.type=='TEX_IMAGE' and nd.image and 'bg' in nd.image.name for m in o.data.materials if m and m.node_tree for nd in m.node_tree.nodes): o.hide_render=True; print('HID',o.name)
    s.render.film_transparent=True; s.render.image_settings.color_mode='RGBA'; s.render.filepath=f'{OUT}/{n}.png'; bpy.ops.render.render(write_still=True)
