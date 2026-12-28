# Paints the textures for the barbed wire warehouse: brick, concrete, windows, the door, wood and canvas.
# make_scenes.py runs this inside the work folder: python textures_warehouse.py
import cv2, numpy as np
def noise(h,w,sc,seed):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32)
    for k in range(6):
        q=max(2,int(sc*2**k)); o+=cv2.resize(r.random((q,q)).astype(np.float32),(w,h),interpolation=cv2.INTER_CUBIC)*.55**k
    return (o-o.min())/(o.max()-o.min())
def save(n,a): cv2.imwrite(n,(np.clip(a,0,1)[...,::-1]*255).astype(np.uint8) if a.ndim==3 else (np.clip(a,0,1)*255).astype(np.uint8))
r=np.random.default_rng(4); S=2048
def drip(seed): 
    s=cv2.GaussianBlur(np.random.default_rng(seed).random((S,S)).astype(np.float32),(0,0),sigmaX=5,sigmaY=150); return (s-s.min())/(s.max()-s.min())
# brick: 6 m a side, old paint peeling below, soot and water marks
bw,bh=74,26; y,x=np.mgrid[0:S,0:S]; wob=(noise(S,S,60,9)-.5)*7; yy=(y+wob).astype(int); xx=(x+wob).astype(int); row=yy//bh; off=(row%2)*(bw//2); cx=(xx+off)//bw; t=r.random((S//bh+4,S//bw+4)).astype(np.float32)[row,cx]
gap=((yy%bh)<4)|(((xx+off)%bw)<4); c=np.stack([.235+.10*t,.145+.07*t,.125+.055*t],-1)*(.55+.7*noise(S,S,90,3))[...,None]; c[gap]=(.16,.145,.14)
pt=noise(S,S,7,12)+.25*noise(S,S,60,13); peel=(pt>.62)&(y>S*.45); c[peel]=c[peel]*.25+np.array([.30,.29,.33])*(.7+.4*noise(S,S,80,5)[peel])[:,None]
c*=(.40+.75*noise(S,S,4,6))[...,None]*(.55+.6*drip(7))[...,None]; h=np.where(gap,0,.6+.35*t)+.15*noise(S,S,120,8)+peel*.12
save('brick.png',c); save('brick-h.png',cv2.GaussianBlur(h.astype(np.float32),(0,0),1.2))
# concrete floor: stains, cracks, old paint; roughness makes the damp patches
n=noise(S,S,5,20); f=noise(S,S,70,21); c=np.ones((S,S,3))*np.array([.20,.19,.21])*(.35+.8*n)[...,None]*(.75+.5*f)[...,None]
cr=np.zeros((S,S),np.uint8)
for _ in range(14):
    p=r.random(2)*S; a=r.random()*6.28
    for _ in range(90): a+=r.normal(0,.35); q=p+np.array([np.cos(a),np.sin(a)])*22; cv2.line(cr,tuple(p.astype(int).tolist()),tuple(q.astype(int).tolist()),255,2); p=q
c*=(1-.75*cr/255.)[...,None]; save('floor.png',c); save('floor-r.png',np.clip(.16+1.15*(noise(S,S,6,22)-.28),.10,.9)); save('floor-h.png',.6*f+.4*n-.5*cr/255.)
# factory window: small dirty panes in a steel frame, a few broken or boarded
W,H=1200,900; e=np.zeros((H,W,3)); c=np.ones((H,W,3))*np.array([.05,.045,.055]); nx,ny=8,5; gr=noise(H,W,9,30); fi=noise(H,W,90,31)
for j in range(ny):
    for i in range(nx):
        a,b=j*H//ny+9,(j+1)*H//ny-9; l,q=i*W//nx+9,(i+1)*W//nx-9; k=r.random(); g=(.35+.75*gr[a:b,l:q])*(.7+.4*fi[a:b,l:q])*(1-.35*np.linspace(0,1,b-a))[:,None]
        if k<.10: c[a:b,l:q]=np.array([.20,.13,.08])*(.6+.6*fi[a:b,l:q])[...,None]; continue
        e[a:b,l:q]=np.array([.40,.20,.95] if k<.85 else [.60,.42,1.0])*(g*r.uniform(.55,1.05))[...,None]
        if k>.90:
            m=np.zeros((b-a,q-l),np.uint8); o=np.array([(q-l)*r.uniform(.3,.7),(b-a)*r.uniform(.3,.7)]); pts=[o+np.array([np.cos(z),np.sin(z)])*r.uniform(22,75) for z in np.linspace(0,6.28,11)[:-1]]; cv2.fillPoly(m,[np.int32(pts)],1); e[a:b,l:q][m>0]=(.10,.05,.30)
save('win.png',c); save('win-e.png',e)
# roll-up door
W,H=1000,1000; y,x=np.mgrid[0:H,0:W]; rb=.5+.5*np.sin(y/H*2*np.pi*22); rs=noise(H,W,6,40)+.3*noise(H,W,50,41); m=np.clip((rs-.70)*5,0,1); c=np.array([.17,.16,.20])*(.6+.5*rb)[...,None]*(.6+.6*noise(H,W,60,42))[...,None]; c=c*(1-m[...,None])+np.array([.24,.10,.045])*(.5+.7*noise(H,W,90,43))[...,None]*m[...,None]; save('door.png',c); save('door-h.png',rb)
# plywood table top, canvas
g=cv2.GaussianBlur(np.random.default_rng(50).random((1024,1024)).astype(np.float32),(0,0),sigmaX=90,sigmaY=1.6); g=(g-g.min())/(g.max()-g.min()); c=np.array([.46,.30,.17])*(.45+.8*g)[...,None]*(.6+.5*noise(1024,1024,7,51))[...,None]; save('wood.png',c)
c=np.array([.46,.44,.48])*(.40+.75*noise(1024,1024,5,60))[...,None]*(.8+.3*noise(1024,1024,60,61))[...,None]
for _ in range(60): p=(r.random(2)*1024).astype(int); a=r.random()*6.28; q=p+(np.array([np.cos(a),np.sin(a)])*r.uniform(30,140)).astype(int); o=c.copy(); cv2.line(o,tuple(p.tolist()),tuple(q.tolist()),(.10,.09,.11),int(r.integers(3,12))); c=c*.6+cv2.GaussianBlur(o,(0,0),2)*.4
save('canvas.png',c)
