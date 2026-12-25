import json,numpy as np
from PIL import Image, ImageDraw
M=json.load(open('/tmp/people/people.json')); B=open('/tmp/people/people.bin','rb').read()
SEGN={v:k for k,v in M['segments'].items()}
def get(ent,name,n,dt='<f4'): return np.frombuffer(B,dtype=dt,count=n,offset=ent[name])
def rotx(a): c,s=np.cos(a),np.sin(a); return np.array([[1,0,0],[0,c,-s],[0,s,c]])
cols=[(200,200,200),(220,60,60),(60,60,220),(240,150,150),(150,150,240),(60,200,60),(200,200,40),(120,240,120),(240,240,140),(30,120,30),(130,130,0),(240,160,40),(120,60,20),(60,30,10),(200,40,200),(255,200,0),(255,120,0),(20,20,120)]
img=Image.new('RGB',(6*260,2*470),(235,235,235)); d=ImageDraw.Draw(img)
for vi,(n,e) in enumerate(M['variants'].items()):
    D=e['dims']; P=get(e,'pos',e['verts']*3).reshape(-1,3); G=get(e,'seg',e['verts']).astype(int); I=get(e,'index',e['tris']*3,'<u2').reshape(-1,3)
    for row,walk in ((0,0),(1,0.6)):
        W=np.zeros_like(P)
        for i,(p,g) in enumerate(zip(P,G)):
            s=SEGN[g]; sd=1 if s.endswith('+') else -1
            if s=='torso': W[i]=p+[0,D['hipY'],0]
            elif s.startswith('legU'): W[i]=rotx(-walk*sd)@p+[sd*D['hipX'],D['hipY'],0]
            elif s.startswith('legL'): t=-walk*sd; W[i]=rotx(t)@p+[sd*D['hipX'],D['hipY']-D['l1']*np.cos(t),-D['l1']*np.sin(t)]
            elif s.startswith('armU'): W[i]=p+[sd*D['shX'],D['hipY']+D['shDY'],0]
            elif s.startswith('armL'): u=-1.2*walk; W[i]=rotx(u)@p+[sd*D['shX'],D['hipY']+D['shDY']-D['a1'],0]
            elif s.startswith('hand'): u=-1.2*walk; W[i]=rotx(u)@p+[sd*D['shX'],D['hipY']+D['shDY']-D['a1']-D['a2']*np.cos(u),-D['a2']*np.sin(u)]
            elif s=='lap': W[i]=p+[0,-50,0]
            else: W[i]=p+[0,D['hipY']+D['neckDY'],0]
        tris=sorted(I,key=lambda t:W[t,0].mean())   # side view, depth = x
        ox=vi*260+130; oy=row*470+450
        for t in tris:
            c=cols[G[t[0]]]; d.polygon([(ox+W[k,2]*220,oy-W[k,1]*220) for k in t],fill=c)
        d.text((vi*260+10,row*470+5),n,fill=(0,0,0))
img.save('/tmp/people/segs.png')
