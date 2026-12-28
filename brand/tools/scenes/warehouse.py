# An old brick warehouse after the show: a ring with barbed wire for ropes, under one hanging lamp.
# make_scenes.py runs this: blender -b -P warehouse.py -- <work folder> warehouse|warehouse-page
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import *  # noqa: F403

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
smoke(.0085,BACK)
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
