"""Sculpts the WRW title belt: a height map plus one mask per material, for render.py.

    python brand/tools/wrw_belt/sculpt.py WORKDIR     (numpy, opencv-python, Pillow; about a minute)
    blender -b -P brand/tools/wrw_belt/render.py -- WORKDIR out.png 1800 110

Our own design: no real belt was traced or copied.
"""
import os,sys; sys.dont_write_bytecode=True
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
from make_wrw import Art, star, SMALL
os.makedirs(sys.argv[1],exist_ok=True); os.chdir(sys.argv[1])
S=2; W,HH=2200,1000; CX,CY=1100,490
A=Art(W,HH,S); X,Y=A.x,A.y
H=np.zeros_like(X); M={k:np.zeros_like(X) for k in('leather','silver','red','blue','black','gem','sapphire','thread')}
f=lambda m:m.astype(np.float32)/255
def prof(d,b,kind='round'):
    t=np.clip(d/b,0,1); return np.sqrt(np.clip(1-(1-t)**2,0,1)) if kind=='round' else t
def up(m,h,b,kind='round'):
    global H; H=H+h*prof(A.inside(m),b,kind)
def paint(m,k):
    for q in M: M[q]=M[q]*(1-f(m))
    if k!='gold': M[k]=np.maximum(M[k],f(m))
def spline(p,n=24):
    p=np.array(p,float); out=[]
    for i in range(len(p)):
        a,b,c,d=p[i-1],p[i],p[(i+1)%len(p)],p[(i+2)%len(p)]
        for t in np.linspace(0,1,n,endpoint=False): out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(out)
def outline(half,cx,cy,k=1):
    """Right half as arcs between cusps; mirrored to a full plate."""
    pts=[]
    for (x0,y0),(x1,y1),b in half:
        t=np.linspace(0,1,30,endpoint=False)[:,None]; a,c=np.array([x0,y0],float),np.array([x1,y1],float)
        n=np.array([(c-a)[1],-(c-a)[0]]); pts.append(a+(c-a)*t+n*b*4*t*(1-t))
    r=np.concatenate(pts); full=np.concatenate([r,(r*[-1,1])[::-1]]); return full*k+[cx,cy]
