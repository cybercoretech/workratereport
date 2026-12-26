"""The opening sale's tag: red enamel and gold on a rope, on a clear background. Run by make_sale_tag.py."""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render as R
from render import *

FONT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../fonts/Anton-Regular.ttf')


def outline(w, h, cut, r=.09, n=6):
    """A luggage tag: cut corners at the top, all of them rounded."""
    P=[Vector((x,0,z)) for x,z in ((-w,-h),(w,-h),(w,h-cut),(w-cut,h),(-w+cut,h),(-w,h-cut))]; out=[]
    for i,p in enumerate(P):
        a,b=P[i-1],P[(i+1)%6]; u,v=(a-p).normalized()*r,(b-p).normalized()*r
        out+=[(p+u)*(1-t)**2+p*2*t*(1-t)+(p+v)*t*t for t in np.linspace(0,1,n)]
    return out
def slab(pts, d, y, mat, bv):
    n=len(pts); v=[(p.x,y,p.z) for p in pts]+[(p.x,y+d,p.z) for p in pts]
    return bevel(mesh(v,[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],mat,False),bv,4)
def words(t, size, x, z, mat, y=-.15, wide=1.):
    c=bpy.data.curves.new('t','FONT'); c.body=t; c.font=bpy.data.fonts.load(FONT,check_existing=True); c.size=size; c.align_x='CENTER'; c.align_y='CENTER'; c.extrude=.045; c.bevel_depth=.012; c.bevel_resolution=3
    o=bpy.data.objects.new('t',c); R.sc.collection.objects.link(o); c.materials.append(mat.m); o.location=(x,y,z); o.rotation_euler=(pi/2,0,0); o.scale=(wide,1,1); return o

def sale_tag():
    studio((-.5,-8.2,.3),(0,0,.12),80,key=1.15,cards=1.2)
    for o in list(R.sc.collection.objects):
        if o.type=='MESH': bpy.data.objects.remove(o)
    R.sc.render.film_transparent=True; R.sc.render.image_settings.color_mode='RGBA'
    def tag():
        g=gold(); red=Mat((.50,.006,.020),0,.24,.9,var=.05); wh=Mat((.92,.90,.85),0,.28,.5)
        slab(outline(1.12,1.32,.46),.16,-.02,g,.03); slab(outline(1.03,1.23,.42),.06,-.075,red,.02)
        tube([(p.x,-.085,p.z) for p in outline(.95,1.15,.38)[::1]],.012,g,True,False)
        for r_,y in ((.155,-.09),(.115,-.095)): tube([(r_*math.cos(t),y,.93+r_*math.sin(t)) for t in np.linspace(0,2*pi,25)[:-1]],.035,g,True)
        place(cyl(.12,.05,Mat((.004,.004,.006),0,.5),.01),(0,-.07,.93),(pi/2,0,0))
        words('OPENING',.62,0,.46,Mat((1.,.68,.24),1,.26),wide=1.14); words('SALE',1.30,0,-.26,wh,wide=1.12)
        L=plane(.78,.78*810/1420,decal('logo',.2,.2)); L.location=(0,-.15,-.97)
        for s in(-1,1): 
            v=[(0,-.05,0)]+[((.105 if i%2==0 else .044)*math.sin(i*pi/5),0,(.105 if i%2==0 else .044)*math.cos(i*pi/5)) for i in range(10)]
            place(mesh(v,[(0,1+i,1+(i+1)%10) for i in range(10)],g,False),(s*.72,-.09,-.97))
        rp=Mat((.62,.52,.36),0,.8,grain=1.,scale=60)
        for k in (0,1):
            pts=[]
            for t in np.linspace(0,1,90):
                a=t*46+k*pi; q=t*2-1  # from behind, out through the ring, and up over the top edge
                x=.10*q; z=.93+1.10*q*q; y=.22 if q<-.55 else .22-.42*min(1,(q+.55)/.5); y=y if q<.0 else -.20+.05*q
                pts.append((x+.026*math.cos(a),y+.026*math.sin(a),z))
            tube(pts,.032,rp)
    group(made(tag),(-.04,0,-.12),(.03,.06,.17),.98)


if __name__ == '__main__':
    render(globals())
