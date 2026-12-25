import sys, json, struct; sys.path.insert(0,'/tmp/people'); from lib import load; from comps import comps
import numpy as np
K=0.875
SEG={'torso':0,'legU+':1,'legU-':2,'legL+':3,'legL-':4,'armU+':5,'armU-':6,'armL+':7,'armL-':8,'hand+':9,'hand-':10,'head':11,'cap':12,'beard':13,'veil':14,'lap':15,'hardhat':16,'peak':17}
CLS={'Skin':0,'Shirt':1,'Trousers':2,'Hair':3,'Shoes':4,'Eyes':5,'Cane':6,'cap':7,'veil':8,'vest':9}
def lum(C): return C@np.array([0.2126,0.7152,0.0722])
def build(n, extras):
    def pieces_of(fn):
        out=[]
        for k,(P,N,C,I) in load(fn).items():
            L=lum(C); m=L[I.ravel()].mean()
            sh=np.clip(L/max(m,1e-4),0.55,1.45) if k not in ('Eyes','Shoes') else np.ones(len(L))
            lab=comps(P,I)
            for l in np.unique(lab):
                T=I[lab==l]; V=P[T.ravel()]
                out.append(dict(part=k,P=P,N=N,S=sh,T=T,cx=(V[:,0].min()+V[:,0].max())/2,y0=V[:,1].min(),y1=V[:,1].max(),x0=V[:,0].min(),x1=V[:,0].max(),z0=V[:,2].min(),z1=V[:,2].max()))
        return out
    ref=pieces_of(f'/tmp/people/{n}.s.glb')        # well separated pieces: measure the joints here
    pieces=pieces_of(f'/tmp/people/{n}.0.008.glb')  # the light copy that is drawn
    shirtT=[p for p in ref if p['part']=='Shirt' and abs(p['cx'])<0.05]
    torsoTop=max(p['y1'] for p in shirtT); torsoBot=min(p['y0'] for p in shirtT); armX=max(max(-p['x0'],p['x1']) for p in shirtT)-0.005
    neckY=torsoTop-0.03
    legT=[p for p in ref if p['part']=='Trousers' and abs(p['cx'])>0.03 and p['y1']<1.05]
    hipY=max(p['y1'] for p in legT)-0.03 if len(legT)>=2 else torsoBot-0.05
    armsR=[p for p in ref if p['part'] in ('Shirt','Skin') and abs(p['cx'])>0.12 and p['y0']>hipY-0.3 and p['y1']<neckY+0.1]
    hands=[p for p in armsR if p['part']=='Skin']; low=min(p['y0'] for p in hands)
    hl=[p for p in hands if p['y0']<low+0.05]
    wristY=max(p['y1'] for p in hl); shX=np.mean([abs(p['cx']) for p in hl])
    shY=max(p['y1'] for p in armsR)-0.05; elbowY=(shY+wristY)/2
    legsR=[p for p in ref if p['part'] in (('Trousers','Skin') if legT else ('Skin',)) and abs(p['cx'])>0.03 and p['y1']<hipY+0.06 and p['y0']<0.35]
    hipX=np.mean([abs(p['cx']) for p in legsR])
    kneeY=(hipY+0.08)/2+0.02
    legParts=('Trousers','Skin','Shoes')  # a skirt too: its two halves follow the thighs, like a wide shalwar
    V=[];Nn=[];Sh=[];Sg=[];Cl=[];I=[]
    def addtri(pts,nrm,sh,seg,cls):
        b=len(V)
        for q in range(3): V.append(pts[q]); Nn.append(nrm[q]); Sh.append(sh[q]); Sg.append(seg); Cl.append(cls)
        I.append([b,b+1,b+2])
    def cut(pts,nrm,sh,planes,segs,cls,piv):
        # split the triangle at horizontal planes (descending), each band goes to its segment
        tris=[(pts,nrm,sh)]
        bands=[]
        for c in planes:
            above=[];below=[]
            for (p,nn,s) in tris:
                d=p[:,1]-c
                if (d>=0).all(): above.append((p,nn,s)); continue
                if (d<=0).all(): below.append((p,nn,s)); continue
                # split polygon by plane
                poly=[(p[i],nn[i],s[i]) for i in range(3)]
                A=[];B=[]
                for i in range(3):
                    a=poly[i]; bq=poly[(i+1)%3]; da=a[0][1]-c; db=bq[0][1]-c
                    (A if da>=0 else B).append(a)
                    if (da>0 and db<0) or (da<0 and db>0):
                        t=da/(da-db); m=(a[0]+(bq[0]-a[0])*t, a[1]+(bq[1]-a[1])*t, a[2]+(bq[2]-a[2])*t); A.append(m); B.append(m)
                for side,lst in ((above,A),(below,B)):
                    for j in range(1,len(lst)-1):
                        tri=[lst[0],lst[j],lst[j+1]]; side.append((np.array([x[0] for x in tri]),np.array([x[1] for x in tri]),np.array([x[2] for x in tri])))
            bands.append(above); tris=below
        bands.append(tris)
        for band,seg in zip(bands,segs):
            for (p,nn,s) in band: addtri((p-piv[seg])*K,nn,s,SEG[seg],cls)
    piv={'torso':np.array([0,hipY,0]),'head':np.array([0,neckY,0])}
    for sd,sg in (('+',1),('-',-1)):
        piv['legU'+sd]=np.array([sg*hipX,hipY,0]); piv['legL'+sd]=np.array([sg*hipX,kneeY,0])
        piv['armU'+sd]=np.array([sg*shX,shY,0]); piv['armL'+sd]=np.array([sg*shX,elbowY,0]); piv['hand'+sd]=np.array([sg*shX,wristY,0])
    female=n in ('woman','girl','old_woman')
    for p in pieces:
        part=p['part']
        for t in p['T']:
            pts=p['P'][t]; nn=p['N'][t]; sh=p['S'][t]; c=pts.mean(0); sd='+' if c[0]>0 else '-'; cls=CLS[part]
            if part=='Cane': addtri((pts-piv['hand'+sd])*K,nn,sh,SEG['hand'+sd],cls); continue
            if part in ('Hair','Eyes') or (part=='Skin' and c[1]>neckY): addtri((pts-piv['head'])*K,nn,sh,SEG['head'],cls); continue
            if part in ('Shirt','Skin') and abs(c[0])>armX and hipY-0.3<c[1]<neckY+0.08: cut(pts,nn,sh,[elbowY,wristY],['armU'+sd,'armL'+sd,'hand'+sd],cls,piv); continue
            if part=='Shirt': cls=CLS['vest']
            if female and part=='Trousers':   # her long kameez (or a girl's frock): the kameez colour, split at the hips to move with each thigh
                cls=CLS['vest']
                if c[1]<hipY+0.15 and abs(c[0])>0.005: cut(pts,nn,sh,[hipY],['torso','legU'+sd],cls,piv); continue
                addtri((pts-piv['torso'])*K,nn,sh,SEG['torso'],cls); continue
            if female and part=='Skin' and c[1]<hipY:  # bare legs become a baggy shalwar down to the ankles
                ax=(1 if sd=='+' else -1)*hipX; pts=pts.copy(); pts[:,0]=ax+(pts[:,0]-ax)*1.6; pts[:,2]=pts[:,2]*1.6
                cut(pts,nn,sh,[hipY,kneeY],['torso','legU'+sd,'legL'+sd],CLS['Trousers'],piv); continue
            if part in legParts and c[1]<hipY+0.15 and abs(c[0])>0.005: cut(pts,nn,sh,[hipY,kneeY],['torso','legU'+sd,'legL'+sd],cls,piv); continue
            addtri((pts-piv['torso'])*K,nn,sh,SEG['torso'],cls)
    def box(x0,x1,y0,y1,z0,z1,seg,cls,piv0=None):
        P8=np.array([[x,y,z] for x in (x0,x1) for y in (y0,y1) for z in (z0,z1)])
        if piv0 is not None: P8=P8-piv0
        for f,nrm in (((0,1,3,2),(-1,0,0)),((4,6,7,5),(1,0,0)),((0,4,5,1),(0,-1,0)),((2,3,7,6),(0,1,0)),((0,2,6,4),(0,0,-1)),((1,5,7,3),(0,0,1))):
            for tri in ((f[0],f[1],f[2]),(f[0],f[2],f[3])):
                addtri(P8[list(tri)]*K,np.array([nrm]*3,float),np.ones(3),SEG[seg],cls)
    if female:  # 'lap': shown only while she sits, the kameez lying closed over her lap and falling over the knees
        l1m=hipY-kneeY; w=hipX+0.09
        box(-w,w,0.03,0.09,-0.04,l1m+0.07,'lap',CLS['vest'])
        box(-w,w,-0.28,0.09,l1m+0.06,l1m+0.1,'lap',CLS['vest'])
    # head bounds for the cap, beard and veil
    hair=[p for p in ref if p['part']=='Hair']; hs=[p for p in ref if p['part']=='Skin' and p['y0']>neckY-0.05 and abs(p['cx'])<0.05 and p['y1']-p['y0']>0.15]
    top=max(p['y1'] for p in hair); hw=max(max(abs(p['x0']),abs(p['x1'])) for p in hs); face=hs[0]; hairW=max(max(-p['x0'],p['x1']) for p in hair)
    hz0=min(p['z0'] for p in hs); hz1=max(p['z1'] for p in hs); chin=face['y0']
    def ring(r,y,nseg=10,z=0,sx=1,sz=1): return [np.array([np.sin(a)*r*sx, y, np.cos(a)*r*sz+z]) for a in np.linspace(0,2*np.pi,nseg+1)[:-1]]
    def lathe(prof,seg,cls,nseg=10,zc=0,sz=1,openAbove=None):
        rings=[ring(r,y,nseg,zc,1,sz) for r,y in prof]
        for a in range(len(rings)-1):
            for i in range(nseg):
                j=(i+1)%nseg; q=[rings[a][i],rings[a][j],rings[a+1][j],rings[a+1][i]]
                mid=(i+0.5)/nseg*2*np.pi; mid=min(mid,2*np.pi-mid)
                if openAbove is not None and min(prof[a][1],prof[a+1][1])>=openAbove-1e-6 and mid<1.0: continue  # the face stays open
                for tri in ((0,1,2),(0,2,3)):
                    pts=np.array([q[x] for x in tri]); nrm=np.cross(pts[1]-pts[0],pts[2]-pts[0]); nrm/=np.linalg.norm(nrm)+1e-9
                    c=np.array([0,pts[:,1].mean(),zc]); 
                    if np.dot(nrm,pts.mean(0)-c)<0: pts=pts[[0,2,1]]; nrm=-nrm
                    addtri((pts-piv['head'])*K,np.array([nrm]*3),np.ones(3),SEG[seg],CLS[cls] if cls in CLS else cls)
    zc=(hz0+hz1)/2; rz=(hz1-hz0)/2/hw
    if 'cap' in extras: lathe([(hairW*0.98,top-0.07),(hairW*1.08,top-0.05),(hairW*1.05,top+0.005),(hairW*0.8,top+0.03),(0.001,top+0.035)],'cap','cap',12,zc,rz)
    if 'beard' in extras: lathe([(hw*0.55,chin+0.07),(hw*0.85,chin+0.05),(hw*0.7,chin),(hw*0.3,chin-0.03),(0.001,chin-0.035)],'beard',CLS['Hair'],10,zc+0.02,rz)
    if 'hardhat' in extras: lathe([(hairW*1.28,top-0.075),(hairW*1.3,top-0.06),(hairW*1.08,top-0.055),(hairW*1.04,top+0.0),(hairW*0.78,top+0.06),(0.001,top+0.08)],'hardhat','cap',12,zc,rz)  # a builder's hard hat
    if 'peak' in extras:  # a peaked cap (police, army): crown, band and a visor at the front
        lathe([(hairW*1.0,top-0.07),(hairW*1.03,top+0.0),(hairW*1.12,top+0.035),(0.001,top+0.045)],'peak','cap',12,zc,rz)
        box(-hairW*0.78,hairW*0.78,top-0.06,top-0.045,hz1-0.02,hz1+0.07,'peak',CLS['cap'],piv['head'])
    if 'veil' in extras: lathe([(0.001,top+0.03),(hairW*0.85,top+0.012),(hairW*1.1,top-0.08),(hairW*1.12,chin+0.03),(max(hairW*0.85,armX*0.8),neckY-0.02),(armX*1.05,neckY-0.12),(armX*1.12,neckY-0.32)],'veil','veil',12,zc-0.02,rz*1.1,openAbove=chin+0.03)
    dims=dict(hipX=hipX*K,hipY=hipY*K,l1=(hipY-kneeY)*K,l2=kneeY*K,shX=shX*K,shDY=(shY-hipY)*K,a1=(shY-elbowY)*K,a2=(elbowY-wristY)*K,neckDY=(neckY-hipY)*K,top=top*K)
    return np.array(V,np.float32),np.array(Nn,np.float32),np.array(Sh,np.float32),np.array(Sg,np.float32),np.array(Cl,np.float32),np.array(I,np.uint32),dims
