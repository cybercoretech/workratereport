# An old brick warehouse after the show: a ring with barbed wire for ropes, under one hanging lamp.
# make_scenes.py runs this: blender -b -P warehouse.py -- <work folder> warehouse|warehouse-page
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
def in_col(name):
    c=bpy.data.collections.new(name); COL[0]=c; return c
def chair(seed):
    c=in_col(f'chair{seed}'); m=(grey,black,steel)[seed%3]; w=.215
    for s in(-1,1):
        tube([(s*w,-.24,0),(s*w,-.02,.44),(s*w,.17,.80),(s*w*.9,.185,.835)],.0125,m); tube([(s*(w-.028),.27,0),(s*(w-.028),-.15,.455)],.0115,m)
    tube([(-w*.9,.185,.835),(w*.9,.185,.835)],.0125,m); tube([(-w,-.17,.14),(w,-.17,.14)],.009,m); tube([(-w+.03,.20,.10),(w-.03,.20,.10)],.009,m)
    sheet(lambda a,b:((a-.5)*.40,(b-.5)*.38+.02,.455-.018*math.sin(a*math.pi)*math.sin(b*math.pi)+.03*(b<.06)*-1),14,14,m,seed,.035)
    sheet(lambda a,b:((a-.5)*.42,.115+b*.075+.035*math.sin(a*math.pi),.66+b*.16),14,6,m,seed+7,.03)
    COL[0]=S.collection; return c
CH=[chair(i) for i in range(4)]
def put(c,p,rot=(0,0,0),s=1):
    o=bpy.data.objects.new('i',None); o.instance_type='COLLECTION'; o.instance_collection=c; o.location=p; o.rotation_euler=rot; o.scale=(s,s,s); S.collection.objects.link(o); return o
def can(p,rot,seed=0):
    c=in_col(f'can{seed}'); n,h=56,30; v=[]
    for j in range(h+1):
        z=j/h*.72
        for i in range(n):
            a=i/n*2*math.pi; r=.215+.045*j/h+.006*(abs(math.sin(z*math.pi/.24))<.22)+.004*math.cos(a*22); q=Vector((math.cos(a),math.sin(a),z*2)); r-=.075*max(0,noise.noise(q*1.5+Vector((seed+2.2,1,0)))); v.append((r*math.cos(a),r*math.sin(a),z))
    f=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(h) for i in range(n)]+[tuple(range(n))[::-1]]; me=bpy.data.meshes.new('can'); me.from_pydata(v,[],f); add(me,galv,True).modifiers.new('s','SOLIDIFY').thickness=.006
    tube([(.262*math.cos(a/40*2*math.pi)*(1-.02*math.sin(a)),.262*math.sin(a/40*2*math.pi),.72) for a in range(41)],.010,galv)
    for s in(-1,1): tube([(s*.25,-.07,.55),(s*.31,-.06,.54),(s*.31,.06,.54),(s*.25,.07,.55)],.007,galv)
    COL[0]=S.collection; put(c,p,rot)
def lid(p,rot):
    c=in_col('lid'); n=48; v=[]
    for j in range(9):
        r=.285*j/8
        for i in range(n): a=i/n*2*math.pi; z=.055*(1-(j/8)**2)+.045*noise.noise(Vector((r*6*math.cos(a),r*6*math.sin(a),5)))*(j>0); v.append((r*math.cos(a),r*math.sin(a),z))
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(8) for i in range(n)]); add(me,galv,True); tube([(-.06,0,.05),(-.05,0,.10),(.05,0,.10),(.06,0,.05)],.007,galv); COL[0]=S.collection; put(c,p,rot)
def table(x,y,a=0):
    """A folding table, put through."""
    c=in_col('table')
    for s in(-1,1):
        n=26; edge=[(s*(.02+.10*random.random()),-.38+.76*i/n) for i in range(n+1)]; far=s*.92; ps=[(q[0],q[1]) for q in edge]+[(far,.38),(far,-.38)]
        if s<0: ps=ps[::-1]
        tl=math.radians(33); me=bpy.data.meshes.new('t'); k=len(ps); rot=lambda q,z:(q[0]*math.cos(tl)-s*z*math.sin(tl)*0,q[1],.06+abs(q[0])*math.sin(tl)+z)
        me.from_pydata([rot(q,0) for q in ps]+[rot(q,.028) for q in ps],[],[tuple(range(k))[::-1],tuple(range(k,2*k))]+[(i,(i+1)%k,k+(i+1)%k,k+i) for i in range(k)]); u=me.uv_layers.new()
        for l,vv in zip(me.loops,u.data): q=me.vertices[l.vertex_index].co; vv.uv=(q.y*.9+.5,q.x*.5+.5)
        add(me,wood)
        for t in(-1,1): tube([(s*.74,t*.30,.06+.74*math.sin(tl)),(s*.80,t*.30,.0)],.012,steel); tube([(s*.12*math.cos(tl),t*.385,.09),(far*math.cos(tl),t*.385,.075+.92*math.sin(tl))],.009,steel)
        tube([(s*.79,-.30,.10),(s*.79,.30,.10)],.010,steel)
        for _ in range(7): e=random.choice(edge); box((e[0]*.5,e[1],.10+random.random()*.05),(random.uniform(.05,.16),.012,.006),wood,(random.uniform(-.5,.5),random.uniform(-.7,.4),random.uniform(-.5,.5)),0)
    COL[0]=S.collection; put(c,(x,y,0),(0,0,a))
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
def ring(cx,cy,h,r,step,barb):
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
            for e in(0,1): k+=1; barbed((cx+a[0]*(h-.18),cy+a[1]*(h-.18),1.08+z+e*.03),(cx+b[0]*(h-.18),cy+b[1]*(h-.18),1.08+z-e*.05),.03+.05*e,r,step,barb,k)
    # a loose end wound round the near corner post
    n=150; ps=[(cx-h-.03+(.075+.02*math.sin(i*.31))*math.cos(i*.32),cy-h-.03+(.075+.02*math.sin(i*.31))*math.sin(i*.32),1.20+i/n*1.25) for i in range(n)]; tube(ps,r,wirem)
    for i in range(4,n,6): p=Vector(ps[i]); u=Vector((random.uniform(-1,1),random.uniform(-1,.2),random.uniform(-1,1))).normalized()*barb; tube([p-u,p+u],r*.8,wirem)
