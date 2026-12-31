"""writes assets/people: one .bin per person (3 levels of detail) and the texture atlas"""
import numpy as np,pickle,json,sys,os
from PIL import Image
HERE=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/'; OUT=HERE+'../../../assets/people/'
def normals(P,T,hair):
    k=np.round(P*20000).astype(int); _,inv=np.unique(k,axis=0,return_inverse=True); inv=inv.ravel(); f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); n=np.zeros((inv.max()+1,3)); [np.add.at(n,inv[T[:,i]],f) for i in range(3)]; n=n[inv]; n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
    if hair: c=P-np.array([0,min(1.56,1.56),0]); c[:,1]=np.where(P[:,1]<1.5,0,c[:,1]); c/=np.maximum(np.linalg.norm(c,axis=1,keepdims=True),1e-9); s=np.sign((n*c).sum(1,keepdims=True)); s[s==0]=1; n=n*s*.35+c*.65; n/=np.linalg.norm(n,axis=1,keepdims=True)
    return n
def hairn(P,n):
    c=P-np.array([0,1.56,0]); c[:,1]=np.where(P[:,1]<1.5,0,c[:,1]); c/=np.maximum(np.linalg.norm(c,axis=1,keepdims=True),1e-9); s=np.sign((n*c).sum(1,keepdims=True)); s[s==0]=1; n=n*s*.35+c*.65; return n/np.linalg.norm(n,axis=1,keepdims=True)
def pack(name):
    L=pickle.load(open(HERE+f'out/{name}.pkl','rb')); blob=b''; meta=[]
    for li,(body,hair) in enumerate(L):
        Ps,Ns,Us,Is,Ws,Ts=[],[],[],[],[],[]; base=0; cnt=[]
        Ms=[]
        for j,(P,W,U,K,T,N0,MO) in enumerate((body,hair)):
            N=N0 if j==0 else hairn(P,N0); o=np.argsort(-W,axis=1)[:,:4]; w=np.take_along_axis(W,o,1); w/=w.sum(1,keepdims=True); q=np.round(w*255).astype(int); q[:,0]+=255-q.sum(1); Ps.append(np.round(P*10000)); Ns.append(np.round(N*127)); Us.append(np.clip(np.round(U*65535),0,65535)); Is.append(o); Ws.append(q); Ms.append(MO); lw=W[:,3:].sum(1); c=np.where(j==1,3,np.where(lw[T].mean(1)>.5,0,np.where((W[:,2][T].mean(1)>.45),2,1)))*np.ones(len(T),int); Ts+= [T[c==q]+base for q in range(4) if (c==q).any()]; cnt=[a+int((c==q).sum())*3 for q,a in enumerate(cnt or [0]*4)]; base+=len(P)
        P=np.concatenate(Ps).astype('<i2'); n=len(P); Mo=np.concatenate(Ms); assert n<65536
        P4=np.zeros((n,4),'<i2'); P4[:,:3]=P; N4=np.zeros((n,4),'i1'); N4[:,:3]=np.concatenate(Ns); arrs=[P4,N4,np.concatenate(Us).astype('<u2'),np.concatenate(Is).astype('u1'),np.concatenate(Ws).astype('u1'),np.concatenate(Ts).astype('<u2').ravel()]
        if li==0:
            ix=np.where(np.abs(Mo).max((1,2))>2e-4)[0]; pad=np.zeros((len(arrs[-1])%2,),'<u2'); arrs+=[pad,ix.astype('<u4'),np.round(Mo[ix]*10000).astype('<i2')  .ravel()]
        off=len(blob); blob+=b''.join(a.tobytes() for a in arrs); blob+=b'\0'*((-len(blob))%4); meta.append([off,n,*cnt,len(ix) if li==0 else 0])
    open(OUT+name+'.bin','wb').write(blob); Image.open(HERE+f'out/{name}.png').save(OUT+name+'.webp',quality=84,method=6,alpha_quality=70); Image.open(HERE+f'out/{name}_n.png').save(OUT+name+'_n.webp',quality=72,method=6); return dict(lod=meta,kb=[round(os.path.getsize(OUT+name+x)/1024) for x in('.bin','.webp','_n.webp')])
if __name__=='__main__':
    idx=json.load(open(OUT+'index.json')) if os.path.exists(OUT+'index.json') else {}
    for f in sorted(os.listdir(HERE+'out')):
        if f.endswith('.pkl') and (len(sys.argv)<2 or f[:-4] in sys.argv[1:]): idx[f[:-4]]=pack(f[:-4]); print(f[:-4],idx[f[:-4]])
    # one shared sheet for passengers and distant people: 4 x 4 tiles
    names=sorted(idx); sh=Image.new('RGBA',(2048,2048))
    for i,nm in enumerate(names): sh.paste(Image.open(HERE+f'out/{nm}.png').resize((512,512),Image.BOX),((i%4)*512,(i//4)*512)); idx[nm]['tile']=i
    sh.save(OUT+'crowd.webp',quality=82,method=6,alpha_quality=60); json.dump(idx,open(OUT+'index.json','w'))
