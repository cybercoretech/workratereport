import bpy,math,random,sys,os
from mathutils import Vector
W=sys.argv[-1]; H=os.getcwd(); random.seed(8)
bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene
S.render.engine='CYCLES'; S.cycles.use_denoising=True; S.view_settings.view_transform='AgX'; S.render.threads_mode='FIXED'; S.render.threads=9 if W.startswith('stage') else 2; S.cycles.max_bounces=3; S.cycles.volume_bounces=0; S.cycles.sample_clamp_indirect=4
wd=bpy.data.worlds.new('w'); S.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.02,.012,.04,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.35
def mat(c,r=.4,m=0,e=0,ec=None):
    x=bpy.data.materials.new('m'); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*(ec or c),1); b.inputs['Emission Strength'].default_value=e
    return x
alu=mat((.55,.55,.6),.32,1); blk=mat((.012,.012,.016),.5); floor=mat((.02,.018,.026),.16); body=mat((.006,.005,.009),.9); phone=mat((1,1,1),.3,0,2.4,(.7,.8,1)); lens=mat((1,1,1),.3,0,30,(.8,.6,1)); cloth=mat((.012,.008,.02),.95)
def box(x,y,z,sx,sy,sz,m,bev=0):
    if not bev: return inst('cube',(x,y,z),(sx,sy,sz),m)
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z)); o=bpy.context.object; o.scale=(sx,sy,sz); o.data.materials.append(m)
    if bev: bpy.ops.object.transform_apply(location=False,scale=True); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=3
    return o
MB={}
def inst(kind,loc,scale,m):
    if (kind,m.name) not in MB:
        import bmesh; me=bpy.data.meshes.new(kind); bm=bmesh.new()
        if kind=='cube': bmesh.ops.create_cube(bm,size=1)
        else: bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=1)
        bm.to_mesh(me); bm.free(); me.materials.append(m); MB[(kind,m.name)]=me
        if kind!='cube':
            for f in me.polygons: f.use_smooth=True
    o=bpy.data.objects.new(kind,MB[(kind,m.name)]); o.location=loc; o.scale=scale; S.collection.objects.link(o); return o
