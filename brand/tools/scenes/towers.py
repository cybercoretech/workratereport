# WRW Towers, the gritty headquarters of Outlaw Territory Wrestling, in a purple Tokyo-style city at night.
# make_scenes.py runs this: blender -b -P towers.py -- <work folder> towers|towers-page
import bpy, sys, math, random
from mathutils import Vector
D=sys.argv[-2]+'/'; KIND=sys.argv[-1]; PAGE=KIND=='towers-page'; random.seed(5)
NEAR=3.9 if PAGE else 0  # the page picture is narrower, so the near street moves in
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=18 if PAGE else 34; S.cycles.use_denoising=True; S.cycles.max_bounces=4; S.cycles.transparent_max_bounces=48
S.render.threads_mode='FIXED'; S.render.threads=7; S.render.resolution_x,S.render.resolution_y=(1920,874) if PAGE else (2480,320); S.view_settings.view_transform='Standard'; S.render.filepath=D+KIND+'.png'
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.030,.012,.075,1)
IM={}
def im(f,data=False):
    if f not in IM: IM[f]=bpy.data.images.load(D+f); 
    if data: IM[f].colorspace_settings.name='Non-Color'
    return IM[f]
def mat(n,c=(.1,.1,.1),r=.7,m=0,e=None,k=0,ci=None,ei=None,bi=None):
    if n in bpy.data.materials: return bpy.data.materials[n]
    M=bpy.data.materials.new(n); M.use_nodes=True; t=M.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*e,1); b.inputs['Emission Strength'].default_value=k
    for f,s in ((ci,'Base Color'),(ei,'Emission Color')):
        if f: x=t.nodes.new('ShaderNodeTexImage'); x.image=im(f); t.links.new(x.outputs[0],b.inputs[s])
    if ei: b.inputs['Emission Strength'].default_value=k
    if bi: x=t.nodes.new('ShaderNodeTexImage'); x.image=im(bi,True); u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.8; u.inputs['Distance'].default_value=.02; t.links.new(x.outputs[0],u.inputs['Height']); t.links.new(u.outputs[0],b.inputs['Normal'])
    return M
def block(x,y,z0,w,d,h,m,cell=2.6,uv=None):
    """A box whose windows keep one size whatever the building's size."""
    v=[(x-w/2,y,z0),(x+w/2,y,z0),(x+w/2,y+d,z0),(x-w/2,y+d,z0)]; v+=[(a,b,c+h) for a,b,c in v]; F=[(0,1,5,4),(1,2,6,5),(3,0,4,7),(4,5,6,7)]
    me=bpy.data.meshes.new('b'); me.from_pydata(v,[],F); u=me.uv_layers.new(); ox,oy=random.randrange(24)/24,random.randrange(24)/24
    for i,(a,b) in enumerate(((w,h),(d,h),(d,h),(w,d))):
        for j,(p,q) in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[i*4+j].uv=(ox+p*a/cell,oy+q*b/cell) if not uv else (p,q)
    if not isinstance(m,(list,tuple)): m=[m]
    for q in m: me.materials.append(q)
    if len(m)>1: me.polygons[3].material_index=1; 
    if len(m)>2: me.polygons[1].material_index=me.polygons[2].material_index=2
    o=bpy.data.objects.new('b',me); S.collection.objects.link(o); return o
def quad(x,y,z,w,h,m,rz=0):
    me=bpy.data.meshes.new('q'); me.from_pydata([(-w/2,0,-h/2),(w/2,0,-h/2),(w/2,0,h/2),(-w/2,0,h/2)],[],[(0,1,2,3)]); u=me.uv_layers.new(); 
    for j,p in enumerate(((0,0),(1,0),(1,1),(0,1))): u.data[j].uv=p
    me.materials.append(m); o=bpy.data.objects.new('q',me); o.location=(x,y,z); o.rotation_euler=(0,0,rz); S.collection.objects.link(o); return o
def light(p,t,c,e,sx=1,sy=None):
    l=bpy.data.lights.new('l','AREA'); l.color=c; l.energy=e; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy or sx; o=bpy.data.objects.new('l',l); o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; S.collection.objects.link(o)
