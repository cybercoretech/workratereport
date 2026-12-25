"""Forum title belts, cut from the same metal as the WRW title.

Rewrites sculpt.py and render.py for ten more belts, then writes one settings file per belt:
    python brand/tools/wrw_belt/forum_belts.py WORKDIR     (writes sculpt.py, render.py and b/<belt>.json)
    cd WORKDIR
    BELT="$(cat b/internet.json)" python sculpt.py w/internet
    BELT="$(cat b/internet.json)" blender -b -P render.py -- w/internet b/internet.png 1000 48
"""
import os,sys
T=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); T=os.path.normpath(T)
os.makedirs(os.path.join(sys.argv[1],'b'),exist_ok=True); os.chdir(sys.argv[1])
s=open(T+'/wrw_belt/sculpt.py').read()
def r(a,b,c=1):
    global s; assert s.count(a)>=1,a; s=s.replace(a,b,c)
r("os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')","'"+T+"'")
r("import numpy as np, cv2","import json; C=json.loads(os.environ['BELT'])\nimport numpy as np, cv2")
r("# ---- plates\nmain=outline(","""def icon(name,cx,cy,R):
    n=600; im=Image.new('L',(n,n)); d=ImageDraw.Draw(im); q=n//2; w=46
    if name=='globe':
        d.ellipse((30,30,570,570),outline=255,width=w); d.ellipse((190,30,410,570),outline=255,width=36); d.line((300,30,300,570),fill=255,width=34)
        for y,k in((180,232),(300,262),(420,232)): d.line((q-k,y,q+k,y),fill=255,width=34)
    if name=='at':
        d.ellipse((190,190,410,410),outline=255,width=w); d.line((388,180,388,370),fill=255,width=w); d.arc((40,40,560,560),40,395,fill=255,width=w); d.arc((365,250,560,450),10,170,fill=255,width=w); d.line((538,300,538,350),fill=255,width=w)
    if name=='waves':
        d.ellipse((245,245,355,355),fill=255)
        for k in(130,215,290): d.arc((q-k,q-k,q+k,q+k),-52,52,fill=255,width=w); d.arc((q-k,q-k,q+k,q+k),128,232,fill=255,width=w)
    if name=='shield':
        p=[(300,20),(390,75),(545,70),(545,300),(490,440),(300,585),(110,440),(55,300),(55,70),(210,75)]; d.polygon(p,fill=255)
        d.rectangle((92,215,508,240),fill=0)
        for x in(150,228,300-22+0,350,428): d.rectangle((x,240,x+30,520-abs(x-285)*.55),fill=0)
        for x in(160,300,440): d.polygon([(x+a*.7-0,150+b*.7) for a,b in star(0,0,58,.42)],fill=0)
    if name=='tv':
        d.rounded_rectangle((30,170,570,560),60,outline=255,width=54); d.line((300,180,160,30),fill=255,width=36); d.line((300,180,440,30),fill=255,width=36); d.polygon([(px,365+(py-365)) for px,py in star(300,365,125,.45)],fill=255)
    if name=='cursor': d.polygon([(130,25),(130,480),(238,385),(315,575),(405,537),(325,350),(470,350)],fill=255)
    if name=='bolt': d.polygon([(360,10),(110,340),(275,340),(215,590),(490,235),(325,235)],fill=255)
    if name=='bubble':
        d.rounded_rectangle((25,60,575,430),110,fill=255); d.polygon([(130,400),(130,580),(310,410)],fill=255)
        for x in(165,300,435): d.ellipse((x-40,205,x+40,285),fill=0)
    if name=='star': d.polygon(star(300,315,290,.45),fill=255)
    if name=='play': d.rounded_rectangle((15,95,585,505),110,fill=255); d.polygon([(225,185),(225,415),(425,300)],fill=0)
    g=np.array(im.resize((int(2*R*S),int(2*R*S)),Image.LANCZOS)); u=np.zeros((A.H,A.W),np.uint8); y0,x0=int((cy-R)*S),int((cx-R)*S); u[y0:y0+g.shape[0],x0:x0+g.shape[1]]=g; return u
SHAPE={'oval':[((0,-432),(90,-388),-.10),((90,-388),(410,0),.17),((410,0),(90,388),.17),((90,388),(0,438),-.10)],
'shield':[((0,-425),(110,-385),-.06),((110,-385),(290,-385),.05),((290,-385),(400,-240),-.10),((400,-240),(400,140),.05),((400,140),(0,458),.12)],
'hex':[((0,-418),(75,-368),0),((75,-368),(285,-368),.05),((285,-368),(385,-120),-.05),((385,-120),(422,0),0),((422,0),(385,120),0),((385,120),(285,368),-.05),((285,368),(75,368),.05),((75,368),(0,418),0)]}
# ---- plates
main=outline(SHAPE.get(C['shape']) or """)
r("'WORKRATE REPORT',540","C['top'],540"); r("36 if tp else 44,5 if tp else 17","C.get('size',42) if tp else 44,C.get('track',9) if tp else 17")
r("R+(15 if tp else -15)","R+((3 if C['shape']=='hex' else 15) if tp else -15)")
r("sg=[(CX+dx,CY+dy) for dx,dy in((-196,-196),(-103,-197),(103,-197),(196,-196))]","sg=[(CX+dx,CY+dy) for dx,dy in((-196,-190),(-112,-197),(112,-197),(196,-190))]")
r("crest=A.oval(CX,CY-199,56)","crest=A.oval(CX,CY-196,68)")
r("zip(sg+[(CX,CY-199)],[32]*4+[47])","zip(sg,[24]*4)")
r("gem(CX,CY+199,30,30)","""m=A.oval(CX,CY-196,63); up(m,11,5); H-=5*prof(A.inside(A.inset(m,6)),3,'flat'); paint(A.inset(m,6),'red'); m=icon(C['icon'],CX,CY-196,43); up(m,13,5); paint(m,'silver')
gem(CX,CY+199,30,30)""")
i=s.index("    mm=A.oval(x,CY,0.1)"); j=s.index("\n",i); s=s[:i]+"    m=icon(C['icon'],x,CY,41); up(m,12,5); paint(m,'silver')"+s[j:]
open('sculpt.py','w').write(s)
s=open(T+'/wrw_belt/render.py').read()
r("import bpy,","import json,os; C=json.loads(os.environ['BELT'])\nimport bpy,")
r("bsdf((1.0,.68,.27),1,.17,(.10,.045,.012)","bsdf(tuple(C['metal']),1,.17,tuple(v*.12 for v in C['metal'])")
r("bsdf((.50,.004,.012),0,.22,(.10,.001,.004),1)","bsdf(tuple(C['a']),0,.22,tuple(v*.2 for v in C['a']),1)")
r("bsdf((.006,.035,.30),0,.25,(.002,.008,.07),1)","bsdf(tuple(C['b']),0,.25,tuple(v*.25 for v in C['b']),1)")
r("bsdf((.75,.003,.02),","bsdf(tuple(C['g1']),"); r("bsdf((.01,.09,.85),","bsdf(tuple(C['g2']),"); r("bsdf((.016,.014,.015),0,.46,(.004,.004,.004)","bsdf(tuple(C['strap']),0,.46,tuple(v*.35 for v in C['strap'])")
r("r.threads=9","r.threads=8"); open('render.py','w').write(s)
import json
G=[1,.68,.27]; SV=[.86,.88,.92]; BK=[.016,.014,.015]
B={'internet':('INTERNET','at','oval',SV,[.0,.13,.62],[.008,.01,.02],[.0,.3,.9],[.6,.75,.9],BK),
'streaming':('STREAMING','waves','hex',G,[.2,.01,.5],[.02,.012,.045],[.45,.02,.85],[.02,.5,.75],BK),
'global':('GLOBAL','globe','oval',G,[.0,.2,.09],[.005,.05,.26],[.0,.55,.2],[.02,.15,.85],[.07,.024,.01]),
'united-states':('UNITED STATES','shield','shield',G,[.52,.004,.014],[.006,.035,.32],[.75,.003,.02],[.01,.09,.85],[.17,.006,.012]),
'television':('TELEVISION','tv','shield',SV,[.52,.004,.014],[.012,.012,.015],[.75,.003,.02],[.75,.003,.02],BK),
'online':('ONLINE','cursor','oval',G,[.0,.21,.25],[.006,.02,.09],[.0,.65,.6],[.0,.65,.6],[.008,.018,.055]),
'extreme-fiber':('EXTREME FIBER','bolt','hex',[.40,.41,.45],[.72,.13,.0],[.012,.012,.014],[.95,.3,.0],[.95,.3,.0],BK),
'forum':('FORUM','bubble','shield',[.93,.42,.22],[.42,.006,.02],[.012,.06,.03],[.7,.01,.03],[.0,.4,.12],[.09,.03,.012]),
'fan-favorite':('FAN FAVORITE','star','oval',G,[.20,.01,.45],[.03,.012,.05],[.35,.02,.7],[.35,.02,.7],[.16,.006,.012]),
'video':('VIDEO','play','hex',G,[.6,.004,.02],[.02,.02,.025],[.75,.003,.02],[.7,.7,.75],[.62,.60,.56])}
for k,(t,i,sh,m,a,b,g1,g2,st) in B.items(): json.dump(dict(top=t,icon=i,shape=sh,metal=m,a=a,b=b,g1=g1,g2=g2,strap=st,size=35 if len(t)>10 else 39,track=4 if len(t)>10 else 6 if len(t)>7 else 11),open(f'b/{k}.json','w'))