def contour(m,step):
    c=max(cv2.findContours((m>127).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0,:].astype(float)/S
    c=np.stack([np.convolve(np.r_[c[-12:,i],c[:,i],c[:12,i]],np.ones(25)/25,'valid') for i in(0,1)],1)
    d=np.r_[0,np.cumsum(np.hypot(*np.diff(np.r_[c,c[:1]],axis=0).T))]; n=max(8,int(round(d[-1]/step))); s=np.arange(n)*d[-1]/n
    p=np.stack([np.interp(s,d,np.r_[c[:,i],c[0,i]]) for i in(0,1)],1); t=np.roll(p,-1,0)-np.roll(p,1,0); return p,t/np.hypot(*t.T)[:,None]
def rope(m,off,w,h):
    p,t=contour(A.inset(m,off),w*.56); u=np.zeros((A.H,A.W),np.uint8)
    for q,d in zip(p,t):
        a=np.degrees(np.arctan2(d[1],d[0]))+52; poly=cv2.ellipse2Poly((0,0),(int(w*.62*S*8),int(w*.2*S*8)),0,0,360,12).astype(float)/8/S
        r=np.radians(a); R=np.array([[np.cos(r),np.sin(r)],[-np.sin(r),np.cos(r)]]); u=np.maximum(u,A.poly(poly@R+q)) if False else cv2.fillPoly(u,[np.round((poly@R+q)*S*16).astype(np.int32)],255,cv2.LINE_AA,4)
    up(u,h,w*.2)
def beads(m,off,step,r,h,mat=None):
    p,_=contour(A.inset(m,off),step); u=np.zeros((A.H,A.W),np.uint8)
    for q in p: cv2.circle(u,tuple(np.round(q*S*16).astype(int)),int(r*S*16),255,-1,cv2.LINE_AA,4)
    up(u,h,r)
    if mat: paint(u,mat)
def scroll(field,cx,rmax,rmin,h):
    """Engraved scrollwork: spirals packed into the field, mirrored about cx."""
    left=((field>127)&(X<cx-3)).astype(np.uint8); u=np.zeros((A.H,A.W),np.uint8); rng=np.random.default_rng(7)
    ys,xs=np.where(left); 
    if not len(ys): return
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; L=cv2.copyMakeBorder(left[y0:y1:4,x0:x1:4],1,1,1,1,cv2.BORDER_CONSTANT)
    for n in range(420):
        d=cv2.distanceTransform(L,cv2.DIST_L2,5)*4/S; v=d.max()
        if v<rmin: break
        cand=np.argwhere(d>=min(v,rmax)*.97); j,i=cand[rng.integers(len(cand))] if v>rmax else np.unravel_index(d.argmax(),d.shape)
        r=min(v,rmax)*.97; c=np.array([((i-1)*4+x0)/S,((j-1)*4+y0)/S]); cv2.circle(L,(int(i),int(j)),max(1,int(r*S/4*.98)),0,-1)
        if r<rmin*1.35: cv2.circle(u,tuple(np.round(c*S*16).astype(int)),int(r*.6*S*16),255,-1,cv2.LINE_AA,4); continue
        a0=np.arctan2(CY-c[1],cx-c[0])+rng.uniform(-.7,.7); sg=1 if n%2 else -1
        for t in np.linspace(0,1,130):
            rr=r*(.86-.66*t); a=a0+sg*t*2*np.pi*1.75; w=r*(.13-.055*t); q=c+rr*np.array([np.cos(a),np.sin(a)])
            cv2.circle(u,tuple(np.round(q*S*16).astype(int)),int(w*S*16),255,-1,cv2.LINE_AA,4)
        cv2.circle(u,tuple(np.round(c*S*16).astype(int)),int(r*.19*S*16),255,-1,cv2.LINE_AA,4)
        for k in range(7):   # leaves curling off the outer turn
            a=a0+sg*(k+.6)*.78; q=c+r*.94*np.array([np.cos(a),np.sin(a)]); al=np.degrees(a)+sg*58
            u=cv2.fillPoly(u,[np.round(cv2.ellipse2Poly((int(q[0]*S*4),int(q[1]*S*4)),(int(r*.24*S*4),int(r*.085*S*4)),int(al),0,360,15)*4.).astype(np.int32)],255,cv2.LINE_AA,4)
    u=np.maximum(u,cv2.warpAffine(u,np.float32([[-1,0,2*cx*S],[0,1,0]]),(A.W,A.H))); u=np.minimum(u,field); paint(field,'blue'); up(u,h,4.2); paint(u,'gold')
def arc_text(t,cx,cy,R,size,track,top=True,font=SMALL):
    F=ImageFont.truetype(font,int(size*S*1.4)); u=np.zeros((A.H,A.W),np.uint8); ws=[F.getlength(c)/S for c in t]; tot=sum(ws)+track*(len(t)-1); s=-tot/2
    for c,w in zip(t,ws):
        im=Image.new('L',(int(w*S)+80,int(size*S*2.2))); ImageDraw.Draw(im).text((40,im.height/2),c,font=F,fill=255,anchor='lm'); g=np.array(im); a=(s+w/2)/R
        x,y=(cx+R*np.sin(a),cy-R*np.cos(a)) if top else (cx+R*np.sin(a),cy+R*np.cos(a)); th=a if top else -a
        m=np.float32([[np.cos(th),-np.sin(th),0],[np.sin(th),np.cos(th),0]]); k=np.array([im.width/2,im.height/2]); m[:,2]=np.array([x,y])*S-m[:,:2]@k
        u=np.maximum(u,cv2.warpAffine(g,m,(A.W,A.H),flags=cv2.INTER_AREA)); s+=w+track
    return u
def band(cx,cy,r0,r1,a0,a1):
    t=np.radians(np.linspace(a0,a1,80)); o=np.stack([np.sin(t),-np.cos(t)],1); return A.poly(np.r_[o*r1,(o*r0)[::-1]]+[cx,cy])
def gem(cx,cy,rx,ry,h=15,mat='gem',n=8,rot=.5):
    a=(np.arange(n)+rot)*2*np.pi/n; P=lambda k:np.stack([cx+rx*k*np.cos(a),cy+ry*k*np.sin(a)],1)
    s=A.poly(P(1.24)); up(s,7,5); paint(s,'gold'); b=A.poly(P(1)); global H; H=H-6*f(b); up(b,h,min(rx,ry)*.42,'flat'); up(A.poly(P(.42)),h*.12,4,'flat'); paint(b,mat)
    for q in P(1.13): up(A.oval(q[0],q[1],max(3.2,rx*.1)),6,3.2)

# ---- plates
main=outline([((0,-425),(120,-352),-.10),((120,-352),(262,-352),.10),((262,-352),(330,-215),-.12),((330,-215),(392,-120),.05),((392,-120),(392,130),.13),((392,130),(322,222),.05),((322,222),(238,352),-.12),((238,352),(112,362),.10),((112,362),(0,440),-.10)],CX,CY)
def side(cx,k,kx=1): return outline([((0,-205),(62,-172),-.10),((62,-172),(118,-140),.08),((118,-140),(118,140),.09),((118,140),(62,172),.08),((62,172),(0,205),-.10)],0,0,k)*[kx,1]+[cx,CY]
PM=A.poly(main); PS=[A.poly(side(CX+s*574,1.0)) for s in(-1,1)]; PO=[A.poly(side(CX+s*858,.80,1.02)) for s in(-1,1)]
allp=np.maximum.reduce([PM,*PS,*PO])
# ---- leather: one strap grown around the plates
xx=np.abs(X-CX); strap=(np.abs(Y-CY)<205-60*np.clip((xx-300)/780,0,1))&(xx<1062)
g=np.maximum(((A.outside(allp)<44)*255).astype(np.uint8),(strap*255).astype(np.uint8))
sm=cv2.resize(g,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA); sm=cv2.morphologyEx(cv2.copyMakeBorder(sm,90,90,90,90,cv2.BORDER_CONSTANT),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(141,141)))[90:-90,90:-90]
sm=cv2.GaussianBlur(sm,(0,0),5); L=(np.clip((cv2.resize(sm,(A.W,A.H),interpolation=cv2.INTER_CUBIC).astype(np.float32)-118)*12,0,255)).astype(np.uint8)
paint(L,'leather'); up(L,16,13); dl=A.inside(L); H-=3.2*np.exp(-((dl-13)/2.2)**2); H-=2*np.exp(-((dl-24)/1.6)**2)
p,t=contour(A.inset(L,18.5),13); u=np.zeros((A.H,A.W),np.uint8)
for q,d in zip(p,t): cv2.line(u,*[tuple(np.round((q+k*d*4.1)*S*16).astype(int)) for k in(-1,1)],255,int(3.4*S),cv2.LINE_AA,4)
up(u,3.6,1.7); paint(u,'thread')
# snug shadow line where plates sit in the leather
H-=5*np.exp(-(A.outside(allp)/5)**2)*(allp<128)

