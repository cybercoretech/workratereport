# A packed arena on fight night: the ring under the lights, and thousands of people in the stands.
# make_scenes.py runs this: blender -b -P stadium.py -- <work folder> stadium
import bpy, sys, math, random
from mathutils import Vector
random.seed(8); D=sys.argv[-2]+'/'
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=22; S.cycles.use_denoising=True; S.cycles.max_bounces=3; S.cycles.volume_bounces=0
S.render.threads_mode='FIXED'; S.render.threads=7; S.render.resolution_x=2480; S.render.resolution_y=320; S.view_settings.view_transform='Standard'; S.render.filepath=D+'stadium.png'
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; W.node_tree.nodes['Background'].inputs[0].default_value=(.010,.005,.026,1)
def mat(c,r=.8,m=0,e=None,k=0):
    M=bpy.data.materials.new('m'); M.use_nodes=True; b=M.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*e,1); b.inputs['Emission Strength'].default_value=k
    return M
def box(p,s,m,bev=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=p); o=bpy.context.object; o.scale=s; o.data.materials.append(m)
    if bev: bpy.ops.object.transform_apply(location=False,rotation=False); x=o.modifiers.new('b','BEVEL'); x.width=bev; x.segments=4
    return o
def tube(ps,r,m):
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=3; s=c.splines.new('POLY'); s.points.add(len(ps)-1)
    for q,p in zip(s.points,ps): q.co=(*p,1)
    c.materials.append(m); o=bpy.data.objects.new('t',c); S.collection.objects.link(o)
# people: a few poses, soft and rounded, in many shirts
def person(pose,shirt,skin,hair):
    mb=bpy.data.metaballs.new('p'); mb.resolution=.075; mb.threshold=.12
    def el(p,s,r=1):
        e=mb.elements.new(type='ELLIPSOID'); e.co=p; e.size_x,e.size_y,e.size_z=s; e.radius=r
    o=bpy.data.objects.new('p',mb); S.collection.objects.link(o)
    el((0,0,.30),(.21,.14,.34)); el((0,0,.56),(.25,.13,.15))
    arms={'sit':[((-.25,-.05,.36),(.07,.08,.22)),((.25,-.05,.36),(.07,.08,.22))],'up':[((-.29,-.03,.80),(.065,.07,.27)),((.29,-.03,.80),(.065,.07,.27))],'one':[((-.25,-.05,.36),(.07,.08,.22)),((.27,-.08,.84),(.065,.07,.29))]}[pose]
    for p,s in arms: el(p,s)
    bpy.context.view_layer.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    n=len(me.vertices); v=[tuple(x.co) for x in me.vertices]; f=[tuple(p.vertices) for p in me.polygons]; k=[0]*len(f)
    def ball(c,r,q):
        b=len(v); U,V=12,8
        for j in range(V+1):
            for i in range(U): a=i/U*2*math.pi; t=j/V*math.pi; v.append((c[0]+r[0]*math.sin(t)*math.cos(a),c[1]+r[1]*math.sin(t)*math.sin(a),c[2]+r[2]*math.cos(t)))
        for j in range(V):
            for i in range(U): f.append((b+j*U+i,b+j*U+(i+1)%U,b+(j+1)*U+(i+1)%U,b+(j+1)*U+i)); k.append(q)
    ball((0,-.01,.86),(.095,.11,.135),1); ball((0,.02,.895),(.108,.115,.125),2)
    if pose!='sit':
        for p in arms: 
            if p[0][2]>.6: ball((p[0][0],p[0][1],p[0][2]+.27),(.05,.05,.07),1)
    m=bpy.data.meshes.new('person'); m.from_pydata(v,[],f)
    for q in (shirt,skin,hair): m.materials.append(q)
    m.polygons.foreach_set('material_index',k); m.polygons.foreach_set('use_smooth',[True]*len(f)); return m
shirts=[mat(c) for c in ((.02,.02,.025),(.02,.02,.025),(.03,.03,.04),(.25,.24,.26),(.22,.02,.03),(.10,.03,.24),(.03,.06,.20),(.12,.12,.13),(.30,.20,.05))]
skins=[mat(c,.6) for c in ((.55,.34,.25),(.42,.25,.17),(.22,.12,.08),(.10,.055,.04))]; hairs=[mat(c,.7) for c in ((.02,.015,.012),(.05,.03,.02),(.16,.10,.05),(.25,.24,.24))]
crowd=[person(random.choices(('sit','up','one'),(6,1.4,1.6))[0],random.choice(shirts),random.choice(skins),random.choice(hairs)) for _ in range(22)]
def sit(x,y,z,s=1):
    o=bpy.data.objects.new('c',random.choice(crowd)); o.location=(x+random.uniform(-.07,.07),y+random.uniform(-.08,.08),z+random.uniform(-.05,.05)); o.rotation_euler=(0,0,random.uniform(-.35,.35)); k=s*random.uniform(.92,1.1); o.scale=(k,k,k); S.collection.objects.link(o)