def cyl(x,y,z,r,h,m,r2=None):
    bpy.ops.mesh.primitive_cone_add(radius1=r,radius2=r if r2 is None else r2,depth=h,location=(x,y,z+h/2),vertices=28); o=bpy.context.object; o.data.materials.append(m); return o
roof=mat('roof',(.06,.055,.075),.9); duct=mat('duct',(.20,.20,.24),.5,.6); rust=mat('rust',(.16,.09,.075),.85,.2); red=mat('red',(0,0,0),1,0,(1,.05,.06),3)
FAC=[('apt1',.95,.75),('apt2',.95,.75),('office3',.8,.45),('office4',.8,.45),('glass5',.8,.12),('old6',.95,.9),('old7',.95,.9)]
fm=[mat('f'+n,(.1,.1,.1),r,0,None,k*1.9,f'c-{n}.png',f'e-{n}.png') for n,k,r in FAC]
def clutter(x,y,z,w,d):
    block(x+random.uniform(-.2,.2)*w,y+d*.3,z,w*random.uniform(.25,.42),d*.4,random.uniform(.10,.20),roof)
    for _ in range(random.randint(2,5)): block(x+random.uniform(-.4,.4)*w,y+random.uniform(.05,.3)*d,z,random.uniform(.05,.12),.08,random.uniform(.04,.08),duct)
    for a,b,c,e in ((x,y,w,.025),(x,y+d-.03,w,.025)): block(a,b,z,c,.03,.05,roof)
def tower(x,y,w,h,m):
    d=random.uniform(.8,1.3); block(x,y,-2,w,d,h+2,[m,roof]); z=h; k=random.random()
    if k<.4: w2=w*random.uniform(.55,.78); hh=random.uniform(.18,.5); clutter(x,y,z,w,.15); block(x+random.uniform(-.1,.1)*w,y+.12,z,w2,d*.7,hh,[m,roof]); z+=hh; w=w2
    clutter(x,y+(.12 if k<.4 else 0),z,w,d*.7)
    if k>.45: block(x,y-.025,z-.09,w+.05,d+.05,.07,roof)
    if random.random()<.22: 
        bpy.ops.mesh.primitive_uv_sphere_add(radius=.018,location=(x,y+.1,z+.22),segments=12,ring_count=8); bpy.context.object.data.materials.append(red)
def fog(y,z0,z1,c,a):
    M=bpy.data.materials.new('fog'); M.use_nodes=True; t=M.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); mx=t.nodes.new('ShaderNodeMixShader'); tr=t.nodes.new('ShaderNodeBsdfTransparent'); e=t.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(*c,1); tc=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=6; n.inputs['Detail'].default_value=5; r=t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value=1; r.inputs[2].default_value=0; r.inputs[3].default_value=0; r.inputs[4].default_value=a; r.interpolation_type='SMOOTHSTEP'; ml=t.nodes.new('ShaderNodeMath'); ml.operation='MULTIPLY'; r2=t.nodes.new('ShaderNodeMapRange'); r2.inputs[1].default_value=.25; r2.inputs[2].default_value=.75; r2.inputs[3].default_value=.45; r2.inputs[4].default_value=1.15
    L=t.links.new; L(tc.outputs['UV'],s.inputs[0]); L(tc.outputs['UV'],n.inputs['Vector']); L(s.outputs[1],r.inputs[0]); L(n.outputs[0],r2.inputs[0]); L(r.outputs[0],ml.inputs[0]); L(r2.outputs[0],ml.inputs[1]); L(ml.outputs[0],mx.inputs[0]); L(tr.outputs[0],mx.inputs[1]); L(e.outputs[0],mx.inputs[2]); L(mx.outputs[0],o.inputs[0])
    q=quad(0,y,(z0+z1)/2,90,z1-z0,M); q.visible_shadow=False; q.visible_diffuse=False; q.visible_glossy=False