def plate(m,field_off,thick=20):
    paint(m,'gold'); up(m,thick,7)
    rope(m,13,17,7.5)
    i=A.inset(m,25); global H; H-=5*prof(A.inside(i),4,'flat'); beads(m,33,10.5,3.9,5)
    fl=A.inset(m,field_off); H-=6*prof(A.inside(fl),5,'flat'); return fl
# ---- main plate
F=plate(PM,43); 
top=band(CX,CY+250,520,592,-31,31); top=np.minimum(top,A.inset(PM,52)); 
bot=band(CX,CY-250,-592,-520,-27,27); bot=np.minimum(bot,A.inset(PM,52))
u_=np.clip(np.abs(X-CX)/330,0,1.15); lt=CY-88-62*u_**1.7; lb=CY+92+40*u_**1.7
box=[A.glyph('W',CX-326,0,CX-104,800),A.glyph('R',CX-90,0,CX+90,800),A.glyph('W',CX+104,0,CX+326,800)]
w1,r_,w2=(cv2.remap(m,(X*S).astype(np.float32),((Y-lt)/(lb-lt)*800*S).astype(np.float32),cv2.INTER_LINEAR) for m in box); LT=np.maximum.reduce([w1,r_,w2])
back=((A.outside(LT)<21)*255).astype(np.uint8); back=(np.clip(cv2.GaussianBlur(back,(0,0),7).astype(np.float32)*6-637,0,255)).astype(np.uint8); back=np.minimum(back,A.inset(PM,30))
rim=((A.outside(back)<9)*255).astype(np.uint8)
busy=np.maximum.reduce([((A.outside(b)<8)*255).astype(np.uint8) for b in(top,bot,rim)])
crest=A.oval(CX,CY-199,56); sg=[(CX+dx,CY+dy) for dx,dy in((-196,-196),(-103,-197),(103,-197),(196,-196))]
low=A.oval(CX,CY+199,48); keep=np.maximum.reduce([busy,crest,low]+[A.oval(CX+s*150,CY+205,27) for s in(-1,1)]+[A.oval(x,y,38) for x,y in sg]+[A.oval(CX+s*330,CY,0.1) for s in(-1,1)])
scroll(np.minimum(A.inset(F,5),255-keep),CX,38,6.5,8.5)
for b,txt,R,cy,tp in((top,'WORKRATE REPORT',540,CY+250,True),(bot,'CHAMPION',573,CY-250,False)):
    up(b,13,5); i=A.inset(b,7); H-=5*prof(A.inside(i),3,'flat'); paint(i,'red'); tx=arc_text(txt,CX,cy,R+(15 if tp else -15),36 if tp else 44,5 if tp else 17,tp); up(tx,9,3,'flat'); paint(tx,'silver')
