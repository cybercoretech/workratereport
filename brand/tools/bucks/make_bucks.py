"""Outlaw Bucks: draws the five bills and the back for public/outlaw/bucks. About three minutes.

    python3 brand/tools/bucks/make_bucks.py [another folder]

Needs Blender 5, Chromium, numpy and Pillow. No green on any of them.
"""
import base64, io, math, os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); R=os.path.abspath(HERE+'/../../..'); AV=R+'/brand/tools/avatars'; H=tempfile.mkdtemp(prefix='bucks-')
MODELS={'ace-sterling':'roster_two','miles-maverick':'roster_two','lexi-lavish':'roster','silas-crowe':'roster','stone-hayes':'roster_three'}
W,T=1500,690
B=[dict(n=5,word='FIVE',who='miles-maverick',name='MILES MAVERICK',joke='Good for one cup of coffee. Maybe.',hi='#ff9a3d',mid='#d9541a',lo='#7a2408',ink='#2e0d03',pale='#ffe3bd',pop='#ffd28a'),
 dict(n=10,word='TEN',who='lexi-lavish',name='LEXI LAVISH',joke='Smells like bubble gum.',hi='#ff8cc6',mid='#f0318d',lo='#8a0c50',ink='#37021f',pale='#ffe0f0',pop='#ffc2e0'),
 dict(n=20,word='TWENTY',who='stone-hayes',name='STONE HAYES',joke='Earned the hard way.',hi='#46b4ff',mid='#1268f0',lo='#0a2f8f',ink='#030f33',pale='#dff1ff',pop='#a5dcff'),
 dict(n=50,word='FIFTY',who='silas-crowe',name='SILAS CROWE',joke='Count it again.',hi='#ee3b3b',mid='#b20e1c',lo='#5c040d',ink='#220104',pale='#ffe2d6',pop='#ffb59c'),
 dict(n=100,word='ONE HUNDRED',who='ace-sterling',name='ACE STERLING',joke='The face of Outlaw Territory.',hi='#a964ff',mid='#6420cf',lo='#2c0875',ink='#14032f',pale='#fff0c2',pop='#ffd04f')]
font=lambda p:base64.b64encode(open(p,'rb').read()).decode()
F=f"""@font-face{{font-family:An;src:url(data:font/ttf;base64,{font(R+'/brand/fonts/Anton-Regular.ttf')})}}@font-face{{font-family:Mk;src:url(data:font/woff2;base64,{font(R+'/src/fonts/permanent-marker.woff2')})}}@font-face{{font-family:Ba;src:url(data:font/woff2;base64,{font(R+'/src/fonts/barlow-700.woff2')})}}"""
def face(b):
    im=Image.open(f"{H}/out/{b['who']}.png").convert('RGBA')
    if b['n']==5:  # no green on the money, his shirt included
        a=np.asarray(im).astype(float); r,g,bl=a[...,0],a[...,1],a[...,2]; k=np.clip((g-r)/14,0,1); k[:int(k.shape[0]*.58)]=0; k=k[...,None]
        l=np.maximum(g,bl); new=np.stack([l*1.15,l*.50,l*.14],-1); a[...,:3]=a[...,:3]*(1-k)+np.clip(new,0,255)*k; im=Image.fromarray(a.astype('uint8'),'RGBA')
    f=io.BytesIO(); im.save(f,'PNG'); return base64.b64encode(f.getvalue()).decode()
def rosette(cx,cy,r0,r1,k,n,col,w,o):
    """Fine loops, the way real bank paper does it."""
    out=''
    for j in range(n):
        p=[]
        for i in range(361):
            t=math.radians(i); r=(r0+r1)/2+(r1-r0)/2*math.sin(k*t+j*2*math.pi/n); p.append(f'{cx+r*math.cos(t):.1f} {cy+r*math.sin(t):.1f}')
        out+=f'<path d="M{"L".join(p)}Z"/>'
    return f'<g fill="none" stroke="{col}" stroke-width="{w}" opacity="{o}">{out}</g>'
def waves(col,o):
    out=''
    for j in range(46):
        p=[f'{x} {j*15.5+16*math.sin(x/95+j*.42)+7*math.sin(x/37-j*.3):.1f}' for x in range(0,W+1,10)]; out+=f'<path d="M{"L".join(p)}"/>'
    return f'<g fill="none" stroke="{col}" stroke-width="1.6" opacity="{o}">{out}</g>'