# sky and moon
M=bpy.data.materials.new('sky'); M.use_nodes=True; t=M.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(0,0,0,1); tc=t.nodes.new('ShaderNodeTexCoord'); s=t.nodes.new('ShaderNodeSeparateXYZ'); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(9,1.6,1); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=2.2; n.inputs['Detail'].default_value=9; n.inputs['Roughness'].default_value=.58; ad=t.nodes.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=-.55; r=t.nodes.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=.02; e[0].color=(.27,.055,.42,1); e[1].position=.62; e[1].color=(.006,.003,.024,1); q=e.new(.26); q.color=(.070,.016,.19,1)
L=t.links.new; L(tc.outputs['UV'],s.inputs[0]); L(tc.outputs['UV'],mp.inputs[0]); L(mp.outputs[0],n.inputs['Vector']); L(n.outputs[0],ad.inputs[0]); L(s.outputs[1],ad.inputs[2]); L(ad.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=1
quad(0,42,8 if PAGE else 4.6,130,22 if PAGE else 12.5,M)
M=bpy.data.materials.new('moon'); M.use_nodes=True; t=M.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); mx=t.nodes.new('ShaderNodeMixShader'); tr=t.nodes.new('ShaderNodeBsdfTransparent'); e=t.nodes.new('ShaderNodeEmission'); x=t.nodes.new('ShaderNodeTexImage'); x.image=im('moon.png'); e.inputs[1].default_value=1.5; L=t.links.new; L(x.outputs[0],e.inputs[0]); L(x.outputs[1],mx.inputs[0]); L(tr.outputs[0],mx.inputs[1]); L(e.outputs[0],mx.inputs[2]); L(mx.outputs[0],o.inputs[0]); quad(-12.4 if PAGE else -20.4,38,6.4 if PAGE else 3.95,5.0,5.0,M)
# the city, back to front, with haze between the rows
for y0,lo,hi,wmin,wmax in ((30,1.6,3.5,1.3,2.5),(20,.9,2.35,1.0,1.9),(12.5,.15,1.15,.9,1.7)):
    x=-y0*1.15-5
    while x<y0*1.15+5:
        w=random.uniform(wmin,wmax); cx=x+w/2; h=random.uniform(lo,hi)*(1.18 if random.random()<.2 else 1)
        if not(y0==12.5 and 5.4<cx<10.2): tower(cx,y0+random.uniform(-.8,.8),w,h,random.choice(fm))
        x+=w*random.uniform(1.0,1.16)
fog(27,-3,3.0,(.17,.045,.31),.78); fog(17.5,-3,1.5,(.12,.03,.25),.55); fog(10.9,-3,.25,(.09,.02,.21),.5)
def sign(i,x,y,top,w,k=1.15,rz=0):
    img=im(f's{i}.png'); h=w*(1.12*(4,3,2,3,2,3,2,2)[i]+.35)/1.35; w=min(w*1.1,h*img.size[0]/img.size[1]); block(x,y+.02,top-h,w*1.05,.12,h,duct); quad(x,y,top-h/2,w,h,mat(f's{i}',(.02,.02,.02),.35,0,None,k,None,f's{i}.png'),rz)
