import json,struct,io
from PIL import Image
import numpy as np
CT={5126:('f',4),5123:('H',2),5125:('I',4),5121:('B',1)}; NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
NP={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}
def load(src):
    d=open(src,'rb').read(); jl=struct.unpack('<I',d[12:16])[0]; j=json.loads(d[20:20+jl]); bo=20+jl; bl=struct.unpack('<I',d[bo:bo+4])[0]; B=d[bo+8:bo+8+bl]
    def acc(i):
        a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]; n=NC[a['type']]; dt=np.dtype(NP[a['componentType']])
        off=bv.get('byteOffset',0)+a.get('byteOffset',0); st=bv.get('byteStride',dt.itemsize*n)
        raw=np.frombuffer(B,dtype=np.uint8,count=st*(a['count']-1)+dt.itemsize*n,offset=off)
        out=np.lib.stride_tricks.as_strided(raw[:].view(np.uint8),shape=(a['count'],dt.itemsize*n),strides=(st,1)).copy().view(dt).reshape(a['count'],n).astype(np.float64)
        if a.get('normalized'): out/= {5121:255,5123:65535}[a['componentType']]
        return out
    def tex(ti):
        im=j['images'][j['textures'][ti]['source']]; bv=j['bufferViews'][im['bufferView']]
        img=Image.open(io.BytesIO(B[bv.get('byteOffset',0):bv.get('byteOffset',0)+bv['byteLength']])).convert('RGB')
        a=np.asarray(img,dtype=np.float64)/255; return np.where(a<=0.04045,a/12.92,((a+0.055)/1.055)**2.4)
    parts={}
    for nd in j['nodes']:
        if 'mesh' not in nd: continue
        for p in j['meshes'][nd['mesh']]['primitives']:
            m=j['materials'][p.get('material',0)]
            P=acc(p['attributes']['POSITION']); N=acc(p['attributes']['NORMAL']); I=acc(p['indices']).astype(np.int64).ravel() if 'indices' in p else np.arange(len(P))
            C=acc(p['attributes']['COLOR_0'])[:,:3] if 'COLOR_0' in p['attributes'] else np.ones((len(P),3))
            pb=m.get('pbrMetallicRoughness',{}); f=np.array(pb.get('baseColorFactor',[1,1,1,1])[:3])
            if 'baseColorTexture' in pb:
                T=tex(pb['baseColorTexture']['index'])
                if 'TEXCOORD_0' in p['attributes']:
                    uv=acc(p['attributes']['TEXCOORD_0']); h,w,_=T.shape
                    if 'KHR_texture_transform' in str(pb['baseColorTexture']): pass
                    u=np.clip((uv[:,0]%1)*w,0,w-1).astype(int); v=np.clip((uv[:,1]%1)*h,0,h-1).astype(int)
                    C=C*T[v,u]
                else: C=C*T.reshape(-1,3).mean(0)
            C=C*f
            for k in ('translation','scale','rotation','matrix'):
                if k in nd: print('XFORM',nd['name'],k,nd[k])
            parts[nd['name']]=(P,N,C,I.reshape(-1,3))
    return parts
