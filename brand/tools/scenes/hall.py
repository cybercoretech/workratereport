# A packed bingo hall under a low roof, for the Vault. vhs.py then makes it look like a worn tape.
# make_scenes.py runs this: blender -b -P hall.py -- <work folder> hall|hall-page
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import *  # noqa: F403

random.seed(11); S.cycles.samples=16 if PAGE else 26
def person(pose,shirt,skin,hair,cap,style,seed):
    """A fan: shoulders, sleeves, neck, a real head shape, and hair, a ball cap or a beard."""
    q=random.Random(seed)
    def blob(parts,res,thr,m):
        mb=bpy.data.metaballs.new('p'); mb.resolution=res; mb.threshold=thr
        for p,sz,rot in parts:
            e=mb.elements.new(type='ELLIPSOID'); e.co=p; e.size_x,e.size_y,e.size_z=sz; e.radius=1; e.rotation=Vector((0,0,1)).rotation_difference(Vector(rot).normalized()) if rot else e.rotation
        o=bpy.data.objects.new('p',mb); S.collection.objects.link(o); bpy.context.view_layer.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return me,m
    def limb(a,b,r): a,b=Vector(a),Vector(b); d=b-a; return (tuple((a+b)/2),(r,r,d.length*.62),tuple(d))
    lean=q.uniform(-.05,.05); H=Vector((lean,-.03,.885)); U=[]; F=[]
    for s_ in(-1,1):
        sh=(s_*.185,0,.60); up=pose=='up' or pose=='one' and s_>0
        el=(s_*q.uniform(.25,.31),-.06,.84) if up else (s_*.235,-.07,.36); ha=(s_*q.uniform(.17,.27),-.10,1.10) if up else (s_*.10,-.26,.36)
        U.append(limb(sh,el,.085)); F+=[limb(el,ha,.055),((ha[0],ha[1],ha[2]+(.04 if up else 0)),(.055,.045,.07),None)]
    out=[blob([((0,0,.22),(.23,.17,.30),None),((0,.01,.47),(.25,.16,.22),None),((lean*.4,.01,.63),(.25,.12,.10),None)]+U,.045,.25,0),
         blob(F+[limb((0,.0,.66),(lean*.8,-.01,.80),.075),(tuple(H+Vector((0,0,.015))),(.105,.125,.125),None),(tuple(H+Vector((0,-.03,-.065))),(.080,.095,.080),None),(tuple(H+Vector((0,-.115,-.015))),(.016,.022,.028),None)]+[(tuple(H+Vector((s_*.092,.01,-.01))),(.022,.03,.04),None) for s_ in(-1,1)],.026,.25,1)]
    top=[(tuple(H+Vector((0,.022,.045))),(.122,.132,.112),None),(tuple(H+Vector((0,.062,-.02))),(.112,.085,.115),None)]
    if style=='long': top+=[(tuple(H+Vector((0,.080,-.14))),(.125,.065,.17),None),(tuple(H+Vector((.085,.03,-.10))),(.045,.06,.13),None),(tuple(H+Vector((-.085,.03,-.10))),(.045,.06,.13),None)]
    if style!='bald': out.append(blob(top,.026,.25,2))
    if q.random()<.35: out.append(blob([(tuple(H+Vector((0,-.075,-.095))),(.078,.060,.055),None)],.022,.25,2))
    if style=='cap':
        back=q.random()<.45; out.append(blob([(tuple(H+Vector((0,.01,.075))),(.128,.142,.092),None),(tuple(H+Vector((0,.135 if back else -.138,.040))),(.078,.066,.015),None)],.024,.25,3))
    v,f,k=[],[],[]
    for me,m in out: b=len(v); v+=[tuple(x.co) for x in me.vertices]; f+=[tuple(b+n for n in p.vertices) for p in me.polygons]; k+=[m]*len(me.polygons); bpy.data.meshes.remove(me)
    m=bpy.data.meshes.new('person'); m.from_pydata(v,[],f)
    for x in(shirt,skin,hair,cap): m.materials.append(x)
    m.polygons.foreach_set('material_index',k); m.polygons.foreach_set('use_smooth',[True]*len(f)); return m
shirts=[mat(c,.9) for c in((.012,.012,.015),(.012,.012,.015),(.012,.012,.015),(.02,.02,.026),(.10,.095,.10),(.09,.012,.016),(.03,.014,.07),(.015,.025,.075),(.05,.05,.055),(.055,.035,.018))]
skins=[mat(c,.55) for c in((.36,.21,.15),(.30,.175,.12),(.27,.15,.10),(.13,.07,.045),(.065,.034,.022))]; hairs=[mat(c,.6) for c in((.010,.008,.007),(.022,.013,.008),(.05,.028,.014),(.10,.065,.035))]; caps=[mat(c,.8) for c in((.012,.012,.014),(.07,.010,.014),(.014,.022,.06),(.10,.10,.105))]
crowd=[person(random.choices(('sit','up','one'),(6,1.5,1.8))[0],random.choice(shirts),random.choice(skins),random.choice(hairs),random.choice(caps),random.choices(('short','long','cap','bald'),(5,2.6,3,.5))[0],n) for n in range(26)]
def fan(x,y,z,stand=False):
    o=bpy.data.objects.new('c',random.choice(crowd)); k=random.uniform(1.12,1.28); o.location=(x+random.uniform(-.08,.08),y+random.uniform(-.08,.08),z+random.uniform(-.04,.05)); o.scale=(k,k,k*(1.32 if stand else 1.0)); a=math.atan2(R[0]-x,-(R[1]-y))*.8; o.rotation_euler=(0,0,a+random.uniform(-.3,.3)); S.collection.objects.link(o)
