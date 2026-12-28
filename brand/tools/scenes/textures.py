# Paints the textures for the WRW Towers skyline: windows, brick, lit signs and the moon.
# make_scenes.py runs this: python textures.py <work folder>
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

O=sys.argv[1]+'/'
def noise(h,w,sc,seed):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32)
    for k in range(5): 
        q=max(2,int(sc*2**k)); o+=cv2.resize(r.random((q,q)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)*.55**k
    return (o-o.min())/(o.max()-o.min())
WARM=[(255,196,120),(255,214,160),(255,232,200),(236,240,255),(210,190,255)]
def room(w,h,c,r):
    """A lit room seen from outside: ceiling light, dim floor, sometimes a curtain or blind."""
    y=np.linspace(0,1,h)[:,None]; x=np.linspace(-1,1,w)[None]; f=(1.05-.62*y)*(1-.25*x*x); im=f[...,None]*np.array(c)/255.
    k=r.random()
    if k<.35: n=int(w*r.uniform(.2,.5)); im[:, :n]*=.45
    if k>.7: n=int(h*r.uniform(.25,.7)); im[:n]*=.6; im[:n:3]*=.7
    if r.random()<.25: a=int(w*r.uniform(.2,.7)); im[int(h*.45):,a:a+max(2,w//5)]*=.25
    return im*r.uniform(.35,1.0)
def facade(kind,seed):
    r=np.random.default_rng(seed); S=1152; n=24; cw=S//n; ch=S//n; base={'apt':(66,58,72),'office':(38,38,50),'glass':(14,17,30),'old':(74,56,56)}[kind]
    col=np.ones((S,S,3))*np.array(base)/255.*(.55+.7*noise(S,S,6,seed))[...,None]; em=np.zeros((S,S,3)); st=noise(S,S,40,seed+1); 
    for j in range(n):
        floor=r.random()<({'office':.34,'glass':.16}.get(kind,0)); fc=WARM[r.integers(1,4)]
        for i in range(n):
            y,x=j*ch,i*cw; my,mx={'apt':(12,9),'office':(9,3),'glass':(4,2),'old':(11,12)}[kind]; a,b,c,d=y+my,y+ch-my+2,x+mx,x+cw-mx
            col[a:b,c:d]=np.array([.012,.014,.03])
            on=r.random()<({'apt':.27,'office':.07,'glass':.05,'old':.18}[kind]) or (floor and r.random()<.82)
            if on: em[a:b,c:d]=room(d-c,b-a,fc if floor else WARM[r.integers(0,5)],r)*(.75 if floor else 1)
            m=(c+d)//2
            if kind in('apt','old'): col[a:b,m-1:m+1]=np.array(base)/255*.7; em[a:b,m-1:m+1]*=.1; col[b:b+3,c-2:d+2]=np.array(base)/255*1.5
            if kind=='apt' and i%4==1: col[b-3:b+5,c-6:d+6]=np.array(base)/255*1.35; em[b-3:b+5,c-6:d+6]=0
        if kind in('office','glass'): col[j*ch:j*ch+4]=np.array(base)/255*1.6
    streak=cv2.GaussianBlur(r.random((S,S)).astype(np.float32),(0,0),sigmaX=2,sigmaY=60); streak=(streak-streak.min())/(streak.max()-streak.min()); col*=(.6+.6*streak)[...,None]
    cv2.imwrite(f'{O}c-{kind}{seed}.png',(np.clip(col,0,1)[...,::-1]*255).astype(np.uint8)); cv2.imwrite(f'{O}e-{kind}{seed}.png',(np.clip(em,0,1)[...,::-1]*255).astype(np.uint8))
for k,s in (('apt',1),('apt',2),('office',3),('office',4),('glass',5),('old',6),('old',7)): facade(k,s)
# lit box signs: プロレス is pro wrestling, 無法者 is outlaw
J='/usr/share/fonts/noto-cjk/NotoSansCJK-Black.ttc'; A=O+'Anton-Regular.ttf'
SIGNS=[('プロレス',(120,40,235),(255,250,255)),('無法者',(246,240,255),(70,14,150)),('GYM',(40,110,240),(250,252,255)),('RING',(170,30,200),(255,240,255)),('BAR',(255,214,170),(60,18,40)),('HOTEL',(90,30,190),(255,235,255)),('TAPES',(236,236,255),(40,30,120)),('CAFE',(140,60,230),(255,255,255))]
r=np.random.default_rng(3)
for i,(t,bg,fg) in enumerate(SIGNS):
    en=t.isascii(); s=150; adv=s*(.98 if en else 1.12); W=int(s*(1.02 if en else 1.35)); H=int(adv*len(t)+s*.35); im=Image.new('RGB',(W,H),bg); d=ImageDraw.Draw(im); f=ImageFont.truetype(A if en else J,s)
    for q,c in enumerate(t): d.text((W/2,s*.17+adv*(q+.5)),c,font=f,fill=fg,anchor='mm')
    a=np.asarray(im).astype(np.float32)/255; y,x=np.mgrid[0:H,0:W]; edge=np.clip(np.minimum(np.minimum(x,W-x),np.minimum(y,H-y))/26,.55,1); n=cv2.resize(r.random((6,3)).astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC); a*=((.82+.18*np.cos((x/W-.5)*4*np.pi)**2)*edge*(.88+.2*n))[...,None]; b=8; a[:b]=a[-b:]=.03; a[:,:b]=a[:,-b:]=.03
    cv2.imwrite(f'{O}s{i}.png',(np.clip(a,0,1)[...,::-1]*255).astype(np.uint8))
# WRW Towers, the front: brick, soot, old windows, paste-ups and paint
W,H=1880,1500; r=np.random.default_rng(42); bw,bh=26,10; y,x=np.mgrid[0:H,0:W]; row=y//bh; off=(row%2)*(bw//2); cx=(x+off)//bw
tone=r.random((H//bh+2,W//bw+3)).astype(np.float32); col=np.array([.235,.125,.115])*(.6+.75*tone[row,cx])[...,None]; mortar=((y%bh)<2)|(((x+off)%bw)<2); col[mortar]=np.array([.115,.10,.11]); hgt=(~mortar).astype(np.float32)*.6+tone[row,cx]*.3
em=np.zeros((H,W,3),np.float32); soot=noise(H,W,5,8); col*=(.45+.85*soot)[...,None]
cols=[90+i*250 for i in range(7)]
def win(X,Y,w=150,h=170,state='dark'):
    col[Y-22:Y-4,X-12:X+w+12]=np.array([.30,.27,.29])*.8; col[Y+h+4:Y+h+20,X-18:X+w+18]=np.array([.33,.30,.32])*.9; hgt[Y-22:Y-4,X-12:X+w+12]=1.6; hgt[Y+h+4:Y+h+20,X-18:X+w+18]=2; hgt[Y:Y+h,X:X+w]=-2
    col[Y:Y+h,X:X+w]=np.array([.012,.014,.026])
    if state=='lit': em[Y:Y+h,X:X+w]=room(w,h,WARM[r.integers(0,3)],r)*.9
    if state=='purple': em[Y:Y+h,X:X+w]=room(w,h,(170,90,255),r)
    if state=='tv': em[Y:Y+h,X:X+w]=room(w,h,(120,150,255),r)*.5
    if state=='board':
        for q in range(5): a=Y+6+q*33; col[a:a+27,X-4:X+w+4]=np.array([.20,.145,.10])*r.uniform(.55,1.2)
        hgt[Y:Y+h,X-4:X+w+4]=1
    else:
        for a in (0,.5,1): c=int(X+a*(w-7)); col[Y:Y+h,c:c+7]=np.array([.10,.09,.10]); em[Y:Y+h,c:c+7]=0
        c=int(Y+h*.42); col[c:c+8,X:X+w]=np.array([.10,.09,.10]); em[c:c+8,X:X+w]=0
        if r.random()<.3 and state=='dark': cv2.fillPoly(col,[np.array([[X+20,Y+h-50],[X+48,Y+h-92],[X+66,Y+h-58],[X+60,Y+h-18]])],(.0,.0,.0))
ST=['dark','lit','dark','board','dark','purple','dark','lit','dark','tv','dark','dark','board','lit']; q=0
for Y in (80,650,890,1130):
    for X in cols: win(X+10,Y,state=ST[(q*5+q//7)%14]); q+=1
for c in range(26): X=int(r.integers(20,W-20)); a=int(r.choice([0,270,850,1090])); L=int(r.integers(120,420)); w=int(r.integers(6,26)); m=np.linspace(.35,1,min(L,H-a))[:,None,None]; col[a:a+L,X:X+w]*=m[:H-a]
Image.fromarray((np.clip(col,0,1)*255).astype(np.uint8)).save(O+'hq-c.png'); Image.fromarray((np.clip(em,0,1)*255).astype(np.uint8)).save(O+'hq-e.png')
h=cv2.GaussianBlur(hgt,(0,0),1.2); h=(h-h.min())/(h.max()-h.min()); cv2.imwrite(O+'hq-h.png',(h*255).astype(np.uint8))
# moon
M=700; y,x=np.mgrid[0:M,0:M]; d=np.hypot(x-M/2,y-M/2)/(M/2-4); n=noise(M,M,3,5); m=.62+.38*np.clip((n-.32)*2.2,0,1); 
for _ in range(170):
    a,b=r.integers(20,M-20,2); q=abs(r.normal(0,1))*9+3; e=np.hypot(x-a,y-b)/q; m+=(-.10*np.exp(-e**4)+.08*np.exp(-((e-1.15)/.22)**2))
m*=np.sqrt(np.clip(1-d*d*.75,0,1)); al=np.clip((1-d)*M/3,0,1); rgba=np.dstack([m*1.0*255,m*.80*255,m*.93*255,al*255]); cv2.imwrite(O+'moon.png',np.clip(rgba,0,255).astype(np.uint8))
# the WRW logo as an old steel sign: grime, chipped paint, scratches and rust runs
g=np.random.default_rng(19)
m=cv2.imread(O+'wrw-mark.png',-1).astype(np.float32)/255; H,W=m.shape[:2]; c,a=m[...,:3].copy(),m[...,3]
def noise(h,w,s,seed,o=5):
    r=np.random.default_rng(seed); n=np.zeros((h,w),np.float32)
    for k in range(o): q=max(2,int(s*2**k)); n+=cv2.resize(r.random((q,q)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)*.6**k
    return (n-n.min())/(n.max()-n.min())
def beat(c,k):
    c=c*.86*(.34+.85*noise(H,W,5,1))[...,None]
    chip=(noise(H,W,14,2,6)>1-.40*k).astype(np.float32); chip=cv2.GaussianBlur(chip,(0,0),1.1)[...,None]; edge=np.clip(cv2.GaussianBlur(chip[...,0],(0,0),4)-chip[...,0],0,1)[...,None]
    steel=np.array([.13,.125,.14])*(.6+.8*noise(H,W,40,3))[...,None]; c=c*(1-chip)+steel*chip; c+=edge*np.array([.03,.10,.24])
    s=np.zeros((H,W),np.float32)
    for _ in range(int(95*k)):
        x,y=g.integers(0,W),g.integers(0,H); L=g.integers(40,420); t=np.deg2rad(g.normal(-24,13)); cv2.line(s,(int(x),int(y)),(int(x+L*np.cos(t)),int(y+L*np.sin(t))),float(g.uniform(.3,1)),int(g.choice([1,1,2,3])),cv2.LINE_AA)
    s=(s*(noise(H,W,60,4)>.35))[...,None]; c=c*(1-s*.75)+np.array([.42,.40,.42])*s*.75
    run=np.zeros((H,W),np.float32)
    for _ in range(int(46*k)):
        x,y=int(g.integers(0,W)),int(g.integers(0,H*.8)); L=int(g.integers(60,300)); w=int(g.integers(3,14)); f=np.linspace(1,0,min(L,H-y))[:,None]*g.uniform(.3,.8); run[y:y+L,x:x+w]=np.maximum(run[y:y+L,x:x+w],f)
    run=cv2.GaussianBlur(run,(0,0),2)[...,None]; return np.clip(c*(1-run*.8)+np.array([.035,.09,.22])*run*.8,0,1)
b=beat(c,1.0); cv2.imwrite(O+'logo.png',(np.dstack([b,a])*255).astype(np.uint8))
glow=np.clip((c.min(2)-.62)*3,0,1)[...,None]; cv2.imwrite(O+'logo-e.png',(np.clip(b*.55+glow*c*.9,0,1)*255).astype(np.uint8))
