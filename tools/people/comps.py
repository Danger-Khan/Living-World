import sys; sys.path.insert(0,'/tmp/people'); from lib import load
import numpy as np
def comps(P,I):
    # weld by position then union-find over triangles
    key=np.round(P,4); _,inv=np.unique(key,axis=0,return_inverse=True); inv=inv.ravel()
    par=list(range(inv.max()+1))
    def f(a):
        while par[a]!=a: par[a]=par[par[a]]; a=par[a]
        return a
    for t in I:
        a,b,c=f(inv[t[0]]),f(inv[t[1]]),f(inv[t[2]]); par[b]=a; par[f(c)]=a
    lab=np.array([f(inv[t[0]]) for t in I]); return lab
if __name__=='__main__':
    for n in sys.argv[1:]:
        print('==',n)
        for k,(P,N,C,I) in load(f'/tmp/people/{n}.s.glb').items():
            lab=comps(P,I); u=np.unique(lab)
            out=[]
            for l in u:
                V=P[I[lab==l].ravel()]; out.append((V[:,1].min(), f"[{(lab==l).sum()}t x{V[:,0].min():.2f}..{V[:,0].max():.2f} y{V[:,1].min():.2f}..{V[:,1].max():.2f}]"))
            out.sort(); print(' ',k,len(u),' '.join(o[1] for o in out)[:700])