BACK=15.5 if PAGE else 19.5
quad([(-24,-2,0),(24,-2,0),(24,BACK,0),(-24,BACK,0)],mat(ci='floor.png',ri='floor-r.png',hi='floor-h.png',bump=.35),(8,4)); quad([(-24,BACK,0),(24,BACK,0),(24,BACK,8),(-24,BACK,8)],mat(ci='brick.png',r=.88,hi='brick-h.png',bump=.8,dist=.03),(8,1.333))
win=mat((.05,.05,.05),.35,.2,ci='win.png',ei='win-e.png',k=.75); door=mat(ci='door.png',r=.55,m=.4,hi='door-h.png',bump=.9,dist=.05); pipe=mat((.10,.07,.09),.5,.6,rust=.45)
z0,z1=(2.5,4.75) if PAGE else (1.75,3.75)
for x in((-11.2,-7.1,-3.0,3.0,7.1,11.2,15.2,-15.2) if PAGE else (-15.6,-11.4,-3.2,.9,5.0,9.2,13.4,17.6)):
    quad([(x-1.45,BACK-.04,z0),(x+1.45,BACK-.04,z0),(x+1.45,BACK-.04,z1),(x-1.45,BACK-.04,z1)],win,random.choice(((1,1),(-1,1),(1,-1),(-1,-1)))); box((x,BACK-.06,z0-.07),(3.2,.26,.13),mat((.16,.15,.17),.9)); box((x,BACK-.05,z1+.10),(3.1,.14,.20),steel)
dx=0 if PAGE else -7.3
quad([(dx-1.5,BACK-.05,0),(dx+1.5,BACK-.05,0),(dx+1.5,BACK-.05,3.0),(dx-1.5,BACK-.05,3.0)],door)
for s in(-1,1): box((dx+s*1.58,BACK-.08,1.55),(.16,.2,3.1),steel)
for x in(-13.4,-9.15,-5.1,5.05,9.15,13.3): box((x,BACK-.22,4),(.30,.34,8),grey,bev=.01) if PAGE else box((x+1.8,BACK-.22,4),(.26,.34,8),grey,bev=.01)
for z,r in((5.15,.09),(5.4,.05)): tube([(-24,BACK-.35,z),(24,BACK-.35,z)],r,pipe)
for y in(6.5,10.5,14.5): # roof trusses, seen on the page
    for z in(5.0,5.7): tube([(-24,y,z),(24,y,z)],.05,black)
    for i in range(-16,16): tube([(i*1.4,y,5.0),(i*1.4+.7,y,5.7),(i*1.4+1.4,y,5.0)],.025,black)
if PAGE:
    R=(6.15,9.4,2.35); ring(*R,.0062,.19,.040); px,py=-3.75,7.3
    seats=[(-5.6,8.6),(-4.9,8.8),(-4.2,8.6),(-3.4,8.9),(-6.3,8.8),(-7.0,8.5),(-2.6,8.7),(-6.2,10.6),(-5.3,10.7),(-4.5,10.5),(-3.7,10.8),(-7.2,10.6),(-2.9,10.5),(2.0,8.6),(1.6,10),(.9,9.2)]
