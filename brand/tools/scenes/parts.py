# What the warehouse and the bingo hall share: worn materials, tubes and boxes, the ring, haze and lights.
# Both scenes start with "from parts import *". A change here changes both.
import bpy, sys, math, random
from mathutils import Vector, noise
D=sys.argv[-2]+'/'; KIND=sys.argv[-1]; PAGE=KIND.endswith('page'); random.seed(11)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=16 if PAGE else 30; S.cycles.use_denoising=True; S.cycles.max_bounces=4; S.cycles.volume_bounces=0
S.render.threads_mode='FIXED'; S.render.threads=7; S.render.resolution_x,S.render.resolution_y=(1920,874) if PAGE else (2480,320); S.view_settings.view_transform='Standard'; S.render.filepath=D+KIND+'.png'
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.010,.005,.024,1)
def img(f,data=False):
    i=bpy.data.images.load(D+f,check_existing=True)
    if data: i.colorspace_settings.name='Non-Color'
    return i
def mat(c=(.1,.1,.1),r=.7,m=0,ci=None,ri=None,hi=None,ei=None,k=1,bump=.5,dist=.02,rust=0,alpha=False):
    M=bpy.data.materials.new('m'); M.use_nodes=True; t=M.node_tree; L=t.links.new; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    def tx(f,d=False): x=t.nodes.new('ShaderNodeTexImage'); x.image=img(f,d); x.extension='MIRROR'; return x
    if ci: x=tx(ci); L(x.outputs[0],b.inputs['Base Color']); alpha and L(x.outputs[1],b.inputs['Alpha'])
    if ri: L(tx(ri,True).outputs[0],b.inputs['Roughness'])
    if ei: L(tx(ei).outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=k
    if hi: u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=bump; u.inputs['Distance'].default_value=dist; L(tx(hi,True).outputs[0],u.inputs['Height']); L(u.outputs[0],b.inputs['Normal'])
    if rust: # worn steel: rust where the paint has gone, and small dents
        tc=t.nodes.new('ShaderNodeTexCoord'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=9; n.inputs['Detail'].default_value=9; L(tc.outputs['Object'],n.inputs['Vector']); rp=t.nodes.new('ShaderNodeValToRGB'); rp.color_ramp.elements[0].position=1-rust-.08; rp.color_ramp.elements[1].position=1-rust+.05; L(n.outputs[0],rp.inputs[0])
        mx=t.nodes.new('ShaderNodeMixRGB'); mx.inputs[1].default_value=(*c,1); mx.inputs[2].default_value=(.16,.06,.025,1); L(rp.outputs[0],mx.inputs[0]); L(mx.outputs[0],b.inputs['Base Color'])
        q=t.nodes.new('ShaderNodeMath'); q.operation='MULTIPLY_ADD'; q.inputs[1].default_value=.45; q.inputs[2].default_value=r; L(rp.outputs[0],q.inputs[0]); L(q.outputs[0],b.inputs['Roughness'])
        u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.35; u.inputs['Distance'].default_value=.01; L(n.outputs[0],u.inputs['Height']); L(u.outputs[0],b.inputs['Normal'])
    return M
COL=[S.collection]
def add(me,m=None,smooth=False):
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    o=bpy.data.objects.new('o',me); COL[0].objects.link(o); return o
def quad(ps,m,uv=(1,1)):
    me=bpy.data.meshes.new('q'); me.from_pydata(ps,[],[(0,1,2,3)]); u=me.uv_layers.new()
    for j,(a,b) in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[j].uv=(a*abs(uv[0])+(uv[0]<0),b*abs(uv[1])+(uv[1]<0))  # below zero: mirrored
    return add(me,m)
def box(p,s,m,rot=(0,0,0),bev=.006):
    x,y,z=[v/2 for v in s]; v=[(a*x,b*y,c*z) for c in(-1,1) for a,b in((-1,-1),(1,-1),(1,1),(-1,1))]; me=bpy.data.meshes.new('b'); me.from_pydata(v,[],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]); u=me.uv_layers.new()
    for l in range(24): u.data[l].uv=((0,0),(1,0),(1,1),(0,1))[l%4]
    o=add(me,m); o.location=p; o.rotation_euler=rot
    if bev: q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=2
    return o
def tube(ps,r,m,smooth=False):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=3; s=c.splines.new('POLY'); s.points.add(len(ps)-1)
    for q,p in zip(s.points,ps): q.co=(*p,1)
    c.use_fill_caps=True; c.materials.append(m); o=bpy.data.objects.new('t',c); COL[0].objects.link(o); return o
def sheet(f,nu,nv,m,seed,dent):
    """A pressed steel plate, bent by use."""
    v=[]
    for j in range(nv+1):
        for i in range(nu+1): p=Vector(f(i/nu,j/nv)); n=noise.noise(p*5+Vector((seed*3.1,0,0))); p.z+=dent*n; p.y+=dent*.5*n; v.append(p)
    me=bpy.data.meshes.new('s'); me.from_pydata(v,[],[(j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)]); o=add(me,m,True); q=o.modifiers.new('s','SOLIDIFY'); q.thickness=.006; return o
steel=mat((.30,.29,.32),.36,.9,rust=.36); grey=mat((.11,.105,.12),.42,.5,rust=.34); black=mat((.02,.02,.025),.5,.3,rust=.30); wirem=mat((.42,.39,.42),.34,1,rust=.40); galv=mat((.36,.36,.40),.40,.95,rust=.30); wood=mat(ci='wood.png',r=.6); dark=mat((.012,.010,.016),.9)
def barbed(a,b,sag,r,step,barb,seed):
    """Two wires twisted together, with a knot of barbs every few inches."""
    a,b=Vector(a),Vector(b); L=(b-a).length; n=int(L/.03); side=(b-a).cross(Vector((0,0,1))).normalized(); rnd=random.Random(seed)
    mid=lambda t:a.lerp(b,t)+Vector((0,0,-sag*math.sin(t*math.pi)+.014*math.sin(t*L*5+seed)+.010*math.sin(t*L*11+seed*2)))
    for ph in(0,math.pi): tube([mid(k/n)+side*r*1.1*math.cos(k*.75+ph)+Vector((0,0,r*1.1*math.sin(k*.75+ph))) for k in range(n+1)],r,wirem)
    k=step*.5
    while k<L:
        p=mid(k/L); d=(b-a).normalized()
        for q in(-1,1):
            u=(side*rnd.uniform(-1,1)+Vector((0,0,rnd.choice((-1,1))*rnd.uniform(.6,1)))).normalized(); tube([p+d*q*.012-u*barb,p+d*q*.004,p+d*q*.012+u*barb],r*.8,wirem)
        tube([p-d*.022,p+d*.022],r*2.3,wirem); k+=step*rnd.uniform(.85,1.15)
def ring(cx,cy,h,r=0,step=0,barb=0,wire=True):
    """The ring: rusty barbed wire where the ropes go, or real ropes."""
    canvas=mat(ci='canvas.png',r=.85); apron=mat((.030,.012,.075),.62); pad=mat((.045,.015,.11),.42)
    box((cx,cy,1.02),(2*h+.3,2*h+.3,.10),dark,bev=.02); quad([(cx-h-.14,cy-h-.14,1.075),(cx+h+.14,cy-h-.14,1.075),(cx+h+.14,cy+h+.14,1.075),(cx-h-.14,cy+h+.14,1.075)],canvas)
    for sx,sy in((0,-1),(1,0),(-1,0)): # cloth around the base, hanging in folds
        n=130; v=[]
        for j in(0,1):
            for i in range(n+1): t=(i/n-.5)*2*(h+.14); f=(h+.15)+(.05 if j==0 else 0)*math.sin(i*.55+1.2*math.sin(i*.17)); v.append((cx+(t if sy else sx*f),cy+(sy*f if sy else t),(.02 if j==0 else 1.05)))
        me=bpy.data.meshes.new('a'); me.from_pydata(v,[],[(i,i+1,n+2+i,n+1+i) for i in range(n)]); add(me,apron,True)
    q=(h+.215); w=1.25; quad([(cx-w/2,cy-q,.20),(cx+w/2,cy-q,.20),(cx+w/2,cy-q,.20+w*750/1412),(cx-w/2,cy-q,.20+w*750/1412)],mat(ci='wrw-mark.png',r=.8,alpha=True))
    C=[(-1,-1),(1,-1),(1,1),(-1,1)]
    for a,b in C:
        tube([(cx+a*(h+.03),cy+b*(h+.03),0),(cx+a*(h+.03),cy+b*(h+.03),2.52)],.052,steel)
        for z in(.42,.80,1.18): tube([(cx+a*h,cy+b*h,1.08+z),(cx+a*(h-.20),cy+b*(h-.20),1.08+z)],.016,steel)
        if (a,b)!=(-1,-1): box((cx+a*(h-.17),cy+b*(h-.17),2.26),(.20,.20,.24),pad,(0,0,.78),.05)
    k=0
    for i in range(4):
        a,b=C[i],C[(i+1)%4]
        for z in(.42,.80,1.18):
            if not wire: tube([(cx+a[0]*(h-.18),cy+a[1]*(h-.18),1.08+z),(cx+b[0]*(h-.18),cy+b[1]*(h-.18),1.08+z)],.026,mat((.30,.07,.68) if z==.80 else (.70,.68,.74),.5)); continue
            for e in(0,1): k+=1; barbed((cx+a[0]*(h-.18),cy+a[1]*(h-.18),1.08+z+e*.03),(cx+b[0]*(h-.18),cy+b[1]*(h-.18),1.08+z-e*.05),.03+.05*e,r,step,barb,k)
    if not wire: return
    # a loose end wound round the near corner post
    n=150; ps=[(cx-h-.03+(.075+.02*math.sin(i*.31))*math.cos(i*.32),cy-h-.03+(.075+.02*math.sin(i*.31))*math.sin(i*.32),1.20+i/n*1.25) for i in range(n)]; tube(ps,r,wirem)
    for i in range(4,n,6): p=Vector(ps[i]); u=Vector((random.uniform(-1,1),random.uniform(-1,.2),random.uniform(-1,1))).normalized()*barb; tube([p-u,p+u],r*.8,wirem)
def smoke(thick,depth):
    haze=bpy.data.materials.new('haze'); haze.use_nodes=True; t=haze.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); v=t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Color'].default_value=(.8,.74,1,1); v.inputs['Density'].default_value=thick; v.inputs['Anisotropy'].default_value=.3; t.links.new(v.outputs[0],o.inputs['Volume']); box((0,depth/2+1.5,3.4),(46,depth-3.5,6.7),haze,bev=0)
def light(kind,p,to,c,e,size=1,sy=None,deg=60,blend=.6):
    l=bpy.data.lights.new('l',kind); l.color=c; l.energy=e
    if kind=='AREA': l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size
    else: l.shadow_soft_size=size; l.spot_size=math.radians(deg); l.spot_blend=blend
    o=bpy.data.objects.new('l',l); o.location=p; o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; S.collection.objects.link(o)
