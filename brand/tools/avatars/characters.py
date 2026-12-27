"""Clay-style characters for the forum: our own people, not based on any real wrestler.

Run by make.py. the_ref and the_manager are the bots' faces, so members can't pick them.
"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render import *


def clay(col, rough=.48, k=.35, sss=.12):
    m=Mat(col,0,rough,.08,grain=.0,var=.07); m.b.inputs['Subsurface Weight'].default_value=sss; m.b.inputs['Subsurface Radius'].default_value=(.12,.05,.03)
    m.bump(m.noise(5.5,3,.5),k,.05); m.bump(m.noise(42,3,.6),.12,.01); return m
def ball(c,r,rot=(0,0,0),mat=None,seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=1,location=c,rotation=rot); o=bpy.context.object; o.scale=r if hasattr(r,'__len__') else (r,r,r)
    o.data.polygons.foreach_set('use_smooth',[True]*len(o.data.polygons))
    if mat: o.data.materials.append(mat.m)
    return o
def blob(parts,mat,vox=.028,soft=8):
    """Squashes balls of clay together into one skin."""
    obs=[ball(p[0],p[1],p[2] if len(p)>2 else (0,0,0),seg=48) for p in parts]
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active=obs[0]
    bpy.ops.object.join(); o=bpy.context.object; bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    mod(o,'REMESH',mode='VOXEL',voxel_size=vox,use_smooth_shade=True); mod(o,'SMOOTH',factor=.5,iterations=soft); o.data.materials.append(mat.m); return o
def both(f): return [f(-1),f(1)]
def eye(s,x,y,z,r,iris,look=(0,0),lid=.0,tilt=0,skin=None,low=None):
    y-=.055; w=Mat((.86,.84,.78),0,.12,.6); ball((s*x,y,z),r,mat=w)
    d=Vector((look[0],-1,look[1])).normalized(); c=Vector((s*x,y,z))
    q=d.to_track_quat('Z','Y').to_euler()
    ball(c+d*r*.80,(r*.50,r*.50,r*.24),q,Mat(iris,0,.15,.8)); ball(c+d*r*.93,(r*.25,r*.25,r*.125),q,Mat((.002,.002,.003),0,.08,1))
    ball(c+d*r*1.02+Vector((-r*.16,-.0,r*.2)),r*.07,mat=Mat((1,1,1),0,.1))
    def dome(a,roll):
        o=lathe([(r*1.13*math.cos(t),r*1.13*math.sin(t)) for t in np.linspace(0,pi/2,14)],skin,40); mod(o,'SOLIDIFY',thickness=.022); o.location=c
        o.matrix_world=Matrix.Translation(c)@Matrix.Rotation(roll,4,'Y')@Matrix.Rotation(a,4,'X'); return o
    if skin:
        dome(lid,s*tilt)
        if low is not None: dome(pi-low,0)
def roll(pts,r,mat,taper=None):
    o=tube(pts,r,mat)
    if taper:
        for p,t in zip(o.data.splines[0].bezier_points,taper): p.radius=t
    return o
def mouth(c,w,h,skin,teeth='both',tongue=True,gold_=None,rot=0):
    x,y,z=c; dark=Mat((.035,.003,.005),0,.5); ball((x,y+.05,z),(w,.13,h),(0,rot,0),dark)
    tm=Mat((.82,.78,.66),0,.2,.5)
    n=6
    for row in ((1,) if teeth=='top' else (1,-1)):
        for i in range(n):
            u=(i-(n-1)/2)/(n/2); tx=u*w*.86; tz=row*h*(.70*math.sqrt(max(.05,1-u*u*.85)))-row*.035
            b=box(w*.27,.07,h*.42,gold() if gold_==i and row==1 else tm,.022); b.location=(x+tx,y-.045+abs(u)*.05,z+tz)
    if tongue: ball((x,y-.02,z-h*.50),(w*.55,.09,h*.36),mat=clay((.55,.07,.08)))
    a=np.linspace(0,2*pi,15)[:-1]; o=tube([(x+math.cos(t)*w*1.04,y-.045+.06*math.cos(t)**2,z+math.sin(t)*h*1.05) for t in a],.045,skin,True); return o
def stripes(m,pic,sx,sz,ox=.5,oz=.5):
    """Wraps a picture straight on from the front, in object space."""
    t=m.img(pic); t.extension='REPEAT' if pic=='stripes' else 'EXTEND'; c=m.N.new('ShaderNodeTexCoord'); p=m.N.new('ShaderNodeMapping'); m.K.new(c.outputs['Object'],p.inputs[0])
    s=m.N.new('ShaderNodeSeparateXYZ'); m.K.new(c.outputs['Object'],s.inputs[0]); j=m.N.new('ShaderNodeCombineXYZ')
    for k,(ax,sc_,of) in enumerate((('X',sx,ox),('Z',sz,oz))):
        q=m.N.new('ShaderNodeMath'); q.operation='MULTIPLY_ADD'; q.inputs[1].default_value=1/sc_; q.inputs[2].default_value=of; m.K.new(s.outputs[ax],q.inputs[0]); m.K.new(q.outputs[0],j.inputs[k])
    m.K.new(j.outputs[0],t.inputs['Vector']); m.K.new(t.outputs[0],m.b.inputs['Base Color']); return m
def set_(lens=101,x=0,z=-.14): studio((-1.0+x,-7.9,.25),(x,0,z),lens,key=1.2,cards=.9,sky=.8)
Z=.13
def head(skin,jaw=.46,chin=.0,cheek=.0,neck=.30,wide=1.,nose=None,ears=True,extra=()):
    P=[((0,.05,Z+.16),(.62*wide,.62,.60)),((0,-.06,Z-.28),(jaw,.50,.40)),((0,-.26,Z-.52-chin),(jaw*.62,.26,.18)),((0,.1,Z-.85),(neck,neck,.55))]
    P+=[((s*.33,-.38,Z-.14),(.20+cheek,.17+cheek,.17+cheek)) for s in (-1,1)]+[((s*.23,-.47,Z+.27),(.24,.11,.085),(0,s*.12,0)) for s in (-1,1)]
    if ears: P+=[((s*.63*wide,.06,Z+.02),(.085,.13,.19),(0,s*.2,s*-.35)) for s in (-1,1)]
    return blob(P+list(extra),skin)

def luchador():
    set_(); sk=clay((.42,.19,.095)); mk=stripes(clay((1,1,1),.34,.25,.0),'mask',1.62,1.86,.5,.5-(Z-.04)/1.86)
    head(mk,jaw=.50,neck=.42,wide=1.02,ears=False,extra=[((0,-.58,Z-.10),(.115,.17,.16)),((0,-.55,Z+.06),(.07,.10,.18))])
    blob([((0,.18,-1.42),(1.05,.50,.62)),((0,.15,-.72),(.45,.38,.42))]+[((s*.98,.12,-1.22),(.50,.46,.50)) for s in(-1,1)]+[((s*.48,-.10,-1.45),(.55,.42,.40)) for s in(-1,1)]+[((s*.42,.16,-.80),(.42,.30,.24),(0,s*.5,0)) for s in(-1,1)],sk,.035)
    g=gold()
    for s in (-1,1): eye(s,.245,-.45,Z+.075,.165,(.06,.24,.09),(-.02,.0),-.30,-.38,clay((.012,.010,.012)),-.55)
    mouth((0,-.545,Z-.45),.25,.125,g,tongue=False)
    for i in range(4): roll([(-.05,.62,Z+.4-i*.2),(.05,.62,Z+.4-i*.2)],.02,g)

def the_ref():
    set_(); sk=clay((.62,.31,.20)); head(sk,jaw=.50,cheek=.09,neck=.32)
    st=stripes(clay((1,1,1),.7,.3,.0),'stripes',2.2,2.2,.545,0)
    blob([((0,.18,-1.45),(.98,.48,.66))]+[((s*.80,.15,-1.34),(.42,.40,.46)) for s in(-1,1)]+[((s*.46,.17,-.98),(.46,.30,.21),(0,s*.38,0)) for s in(-1,1)],st,.035)
    bk=clay((.012,.012,.015),.5); roll([(-.36,-.16,-.76),(0,-.36,-.86),(.36,-.16,-.76)],.085,bk)
    for s in(-1,1):
        ball((s*.17,-.47,-.93),(.165,.08,.105),(0,s*-.25,0),bk); eye(s,.225,-.47,Z+.10,.165,(.05,.16,.42),(.0,.03),-.38,-.30,sk,-.50)
    ball((0,-.50,-.93),.06,mat=bk); ball((0,-.66,Z-.08),(.155,.16,.135),mat=clay((.68,.25,.17)))
    h=clay((.10,.035,.012),.6,.7)
    for s in(-1,1): roll([(s*.08,-.60,Z+.39),(s*.24,-.60,Z+.47),(s*.41,-.50,Z+.40)],.062,h,(.8,1.2,.5)); roll([(s*.02,-.64,Z-.235),(s*.19,-.645,Z-.25),(s*.37,-.54,Z-.36),(s*.45,-.46,Z-.30)],.095,h,(1.0,1.15,.7,.2))
    for s in(-1,1):
        for i in range(5): ball((s*(.60-.02*i),.02+.10*i,Z+.20+.02*(i%2)),(.10,.12,.16),mat=h)
    ch=Mat((.88,.88,.90),1,.16); b=cyl(.12,.16,ch,.02); place(b,(.0,-.83,Z-.46),(0,pi/2,0)); b=box(.12,.26,.07,ch,.015); b.location=(0,-.70,Z-.39)
    c=Mat((.42,.006,.014),0,.6); tube([(.05,-.86,Z-.56),(.24,-.68,Z-.80),(.38,-.42,-.80),(.42,-.1,-.74)],.024,c); tube([(-.02,-.86,Z-.56),(-.20,-.70,Z-.84),(-.38,-.42,-.80),(-.42,-.1,-.74)],.024,c)

def announcer():
    set_(97,.05,-.08); sk=clay((.25,.105,.05)); head(sk,jaw=.40,neck=.22,wide=.94,cheek=-.02,extra=[((0,-.57,Z-.10),(.085,.13,.075)),((0,-.55,Z+.04),(.05,.09,.16))])
    tx=clay((.012,.012,.016),.5,.3,.0); tx.b.inputs['Sheen Weight'].default_value=.35; wh=clay((.80,.79,.76),.6,.2,.0)
    blob([((0,.20,-1.50),(.82,.42,.64))]+[((s*.70,.18,-1.30),(.38,.34,.36)) for s in(-1,1)]+[((s*.40,.18,-.98),(.42,.27,.20),(0,s*.42,0)) for s in(-1,1)],tx,.03); ball((0,-.12,-1.22),(.25,.20,.54),mat=wh)
    lp=Mat((.80,.52,.16),1,.32,grain=.9,scale=75)
    for s in(-1,1): roll([(s*.20,-.06,-.70),(s*.29,-.26,-.96),(s*.15,-.36,-1.35),(s*.03,-.38,-1.8)],.095,lp,(.7,1.2,1.,.7))
    rd=clay((.36,.006,.02),.35,.2,.0)
    for s in(-1,1): ball((s*.15,-.36,-.86),(.145,.07,.09),(0,s*-.25,0),rd)
    ball((0,-.40,-.86),.055,mat=rd)
    for i in range(3): ball((0,-.335-.012*i,-1.02-.13*i),.026,mat=gold(),seg=16)
    for s in(-1,1): eye(s,.210,-.440,Z+.09,.150,(.13,.05,.012),(.0,.03),-.42,-.10,clay((.20,.055,.10)),-.62)
    bl=clay((.014,.009,.008),.42,.08,.0)
    for s in(-1,1): roll([(s*.10,-.590,Z+.325),(s*.24,-.600,Z+.375),(s*.39,-.49,Z+.32)],.024,bl,(1,1,.4)); roll([(s*.33,-.56,Z+.165),(s*.40,-.52,Z+.20),(s*.44,-.48,Z+.25)],.015,bl,(1,.8,.3))
    li=clay((.25,.040,.045),.32,.1); ball((0,-.500,Z-.365),(.150,.07,.045),mat=Mat((.05,.005,.008),0,.5))
    tm=Mat((.84,.81,.74),0,.2,.5)
    for i in range(6): u=(i-2.5)/2.5; b=box(.044,.04,.050,tm,.012); b.location=(u*.105,-.553+.022*u*u,Z-.352+.016*u*u)
    roll([(-.175,-.500,Z-.325),(-.07,-.565,Z-.330),(0,-.570,Z-.336),(.07,-.565,Z-.330),(.175,-.500,Z-.325)],.021,li,(.35,1.1,.85,1.1,.35)); roll([(-.170,-.500,Z-.330),(0,-.565,Z-.415),(.170,-.500,Z-.330)],.026,li,(.3,1.1,.3))
    rng=np.random.default_rng(5)
    for i in range(330):
        a=rng.uniform(0,2*pi); u=rng.uniform(-.35,1); t=math.sqrt(1-u*u); x=t*math.cos(a); y=t*math.sin(a)
        if y<-.30 and u<.50: continue
        ball((x*.80,.18+y*.68,Z+.40+u*.68),rng.uniform(.085,.125),mat=bl,seg=16)
    g=gold()
    for s in(-1,1): ball((s*.60,-.12,Z-.16),.045,mat=g,seg=20); ball((s*.60,-.13,Z-.29),(.035,.03,.09),mat=g,seg=20)
    def m_():
        rod((0,0,-1.0),(0,0,0),.075,Mat((.012,.012,.014),.3,.3)); place(cyl(.12,.08,chrome(),.02),(0,0,.03)); ball((0,0,.17),(.15,.15,.17),mat=Mat((.5,.5,.53),1,.35,grain=.9,scale=70))
    group(made(m_),(.42,-.90,Z-.62),(.30,-.42,0),1.)
    blob([((.62,-.72,-.98),(.16,.15,.17))]+[((.53+.02*i,-.88,-.86-.085*i),(.115,.07,.05),(0,.4,0)) for i in range(4)],sk,.022,5); blob([((.86,-.42,-1.38),(.21,.21,.44),(0,-.6,0))],tx,.03); ball((.70,-.64,-1.12),(.17,.16,.06),(.3,-.6,0),wh)

def manager():
    set_(); sk=clay((.60,.37,.25)); head(sk,jaw=.36,chin=.10,neck=.20,wide=.88,cheek=-.03)
    su=clay((.115,.012,.24),.55,.35,.0); su.b.inputs['Sheen Weight'].default_value=.4; sh=clay((.015,.015,.018),.4)
    blob([((0,.20,-1.50),(.80,.42,.64))]+[((s*.70,.18,-1.30),(.38,.34,.36)) for s in(-1,1)]+[((s*.40,.18,-.98),(.42,.27,.20),(0,s*.42,0)) for s in(-1,1)],su,.03)
    ball((0,-.12,-1.22),(.24,.20,.52),mat=sh)
    lp=clay((.62,.38,.07),.4,.2,.0)
    for s in(-1,1): roll([(s*.20,-.06,-.72),(s*.27,-.26,-.96),(s*.13,-.36,-1.35),(s*.03,-.38,-1.8)],.10,lp,(.7,1.2,1.,.7))
    g=gold(); tube([(-.24,-.10,-.76),(-.16,-.32,-1.02),(0,-.38,-1.14),(.16,-.32,-1.02),(.24,-.10,-.76)],.034,g); o=cyl(.13,.05,g,.015); place(o,(0,-.44,-1.26),(pi/2,0,0)); L=plane(.20,.115,decal('logo',.2,.3)); L.location=(0,-.468,-1.26)
    for s in(-1,1): eye(s,.205,-.44,Z+.085,.145,(.10,.22,.05),(-.32,.0),-.08,-.16,sk,-.32)
    bl=clay((.008,.008,.012),.16,.5,.0)
    roll([(-.38,-.47,Z+.30),(-.22,-.58,Z+.31),(-.08,-.60,Z+.24)],.040,bl,(.4,1,1)); roll([(.37,-.47,Z+.36),(.22,-.58,Z+.42),(.08,-.61,Z+.31)],.040,bl,(.4,1,1))
    blob([((0,-.64,Z-.10),(.085,.20,.10),(.25,0,0)),((0,-.60,Z+.05),(.06,.10,.16))],sk,.02)
    for s in(-1,1): roll([(s*.015,-.60,Z-.285),(s*.14,-.59,Z-.285),(s*.27,-.50,Z-.25),(s*.33,-.47,Z-.18)],.026,bl,(1.1,1,.6,.2))
    dk=Mat((.05,.004,.006),0,.5); roll([(-.17,-.555,Z-.42),(0,-.60,Z-.43),(.15,-.56,Z-.39),(.25,-.49,Z-.32)],.035,dk,(.4,1,1,.4)); tm=Mat((.85,.80,.68),0,.2,.5)
    for i in range(4): b=box(.062,.05,.055,g if i==2 else tm,.012); b.location=(-.06+i*.066,-.600+.012*abs(i-1),Z-.415+.008*i)
    for i in range(11):
        t=(i-5)/5; x=t*.52; roll([(x*.75,-.50+.18*abs(t),Z+.52-.06*abs(t)),(x*1.0,-.32,Z+.82-.20*t*t),(x*1.08,.10,Z+.93-.26*t*t),(x*1.0,.52,Z+.55-.1*t*t)],.105,bl,(.5,1.15,1.1,.8))
    for s in(-1,1): roll([(s*.50,-.16,Z+.42),(s*.525,-.17,Z+.14),(s*.47,-.24,Z-.08)],.065,bl,(1,.9,.3))

def fan():
    set_(90,.16,-.06); sk=clay((.66,.35,.24)); head(sk,jaw=.52,cheek=.06,neck=.34,wide=1.02)
    ts=clay((.028,.030,.036),.75,.3,.0); blob([((0,.18,-1.50),(1.02,.52,.68))]+[((s*.82,.15,-1.32),(.44,.42,.46)) for s in(-1,1)]+[((s*.46,.17,-.96),(.48,.31,.21),(0,s*.38,0)) for s in(-1,1)],ts,.035)
    L=plane(.95,.54,decal('logo',.6),30,10,lambda x,z:.35*x*x+.06*z); L.location=(-.02,-.42,-1.30); L.rotation_euler=(-.22,0,0)
    for s in(-1,1): eye(s,.235,-.475,Z+.08,.175,(.07,.17,.10),(.02,.04),-.72,.0,sk,-.70)
    ball((0,-.66,Z-.09),(.14,.14,.13),mat=clay((.72,.24,.17))); mouth((0,-.565,Z-.44),.29,.21,sk,'both')
    br=clay((.36,.105,.018),.58,.08)
    for s in(-1,1): roll([(s*.10,-.62,Z+.37),(s*.25,-.62,Z+.46),(s*.42,-.50,Z+.36)],.055,br,(.8,1.2,.5))
    rng=np.random.default_rng(2)
    for i in range(120):
        a=rng.uniform(-1,1)*pi*.60; r_=1+rng.uniform(-.04,.10); z=Z-.20-rng.uniform(.0,.62)*(.35+.65*math.cos(a*.8)); x=math.sin(a)*.56*r_; y=-math.cos(a)*.56*r_+.0
        if abs(x)<.36 and Z-.72<z<Z-.16: continue
        ball((x*(1-.25*max(0,Z-.5-z)),y,z),(.10,.08,.12),(0,rng.uniform(-.5,.5),0),br,18)
    for s in(-1,1): roll([(s*.03,-.665,Z-.215),(s*.2,-.65,Z-.215),(s*.38,-.52,Z-.34)],.065,br,(1,1.1,.7))
    for s,c in((-1,(.42,.006,.014)),(1,(.012,.05,.42))):
        for k in(0,1): roll([(s*(.30+.02*k),-.575+.012*k,Z-.115-.075*k),(s*(.40+.02*k),-.515,Z-.10-.075*k),(s*(.50+.01*k),-.42,Z-.085-.075*k)],.026,clay(c,.5,.1,0))
    cap=clay((.33,.005,.012),.7,.3,.0); o=lathe([(.66*math.cos(t),.50*math.sin(t)) for t in np.linspace(0,pi/2,20)],cap,64); place(o,(0,.06,Z+.44),(-.10,0,0)); mod(o,'SOLIDIFY',thickness=.03)
    b=blob([((0,-.66,Z+.47),(.46,.34,.045),(.16,0,0))],cap,.02,3); ball((0,.06,Z+.95),.05,mat=cap); L=plane(.50,.285,decal('logo',.6),20,6,lambda x,z:.75*x*x+.45*z); L.location=(0,-.625,Z+.64)
    foam=clay((.012,.055,.45),.75,.35,.1)
    h=blob([((1.12,-.30,-.42),(.27,.13,.27)),((1.12,-.30,-.12),(.26,.13,.18)),((1.05,-.30,.30),(.115,.11,.52)),((1.05,-.30,.76),(.105,.10,.13)),((1.42,-.30,-.22),(.10,.10,.20),(0,.6,0)),((1.14,-.28,-.80),(.20,.13,.28))],foam,.022,6)
    L=plane(.42,.24,decal('paint',.6)); L.location=(1.12,-.455,-.36); L.rotation_euler=(0,-.05,.05)

def the_manager():
    set_(95,.10,-.10); sk=clay((.60,.33,.22)); head(sk,jaw=.53,chin=.02,cheek=.07,neck=.36,wide=1.0,extra=[((0,-.12,Z-.66),(.42,.34,.17))])
    pl=stripes(clay((1,1,1),.62,.35,.0),'plaid',.62,.62,.5,.1)
    for t in pl.N:
        if t.type=='TEX_IMAGE': t.extension='REPEAT'
    blob([((0,.20,-1.50),(1.0,.50,.66))]+[((s*.82,.17,-1.32),(.44,.40,.44)) for s in(-1,1)]+[((s*.46,.18,-.97),(.48,.31,.21),(0,s*.38,0)) for s in(-1,1)],pl,.03)
    wh=clay((.80,.78,.72),.6,.2,.0); ball((0,-.16,-1.24),(.29,.22,.56),mat=wh)
    for s in(-1,1): roll([(s*.34,-.10,-.70),(s*.26,-.36,-.80),(s*.10,-.42,-.92)],.075,wh,(.8,1.2,.6))
    td=clay((.50,.012,.035),.32,.2,.0); ball((0,-.44,-.90),(.105,.08,.085),mat=td); blob([((0,-.42,-1.10),(.10,.05,.18)),((0,-.42,-1.42),(.15,.05,.30))],td,.02,4)
    lp=clay((.010,.045,.055),.4,.2,.0)
    for s in(-1,1): roll([(s*.32,-.10,-.76),(s*.40,-.34,-1.00),(s*.25,-.46,-1.38),(s*.10,-.47,-1.8)],.115,lp,(.7,1.25,1.05,.7))
    g=gold(); o=cyl(.055,.04,g,.012); place(o,(0,-.485,-1.13),(pi/2,0,0))
    for s in(-1,1): eye(s,.225,-.47,Z+.09,.158,(.16,.075,.018),(.06,.02),-.16,-.04,sk,-.42)
    ball((0,-.65,Z-.09),(.140,.165,.125),mat=clay((.64,.27,.19)))
    for s in(-1,1): ball((s*.10,-.60,Z-.12),(.07,.08,.065),mat=sk)
    bk=clay((.016,.014,.016),.45,.6)
    roll([(-.42,-.49,Z+.29),(-.25,-.60,Z+.335),(-.08,-.62,Z+.29)],.060,bk,(.5,1.15,.9)); roll([(.43,-.47,Z+.41),(.27,-.59,Z+.51),(.09,-.63,Z+.36)],.060,bk,(.5,1.15,.9))
    dk=Mat((.05,.004,.006),0,.5); roll([(-.27,-.50,Z-.36),(-.12,-.585,Z-.43),(.08,-.595,Z-.42),(.25,-.52,Z-.33)],.034,dk,(.4,1,1,.4))
    li=clay((.50,.17,.13),.4,.15); roll([(-.18,-.545,Z-.485),(0,-.60,Z-.50),(.18,-.55,Z-.465)],.040,li,(.4,1.1,.4))
    # the cigar
    c=(-.13,-.60,Z-.425); e=(-.50,-1.02,Z-.50); br=clay((.16,.062,.022),.7,.9,.0); rod(c,e,.068,br,.02)
    p=lambda t:tuple(a+(b-a)*t for a,b in zip(c,e)); rod(p(.30),p(.44),.072,g,.005); rod(p(.94),p(1.09),.066,clay((.34,.33,.32),.9,1.,0),.02)
    em=Mat((.9,.12,.01),0,.6); em.b.inputs['Emission Color'].default_value=(1,.16,.01,1); em.b.inputs['Emission Strength'].default_value=5; rod(p(1.06),p(1.11),.050,em,.015)
    # silver hair, swept up and back
    hr=clay((.55,.56,.60),.30,.6,.0)
    for i in range(13):
        t=(i-6)/6; x=t*.57; roll([(x*.80,-.50+.20*abs(t),Z+.50-.07*abs(t)),(x*1.02,-.42,Z+.80-.22*t*t),(x*1.10,.04,Z+.90-.27*t*t),(x*1.02,.52,Z+.52-.1*t*t)],.105,hr,(.55,1.2,1.1,.8))
    for s in(-1,1): roll([(s*.56,-.12,Z+.42),(s*.61,-.10,Z+.16),(s*.60,-.10,Z-.10)],.085,hr,(1,1.05,.55))
    # the brick phone
    def phone():
        b=clay((.030,.032,.038),.42,.15,.0); q=box(.27,.17,.74,b,.05); a=rod((.085,.0,.36),(.085,.0,.82),.032,b); s=box(.19,.02,.10,Mat((.20,.50,.16),0,.2,.6),.012); s.location=(0,-.088,.22)
        for i in range(12):
            k=box(.046,.03,.036,Mat((.72,.71,.66),0,.4),.010); k.location=(-.066+.066*(i%3),-.090,.10-.066*(i//3))
    group(made(phone),(.90,-.50,Z-.36),(.10,.16,.30),1.05)
    blob([((.98,-.40,-.62),(.17,.14,.21))]+[((.84-.012*i,-.66,-.44-.085*i),(.125,.07,.052),(0,.25,0)) for i in range(4)]+[((1.05,-.60,-.36),(.055,.07,.15),(0,.3,0))],sk,.022,5)
    ring=tube([(.80+.062*math.cos(t),-.70-.03*math.sin(t),-.695+.058*math.sin(t)) for t in np.linspace(0,2*pi,13)[:-1]],.018,g,True); ball((.80,-.755,-.69),.036,mat=Mat((.75,.01,.03),0,.05,1))
    blob([((1.06,-.22,-1.12),(.24,.24,.46),(0,.12,0))],pl,.03); ball((1.01,-.36,-.80),(.20,.18,.075),(.2,.1,0),wh)


def the_legend_killer():
    """The WRW Global Champion: a hooded villain in a black and gold ring robe. Members can't pick this one."""
    set_(97,.0,-.10); sk=clay((.52,.30,.215)); head(sk,jaw=.52,chin=.06,cheek=.03,neck=.40,wide=.98)
    rb=clay((.010,.009,.013),.42,.35,.0); rb.b.inputs['Sheen Weight'].default_value=.5; g=gold()
    blob([((0,.20,-1.50),(1.08,.52,.68))]+[((s*.88,.17,-1.30),(.48,.44,.48)) for s in(-1,1)]+[((s*.48,.18,-.95),(.50,.36,.25),(0,s*.38,0)) for s in(-1,1)],rb,.03)
    ball((0,-.18,-1.24),(.27,.22,.56),mat=sk)
    for s in(-1,1): roll([(s*.50,-.18,-.74),(s*.37,-.40,-1.00),(s*.20,-.48,-1.38),(s*.07,-.49,-1.8)],.135,rb,(.8,1.2,1.05,.7)); roll([(s*.42,-.26,-.74),(s*.27,-.47,-1.00),(s*.11,-.54,-1.38),(s*.0,-.55,-1.8)],.030,g)
    # the hood: a shell from jaw to jaw, closing behind the head
    na,nt=48,18; cx=lambda a,t:(.90*math.sqrt(max(0,1-t*t*.99))*math.sin(a),-.40+1.20*t+.10*math.cos(a)*(1-t)*-1,Z-.04+1.02*math.sqrt(max(0,1-t*t*.99))*math.cos(a)*(1.04 if math.cos(a)>0 else .98))
    A=np.linspace(-2.52,2.52,na); v=[cx(a,t) for t in np.linspace(0,1,nt) for a in A]
    f=[(j*na+i,j*na+i+1,(j+1)*na+i+1,(j+1)*na+i) for j in range(nt-1) for i in range(na-1)]
    o=mesh(v,f,rb); mod(o,'SOLIDIFY',thickness=.07); tube([cx(a,0) for a in A[::3]],.046,g)
    # black war paint, then the eyes glaring out of it
    pt=clay((.012,.010,.012),.55,.4,.0)
    for s in(-1,1):
        ball((s*.235,-.475,Z+.09),(.215,.115,.165),(0,s*-.2,0),pt); ball((s*.27,-.485,Z-.13),(.055,.085,.20),(0,s*.12,0),pt)
        eye(s,.225,-.50,Z+.085,.150,(.55,.30,.02),(.0,-.02),-.40,-.42,pt,-.50)
    bk=clay((.014,.010,.009),.5,.6)
    for s in(-1,1): roll([(s*.07,-.655,Z+.225),(s*.23,-.65,Z+.345),(s*.42,-.52,Z+.415)],.062,bk,(1.1,1.2,.5))
    blob([((0,-.62,Z-.10),(.125,.18,.115)),((.02,-.59,Z+.05),(.075,.10,.17))],sk,.02)
    # goatee and a sneer with one gold tooth
    for s in(-1,1): roll([(s*.03,-.64,Z-.255),(s*.17,-.62,Z-.275),(s*.29,-.53,Z-.37),(s*.28,-.50,Z-.56)],.052,bk,(.9,1,.9,.8))
    blob([((0,-.50,Z-.68),(.21,.13,.12)),((0,-.52,Z-.82),(.12,.10,.12))],bk,.022)
    dk=Mat((.05,.004,.006),0,.5); roll([(-.19,-.555,Z-.45),(0,-.600,Z-.44),(.15,-.575,Z-.395),(.24,-.52,Z-.335)],.050,dk,(.3,1,1.1,.4)); tm=Mat((.84,.79,.68),0,.2,.5)
    for i in range(5): b=box(.060,.05,.060,g if i==3 else tm,.012); b.location=(-.10+i*.064,-.612+.014*abs(i-1.5),Z-.440+.011*i)
    # an old scar over one eye
    sc=clay((.60,.22,.17),.4,.1); roll([(-.38,-.50,Z+.48),(-.33,-.56,Z+.30)],.018,sc,(.4,1)); roll([(-.36,-.53,Z-.10),(-.40,-.47,Z-.30)],.018,sc,(1,.3))