else:
    R=(5.35,14.0,2.45); ring(*R,.0085,.33,.060); px,py=-6.0,11.6
    seats=[(x*.62+random.uniform(-.06,.06),y+random.uniform(-.1,.1)) for y in(13.2,14.6,16.0) for x in range(-20,5) if not(-13<x<-9)]+[(x*.62,y) for y in(14.4,16) for x in range(16,24)]
for x,y in seats:
    k=random.random(); c=random.choice(CH)
    if k<.12: continue
    put(c,(x,y,0),(0,0,random.uniform(-.25,.25)+math.pi-.35*(x<R[0]) )) if k<.84 else put(c,(x,y,.22),(random.choice((-1.45,1.5)),0,random.uniform(-2,2)))
# what's left of the match
table(px+.1,py+.25,.22)
for n,(p,rot) in enumerate((((-.95,-.05,.0),(0,0,.7)),((.98,.0,.03),(0,0,-2.5)),((.18,.12,.36),(1.12,.35,.5)),((-.35,.30,.40),(-1.2,.2,2.2)),((1.45,.75,.22),(1.52,0,.9)))): put(CH[n%4],(px+p[0],py+p[1],p[2]),rot)
can((px-1.35,py+.85,0),(0,.05,.4),1); can((px+.75,py-.62,.25),(1.52,0,1.05),5); lid((px-.25,py-.75,.03),(.10,-.06,.4))
# a ladder against the wall
lx=px-2.9 if PAGE else -10.1; ly=BACK-.5
for s in(-1,1): box((lx+s*.21,ly-.35,1.35),(.035,.075,2.9),galv,(-.22,0,0))
for q in range(9): zz=.25+q*.29; box((lx,ly-.35-(1.35-zz)*math.tan(.22),zz),(.42,.07,.022),galv)
# light: one lamp over the ring, night through the windows, and haze
haze=bpy.data.materials.new('haze'); haze.use_nodes=True; t=haze.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); v=t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Color'].default_value=(.8,.74,1,1); v.inputs['Density'].default_value=.0085; v.inputs['Anisotropy'].default_value=.3; t.links.new(v.outputs[0],o.inputs['Volume']); box((0,BACK/2+1.5,3.4),(46,BACK-3.5,6.7),haze,bev=0)
def light(kind,p,to,c,e,size=1,sy=None,deg=60,blend=.6):
    l=bpy.data.lights.new('l',kind); l.color=c; l.energy=e
    if kind=='AREA': l.shape='RECTANGLE'; l.size=size; l.size_y=sy or size
    else: l.shadow_soft_size=size; l.spot_size=math.radians(deg); l.spot_blend=blend
    o=bpy.data.objects.new('l',l); o.location=p; o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; S.collection.objects.link(o)
def lamp(x,y,z,e,to=None,deg=96,s=1):
    tube([(x,y,z+.1),(x,y,8)],.012,black); n=40; v=[]; pr=((.05,.20),(.07,.15),(.16,.11),(.27,.03),(.30,0))
    for r,h in pr: v+=[(x+s*r*math.cos(i/n*6.2832),y+s*r*math.sin(i/n*6.2832),z+s*h) for i in range(n)]
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(4) for i in range(n)]); add(me,black,True)
    M=bpy.data.materials.new('bulb'); M.use_nodes=True; b=M.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.86,.66,1); b.inputs['Emission Strength'].default_value=9
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.075*s,location=(x,y,z+.02)); bpy.context.object.data.materials.append(M); light('SPOT',(x,y,z-.10),to or (x,y,0),(1,.86,.70),e,.07,deg=deg,blend=.75)
if PAGE: lamp(R[0]-1.55,R[1]-.9,4.2,2300); lamp(px,py+.3,4.1,800,deg=80)
else: lamp(R[0]-.3,R[1]-.3,3.05,2100,deg=124,s=1.1); lamp(px+.2,py+.2,2.35,620,deg=120,s=.8)
for x in((-15.2,-11.2,-7.1,-3,3,7.1,11.2,15.2) if PAGE else (-15.6,-11.4,-3.2,.9,5,9.2,13.4)): light('AREA',(x,BACK-.75,z1),(x*.9,3,0),(.44,.20,1),90 if PAGE else 130,2.4,1.6)
light('AREA',(-9,-1,4.5),(px,py,.4),(.60,.42,1),330,3); light('AREA',(9,0,3.5),(R[0],R[1]-2,1.4),(.70,.48,1),380,3); light('AREA',(0,2,6.5),(0,BACK,1.6),(.80,.55,1),1100,16,2); light('AREA',(R[0]+5,R[1]+1,2.5),(R[0],R[1],1.6),(1,.10,.16),45,1.5)
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=(0,0,1.55 if PAGE else 1.75); o.rotation_euler=(Vector((0,10,1.75) if PAGE else (0,14,1.32))-o.location).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); S.camera=o; c.lens=27 if PAGE else 20
bpy.ops.render.render(write_still=True)