BACK=21 if PAGE else 25; TOP=5.6
R=(6.2,10.2,2.5) if PAGE else (5.35,14.0,2.45)
ring(*R,wire=False)
conc=mat((.10,.095,.115),.9); wall=mat(ci='brick.png',r=.9,hi='brick-h.png',bump=.5,dist=.02); board=mat(ci='wood.png',r=.7)
quad([(-26,-2,0),(26,-2,0),(26,BACK,0),(-26,BACK,0)],mat(ci='floor.png',ri='floor-r.png',hi='floor-h.png',bump=.3),(8,4)); quad([(-26,BACK,0),(26,BACK,0),(26,BACK,8),(-26,BACK,8)],wall,(8,1.333))
quad([(-26,-2,TOP+.75),(-26,BACK,TOP+.75),(26,BACK,TOP+.75),(26,-2,TOP+.75)],mat((.055,.05,.065),.95))
# steel under a low roof, and tin-shade lights all over it
y=5.0
while y<BACK:
    for z in(TOP,TOP+.55): tube([(-26,y,z),(26,y,z)],.045,black)
    for i in range(-19,19): tube([(i*1.3,y,TOP),(i*1.3+.65,y,TOP+.55),(i*1.3+1.3,y,TOP)],.022,black)
    y+=3.2
for x in(-14,-7.5,7.2 if not PAGE else 11,14): box((x,BACK-4.5,3),(.26,.26,6.2),grey,bev=.01)
# bleachers behind the ring, full
y0=R[1]+5.2; rows=5 if PAGE else 8
for r in range(rows):
    y,z=y0+r*.85,.35+r*.40; box((0,y+.1,z-.04),(50,.36,.06),board,bev=0); box((0,y+.35,z-.30),(50,.05,.5),dark,bev=0)
    for i in range(-32,33):
        if i%17==0 or random.random()<.07: continue
        fan(i*.66,y,z,random.random()<.16)
# folding-chair rows on the floor, right up to the rail
def rows_at(ys,xs):
    for y in ys:
        for x in xs:
            if abs(x-R[0])<R[2]+1.2 and abs(y-R[1])<R[2]+1.3 or random.random()<.06: continue
            if abs(x)<y*.98: fan(x,y,.05,random.random()<.14)
if PAGE: rows_at((12.0,12.9,13.8,14.7),[i*.66+.1 for i in range(-20,8)])
else: rows_at((11.2,12.2,13.2,14.2,15.2,16.2,17.2,18.2),[i*.66+.1 for i in range(-26,28)])
X1=R[0]-R[2]-.95
if PAGE: # a plywood barricade, painted black years ago
    q=X1; ply=[mat((.016,.013,.022),r_,rust=.24) for r_ in(.5,.6)]; n=0
    while q>-16: box((q-1.2,11.1+random.uniform(-.03,.03),.60),(2.36,.07,1.18),ply[n%2],(0,0,random.uniform(-.015,.015)),.01); box((q-1.2,11.08,1.20),(2.40,.15,.05),steel); n+=1; q-=2.42
else:
    for a in range(10):
        X=X1-a*1.9; Y=R[1]-R[2]-.75; tube([(X-.9,Y,0),(X-.9,Y,1.0),(X+.9,Y,1.0),(X+.9,Y,0)],.022,steel); [tube([(X-.75+q*.15,Y,.12),(X-.75+q*.15,Y,1.0)],.008,steel) for q in range(11)]
smoke(.013,BACK)
bulb=bpy.data.materials.new('bulb'); bulb.use_nodes=True; b=bulb.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.95,.88,1); b.inputs['Emission Strength'].default_value=7
def can(x,y,z,e,deg=70,to=None):
    n=28; v=[]; pr=((.05,.30),(.09,.22),(.20,.05),(.23,0))
    for r,h in pr: v+=[(x+r*math.cos(i/n*6.2832),y+r*math.sin(i/n*6.2832),z+h) for i in range(n)]
    me=bpy.data.meshes.new('l'); me.from_pydata(v,[],[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(3) for i in range(n)]); add(me,black,True)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.10,location=(x,y,z+.05),segments=16,ring_count=8); bpy.context.object.data.materials.append(bulb); tube([(x,y,z+.28),(x,y,TOP+.1)],.012,black)
    if e: light('SPOT',(x,y,z-.08),to or (x,y,0),(1,.92,.82),e,.10,deg=deg,blend=.7)
L0=4.7 if PAGE else 3.55
for a in(-1.5,0,1.5):
    for b_ in(-1.1,1.1): can(R[0]+a,R[1]+b_,L0,900 if b_<0 else 700,74)
for x in((-9,-5.5,-2,1.5) if PAGE else (-15,-10.5,-6,-1.5)): can(x,R[1]+2.6,L0+.25,170,100)
light('AREA',(-6,R[1]-5,5),(-5,R[1]+5,.8),(.55,.34,1),300,8,2); light('AREA',(R[0]-1,R[1]-5.5,4.6),(R[0],R[1],1.4),(.75,.60,1),260,4,1.5); light('AREA',(0,BACK-7,5.2),(0,BACK,2.2),(.52,.28,1),560,30,2); light('AREA',(12,R[1]+2,5),(8,BACK-3,1.8),(.65,.35,1),170,6,2)
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); o.location=(0,0,2.0 if PAGE else 2.35); o.rotation_euler=(Vector((0,10,2.35) if PAGE else (0,14,1.98))-o.location).to_track_quat('-Z','Y').to_euler(); S.collection.objects.link(o); S.camera=o; c.lens=27 if PAGE else 20
bpy.ops.render.render(write_still=True)
