"""Downloads the belt pictures Wikipedia uses, one at a time, with their owners and licenses.

    python scripts/fetch_title_belts.py [title-id ...]     then     python brand/tools/cut_title_belts.py [title-id ...]

Files go to node_modules/.cache/title-belts. Look at every picture, and record its owner in
src/data/title-belts.json: most are NOT free to reuse and are shown here as fair use.
"""
import json,urllib.request,urllib.parse,urllib.error,time,re,os,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; CACHE=ROOT/'node_modules/.cache/title-belts'; (CACHE/'all').mkdir(parents=True,exist_ok=True); os.chdir(CACHE)
UA='photo-credit-check/1.0'
F={
'wwe-championship':['Undisputed WWE Championship.png'],'world-heavyweight-2023':['World Heavyweight Championship WWE 2023.png'],
'womens-world':["Women's World Championship (WWE) 2023.jpeg"],'wwe-womens':["WWE Women's Championship (2023).jpeg"],
'intercontinental':['WWE Intercontinental Championship (2024).png'],'united-states':['United States Championship WWE (2026).png'],
'womens-ic':["WWE Women's Intercontinental Championship.jpeg"],'womens-us':["WWE Women's United States Championship 2026.png"],
'world-tag-wwe':['WWE World Tag Team Championship 2024.jpeg'],'wwe-tag':['WWE Tag Team Championship 2024.jpeg'],
'womens-tag':["WWE Women's Tag Team Championship.png"],'universal':['Universal Championship.png'],'divas':['Divas Championship.png'],
'hardcore':['WWE Hardcore Championship.png'],'world-heavyweight-2002':['World Heavyweight Championship.png'],
'wwf-tag':['WWE World Tag Team Championship belt.png'],'wwf-womens':["WWE Women's Championship (1956-2010).png"],
'nxt-championship':['NXT Championship 2024.jpeg'],'nxt-womens':["NXT Women's Championship 2024.jpeg"],'nxt-tag':['NXT Tag Team Championship 2017.png'],
'nxt-na':['NXT North American Championship.png'],'nxt-womens-na':['NXT Womens North American Championship.png'],
'evolve-mens':['WWE Evolve Championship.png'],'evolve-womens':["WWE Evolve Women's Championship.png"],
'aaa-mega':['AAA Mega Championship.jpg'],'aaa-reina':['AAA Reina.png'],'aaa-tag':['AAA World Tag Team Championship.jpg'],
'aew-world':['AEW World Championship.png'],'aew-tag':['AEW Tag.jpg'],'aew-womens':['AEWWomensWorldTitle.jpg'],
'aew-womens-tag':["AEW Women's World Tag Team Championship belts.jpeg"],'aew-tnt':['New AEW TNT Title.jpg','AEW TNT Championship new belt.jpg'],
'aew-tbs':['AEW TBS Championship.png'],'aew-trios':['AEW Trios Titles.jpg'],'aew-international':['AEW International Championship.jpg'],
'aew-continental':['AEW Continental Title.jpg'],'aew-national':['AEW National Title.png'],'mlw-world':['MLW World Championship belt.jpg'],
'mlw-openweight':['MLW National Openweight Championship belt.png'],'mlw-womens':['MLW Feather Title.jpg'],'mlw-tag':['MLWTagTeamTitle.jpg'],'mlw-middleweight':['MLWMiddleweightTitle.jpg'],
'nwa-world':['NWA Worlds Heavyweight Championship.webp'],'nwa-womens':['Nwa-womens-2019.jpg'],
'tna-world':['TNA World Championship Belt.png'],'tna-x':['TNA X Title.webp'],'tna-tag':['TNA Tag Titles.webp'],'tna-knockouts':['TNA KO Title.jpg'],
'roh-world':['ROH World Championship.jpg','ROH World Title.jpg'],'roh-tag':['ROH World Tag Team Championship.jpg'],'roh-womens':["ROH Women's World Title.jpg"],
'iwgp-heavy':['IWGP World Heavyweight Championship.jpg'],'iwgp-tag':['IWGP Tag Team Championship.PNG'],'iwgp-junior':['IWGP Junior Heavyweight Championship.PNG'],
'ghc-heavy':['GHC Heavyweight Championship.png'],'ajpw-triple-crown':['Triple Crown Heavyweight Championship.png'],
'ajpw-all-asia':['All Asia Tag Team Championship belts.jpg'],'ajpw-gaora':['All Japan Pro Wrestling GAORA TV Championship.png'],
'dg-dream':['Open the Dream Gate Championship belt 2020.png'],'dg-brave':['Open the Brave Gate Championship belt.png'],
'dg-twin':['Open the Twin Gate Championship.jpg'],'dg-triangle':['Open the Triangle Gate Championship belt.png'],'cmll-heavy':['CMLL World Championship Belt.png'],
'wcw-world':['WCW World Championship.png'],'wcw-tag':['WCW Tag Team Title.png'],'wcw-tv':['WCWworldtvbelt.JPG'],'wcw-cruiser':['Cruiserweight Championship.png'],
'ecw-world':['ECW World Heavyweight Championship.png'],'ecw-tag':['ECW Tag Team Championship.png'],'ecw-tv':['ECW World Television Championship.png'],
'awa-world':['AWAchampbelt.JPG'],'awa-tag':['AWA World Tag Team Championship.png'],'wcwa-world':['WCWA World Heavyweight Championship.png'],
'memphis-southern':['AWA Southern Heavyweight hampionship.png'],'uswa-world':['USWA-UH.jpg'],
'czw-world':['Rickey Shane Page with CZW championship.jpg'],'gcw-world':['GCW World Championship.jpg'],'gcw-tag':['GCW Tag Team Championship.png'],
'gcw-ultraviolent':['Otis Cogar GCW Ultraviolent Champion.jpg'],'revpro-heavy':['Will Ospreay, June 2022 (cropped).jpg'],
'revpro-women':["Undisputed British Women's Championship.jpeg"],'revpro-tag':['Progress SSS 16 2022 - Day 2 170.jpg'],'revpro-cruiser':['エル・ファンタズモ201911.jpg'],
'pwg-world':['PWG World Championship 2014.jpg'],'pwg-tag':['Pentagon Jr. PWG Tag Team champion.jpg'],'mid-south-la':['NWA Louisiana Heavyweight Championship.png']}
# Belts Wikipedia has no picture of: (picture, page to credit). The UWF here is Bill Watts' (1986-87), not Herb Abrams' (1990s).
X='https://static.wikia.nocookie.net/prowrestling/images/%s/revision/latest?format=original'; Y='https://prowrestling.fandom.com/wiki/File:'; Z='https://www.accelerator3359.com/Wrestling/pictures/czwultraviolenttitle.png'; W='https://mlw.com/wp-content/uploads/2026/06/Southern-Crown-Championship.png'
OTHER={'mlw-southern-crown':(W,W),'uwf-heavy':(X%'3/37/UWF_Heavyweight_Championship_HQ.png',Y+'UWF_Heavyweight_Championship_HQ.png'),'uwf-tag':(X%'9/98/UWF_Tag_Team_Championship_HQ.png',Y+'UWF_Tag_Team_Championship_HQ.png'),
'uwf-tv':(X%'a/ab/UWF_Television_Championship_HQ.png',Y+'UWF_Television_Championship_HQ.png'),'czw-tag':(X%'b/b3/CZW_Tag_Team_Championship.PNG',Y+'CZW_Tag_Team_Championship.PNG'),'czw-ultraviolent':(Z,Z)}
raw=json.load(open(ROOT/'src/data/title-picks.json')); T=raw if isinstance(raw,list) else raw['titles']
print('no pick:',[t['id'] for t in T if t['id'] not in F and t['id'] not in OTHER],'unknown:',[k for k in F if k not in {t['id'] for t in T}],flush=True)
only=[a for a in sys.argv[1:] if a in F or a in OTHER]
if only: F={k:v for k,v in F.items() if k in only}; OTHER={k:v for k,v in OTHER.items() if k in only}
def get(u):
    for n in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':UA}),timeout=25).read()
        except urllib.error.HTTPError as e:
            if e.code not in(429,503): raise
            w=int(e.headers.get('Retry-After') or 60); print('wait',w,flush=True); time.sleep(w+2)
    raise SystemExit('gave up')