for a in ((0,-9.05,9.2,1.12,.50),(1,-6.15,9.4,.98,.47),(3,-12.4,10.5,1.1,.42),(4,-7.75,10.3,.42,.36),(5,-4.2,9.8,.75,.40),(6,2.2,10,.55,.36),(7,-2.0,10.2,.5,.34),(4,8.95,9.3,.42,.34),(3,12.4,9.4,1.0,.42),(6,10.6,10.4,.75,.36)): a=(a[0],a[1]+NEAR,*a[2:]); (PAGE and 3.6<a[1]<7.6) or sign(*a)
# buildings the near signs hang from
for x,w,h,m in ((-10.35,1.25,.9,0),(-9.0,1.15,1.0,5),(-6.95,1.25,.84,2),(-5.45,1.0,.55,6),(-4.0,1.1,.62,1),(-2.4,1.2,.40,3),(-.9,1.3,.30,5),(.6,1.2,.42,0),(2.1,1.2,.44,6),(3.4,.95,.60,3),(4.5,1.1,.46,5),(5.7,1.2,.30,2),(7.0,1.3,.35,0),(8.4,1.3,.52,6),(9.7,1.15,.66,1),(11.1,1.1,.82,5),(12.4,1.1,.9,2),(13.8,1.3,.7,0),(-11.8,1.2,.9,6),(-13.2,1.2,.7,2)): (PAGE and 3.6<x+NEAR<7.6) or tower(x+NEAR,9.55,w,h,fm[m])
# WRW Towers
X,Y=(5.42,10.5) if PAGE else (5.55,6.0)  # on the page it fits the right margin of a wide screen
hq=mat('hq',(.1,.1,.1),.9,0,None,1.5,'hq-c.png','hq-e.png','hq-h.png'); side=mat('hqs',(.1,.1,.1),.95,0,None,0,'c-old6.png'); stone=mat('stone',(.17,.145,.165),.85); iron=mat('iron',(.035,.03,.04),.6,.7)
block(X,Y,-3,2.35,1.5,1.85,side); block(X,Y,-1.15,2.35,1.5,1.87,[hq,roof,side],uv=True); block(X,Y-.05,.72,2.47,1.6,.06,stone); block(X,Y-.025,.78,2.40,1.55,.10,stone); block(X,Y-.04,.34,2.39,.05,.03,stone); block(X,Y-.04,.02,2.39,.05,.03,stone)
for q in range(19): block(X-1.13+q*.1255,Y-.045,.675,.045,.05,.045,stone)
block(X-.75,Y+.6,.88,.45,.5,.24,side); block(X+.85,Y+.5,.88,.3,.4,.16,duct); block(X+.35,Y+.7,.88,.5,.3,.12,duct)
cyl(X-1.0,Y+.35,.98,.16,.27,rust); cyl(X-1.0,Y+.35,1.25,.18,.10,iron,.01)
for a,b in ((-.1,-.1),(.1,-.1),(.1,.1),(-.1,.1)): block(X-1.0+a,Y+.35+b,.86,.022,.022,.13,iron)
F=bpy.data.fonts.load(D+'Anton-Regular.ttf')
def word(tx,x,y,z,size,face,k,depth=.05,rot=0,sp=1.05):
    for part in (0,1):
        d=bpy.data.curves.new('t','FONT'); d.body=tx; d.font=F; d.size=size; d.align_x='CENTER'; d.align_y='CENTER'; d.space_character=sp; d.extrude=depth if part==0 else .004; d.offset=.012*size/.6 if part==0 else -.006*size/.6
        if part==0: d.bevel_depth=.004
        o=bpy.data.objects.new('t',d); o.location=(x,y+(depth if part==0 else -.012),z); o.rotation_euler=(math.pi/2,rot,0); S.collection.objects.link(o); d.materials.append(iron if part==0 else mat('n'+tx+str(k),(.3,.02,.03),.4,0,face,k))