EXTRA={'man':['cap','beard','hardhat','peak'],'woman':['veil'],'girl':['veil'],'boy':['cap'],'old_man':['cap','beard'],'old_woman':['veil']}
if __name__=='__main__':
    out=bytearray(); meta={'segments':SEG,'classes':CLS,'scale':K,'variants':{}}
    for n in ['man','woman','boy','girl','old_man','old_woman']:
        V,N,S,G,C,I,d=build(n,EXTRA[n])
        # weld identical vertices
        key=np.concatenate([V,N,S[:,None],G[:,None],C[:,None]],1); u,idx,inv=np.unique(np.round(key,5),axis=0,return_index=True,return_inverse=True)
        V,N,S,G,C=V[idx],N[idx],S[idx],G[idx],C[idx]; I=inv.ravel()[I]
        ent={'dims':{k:round(float(v),4) for k,v in d.items()},'verts':len(V),'tris':len(I)}
        for name,arr in (('pos',V),('nrm',N),('shade',S),('seg',G),('cls',C)):
            while len(out)%4: out.append(0)
            ent[name]=len(out); out.extend(arr.astype('<f4').tobytes())
        while len(out)%4: out.append(0)
        ent['index']=len(out); out.extend(I.astype('<u2').ravel().tobytes())
        meta['variants'][n]=ent; print(n,ent['verts'],'verts',ent['tris'],'tris',ent['dims'])
    open('/tmp/people/people.bin','wb').write(bytes(out)); json.dump(meta,open('/tmp/people/people.json','w'),indent=1); print(len(out)//1024,'KB')