def along(m,r):
    """Points round a rounded box, one every few units, with the direction of travel."""
    x0,y0,x1,y1=m,m,W-m,T-m; P=[]
    def line(a,b,c,d):
        L=math.hypot(c-a,d-b); n=int(L/3); P.extend((a+(c-a)*i/n,b+(d-b)*i/n,math.atan2(d-b,c-a)) for i in range(n))
    def arc(cx,cy,s):
        n=int(r*math.pi/2/3); P.extend((cx+r*math.cos(s+math.pi/2*i/n),cy+r*math.sin(s+math.pi/2*i/n),s+math.pi/2+math.pi/2*i/n) for i in range(n))
    h=math.pi/2
    line(x0+r,y0,x1-r,y0);arc(x1-r,y0+r,-h);line(x1,y0+r,x1,y1-r);arc(x1-r,y1-r,0);line(x1-r,y1,x0+r,y1);arc(x0+r,y1-r,h);line(x0,y1-r,x0,y0+r);arc(x0+r,y0+r,2*h)
    return P
def wire(b):
    P=along(30,46); N=len(P); turns=round(N/15); s=''
    for ph,c in((0,b['pop']),(math.pi,b['pale'])):
        d='L'.join(f'{x-4.2*math.sin(2*math.pi*turns*i/N+ph)*math.sin(a):.1f} {y+4.2*math.sin(2*math.pi*turns*i/N+ph)*math.cos(a):.1f}' for i,(x,y,a) in enumerate(P))
        s+=f'<path d="M{d}Z" fill="none" stroke="{b["ink"]}" stroke-width="7.5"/><path d="M{d}Z" fill="none" stroke="{c}" stroke-width="3.6"/>'
    k=52
    for q in range(k):
        x,y,a=P[int(q*N/k)]; g=''
        for u,v in((-1,-1),(1,1),(-1,1),(1,-1)): g+=f'<path d="M{-u*3} {-v*3}L{u*9} {v*19}"/>'
        g+='<path d="M-6 -7V7M0 -8V8M6 -7V7"/>'
        s+=f'<g transform="translate({x:.1f} {y:.1f}) rotate({math.degrees(a):.1f})" stroke-linecap="round"><g stroke="{b["ink"]}" stroke-width="8">{g}</g><g stroke="{b["pop"]}" stroke-width="3.8">{g}</g></g>'
    return s