up(rim,15,6); up(back,3,4); H-=7*prof(A.inside(back),4,'flat'); paint(back,'black')
cut=A.poly([(CX-420,CY+62),(CX+420,CY-46),(CX+420,CY-39),(CX-420,CY+69)])
for m,k in((w1,'silver'),(r_,'gold'),(w2,'silver')):
    m=np.minimum(m,255-cut); up(m,25,8.5,'flat'); fi=A.inset(m,9.5); paint(m,k)
    if m is not None and k=='gold': H-=3*prof(A.inside(fi),2.5,'flat'); paint(fi,'red')
# five stars: the rating
for (x,y),R in zip(sg+[(CX,CY-199)],[32]*4+[47]):
    up(A.oval(x,y,R*1.12),9,4); H-=5*prof(A.inside(A.oval(x,y,R*1.0)),3,'flat'); paint(A.oval(x,y,R*1.0),'red')
    s=star(x,y,R*.92,.45); m=A.poly(s); an=np.arctan2(X-x,-(Y-y)); k=np.abs(((an/(np.pi/5))%2)-1); d=np.hypot(X-x,Y-y); H=H+np.where(m>127,18*(R/50)**.5*np.clip(1-d/(R*.92*(.45+.55*k**1.6)),0,1)+3,0); paint(m,'silver'if R>40 else'gold')
gem(CX,CY+199,30,30)
for s in(-1,1): gem(CX+s*150,CY+205,17,17,13,'sapphire')
# ---- side plates
for i,(m,s) in enumerate(zip(PS,(-1,1))):
    x=CX+s*574; F=plate(m,42); c=A.oval(x,CY,69,92); scroll(np.minimum(A.inset(F,3),255-c),x,19,4.5,7)
    up(c,12,5); rope(c,8,11,5); b=A.oval(x,CY,53,76); H-=6*prof(A.inside(b),4,'flat'); paint(b,'red')
    for a in range(0,360,9):
        r=np.radians(a); q=A.poly([(x+np.cos(r+e)*R1,CY+np.sin(r+e)*R2) for e,R1,R2 in((-.035,16,22),(-.035,50,72),(.035,50,72),(.035,16,22))]); up(q,2.6,2)
    mm=A.oval(x,CY,0.1); st=A.poly([(px,CY+(py-CY)*1.12) for px,py in star(x,CY,47,.45)]); an=np.arctan2(X-x,-(Y-CY)/1.12); k=np.abs(((an/(np.pi/5))%2)-1); d=np.hypot(X-x,(Y-CY)/1.12); H=H+np.where(st>127,20*np.clip(1-d/(47*(.45+.55*k**1.6)),0,1)+4,0); paint(st,'silver')
    for dy in(-138,138): gem(x,CY+dy,15,15,11,'sapphire')
for m,s in zip(PO,(-1,1)):
    x=CX+s*858; F=plate(m,38,17); c=A.poly([(x+44*np.cos(a),CY+62*np.sin(a)) for a in np.radians(np.arange(22.5,360,45))]); c=((A.outside(c)<12)*255).astype(np.uint8)
    scroll(np.minimum(A.inset(F,3),255-c),x,16,4,6.5); gem(x,CY,36,50,20)
    for dy in(-100,100): gem(x,CY+dy,9,9,8,'sapphire')
# snaps on the strap
for s in(-1,1):
    for dy in(-70,70):
        q=A.oval(CX+s*1010,CY+dy,11); up(q,9,8); paint(q,'gold'); H-=2*f(A.oval(CX+s*1010,CY+dy,4))
H=cv2.GaussianBlur(H,(0,0),1.1)
cav=np.clip((cv2.GaussianBlur(H,(0,0),9)-H)/7,0,1)*.65+np.clip((cv2.GaussianBlur(H,(0,0),3)-H)/2.4,0,1)*.5
np.save('height.npy',H); np.save('strap.npy',f(L))
for k,v in {**M,'cavity':np.clip(cav,0,1)}.items(): cv2.imwrite(f'm_{k}.png',(np.clip(v,0,1)*255).astype(np.uint8))
gx,gy=cv2.Sobel(H,cv2.CV_32F,1,0),cv2.Sobel(H,cv2.CV_32F,0,1); sh=np.clip(.55-(gx+gy)*.03,0,1)*f(L)
cv2.imwrite('relief.png',cv2.resize((sh*255).astype(np.uint8),(1650,750),interpolation=cv2.INTER_AREA)); print('ok',H.min(),H.max())
