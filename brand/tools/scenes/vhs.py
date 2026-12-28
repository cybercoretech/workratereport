"""The worn tape look for the bingo hall."""
import cv2
import numpy as np


def vhs(im,seed=3):
    """What a tape looks like after too many rentals: smeared color, soft edges, wobbly lines and dropouts."""
    r=np.random.default_rng(seed); h,w=im.shape[:2]; a=cv2.cvtColor(im,cv2.COLOR_BGR2YCrCb).astype(np.float32); y=a[...,0]
    y=cv2.GaussianBlur(y,(0,0),sigmaX=1.3,sigmaY=.5); y+=.9*(y-cv2.GaussianBlur(y,(0,0),sigmaX=3.2,sigmaY=.1)); a[...,0]=y
    for c,s in((1,7),(2,-4)): a[...,c]=np.roll(cv2.GaussianBlur(a[...,c],(0,0),sigmaX=8,sigmaY=1.6),s,1)
    a[...,1:]=128+(a[...,1:]-128)*1.12
    j=cv2.GaussianBlur(r.normal(0,1,(h,1)).astype(np.float32),(0,0),sigmaX=.1,sigmaY=2)*1.6; bands=[(.90,.030,26),(.955,.012,60)] if h>500 else [(.93,.05,22)]; n=np.zeros((h,w),np.float32)
    for at,size,push in bands:
        for q in range(int((at-size/2)*h),min(h,int((at+size/2)*h))): j[q]+=push*r.uniform(.2,1)*np.sin((q/h-at+size/2)/size*np.pi); s=cv2.resize(r.random((1,w//14)).astype(np.float32),(w,1))[0]; n[q]=np.clip(s-.66,0,1)*260*r.uniform(.2,1)
    x=np.arange(w,dtype=np.float32)[None].repeat(h,0)+j; a=cv2.remap(a,x,np.arange(h,dtype=np.float32)[:,None].repeat(w,1),cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    for _ in range(16 if h>500 else 9): q,p,l=int(r.integers(0,h-2)),int(r.integers(0,w-200)),int(r.integers(25,170)); n[q:q+2,p:p+l]+=np.linspace(150,0,l)
    a[...,0]=a[...,0]*(.955+.045*np.cos(np.arange(h)*2*np.pi/4))[:,None]+n+cv2.GaussianBlur(r.normal(0,1,(h,w)).astype(np.float32),(0,0),sigmaX=1.4,sigmaY=.4)*7+4
    return cv2.cvtColor(np.clip(a,0,255).astype(np.uint8),cv2.COLOR_YCrCb2BGR)