def star(cx,cy,r,ratio=.45,rot=-90): return ' '.join(f'{cx+(r if i%2==0 else r*ratio)*math.cos(math.radians(rot+36*i)):.1f},{cy+(r if i%2==0 else r*ratio)*math.sin(math.radians(rot+36*i)):.1f}' for i in range(10))
def seal(b,cx,cy,r):
    teeth=' '.join(f'{cx+(r if i%2 else r*.92)*math.cos(math.pi*i/36):.1f},{cy+(r if i%2 else r*.92)*math.sin(math.pi*i/36):.1f}' for i in range(72)); i=f"s{b['n']}{int(cx)}"
    crack=f'M{cx-r*.02} {cy-r*.60}l{r*.09} {r*.24}l{-r*.17} {r*.15}l{r*.15} {r*.20}l{-r*.10} {r*.17}l{r*.20} {r*.22}'
    return f'''<polygon points="{teeth}" fill="{b['ink']}"/><circle cx="{cx}" cy="{cy}" r="{r*.84}" fill="{b['lo']}" stroke="{b['pop']}" stroke-width="3"/><polygon points="{star(cx,cy,r*.60)}" fill="{b['pop']}"/><path d="{crack}" fill="none" stroke="{b['lo']}" stroke-width="{r*.055}" stroke-linejoin="bevel"/>
<path id="{i}" d="M{cx-r*.66} {cy}a{r*.66} {r*.66} 0 1 1 {r*1.32} 0a{r*.66} {r*.66} 0 1 1 {-r*1.32} 0" fill="none"/><text font-family="Ba" font-size="{r*.155}" fill="{b['pale']}" letter-spacing="1"><textPath href="#{i}" textLength="{2*math.pi*r*.66*.985:.0f}">LAST CHANCE SAVINGS &amp; LOAN ★ EST. WHENEVER ★ </textPath></text>'''
def num(b,x,y,s,a='start'): return f'<text x="{x}" y="{y}" font-family="An" font-size="{s}" text-anchor="{a}" fill="{b["pale"]}" stroke="{b["ink"]}" stroke-width="{s*.11}" stroke-linejoin="round" paint-order="stroke">{b["n"]}</text>'
def base(b,cx,cy):
    i=b['n']
    return f'''<defs><radialGradient id="g{i}" gradientUnits="userSpaceOnUse" cx="{cx}" cy="{cy}" r="1150"><stop offset="0" stop-color="{b['hi']}"/><stop offset=".42" stop-color="{b['mid']}"/><stop offset="1" stop-color="{b['lo']}"/></radialGradient><clipPath id="c{i}"><rect width="{W}" height="{T}" rx="34"/></clipPath></defs>
<g clip-path="url(#c{i})"><rect width="{W}" height="{T}" fill="url(#g{i})"/>{waves(b['pale'],.17)}'''
def banner(b,y=598): return f'<path d="M236 {y-46}H{W-236}l-26 32 26 32H236l26 -32z" fill="{b["ink"]}"/><text x="{W/2}" y="{y+1}" text-anchor="middle" font-family="An" font-size="42" letter-spacing="5" fill="{b["pop"]}">PLAY MONEY. NOT WORTH A DIME.</text>'
def front(b):
    cx,cy=420,318; rays=''.join(f'<path d="M{cx} {cy}L{cx+1500*math.cos(math.radians(a)):.0f} {cy+1500*math.sin(math.radians(a)):.0f}L{cx+1500*math.cos(math.radians(a+6)):.0f} {cy+1500*math.sin(math.radians(a+6)):.0f}Z"/>' for a in range(0,360,12))
    x=1000; size={5:262,10:262,20:262,50:262,100:262}[b['n']]
    return f'''<svg viewBox="0 0 {W} {T}" xmlns="http://www.w3.org/2000/svg">{base(b,cx,cy)}
<g fill="{b['pop']}" opacity=".13">{rays}</g>{rosette(x,300,95,262,14,7,b['pale'],1.7,.42)}
<circle cx="{cx}" cy="{cy}" r="236" fill="{b['ink']}"/><circle cx="{cx}" cy="{cy}" r="222" fill="{b['lo']}" stroke="{b['pop']}" stroke-width="7"/>{rosette(cx,cy,60,212,18,6,b['hi'],1.6,.75)}
<clipPath id="f{b['n']}"><path d="M{cx-330} -40H{cx+330}V{cy}H{cx+222}A222 222 0 0 1 {cx-222} {cy}H{cx-330}Z"/></clipPath>
<g clip-path="url(#f{b['n']})"><image href="data:image/png;base64,{face(b)}" x="{cx-262}" y="{cy-268}" width="524" height="524" style="filter:drop-shadow(0 0 9px {b['ink']})"/></g>
<path d="M{cx-190} {cy+172}H{cx+190}l-20 29 20 29H{cx-190}l20 -29z" fill="{b['pop']}" stroke="{b['ink']}" stroke-width="5"/><text x="{cx}" y="{cy+217}" text-anchor="middle" font-family="An" font-size="42" letter-spacing="2" fill="{b['ink']}">{b['name']}</text>
<text x="{x}" y="122" text-anchor="middle" font-family="An" font-size="66" letter-spacing="7" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="12" paint-order="stroke" stroke-linejoin="round">OUTLAW BUCKS</text>
<text x="{x}" y="386" text-anchor="middle" font-family="An" font-size="{size}" fill="{b['pop']}" stroke="{b['ink']}" stroke-width="26" paint-order="stroke" stroke-linejoin="round">{b['n']}</text>
<text x="{x}" y="452" text-anchor="middle" font-family="An" font-size="46" letter-spacing="9" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="9" paint-order="stroke">{b['word']}</text>
<text x="{x}" y="507" text-anchor="middle" font-family="Ba" font-size="29" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="7" paint-order="stroke" stroke-linejoin="round">{b['joke']}</text>
{seal(b,1322,282,88)}<text x="1318" y="425" text-anchor="middle" font-family="Mk" font-size="31" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="6" paint-order="stroke" transform="rotate(-5 1318 425)">Sal Marchetti</text><text x="1318" y="458" text-anchor="middle" font-family="Ba" font-size="20" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="5" paint-order="stroke">Everybody’s agent</text>
{banner(b)}{wire(b)}{num(b,66,152,104)}{num(b,W-66,152,104,'end')}{num(b,66,T-58,104)}{num(b,W-66,T-58,104,'end')}</g></svg>'''
def back(b):
    c=W/2; cols=''.join(f'<path d="M{x} 262V418"/>' for x in (c-170,c-85,c,c+85,c+170))
    return f'''<svg viewBox="0 0 {W} {T}" xmlns="http://www.w3.org/2000/svg">{base({**b,'n':b['n']*1000},c,300)}{rosette(c,305,120,330,20,8,b['pale'],1.7,.4)}{rosette(245,345,30,120,10,6,b['pop'],1.7,.6)}{rosette(W-245,345,30,120,10,6,b['pop'],1.7,.6)}
<g stroke="{b['ink']}" stroke-width="12" stroke-linejoin="round" fill="{b['pop']}"><path d="M{c-245} 232L{c} 122L{c+245} 232Z"/><rect x="{c-222}" y="232" width="444" height="30"/><rect x="{c-205}" y="262" width="410" height="156" fill="{b['lo']}"/><rect x="{c-250}" y="418" width="500" height="34"/></g><g stroke="{b['ink']}" stroke-width="42">{cols}</g><g stroke="{b['pale']}" stroke-width="26">{cols}</g><polygon points="{star(c,192,36)}" fill="{b['ink']}"/>
<g stroke="{b['ink']}" stroke-width="5" fill="{b['pale']}" transform="rotate(-9 {c} 342)"><rect x="{c-150}" y="312" width="300" height="62"/><text x="{c}" y="357" text-anchor="middle" font-family="An" font-size="42" letter-spacing="3" fill="{b['ink']}" stroke="none">OUT TO LUNCH</text></g>
<text x="{c}" y="100" text-anchor="middle" font-family="An" font-size="50" letter-spacing="5" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="10" paint-order="stroke">LAST CHANCE SAVINGS &amp; LOAN</text>
<text x="{c}" y="516" text-anchor="middle" font-family="Ba" font-size="36" fill="{b['pale']}" stroke="{b['ink']}" stroke-width="8" paint-order="stroke" stroke-linejoin="round">“Everybody else turned you down.”</text>
<text x="245" y="385" text-anchor="middle" font-family="An" font-size="112" fill="{b['pop']}" stroke="{b['ink']}" stroke-width="14" paint-order="stroke">{b['n']}</text><text x="{W-245}" y="385" text-anchor="middle" font-family="An" font-size="112" fill="{b['pop']}" stroke="{b['ink']}" stroke-width="14" paint-order="stroke">{b['n']}</text>
{banner(b)}{wire(b)}</g></svg>'''
def shoot(name,svg):
    open(f'{H}/{name}.html','w').write(f'<!DOCTYPE html><meta charset=utf-8><style>{F}body{{margin:0;background:transparent}}svg{{display:block;width:{W}px}}</style>{svg}')
    subprocess.run(['chromium','--headless','--hide-scrollbars','--default-background-color=00000000','--virtual-time-budget=3000',f'--window-size={W},{T}',f'--screenshot={H}/{name}.png',f'file://{H}/{name}.html'],check=True,stderr=subprocess.DEVNULL,stdout=subprocess.DEVNULL)
    return Image.open(f'{H}/{name}.png').convert('RGBA').crop((0,0,W,T))

if __name__=='__main__':
    os.makedirs(f'{H}/tex'); os.makedirs(f'{H}/out'); subprocess.run([sys.executable,AV+'/textures.py',f'{H}/tex'],check=True)
    for who,mod in MODELS.items(): subprocess.run(['blender','-b','-P',HERE+'/cut_faces.py','--',f'{H}/tex',f'{H}/out','900','40',who],check=True,stdout=subprocess.DEVNULL,env={**os.environ,'AV':AV,'MOD':mod})
    to=sys.argv[1] if len(sys.argv)>1 else R+'/public/outlaw/bucks'; os.makedirs(to,exist_ok=True)
    for b in B:
        im=shoot(str(b['n']),front(b))
        for end,w,q in (('',1200,86),('-small',300,82)): im.resize((w,round(w*T/W)),Image.LANCZOS).save(f"{to}/{b['n']}{end}.webp",quality=q,method=6)
    shoot('back',back(B[-1])).resize((1200,round(1200*T/W)),Image.LANCZOS).save(to+'/back.webp',quality=86,method=6)
