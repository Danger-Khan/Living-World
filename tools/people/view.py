import sys; sys.path.insert(0,'/tmp/people'); from lib import load
import numpy as np
from PIL import Image, ImageDraw
def render(parts, out, lines=()):
    S=250; W=int(2.2*S); img=Image.new('RGB',(W*2,int(2.1*S)),(235,235,235)); d=ImageDraw.Draw(img)
    for view,ox in ((0,0),(2,W)):
        tris=[]
        for k,(P,N,C,I) in parts.items():
            for t in I:
                v=P[t]; depth=v[:,2 if view==0 else 0].mean()*(1 if view==0 else -1)
                col=tuple(int(255*min(1,c**(1/2.2))) for c in C[t].mean(0))
                tris.append((depth,[(ox+W/2+v[i,view]*S, 2.05*S-v[i,1]*S) for i in range(3)],col))
        tris.sort(key=lambda x:x[0])
        for _,pts,col in tris: d.polygon(pts,fill=col)
        for y in lines: d.line([(ox,2.05*S-y*S),(ox+W,2.05*S-y*S)],fill=(255,0,0))
    img.save(out)
if __name__=='__main__':
    for n in sys.argv[1:]: render(load(f'/tmp/people/{n}.s.glb'), f'/tmp/people/{n}_v.png')
