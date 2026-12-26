"""Cuts each real belt from its background. The belt itself is never repainted."""
import json,os,sys,cv2,numpy as np
from pathlib import Path
from PIL import Image
from concurrent.futures import ProcessPoolExecutor
ROOT=Path(__file__).resolve().parents[2]; os.chdir(ROOT/'node_modules/.cache/title-belts')
meta=json.load(open('all.json'))
HARD={
'cmll-heavy':[(0,26),(28,22),(28,16),(31,10),(38,8),(40,2),(47,0),(55,0),(60,4),(62,9),(69,12),(72,20),(100,26),(100,73),(72,75),(71,82),(64,86),(62,90),(56,96),(47,99),(40,96),(37,84),(29,82),(28,74),(0,73)],
'uswa-world':[(1.5,30),(12,30),(24,26),(31,19),(36,8),(40,3),(46,1),(53,1),(57,6),(62,15),(68,20),(80,25),(90,28),(98,29),(98,69),(88,76),(78,79),(69,80),(63,86),(60,95),(57,99),(40,99),(36,95),(31,86),(25,81),(12,78),(1.5,77)]}
P={
'dg-triangle':[[(4.3,38.1),(8.3,34.0),(16.7,22.8),(31.0,10.4),(40.5,4.1),(51.2,1.1),(61.9,4.1),(72.6,10.4),(85.7,23.9),(97.6,35.8),(98.3,75.0),(93.3,76.1),(88.1,73.9),(78.6,80.6),(66.7,91.0),(51.2,98.1),(35.7,91.8),(23.8,82.5),(15.5,75.0),(7.1,78.7),(4.3,76.1)]],
'dg-dream':[[(7.1,40.5),(7.6,33.8),(11.2,25.3),(14.8,17.6),(26.7,16.2),(38.6,8.4),(50.0,4.7),(62.4,8.4),(73.1,16.2),(85.0,17.6),(89.0,25.3),(93.3,37.2),(93.8,54.1),(92.1,64.9),(83.8,74.3),(71.9,84.5),(68.3,96.3),(36.2,97.3),(30.2,84.5),(17.1,74.3),(8.8,60.8)]],
'dg-twin':[[(0.0,19.2),(12.9,16.8),(31.9,16.5),(37.9,8.9),(48.6,3.8),(59.3,8.9),(66.4,16.5),(84.3,16.8),(100.0,18.2),(100.0,35.4),(84.3,35.7),(66.4,37.1),(59.3,43.3),(48.6,46.7),(37.9,43.3),(31.9,37.1),(12.9,35.4),(0.0,33.7)],[(0.0,62.2),(12.9,61.2),(30.7,63.2),(36.7,54.3),(47.4,50.2),(58.1,53.6),(65.2,62.2),(84.3,63.2),(100.0,66.0),(100.0,80.4),(84.3,82.8),(67.6,84.5),(58.1,92.4),(47.4,96.6),(36.7,93.1),(29.5,83.8),(12.9,80.4),(0.0,78.4)]],
'aew-tag':[[(2,66),(5,42),(9,33),(15,23),(25,18),(36,23),(43,33),(50,39),(58,32),(63,23),(74,17),(84,21),(90,29),(95,40),(98,62),(98,74),(90,78),(78,82),(66,79),(60,81),(48,82),(38,77),(30,82),(15,82),(2,77)]],
'aew-continental':[[(3,80),(3,58),(8,42),(16,28),(26,14),(36,7),(50,3),(64,6),(74,13),(84,28),(92,42),(97,56),(98,82),(88,86),(80,91),(66,95),(50,96),(34,95),(20,91),(12,86),(3,84)]],
'aew-national':[[(8,68),(8,52),(13,34),(20,22),(28,17),(36,14),(44,4),(50,0),(56,4),(64,14),(74,19),(80,24),(88,36),(94,52),(94,73),(86,80),(72,87),(60,94),(50,100),(40,95),(30,87),(16,79),(9,75)]],
'aaa-tag':[[(2,32),(2,25),(10,22),(17,15),(25,9),(28,4),(40,4),(46,1),(56,1),(62,4),(73,5),(82,9),(88,14),(93,22),(99,28),(100,40),(99,58),(97,72),(93,80),(85,86),(72,92),(62,96),(50,99),(38,97),(22,92),(12,84),(5,75),(2,62)]],
'mlw-world':[[(0,31),(10,26),(20,25),(30,26),(33,18),(36,9),(42,7),(50,6),(65,8),(69,20),(71,29),(80,27),(92,29),(100,33),(100,65),(92,67),(80,72),(71,74),(68,84),(62,90),(50,92),(38,90),(33,82),(31,70),(20,66),(10,65),(0,63)]],
'tna-x':[[(0,37),(6,33),(14,31),(24,28),(28,20),(37,14),(41,9),(50,6),(59,9),(64,14),(73,20),(76,28),(84,32),(92,35),(100,40),(100,71),(92,74),(83,76),(80,84),(72,82),(68,90),(60,94),(50,96),(40,94),(32,89),(30,81),(18,80),(16,74),(8,72),(0,67)]],
'tna-tag':[[(0,42),(8,40),(12,39),(20,32),(28,30),(33,20),(40,12),(46,6),(51,3),(56,6),(62,12),(68,22),(71,30),(80,33),(87,40),(96,43),(100,52),(100,71),(92,70),(85,71),(75,76),(70,79),(67,86),(58,93),(50,97),(42,93),(33,85),(29,77),(20,71),(10,69),(0,68)]],
'tna-knockouts':[[(0,35),(10,33),(20,28),(30,22),(33,17),(40,14),(50,10),(60,13),(66,18),(70,24),(80,32),(90,37),(100,38),(100,69),(92,69),(82,73),(72,79),(67,85),(58,91),(50,93),(42,90),(34,85),(30,78),(20,72),(10,70),(0,66)]],
'roh-world':[[(3,33),(10,31),(20,27),(23,20),(30,12),(38,5),(50,1.5),(62,5),(72,11),(79,19),(82,25),(90,28),(97,31),(98,40),(97,66),(88,71),(79,74),(72,80),(62,86),(50,89),(38,86),(28,80),(20,74),(12,72),(3,70)]],
'roh-tag':[[(1,38),(8,36),(19,35),(25,25),(28,7),(38,9),(43,3),(49,2),(56,5),(61,10),(69,5),(75,22),(80,32),(90,36),(98,39),(97,50),(95,76),(85,77),(76,78),(71,87),(60,93),(50,96),(40,93),(32,88),(26,79),(15,78),(3,73)]],
'roh-womens':[[(6,15),(14,13),(22,16),(30,12),(38,7),(46,3),(52,1),(60,4),(68,10),(76,19),(84,23),(92,25),(99,27),(98,58),(90,65),(81,65),(76,70),(70,79),(62,85),(52,89),(42,86),(34,80),(29,70),(22,62),(10,55),(5,45)]],
'iwgp-heavy':[[(0,60),(4,27),(10,26),(20,28),(32,28),(34,10),(42,10),(49,4),(56,9),(64,8),(67,16),(66,30),(75,27),(83,26),(92,24),(100,28),(100,70),(90,70),(76,72),(62,73),(58,86),(49,96),(42,88),(38,73),(25,70),(10,68),(0,67)]],
'aew-womens-tag':[[(0,58),(10,56),(20,50),(32,49),(45,51),(52,55),(62,59),(72,61),(82,66),(82,78),(80,88),(74,92),(60,91),(50,87),(40,84),(28,88),(16,86),(8,82),(0,78)],[(30,45),(36,27),(41,18),(50,14),(60,7),(70,5),(78,9),(84,12),(92,12),(100,14),(100,41),(90,41),(76,42),(65,43),(50,42),(40,41),(30,42)]]}
# Belts photographed on a champion: only this part of the photo is used (left, top, right, bottom in %).
CROP={'czw-tag':(21.98,17.65,75.98,83.65),'czw-world':(56,28,88,56),'gcw-ultraviolent':(40,8,84,38),'revpro-heavy':(28,56,88,84),'revpro-tag':(57,27,77,51),'revpro-cruiser':(38,38,72,70),'pwg-tag':(62,46,92,86)}
# A black strap on a black background: the outline is traced by hand (% of the crop).
TRACE={'czw-tag':[(7.1,35.0),(21.4,33.3),(27.5,29.4),(31.4,22.4),(35.7,17.8),(42.1,17.3),(46.4,13.6),(50.7,11.6),(54.6,14.2),(58.9,17.3),(67.1,17.8),(71.4,24.8),(75.0,31.0),(79.3,33.4),(93.6,35.9),(93.6,71.5),(79.3,72.0),(71.4,75.4),(67.9,79.7),(65.4,86.7),(59.3,87.5),(55.0,89.0),(50.4,90.4),(46.4,87.9),(42.1,87.0),(36.1,86.4),(32.5,77.4),(27.5,72.4),(17.9,70.4),(7.1,68.9)],
'mlw-middleweight':[(0,29.5),(6,27.5),(12,23.5),(16,17.5),(21,13),(27,11.5),(33,11.5),(40,8.5),(46,6),(50.5,4.3),(55,6),(61,9.5),(68,13),(75,14.5),(80,17),(84,22),(88,28),(93,32),(100,35),(100,79.5),(93,81),(88,86),(83,91),(76,92.5),(69,93),(61,96.5),(53,99.5),(46,97.5),(39,94),(31,92),(23,91.5),(16,89),(11,83),(6,79.5),(0,79)],
'mlw-tag':[(0,30),(11,29.5),(17,25),(22,18),(28,11.5),(35,8.2),(44,7.2),(54,8),(61,11),(67,17),(72,24.5),(77,29),(85,30),(100,31.5),(100,61.5),(92,62),(84,64.5),(80,70),(77,79),(71,87.5),(62,91),(52,94),(42,95),(34,93),(27,88.5),(20,82),(13,80),(4,80),(0,80)],
'mlw-womens':[(6,41),(11,33),(20,26.5),(30,17),(38,12),(46,10.3),(54,11.2),(61,14),(68,20),(76,26.5),(84,31),(89,37),(91,47),(90.5,60),(87.5,69),(78,71.5),(70,76.5),(62,86),(55,93),(50,95.5),(43,93),(36,86.5),(28,79),(18,73.5),(10,69.5),(6,60)]}
# Photographed under a purple stage light: the purple is taken out, the red of the logo stays.
LIGHT={'mlw-womens'}
FADE={'aew-trios','ajpw-all-asia','gcw-world','revpro-women','pwg-world',*CROP}; FRAME={'nwa-womens'}
# Cut, straightened or resized by hand; their files in public/titles are the originals. Never recut.
BY_HAND={'mlw-southern-crown','uwfa-tv','iwams-light','iwams-tag'}
def poly(a,p):
    h,w=a.shape[:2]; q=np.int32([[x*w/100,y*h/100] for x,y in p]); m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[q],255)
    k=max(3,int(w*.022))|1; el=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k,k)); pad=cv2.copyMakeBorder(m,k,k,k,k,cv2.BORDER_REPLICATE)
    inn=cv2.erode(pad,el)[k:-k,k:-k]; out=cv2.dilate(m,el); g=np.where(inn>0,1,np.where(m>0,3,np.where(out>0,2,0))).astype(np.uint8)
    cv2.grabCut(a[:,:,2::-1].copy(),g,None,np.zeros((1,65)),np.zeros((1,65)),4,cv2.GC_INIT_WITH_MASK); r=np.where((g==1)|(g==3),255,0).astype(np.uint8)
    e=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(k//2|1,)*2); r=cv2.morphologyEx(cv2.morphologyEx(cv2.copyMakeBorder(r,k,k,k,k,cv2.BORDER_REPLICATE),cv2.MORPH_CLOSE,e),cv2.MORPH_OPEN,e)
    r=np.where(cv2.GaussianBlur(r.astype(np.float32),(0,0),w*.004)>135,255,0).astype(np.uint8); n,l,s,_=cv2.connectedComponentsWithStats(r); r=np.where(l==1+s[1:,4].argmax(),255,0).astype(np.float32)
    return cv2.GaussianBlur(r,(0,0),1.3)[k:-k,k:-k]
def one(k):
    im=Image.open(meta[k]['path']).convert('RGBA')
    if k in CROP: im=im.crop([round(v*d/100) for v,d in zip(CROP[k],im.size*2)]); im.thumbnail((1200,1200))
    a0=np.array(im)[:,:,3]; clear=(a0<20).mean()>.05
    z=1 if clear else 3 if im.width<700 else 2; im=im.resize((im.width*z,im.height*z),Image.LANCZOS); a=np.array(im); parts=[]
    if k in LIGHT:
        c=a[:,:,:3].astype(np.float32); y=c@np.float32([.45,.45,.1]); red=cv2.GaussianBlur(np.clip((c[:,:,0]-c[:,:,2]*.95-8)/30,0,1),(0,0),2)[...,None]
        y=np.clip((y/255-.03)/.8,0,1)**.8*255; a[:,:,:3]=np.clip(c*np.float32([1.15,.6,.3])*red+y[...,None]*np.float32([1.0,.985,.95])*(1-red),0,255).astype(np.uint8)
    if clear:
        # drop soft baked-in floor shadows, keep the belt's own edge
        A=np.clip((a[:,:,3].astype(np.float32)-150)*255/90,0,255); n,l,s,_=cv2.connectedComponentsWithStats((A>40).astype(np.uint8)); A[(l!=1+s[1:,4].argmax())]=0; parts=[A]; how='alpha'
    elif k in TRACE:
        h,w=a.shape[:2]; m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.int32([[x*w/100,y*h/100] for x,y in TRACE[k]])],255); parts=[cv2.GaussianBlur(np.where(cv2.GaussianBlur(m.astype(np.float32),(0,0),w*.006)>127,255,0).astype(np.float32),(0,0),1.6)]; how='traced'
    elif k in P: parts=[poly(a,p) for p in P[k]]; how='cut'
    elif k in FADE:
        h,w=a.shape[:2]; y,x=np.mgrid[0:h,0:w]; d=np.minimum.reduce([x,w-1-x,y,h-1-y])/(h*.13); t=np.clip(d,0,1); parts=[255*t*t*(3-2*t)]; how='fade'
    elif k in FRAME: parts=[np.full(a.shape[:2],255.)]; how='frame'
    else:
        b=cv2.copyMakeBorder(a[:,:,:3].copy(),12,12,12,12,cv2.BORDER_CONSTANT,value=(255,255,255)); m=np.zeros((b.shape[0]+2,b.shape[1]+2),np.uint8); lum=a[:,:,:3].min(2); strap=a[a.shape[0]//2,int(a.shape[1]*.03):int(a.shape[1]*.2),:3]
        white=k in('womens-world','wwe-womens','womens-ic','nxt-womens'); t=9 if white else 70
        cv2.floodFill(b,m,(0,0),0,(t,)*3,(255,)*3,4|cv2.FLOODFILL_MASK_ONLY|cv2.FLOODFILL_FIXED_RANGE|(255<<8)); r=255-m[13:-13,13:-13]
        r=cv2.morphologyEx(r,cv2.MORPH_OPEN,np.ones((5,5),np.uint8)); n,l,s,_=cv2.connectedComponentsWithStats(r); r=np.where(l==1+s[1:,4].argmax(),255,0).astype(np.uint8)
        if k in HARD:
            h,w=r.shape; q=np.zeros_like(r); cv2.fillPoly(q,[np.int32([[x*w/100,y*h/100] for x,y in HARD[k]])],255); r=np.maximum(r,q)
        if k=='womens-ic':
            h,w=r.shape; q=np.zeros_like(r); cv2.rectangle(q,(0,0),(w,int(h*.86)),255,-1); cv2.ellipse(q,(w//2,int(h*.5)),(int(w*.2),int(h*.468)),0,0,360,255,-1); r=np.minimum(r,q)
        if white:
            r=cv2.morphologyEx(cv2.copyMakeBorder(r,60,60,60,60,cv2.BORDER_CONSTANT),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(31,31)))[60:-60,60:-60]
            c,_=cv2.findContours(r,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); r=np.zeros_like(r); cv2.drawContours(r,c,-1,255,-1)
        e=cv2.erode(r,np.ones((3,3) if white else (5,5),np.uint8),borderType=cv2.BORDER_REPLICATE); parts=[cv2.GaussianBlur(e.astype(np.float32),(0,0),1.4)]; how='flood'
    out=[]
    for A in parts:
        q=a.copy(); q[:,:,3]=np.clip(A,0,255); i=Image.fromarray(q,'RGBA'); out.append(i.crop(Image.fromarray(((A>20)*255).astype(np.uint8)).getbbox()))
    c=Image.new('RGBA',(720,380))
    if len(out)==2:
        for i,cx in zip(out,(186,534)): s=min(335/i.width,300/i.height); i=i.resize((round(i.width*s),round(i.height*s)),Image.LANCZOS); c.alpha_composite(i,(cx-i.width//2,(380-i.height)//2))
    else:
        i=out[0]; s=min((680 if how=='fade' else 600)/i.width,(376 if how=='fade' else 318)/i.height); i=i.resize((round(i.width*s),round(i.height*s)),Image.LANCZOS); c.alpha_composite(i,((720-i.width)//2,(380-i.height)//2))
    c.save(ROOT/f'public/titles/{k}.webp',quality=90,method=6); return k,how
if __name__=='__main__':
    ids=[k for k in meta if '~' not in k and k not in BY_HAND and (len(sys.argv)<2 or k in sys.argv[1:])]
    with ProcessPoolExecutor(5) as e: R=list(e.map(one,ids))
    print(R)