glow=mat((0,0,0),1,0,(.86,.90,1),2.6); phone=bpy.data.meshes.new('phone'); phone.from_pydata([(-.042,0,-.075),(.042,0,-.075),(.042,0,.075),(-.042,0,.075)],[],[(0,1,2,3)]); phone.materials.append(glow); conc=mat((.045,.04,.06),.9); dark=mat((.012,.011,.018),.95)
RX,RY=17.6,33.0
# floor seats, then two decks of stands
box((0,40,-.05),(120,60,.1),conc)
y=25.0
while y<46:
    for i in range(-46,47):
        x=i*.78+(.2 if int(y*2)%2 else 0)
        if abs(x-RX)<6.2 and abs(y-RY)<6.0 or abs(x+7)<1.1 or random.random()<.05: continue
        if abs(x)<y*1.02: sit(x,y,0)
    y+=1.0
def deck(y0,z0,rows,rise):
    for r in range(rows):
        y,z=y0+r*.95,z0+r*rise; box((0,y+.4,z-.35),(150,1.0,.7),conc)
        for i in range(-84,85):
            x=i*.72
            if i%19 in (0,1) or random.random()<.06: continue
            sit(x,y,z)
            if random.random()<.022: q=bpy.data.objects.new('f',phone); q.location=(x+.1,y-.30,z+random.uniform(.55,1.05)); S.collection.objects.link(q)
deck(48,1.0,11,.44); box((0,47.4,.55),(150,.2,1.3),dark)
box((0,60.5,6.6),(150,1,2.2),dark); box((0,61.0,7.1),(150,.25,1.1),conc)
# the ring
canvas=mat((.62,.60,.66),.75); skirt=mat((.035,.012,.09),.55); steel=mat((.30,.30,.34),.35,.8); pad=mat((.30,.10,.62),.5); rope=[mat(c,.5) for c in ((.75,.73,.80),(.32,.08,.75),(.75,.73,.80))]
box((RX,RY,1.08),(6.6,6.6,.12),canvas,.03); box((RX,RY,.52),(6.5,6.5,1.02),skirt)
for a in (-1,1):
    for b in (-1,1): box((RX+a*3.05,RY+b*3.05,1.75),(.13,.13,1.4),steel,.03); [box((RX+a*2.93,RY+b*2.93,1.14+h),(.22,.22,.24),pad,.05) for h in (.45,.80,1.15)]
for h,m in zip((.45,.80,1.15),rope): tube([(RX+a*2.95,RY+b*2.95,1.14+h) for a,b in ((-1,-1),(1,-1),(1,1),(-1,1),(-1,-1))],.032,m)
for a in (-1,1): box((RX+a*1.0,RY-4.6,.50),(2.2,.06,1.0),steel,.02); box((RX+a*3.4,RY-4.6,.50),(2.2,.06,1.0),steel,.02)
# lights and haze
haze=bpy.data.materials.new('haze'); haze.use_nodes=True; t=haze.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); v=t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Color'].default_value=(.8,.75,1,1); v.inputs['Density'].default_value=.013; v.inputs['Anisotropy'].default_value=.35; t.links.new(v.outputs[0],o.inputs['Volume'])
box((0,42,9),(150,44,20),haze)
def spot(p,to,c,e,deg,blend=.5,r=.12):
    l=bpy.data.lights.new('l','SPOT'); l.color=c; l.energy=e; l.spot_size=math.radians(deg); l.spot_blend=blend; l.shadow_soft_size=r; o=bpy.data.objects.new('l',l); o.location=p; o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o)
def area(p,to,c,e,sx,sy):
    l=bpy.data.lights.new('l','AREA'); l.color=c; l.energy=e; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; o=bpy.data.objects.new('l',l); o.location=p; o.rotation_euler=(Vector(to)-Vector(p)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; S.collection.objects.link(o)
P,V,B,R,N=(.46,.16,1),(.72,.52,1),(.16,.30,1),(1,.05,.10),(1,.93,.86)
for dx in (-2.4,0,2.4): spot((RX+dx,RY-1.2,11.5),(RX+dx*.55,RY,1.1),N,3600,30,.7)
for x,tx,c,e in ((-27,-20,P,1),(-21,-24,V,1),(-16.5,-11,R,.8),(-12,-17,P,1.1),(-6,-1,B,1),(0,-4,P,1),(5,1,V,.8),(8.5,4,P,1),(20.5,25,P,1.1),(24,19.5,B,.9),(28,31,V,1)): spot((x*1.25,46,13),(tx*1.25,35,0),c,60000*e,8,.3)
area((-16,36,17),(-16,58,5),P,6500,24,3); area((14,36,17),(14,58,5),(.62,.26,1),6500,24,3); area((0,34,18),(0,66,10),B,1100,50,3); area((-14,18,9),(-14,34,0),(.5,.3,1),900,20,3); area((10,18,9),(12,34,0),(.75,.45,1),700,18,3)
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=(0,0,7.2); o.rotation_euler=(Vector((0,60,-1.3))-o.location).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); S.camera=o; c.lens=18
bpy.ops.render.render(write_still=True)