wire=mat('wire',(.20,.18,.20),.42,.9)
def strand(ps,r,m):
    c=bpy.data.curves.new('w','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=1; q=c.splines.new('POLY'); q.points.add(len(ps)-1)
    for a,p in zip(q.points,ps): a.co=(*p,1)
    c.materials.append(m); o=bpy.data.objects.new('w',c); S.collection.objects.link(o)
def coil(x0,x1,y,z,r,turns):
    n=turns*22; ps=[]
    for k in range(n+1):
        t=k/n; a=t*turns*2*math.pi; rr=r*(1+.10*math.sin(a*.37)); ps.append((x0+(x1-x0)*t+.03*math.sin(a*1.0),y+rr*math.cos(a),z+rr*math.sin(a)))
    strand(ps,.0065,wire)
    for k in range(4,n,7):
        p=Vector(ps[k]); 
        for _ in range(2): d=Vector((random.uniform(-1,1),random.uniform(-1,1),random.uniform(-1,1))).normalized()*.030; strand([p-d,p+d],.0040,wire)
def wrap(cx,cy,cz,w,tilt,n):
    """Barbed wire pulled tight around the sign, twisted from two strands."""
    for q in range(n):
        x0=cx-w/2-.04; x1=cx+w/2+.04; z0=cz+random.uniform(-.30,.05); z1=z0+random.uniform(.05,.38); P0=[]
        for s0 in (0,math.pi):
            ps=[]
            for k in range(121): t=k/120; ps.append((x0+(x1-x0)*t,cy-.055-.02*math.sin(t*math.pi)+.007*math.cos(t*90+s0),z0+(z1-z0)*t-.05*math.sin(t*math.pi)+.007*math.sin(t*90+s0)))
            strand(ps,.0052,wire); P0=ps
        for k in range(5,118,9):
            p=Vector(P0[k])
            for _ in range(2): d=Vector((random.uniform(-.6,.6),random.uniform(-.4,.4),random.uniform(-1,1))).normalized()*.036; strand([p-d,p+d],.0042,wire)
def logo(cx,cy,cz,w,tilt,k):
    """The WRW mark as a thick, beaten steel sign."""
    h=w*750/1412; face=bpy.data.materials.new('logo'); face.use_nodes=True; t=face.node_tree; b=t.nodes['Principled BSDF']; x=t.nodes.new('ShaderNodeTexImage'); x.image=im('logo.png'); e=t.nodes.new('ShaderNodeTexImage'); e.image=im('logo-e.png'); L=t.links.new; L(x.outputs[0],b.inputs['Base Color']); L(x.outputs[1],b.inputs['Alpha']); L(e.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=k; b.inputs['Roughness'].default_value=.42; b.inputs['Metallic'].default_value=.25
    back=bpy.data.materials.new('edge'); back.use_nodes=True; t=back.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.10,.055,.13,1); b.inputs['Metallic'].default_value=.7; b.inputs['Roughness'].default_value=.45; x=t.nodes.new('ShaderNodeTexImage'); x.image=im('logo.png'); t.links.new(x.outputs[1],b.inputs['Alpha'])
    for q in range(15):
        o=quad(cx,cy+q*.008,cz,w,h,face if q==0 else back); o.rotation_euler=(0,tilt,0)
    return h
def beam(a,b,r,m): strand([a,b],r,m)
word('O',X-.56,Y+.06,1.20,.72,(1,.035,.05),1.9); word('T',X+.02,Y+.06,1.17,.72,(1,.03,.045),.55,rot=.10); word('W',X+.64,Y+.06,1.20,.72,(1,.035,.05),1.9)
for q in range(5): block(X-.80+q*.41,Y+.18,.86,.022,.022,.46,iron)
block(X,Y+.17,.93,1.86,.025,.022,iron); block(X,Y+.17,1.28,1.86,.025,.022,iron)
coil(X-1.2,X+1.2,Y-.02,.975,.10,13)
# on the front: hung from chains, one of them broken
logo(X+.02,Y-.17,.02,1.95,.17,.20); wrap(X+.02,Y-.17,.02,1.7,.17,2)
for x,z in ((X-.80,.60),): 
    for q in range(9): beam((x+(-1)**q*.010,Y-.12,z-q*.05+.12),(x-(-1)**q*.010,Y-.12,z-q*.05+.07),.011,iron)
for q in range(5): beam((X+.86+.012*q,Y-.10,.70-q*.05),(X+.875+.012*q,Y-.11,.655-q*.05),.011,iron)
light((X,Y-.75,.62),(X,Y,-.05),(.95,.85,1),5,1.9,.12)
sign(2,X-1.32,Y-.10,.62,.24,1.1)
light((X,Y-.35,1.15),(X,Y+.3,.7),(1,.05,.08),13,1.6,.25); light((X,Y-.5,.22),(X,Y+.2,-.05),(.55,.2,1),8,1.9,.1); light((X-3.4,Y-3,2.2),(X,Y,.1),(.55,.40,1),85,1.4); light((X+3.2,Y-2,-.6),(X+.6,Y,.2),(1,.30,.62),34,.8)
# moonlight, and the glow of the streets below
light((-16,-4,14),(0,13,0),(.55,.42,1),2300,7)
for x,c in ((-11,(.5,.16,1)),(-7.5,(.85,.4,1)),(-3,(.4,.2,1)),(1.5,(1,.45,.7)),(5,(.5,.16,1)),(10,(.7,.3,1)),(14,(.35,.35,1))): light((x,7.7,-1.6),(x,9.8,.6),c,95,1.6,.4); light((x*1.5,16.4,-1),(x*1.5,19.5,1.2),c,140,3.0,.5)
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=(0,-6.2,-.1); o.rotation_euler=(Vector((0,8,1.45 if PAGE else .42))-o.location).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); S.camera=o; c.lens=45 if PAGE else 20
bpy.ops.render.render(write_still=True)
