import gzip,json,struct,numpy as np
import os
A=os.environ.get('MAKEHUMAN_DATA','data')+'/' # the assets folder of the npm package ara3d-data 1.4.0
T={'Float32Array':'<f4','Uint32Array':'<u4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1'}
def pack(f):
    b=gzip.decompress(open(A+f,'rb').read()); n=struct.unpack('<I',b[4:8])[0]; h=json.loads(b[8:8+n]); o=8+n; o+=(-o)%4
    return h['meta'],{a['name']:np.frombuffer(b,T[a['type']],a['length'],o+a['offset']) for a in h['arrays']}
from PIL import Image,ImageDraw,ImageFilter
from functools import lru_cache
BM,BA=pack('base.pack'); V0=BA['positions'].reshape(-1,3).astype(float); BF=BA['faceVerts'].reshape(-1,4); BFU=BA['faceUVs'].reshape(-1,4); BUV=BA['uvs'].reshape(-1,2)
BONES=[b['name'] for b in BM['bones']]; NV=len(V0)
W0=np.zeros((NV,len(BONES))); 
for i in range(NV):
    a,b=BA['wOff'][i],BA['wOff'][i+1]; np.add.at(W0[i],BA['wBone'][a:b],BA['wVal'][a:b])
W0/=np.maximum(W0.sum(1,keepdims=True),1e-9)
TM,TA=pack('targets.pack')
@lru_cache(None)
def target(n):
    o,c,s=TM['targets'][n]; sl=slice(o,o+c); idx=np.cumsum(TA['idx'][sl].astype(int)); f=lambda k:(TA[k+'lo'][sl].astype(int)|(TA[k+'hi'][sl].astype(int)<<8)).astype('u2').astype('i2')*s
    return idx,np.cumsum(np.stack([f('x'),f('y'),f('z')],1),0)
def names(p): return [k for k in TM['targets'] if p in k]
def macro(gender='male',age=.35,muscle=.5,weight=.5,height=.5,race=(.35,.25,.4),extra={}):
    """age 0 = 25 years, 1 = 85. race = african, asian, caucasian"""
    V=V0.copy(); T={}
    A={'young':1-age,'old':age}; M={'minmuscle':max(0,1-2*muscle),'averagemuscle':1-abs(2*muscle-1),'maxmuscle':max(0,2*muscle-1)}; W={'minweight':max(0,1-2*weight),'averageweight':1-abs(2*weight-1),'maxweight':max(0,2*weight-1)}
    for a,x in A.items():
        for r,y in zip(('african','asian','caucasian'),race): T[f'macrodetails/{r}-{gender}-{a}']=x*y
        for m,y in M.items():
            for w,z in W.items(): T[f'macrodetails/universal-{gender}-{a}-{m}-{w}']=x*y*z
            for w,z in W.items():
                h='maxheight' if height>.5 else 'minheight'; T[f'macrodetails/height/{gender}-{a}-{m}-{w}-{h}']=x*y*z*abs(2*height-1)
    T.update(extra); miss=[]
    for n,w in T.items():
        if abs(w)<1e-4: continue
        if n not in TM['targets']: miss.append(n); continue
        i,d=target(n); V[i]+=w*d
    if miss: print('missing',miss[:4],len(miss))
    return V
def joint(V,n): return V[BM['joints'][n]].mean(0)
class Proxy:
    def __init__(s,f):
        s.meta,a=pack('proxies/'+f+'.pack'); n=s.meta['vertexCount']; s.ref=a['refs'].reshape(n,3); s.w=a['weights'].reshape(n,3); s.off=a['offsets'].reshape(n,3); s.uv=a['uvs'].reshape(-1,2); s.dele=a['deleteVerts']; s.mat=s.meta.get('material')
        fs=a['faceSizes']; k=np.concatenate([[0],np.cumsum(fs.astype(int))]).astype(int); s.F=[a['faceVerts'][k[i]:k[i+1]] for i in range(len(fs))]; s.FU=[a['faceUVs'][k[i]:k[i+1]] for i in range(len(fs))]
    def fit(s,V):
        sc=[abs(V[a][x]-V[b][x])/d for x,(a,b,d) in enumerate(s.meta['scale'])]; return (V[s.ref]*s.w[...,None]).sum(1)+s.off*sc
    def weights(s): 
        w=np.maximum((W0[s.ref]*s.w[...,None]).sum(1),0); return w/w.sum(1,keepdims=True)