def rod(cu,a,b): s=cu.splines.new('POLY'); s.points.add(1); s.points[0].co=(*a,1); s.points[1].co=(*b,1)
def truss(a,b,w=.9): # four long tubes with zigzag braces between them
    a,b=Vector(a),Vector(b); d=(b-a); L=d.length; d.normalize(); u=d.cross(Vector((0,1,0)) if abs(d.y)<.9 else Vector((1,0,0))).normalized()*w/2; v=d.cross(u).normalized()*w/2
    for r,cs in((.06,0),(.032,1)):
        cu=bpy.data.curves.new('t','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=2; c=[u+v,u-v,-u-v,-u+v]
        if not cs: [rod(cu,a+q,b+q) for q in c]
        else:
            n=max(1,round(L/w))
            for i in range(n):
                p,q=a+d*L*i/n,a+d*L*(i+1)/n
                for k in range(4): k2=(k+1)%4; rod(cu,p+c[k],q+c[k2]) if i%2 else rod(cu,p+c[k2],q+c[k]); rod(cu,p+c[k],p+c[k2])
        o=bpy.data.objects.new('t',cu); cu.materials.append(alu); S.collection.objects.link(o)
def look(o,to): o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
def spot(x,y,z,to,e,c,deg=9,head=True):
    d=bpy.data.lights.new('s','SPOT'); d.energy=e; d.color=c; d.spot_size=math.radians(deg); d.spot_blend=.35; d.shadow_soft_size=.12; o=bpy.data.objects.new('s',d); S.collection.objects.link(o); o.location=(x,y,z); look(o,to)
    if head:
        dr=(Vector(to)-Vector((x,y,z))).normalized(); q=dr.to_track_quat('Z','Y').to_euler()
        bpy.ops.mesh.primitive_cylinder_add(radius=.42,depth=1,location=Vector((x,y,z))-dr*.62,rotation=q); bpy.context.object.data.materials.append(blk)
        bpy.ops.mesh.primitive_cylinder_add(radius=.34,depth=.05,location=Vector((x,y,z))-dr*.09,rotation=q); bpy.context.object.data.materials.append(mat((1,1,1),.3,0,22,c)); bpy.context.object.visible_shadow=False
        box(x,y,z+.95,.9,.5,.35,blk,.05)
def area(loc,to,e,s,c=(1,1,1)): d=bpy.data.lights.new('l','AREA'); d.energy=e; d.size=s; d.color=c; o=bpy.data.objects.new('l',d); S.collection.objects.link(o); o.location=loc; look(o,to)
cam=bpy.data.cameras.new('c'); C=bpy.data.objects.new('c',cam); S.collection.objects.link(C); S.camera=C
if W.startswith('stage'):
    P=(.42,.12,1); V=(.85,.75,1); R=(1,.06,.12); B=(.1,.3,1)
    box(0,30,-.1,120,90,.2,floor); box(0,24.6,8,90,.2,34,cloth); box(0,18,.8,46,12,1.6,floor,.1); box(0,11.95,1.5,46,.12,.12,mat((1,1,1),.3,0,7,P))
    truss((-27,12,15.4),(27,12,15.4),1.1); truss((-27,20,17.2),(27,20,17.2),1.1)
    for x in(-21.5,21.5): truss((x,12,0),(x,12,15.4),1.1)
    for x in(-25.5,25.5): truss((x,20,0),(x,20,17),1.1)
    for s in(-1,1): # upright strips of LED video panel
        for k,x in enumerate((13.2,16.0,18.8)):
            for j in range(6): box(s*x,22,2.8+j*2.2,2.3,.25,2.14,mat((.02,.02,.02),.2,0,[1.1,.7,.4][k]*(.35+.16*j),(.75-.1*j,.03+.012*j,.22+.15*j)))
    box(0,22,8,23,.2,12.6,mat((.02,.02,.02),.2,0,.16,(.25,.06,.8)))
    xs=[-24,-18.5,-13,-7.5,-2.5,2.5,7.5,13,18.5,24]
    for i,x in enumerate(xs): spot(x,11.9,14.2,(x*.45+(-1)**i*5,2+i%3,0),120000,[P,V,R,P,B][i%5],8)
    for i,x in enumerate((-22,-15,-9,9,15,22)): spot(x,20,16,(x*1.3-(-1)**i*7,-2,0),95000,[B,P,V][i%3],7)
    for x in(-17,-10,10,17): spot(x,13,2,(x*1.7,18,22),60000,P,7)
    # the crowd, heads and shoulders with some arms up
    for row in range(5):
        y=-4-row*2.2; z=.35+row*.12
        for k in range(46):
            x=-26+k*1.16+random.uniform(-.25,.25)+row*.4; h=z+random.uniform(1.4,1.85); s=random.uniform(.9,1.1)
            inst('ball',(x,y,h),(.29*s,.29*s,.36*s),body)
            inst('ball',(x,y,h-.95),(.62*s,.37*s,.59*s),body)
            if random.random()<.2:
                sd=random.choice((-1,1)); cu=bpy.data.curves.new('a','CURVE'); cu.dimensions='3D'; cu.bevel_depth=.1; q=cu.splines.new('POLY'); q.points.add(2)
                for p,co in zip(q.points,[(x+sd*.5,y,h-.6),(x+sd*.62,y,h+.15),(x+sd*random.uniform(.3,.75),y,h+random.uniform(.75,1.05))]): p.co=(*co,1)
                o=bpy.data.objects.new('a',cu); cu.materials.append(body); S.collection.objects.link(o)
                if random.random()<.45: e=q.points[2].co; box(e.x,e.y-.05,e.z+.12,.13,.03,.24,phone)
    fog=bpy.data.materials.new('fog'); fog.use_nodes=True; t=fog.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); v=t.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Density'].default_value=.011; v.inputs['Anisotropy'].default_value=.45; t.links.new(v.outputs[0],o.inputs['Volume'])
    box(0,6,12,110,46,30,fog)
    C.location=(0,-24,5.4); C.rotation_euler=(math.radians(93.4),0,0); cam.lens=27; cam.sensor_width=36
    k=1 if W=='stage' else .3; S.render.use_persistent_data=False; S.render.resolution_x=int(1920*k); S.render.resolution_y=int(874*k); S.cycles.samples=36 if k==1 else 24; S.view_settings.exposure=.5
    S.render.image_settings.file_format='PNG'