def darkstar():
    """The owner: a hacker in a black hoodie with violet neon, a terminal glowing in the shades. Members can't pick this one."""
    studio((-1.0,-7.9,.25),(0,0,-.10),97,key=.55,cards=.75,sky=.45); sk=clay((.36,.21,.17)); head(sk,jaw=.50,chin=.05,cheek=.0,neck=.36,wide=.96)
    hd=clay((.013,.011,.020),.62,.40,.0); hd.b.inputs['Sheen Weight'].default_value=.35
    def glow(k,c=(.30,.035,1.)): m=Mat(c,0,.4); m.b.inputs['Emission Color'].default_value=(*c,1); m.b.inputs['Emission Strength'].default_value=k; return m
    neon=glow(1.15,(.16,.004,.95))
    lamp((0,-2.3,-1.35),(.9,.9),34,(.42,.10,1.),(0,-.4,Z)); [lamp((s*.62,-1.25,Z+.55),(.35,.35),5,(.40,.10,1.),(0,-.4,Z+.1)) for s in(-1,1)]
    blob([((0,.20,-1.50),(1.02,.52,.68))]+[((s*.84,.17,-1.32),(.46,.42,.46)) for s in(-1,1)]+[((s*.46,.16,-.94),(.50,.38,.24),(0,s*.38,0)) for s in(-1,1)]+[((0,-.12,-1.30),(.52,.36,.60))],hd,.03)
    # the hood stands open around the face, with a neon edge
    na,nt=48,18; cx=lambda a,t:(.86*math.sqrt(max(0,1-t*t*.99))*math.sin(a),-.46+1.24*t-.10*math.cos(a)*(1-t),Z-.03+1.02*math.sqrt(max(0,1-t*t*.99))*math.cos(a)*(1.03 if math.cos(a)>0 else .92))
    A=np.linspace(-2.72,2.72,na); v=[cx(a,t) for t in np.linspace(0,1,nt) for a in A]
    f=[(j*na+i,j*na+i+1,(j+1)*na+i+1,(j+1)*na+i) for j in range(nt-1) for i in range(na-1)]
    o=mesh(v,f,hd); mod(o,'SOLIDIFY',thickness=.12); roll([cx(a,0) for a in A[::3]],.085,hd); tube([tuple(Vector(cx(a,0))+Vector((0,-.080,0))) for a in A[::3]],.022,neon)
    # zip, drawstrings and a neon seam down each side
    ch=Mat((.45,.44,.50),1,.28); rod((0,-.47,-1.02),(0,-.52,-1.9),.020,ch); b=box(.07,.03,.14,ch,.012); b.location=(0,-.53,-1.10)
    for s in(-1,1):
        roll([(s*.24,-.52,-.80),(s*.27,-.60,-1.02),(s*.24,-.60,-1.34)],.034,clay((.55,.53,.62),.7,.2,.0)); rod((s*.24,-.60,-1.34),(s*.235,-.60,-1.46),.040,ch)
        tube([(s*.52,-.33,-.92),(s*.56,-.40,-1.16),(s*.50,-.42,-1.8)],.016,neon)
    # shades: two dark slabs with green-screen text in violet
    fr=clay((.010,.010,.013),.22,.12,.0); T=decal('code',.25)
    T.b.inputs['Emission Strength'].default_value=2.6
    for n in list(T.N):
        if n.type=='TEX_IMAGE': T.K.new(n.outputs[0],T.b.inputs['Emission Color'])
    for s in(-1,1):
        q=(.02,0,s*.20); b=box(.47,.07,.31,fr,.045); b.location=(s*.262,-.640,Z+.075); b.rotation_euler=q
        L=plane(.43,.268,T); L.location=(s*.262+s*.0075,-.681,Z+.075); L.rotation_euler=q
        rod((s*.49,-.59,Z+.12),(s*.60,-.05,Z+.13),.030,fr)
    rod((-.07,-.675,Z+.10),(.07,-.675,Z+.10),.032,fr)
    bk=clay((.020,.013,.012),.5,.6)
    for s in(-1,1): roll([(s*.07,-.665,Z+.285),(s*.24,-.665,Z+.385),(s*.43,-.53,Z+.405)],.058,bk,(1.1,1.2,.5))
    blob([((0,-.62,Z-.11),(.115,.18,.105)),((0,-.57,Z+.05),(.065,.10,.16))],sk,.02)
    # short beard and a crooked grin that knows your password
    rng=np.random.default_rng(9)
    for i in range(240):
        a=rng.uniform(-1,1)*1.35; h=rng.uniform(0,1); z=Z-.30-.50*h; w=.50-.20*h; x=math.sin(a)*w; y=-math.cos(a)*(.50-.02*h)-.045
        if abs(x-.02)<.27 and Z-.56<z: continue
        ball((x,y,z),(.052,.040,.062),(0,rng.uniform(-.4,.4),0),bk,14)
    for s in(-1,1): roll([(s*.02,-.625,Z-.262),(s*.16,-.615,Z-.275),(s*.29,-.53,Z-.35),(s*.315,-.49,Z-.46)],.040,bk,(.9,1,.9,.7))
    dk=Mat((.05,.004,.006),0,.5); roll([(-.17,-.555,Z-.43),(0,-.590,Z-.435),(.14,-.570,Z-.395),(.235,-.515,Z-.325)],.050,dk,(.3,1,1.1,.4)); tm=Mat((.86,.83,.75),0,.2,.5)
    for i in range(5): b=box(.058,.05,.058,tm,.012); b.location=(-.09+i*.061,-.604+.014*abs(i-1.5),Z-.430+.013*i)


if __name__ == '__main__':
    render(globals())