names=[f for v in F.values() for f in v]; P={}
for i in range(0,len(names),40):
    q=urllib.parse.urlencode(dict(action='query',format='json',formatversion=2,prop='imageinfo',iiprop='url|size|extmetadata',titles='|'.join('File:'+n for n in names[i:i+40])))
    for p in json.loads(get('https://en.wikipedia.org/w/api.php?'+q))['query']['pages']: P[p['title'][5:]]=p
    time.sleep(2)
meta=json.load(open('all.json')) if only and os.path.exists('all.json') else {}
for k,(u,page) in OTHER.items():
    dst=f'all/{k}.png'
    if not os.path.exists(dst): time.sleep(2.5); open(dst,'wb').write(get(u))
    meta[k]=dict(file=page.rsplit('/',1)[1].replace('File:',''),path=dst,source=page); json.dump(meta,open('all.json','w'),indent=1); print(k,'from',page,flush=True)
for k,v in F.items():
    for n,f in enumerate(v):
        p=P.get(f); key=k+('' if n==0 else f'~{n}')
        if not p or 'imageinfo' not in p: print(key,'NOT FOUND',f,flush=True); continue
        i=p['imageinfo'][0]; e=i['extmetadata']; g=lambda x:re.sub(r'\s+',' ',re.sub('<[^>]+>','',str(e.get(x,{}).get('value','')))).strip()[:140]
        dst=f'all/{key}'+os.path.splitext(f)[1].lower()
        meta[key]=dict(file=f,path=dst,source=i['descriptionurl'],w=i['width'],h=i['height'],license=g('LicenseShortName'),license_url=g('LicenseUrl'),author=g('Artist'),nonfree=g('NonFree'),repo=p['imagerepository'])
        if not os.path.exists(dst):
            u=i['url'].split('?')[0]
            if i['width']>1600: u=i.get('thumburl',u)
            time.sleep(2.5); open(dst,'wb').write(get(u))
        m=meta[key]; print(key,m['w'],m['h'],m['license'],'|',m['author'],flush=True)
        json.dump(meta,open('all.json','w'),indent=1)
print('DONE')