else:
    S.render.film_transparent=True; S.cycles.samples=40; S.view_settings.view_transform='Standard'; wd.node_tree.nodes['Background'].inputs[1].default_value=6
    ox=lambda w,h,c:[(-w/2+c,-h/2),(w/2-c,-h/2),(w/2,-h/2+c),(w/2,h/2-c),(w/2-c,h/2),(-w/2+c,h/2),(-w/2,h/2-c),(-w/2,-h/2+c)]
    def ring(w,h,c,t,dep,m,y=0,bev=.05): # a frame with cut corners
        a,b=ox(w,h,c),ox(w-2*t,h-2*t,max(c-t*.6,.01)); me=bpy.data.meshes.new('r'); n=len(a); vs=[(x,y-dep/2,z) for x,z in a]+[(x,y-dep/2,z) for x,z in b]+[(x,y+dep/2,z) for x,z in a]+[(x,y+dep/2,z) for x,z in b]; f=[]
        for i in range(n): j=(i+1)%n; f+=[(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),(i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)]
        me.from_pydata(vs,[],f); o=bpy.data.objects.new('r',me); me.materials.append(m); S.collection.objects.link(o); bv=o.modifiers.new('b','BEVEL'); bv.width=bev; bv.segments=4; return o
    def plate(w,h,c,y,m): me=bpy.data.meshes.new('p'); me.from_pydata([(x,y,z) for x,z in ox(w,h,c)],[],[tuple(range(8))]); o=bpy.data.objects.new('p',me); me.materials.append(m); S.collection.objects.link(o)
    def glowmat(c1,c2,s): # a lit screen, bright in the middle
        x=bpy.data.materials.new('g'); x.use_nodes=True; t=x.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Roughness'].default_value=.25; g=t.nodes.new('ShaderNodeTexCoord'); m=t.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value=(.17,.17,.3); r=t.nodes.new('ShaderNodeTexGradient'); r.gradient_type='SPHERICAL'; k=t.nodes.new('ShaderNodeValToRGB'); k.color_ramp.elements[0].color=(*c1,1); k.color_ramp.elements[1].color=(*c2,1); L=t.links.new; L(g.outputs['Object'],m.inputs[0]); L(m.outputs[0],r.inputs[0]); L(r.outputs[0],k.inputs[0]); L(k.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=s; return x
    steel=mat((.2,.22,.36),.24,1); chrome=mat((.82,.82,.9),.16,1); neon=mat((.6,.25,1),.3,0,9,(.48,.13,1)); vio=mat((.3,.1,.75),.25,1)
    def tube(w,h,c,r,m,y):
        cu=bpy.data.curves.new('n','CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=4; s=cu.splines.new('POLY'); s.points.add(7); s.use_cyclic_u=True
        for p,(x,z) in zip(s.points,ox(w,h,c)): p.co=(x,y,z,1)
        o=bpy.data.objects.new('n',cu); cu.materials.append(m); S.collection.objects.link(o)
    if W=='f-tron':
        truss((-6.4,.9,3.95),(6.4,.9,3.95),.75)
        for x in(-3.7,3.7): box(x,.5,3.3,.3,.3,1.1,blk,.05); box(x,.35,3.95,.55,1.2,.95,mat((.05,.05,.06),.35,1),.06)
        ring(12.2,6.4,.05,.34,.8,mat((.03,.03,.036),.3,1),0,.07); ring(11.62,5.82,.05,.05,.86,neon,0,.01); box(0,.15,0,11.6,.1,5.8,glowmat((.012,.002,.05),(.33,.07,.95),1.15))
        for x in(-3.87,-1.93,0,1.93,3.87): box(x,.09,0,.022,.02,5.75,blk)
        for z in(-.97,.97): box(0,.09,z,11.5,.02,.022,blk)
        for x in(-5.2,0,5.2): bpy.ops.mesh.primitive_cylinder_add(radius=.32,depth=.75,location=(x,.2,-3.6),rotation=(math.radians(28),0,0)); bpy.context.object.data.materials.append(blk); bpy.ops.mesh.primitive_uv_sphere_add(radius=.24,location=(x,.0,-3.98)); bpy.context.object.data.materials.append(mat((1,1,1),.3,0,14,(.75,.55,1)))
    elif W=='f-steel':
        ring(12.6,7.3,1.0,.2,1.0,chrome,0,.09); ring(12.25,6.95,.94,.62,.8,steel,.02,.12); ring(11.05,5.75,.72,.13,1.0,vio,0,.05); tube(10.6,5.3,.62,.1,neon,-.12); plate(11.2,5.9,.7,.28,glowmat((.006,.002,.025),(.13,.03,.42),1))
        for x in(-5.85,5.85):
            for z in(-1.9,1.9): bpy.ops.mesh.primitive_uv_sphere_add(radius=.17,location=(x,-.38,z)); bpy.context.object.scale.y=.6; bpy.context.object.data.materials.append(chrome); bpy.ops.object.shade_smooth()
    else:
        ring(12.6,7.3,.9,.12,1.1,chrome,0,.05); ring(12.4,7.1,.88,.86,.7,mat((.09,.015,.26),.3,.6),.05,.1); ring(10.72,5.42,.6,.1,1.0,chrome,0,.04); plate(10.7,5.4,.6,.28,glowmat((.008,.002,.03),(.2,.045,.6),1.1))
        bulb=mat((1,.95,1),.2,0,7,(1,.86,1)); pts=[]; q=ox(11.56,6.26,.75)
        for i in range(8):
            a,b=Vector(q[i]),Vector(q[(i+1)%8]); n=max(1,round((b-a).length/.82)); pts+=[a+(b-a)*k/n for k in range(n)]
        for p in pts:
            bpy.ops.mesh.primitive_cylinder_add(radius=.26,depth=.1,location=(p.x,-.33,p.y),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(chrome)
            bpy.ops.mesh.primitive_uv_sphere_add(radius=.19,location=(p.x,-.46,p.y)); bpy.context.object.data.materials.append(bulb); bpy.ops.object.shade_smooth()
    area((-8,-12,10),(0,0,0),1500,7,(1,.96,1)); area((9,-10,-2),(0,0,0),700,6,(.6,.35,1)); area((0,-9,12),(0,0,3),700,8)
    cam.type='ORTHO'; cam.ortho_scale=13.4; C.location=(0,-30,.25); C.rotation_euler=(math.pi/2,0,0); S.render.resolution_x=860; S.render.resolution_y=560
S.render.filepath=f'{H}/w-{W}.png'; bpy.ops.render.render(write_still=True)
