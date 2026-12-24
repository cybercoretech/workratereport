"""blender -b -P render.py -- WORKDIR out.png width samples : lights and renders the sculpted WRW belt."""
import bpy,numpy as np,sys,os,math
D,out,width,spp=sys.argv[sys.argv.index('--')+1:]; width,spp=int(width),int(spp); D,out=os.path.abspath(D),os.path.abspath(out)
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
H=np.load(D+'/height.npy'); L=np.load(D+'/strap.npy'); st=2 if width>1200 else 3
h,l=H[::st,::st],L[::st,::st]; ny,nx=h.shape; ky=np.arange(ny)[:,None]*np.ones(nx); kx=np.arange(nx)*np.ones((ny,1))
U=.01*st/2; x=(kx-nx/2)*U; y=-(ky-ny/2)*U; z=h*.0105-.016*x**2-.012*y**2
co=np.stack([x,y,z],-1).reshape(-1,3).astype(np.float32); idx=np.arange(ny*nx).reshape(ny,nx)
ok=(l[:-1,:-1]>.5)&(l[1:,:-1]>.5)&(l[:-1,1:]>.5)&(l[1:,1:]>.5)
q=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1)[ok]; used,q=np.unique(q,return_inverse=True); q=q.reshape(-1,4); uv=np.stack([kx/nx,1-ky/ny],-1).reshape(-1,2)[used].astype(np.float32); co=co[used]
me=bpy.data.meshes.new('belt'); me.vertices.add(len(co)); me.vertices.foreach_set('co',co.ravel()); me.loops.add(q.size); me.loops.foreach_set('vertex_index',q.ravel().astype(np.int32))
me.polygons.add(len(q)); me.polygons.foreach_set('loop_start',np.arange(0,q.size,4,dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.ones(len(q),bool)); u=me.uv_layers.new(name='UV'); u.data.foreach_set('uv',uv[q.ravel()].ravel())
ob=bpy.data.objects.new('belt',me); sc.collection.objects.link(ob)
m=bpy.data.materials.new('m'); me.materials.append(m); m.use_nodes=True; N,K=m.node_tree.nodes,m.node_tree.links; N.clear()
def tex(n):
    t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{D}/m_{n}.png'); t.image.colorspace_settings.name='Non-Color'; return t.outputs['Color']
def noise(scale,det=6,rough=.6):
    c=N.new('ShaderNodeTexCoord'); t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=scale; t.inputs['Detail'].default_value=det; t.inputs['Roughness'].default_value=rough; K.new(c.outputs['Object'],t.inputs['Vector']); return t.outputs['Fac']
def bump(src,s,d):
    b=N.new('ShaderNodeBump'); b.inputs['Strength'].default_value=s; b.inputs['Distance'].default_value=d; K.new(src,b.inputs['Height']); return b.outputs['Normal']
cav=tex('cavity')
def bsdf(col,metal,rough,dark=None,coat=0,nrm=None,var=0):
    b=N.new('ShaderNodeBsdfPrincipled'); b.inputs['Metallic'].default_value=metal; b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.04
    if dark:
        x=N.new('ShaderNodeMix'); x.data_type='RGBA'; x.inputs[6].default_value=(*col,1); x.inputs[7].default_value=(*dark,1); K.new(cav,x.inputs[0]); K.new(x.outputs[2],b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value=(*col,1)
    if nrm is not None: K.new(nrm,b.inputs['Normal'])
    if var:
        r=N.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=rough-var; r.inputs['To Max'].default_value=rough+var; K.new(noise(3.2),r.inputs['Value']); K.new(r.outputs[0],b.inputs['Roughness'])
    return b.outputs[0]
fine=bump(noise(38,3),.05,.02); grain=bump(noise(13,9,.72),.55,.05)
cur=bsdf((1.0,.68,.27),1,.17,(.10,.045,.012),nrm=fine,var=.05)
for n,s in (('silver',bsdf((.90,.91,.94),1,.15,(.10,.10,.12),nrm=fine,var=.04)),('red',bsdf((.50,.004,.012),0,.22,(.10,.001,.004),1)),('blue',bsdf((.006,.035,.30),0,.25,(.002,.008,.07),1)),('black',bsdf((.006,.006,.009),0,.2,None,1)),('gem',bsdf((.75,.003,.02),.45,.05,None,1)),('sapphire',bsdf((.01,.09,.85),.45,.05,None,1)),('leather',bsdf((.016,.014,.015),0,.46,(.004,.004,.004),.12,grain)),('thread',bsdf((.72,.50,.20),0,.6))):
    x=N.new('ShaderNodeMixShader'); K.new(tex(n),x.inputs[0]); K.new(cur,x.inputs[1]); K.new(s,x.inputs[2]); cur=x.outputs[0]
o=N.new('ShaderNodeOutputMaterial'); K.new(cur,o.inputs[0])
def lamp(p,size,e,col=(1,1,1)):
    d=bpy.data.lights.new('a','AREA'); d.shape='RECTANGLE'; d.size,d.size_y=size; d.energy=e; d.color=col; a=bpy.data.objects.new('a',d); a.location=p; sc.collection.objects.link(a)
    from mathutils import Vector; a.rotation_euler=(-Vector(p)).to_track_quat('-Z','Y').to_euler()
lamp((0,11,9),(24,3.5),2300,(1,.97,.92)); lamp((-14,3,9),(2.5,10),800,(1,.95,.88)); lamp((14,2,8),(2.5,10),650,(.86,.92,1)); lamp((0,-11,7),(20,1.6),380,(1,.86,.7)); lamp((-4,1.6,22),(7,1.2),900); lamp((5,-2.5,22),(5,.8),330)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.20,.19,.21,1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
c=bpy.data.cameras.new('c'); c.lens=85; c.sensor_width=36; co_=bpy.data.objects.new('c',c); sc.collection.objects.link(co_); dist=22.0*85/36*1.0; co_.location=(0,-2.2,dist); 
from mathutils import Vector; co_.rotation_euler=(Vector((0,0,0))-co_.location).to_track_quat('-Z','Y').to_euler(); c.clip_end=300; sc.camera=co_
r=sc.render; r.engine='CYCLES'; r.film_transparent=True; r.resolution_x=width; r.resolution_y=int(width*.4636); r.filepath=out; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'; r.threads_mode='FIXED'; r.threads=9
y=sc.cycles; y.device='CPU'; y.samples=spp; y.use_denoising=True; y.max_bounces=6; y.sample_clamp_indirect=6; sc.view_settings.view_transform='AgX'
try: sc.view_settings.look='AgX - High Contrast'
except Exception as e: print(e)
bpy.ops.render.render(write_still=True)
