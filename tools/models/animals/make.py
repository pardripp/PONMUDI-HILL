import sys,json,os,time,subprocess; from species import *; import species,xatlas
from PIL import Image
TMP='/tmp/bst%d_'%os.getpid(); HERE=os.path.dirname(os.path.abspath(__file__))+'/'; OUT=os.path.join(HERE,'../../../assets/wild/'); os.makedirs(OUT,exist_ok=True)
NAMES=lambda b:[n+s for n in b.bones for s in(('.L','.R') if n.startswith(('arm','leg','ear')) else ('',))]
def simplify(P,N,T,targets,lock=None):
    A=N.astype('<f4'); js=dict(n=len(P),na=3,weights=[.15,.15,.15],groups=[dict(t=len(T),targets=targets,flags=[])]); open(TMP+'w.bin','wb').write(P.astype('<f4').tobytes()+A.tobytes()+T.astype('<u4').tobytes()); json.dump(js,open(TMP+'w.bin.json','w')); subprocess.check_call(['node',HERE+'../people/simplify.mjs',TMP+'w.bin',TMP+'wo.bin']); r=json.load(open(TMP+'wo.bin.json'))[0]; I=np.fromfile(TMP+'wo.bin','<u4').reshape(-1,3); o=0; L=[]
    for c in r: L.append(I[o:o+int(c)]); o+=int(c)
    return L
def raster(U,T,P,N,size):
    """position and normal of every texel"""
    pos=np.zeros((size,size,3),np.float32); nor=np.zeros_like(pos); msk=np.zeros((size,size),bool)
    for t in T:
        a,b,c=U[t]*size; x0,x1=int(max(0,min(a[0],b[0],c[0])-1.5)),int(min(size-1,max(a[0],b[0],c[0])+1.5)); y0,y1=int(max(0,min(a[1],b[1],c[1])-1.5)),int(min(size-1,max(a[1],b[1],c[1])+1.5)); d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(d)<1e-9: continue
        X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5); w0=((b[1]-c[1])*(X-c[0])+(c[0]-b[0])*(Y-c[1]))/d; w1=((c[1]-a[1])*(X-c[0])+(a[0]-c[0])*(Y-c[1]))/d; w2=1-w0-w1; m=(w0>-.25)&(w1>-.25)&(w2>-.25); iy,ix=np.where(m); w=np.stack([w0[m],w1[m],w2[m]],1); iy+=y0; ix+=x0; inn=(w>=-.02).all(1); fr=~msk[iy,ix]|inn; iy,ix,w=iy[fr],ix[fr],w[fr]; pos[iy,ix]=w@P[t]; nor[iy,ix]=w@N[t]; msk[iy,ix]=True
    return pos,nor,msk
def make(name,size=1024,tri=(15000,4200,1100),fur=1,strand=(170,24),detail=None,gamma=1.,relief=.0022):
    t0=time.time(); b=getattr(species,name)(); V,T=b.mesh(); N=b.grad(V); N/=np.linalg.norm(N,axis=1,keepdims=True); nm=NAMES(b); print(name,'field',len(V),f'{time.time()-t0:.0f}s',V.min(0).round(2),V.max(0).round(2)); L0,L1,L2=simplify(V,N,T,list(tri))
    u=np.unique(L0); m=np.zeros(len(V),int); m[u]=np.arange(len(u)); P0,N0,T0=V[u],N[u],m[L0]; vm,idx,uv=xatlas.parametrize(P0.astype('f'),T0.astype('u4'),N0.astype('f')); P1,N1=P0[vm],N0[vm]; T1=idx.astype(int); uv=uv*.996+.002
    pos,nor,msk=raster(uv,T1,P1,N1,size); q=pos[msk]; n=nor[msk]; n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-6); col,furm=getattr(species,name+'_coat')(q,n,b.head,b)
    # fur strands: noise pulled out along the lie of the coat (backwards and down)
    d=np.array([0,-.45,-.9])-n*(n@np.array([0,-.45,-.9]))[:,None]; d/=np.maximum(np.linalg.norm(d,axis=1,keepdims=True),1e-6); al=(q*d).sum(1); bi=np.cross(n,d); ac=(q*bi).sum(1); r=np.random.default_rng(1); G=r.random((512,512)); 
    def sm(U,W): i,j=np.floor(U).astype(int),np.floor(W).astype(int); f,g=U-i,W-j; f=f*f*(3-2*f); g=g*g*(3-2*g); return (G[i%512,j%512]*(1-f)+G[(i+1)%512,j%512]*f)*(1-g)+(G[i%512,(j+1)%512]*(1-f)+G[(i+1)%512,(j+1)%512]*f)*g
    wob=fbm(q,6,2,9)*.05; hgt=.6*sm((ac+wob)*strand[0],al*strand[1])+.4*sm((ac+wob)*strand[0]*2.1+9,al*strand[1]*1.7); clump=fbm(q,38,2,3)
    if detail: hgt=getattr(species,detail)(q,n,b)
    ao=np.clip(b.field(np.abs((q+n*.05)*[1,0,0])+(q+n*.05)*[0,1,1])/.05,0,1)*.55+.45; amt=.30 if not detail else .13; col=col*(1-amt*furm[:,None]*(1-hgt)[:,None]*1.0)*(1+.16*(clump-.5)[:,None]*furm[:,None])*ao[:,None]
    C=np.zeros((size,size,3),np.float32); C[msk]=np.clip(col,0,1); Hh=np.full((size,size),.5,np.float32); Hh[msk]=hgt*furm+(1-furm)*.5
    from scipy.ndimage import distance_transform_edt; i=distance_transform_edt(~msk,return_distances=False,return_indices=True); C=C[i[0],i[1]]; Hh=Hh[i[0],i[1]]
    Image.fromarray((np.power(C,gamma)*255).astype('u1')).save(OUT+name+'.webp',quality=86,method=6); tpm=texels_per_metre(uv,T1,P1,size); gy,gx=np.gradient(Hh*relief*tpm); gx,gy=[np.clip(g,-1.6,1.6) for g in(gx,gy)]; nn=np.stack([-gx,-gy,np.ones_like(gx)],-1); nn/=np.linalg.norm(nn,axis=2,keepdims=True); Image.fromarray(np.round(nn*127.5+127.5).astype('u1')).save(OUT+name+'_n.webp',quality=90,method=6); print('  texels/m',round(tpm),'slope',np.abs(gx).mean().round(2))
    W=soften(P1,T1,b.weights(P1,nm),nm,b.bones); L=simplify2(P1,N1,uv,T1,tri); blob=b''; meta=[]
    furv=np.clip(getattr(species,name+'_coat')(P1,N1,b.head,b)[1],0,1)
    for e,r in b.eyes: furv=furv*ss(1.3*r,2.8*r,np.linalg.norm(np.abs(P1*[1,0,0])+P1*[0,1,1]-e,axis=1))
    furv=furv*(.35+.65*ss(.0,.35*V[:,1].max(),P1[:,1]))
    for t in L:
        u=np.unique(t); m=np.zeros(len(P1),int); m[u]=np.arange(len(u)); w=W[u]; o=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); qw=np.round(ww*255).astype(int); qw[:,0]+=255-qw.sum(1); p4=np.zeros((len(u),4),'<i2'); p4[:,:3]=np.round(P1[u]*8000); n4=np.zeros((len(u),4),'i1'); n4[:,:3]=np.round(N1[u]*127); n4[:,3]=np.round(np.clip(furv[u],0,1)*127); off=len(blob); blob+=p4.tobytes()+n4.tobytes()+np.round(uv[u]*65535).astype('<u2').tobytes()+o.astype('u1').tobytes()+qw.astype('u1').tobytes()+m[t].astype('<u2').tobytes(); blob+=b'\0'*((-len(blob))%4); meta.append([off,len(u),int(t.size)])
    open(OUT+name+'.bin','wb').write(blob); J=json.load(open(OUT+'index.json')) if os.path.exists(OUT+'index.json') else {}; f=lambda v:[round(float(x),4) for x in v]
    bones=[]
    for x in nm:
        base=x[:-2] if x[-2:] in('.L','.R') else x; a,c=[np.array(v,float) for v in b.bones[base]]; 
        if x.endswith('.R'): a,c=a*[-1,1,1],c*[-1,1,1]
        bones.append([x,f(a),f(c)])
    json.dump(dict(lod=meta,bones=bones,eyes=[[f(e),r] for e,r in b.eyes],extra=getattr(b,'extra',{})),open(HERE+name+'.meta.json','w')); print('  ',meta,[round(os.path.getsize(OUT+name+x)/1024) for x in('.bin','.webp','_n.webp')],f'{time.time()-t0:.0f}s')
def texels_per_metre(U,T,P,size):
    e,f=U[T[:,1]]-U[T[:,0]],U[T[:,2]]-U[T[:,0]]; a=np.abs(e[:,0]*f[:,1]-e[:,1]*f[:,0]).sum(); A=np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1).sum(); return float(np.sqrt(a/A)*size)
def soften(P,T,W,names,bones=None):
    """let every joint bend over a wide band of skin. Shoulder and thigh muscle follow the leg only gradually on the way down, then weights diffuse along the surface"""
    from scipy.sparse import coo_matrix,diags; W=W.copy(); sp=names.index('spine')
    if bones:
        for i,x in enumerate(names):
            if x[:4] in('armU','legU'):
                a,c=[np.array(v,float)*([-1,1,1] if x.endswith('.R') else 1) for v in bones[x[:4]]]; d=c-a; t=((P-a)@d)/(d@d); r=ss(-.05,1.0,t); W[:,sp]+=W[:,i]*(1-r); W[:,i]*=r
    _,a,q=np.unique(np.round(P*5000),axis=0,return_index=True,return_inverse=True); q=q.ravel(); n=len(a); t=q[T]; e=np.r_[t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]; e=e[e[:,0]!=e[:,1]]; L=np.linalg.norm(P[a][e[:,0]]-P[a][e[:,1]],axis=1); M=coo_matrix((np.r_[L,L],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr(); M=diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1e-9))@M
    w=W[a]; big=[i for i,x in enumerate(names) if x=='spine' or x[:4] in('armU','legU','neck')]; size=np.median(L); H=P[:,1].max(); it=int(min(500,3*(.12*H/size)**2)); k0=1
    for i in range(it): r=np.where(i<it*.03,1.,k0); w=w+(M@w-w)*.7*r; k0=np.clip((w[:,big].sum(1)-.35)/.65,0,1)[:,None]
    w5=np.sort(w,axis=1)[:,-5][:,None]; w=np.maximum(w-w5,0); return (w/w.sum(1,keepdims=True))[q]
def reweight(name):
    b=getattr(species,name)(); nm=NAMES(b); f=OUT+name+'.bin'; B=bytearray(open(f,'rb').read()); J=json.load(open(HERE+name+'.meta.json'))
    for off,n,ni in J['lod']:
        P=np.frombuffer(B,'<i2',n*4,off).reshape(-1,4)[:,:3]/8000.; T=np.frombuffer(B,'<u2',ni,off+n*24).reshape(-1,3).astype(int); w=soften(P,T,b.weights(P,nm),nm,b.bones); o=np.argsort(-w,axis=1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=ww.sum(1,keepdims=True); qw=np.round(ww*255).astype(int); qw[:,0]+=255-qw.sum(1); B[off+n*16:off+n*20]=o.astype('u1').tobytes(); B[off+n*20:off+n*24]=qw.astype('u1').tobytes()
    open(f,'wb').write(B); print(name,'reweighted')
def merge():
    import glob; json.dump({os.path.basename(f)[:-10]:json.load(open(f)) for f in sorted(glob.glob(HERE+'*.meta.json'))},open(OUT+'index.json','w'))
def simplify2(P,N,U,T,targets):
    A=np.c_[N,U].astype('<f4'); js=dict(n=len(P),na=5,weights=[.12,.12,.12,.6,.6],groups=[dict(t=len(T),targets=[len(T)]+list(targets[1:]),flags=[])]); open(TMP+'w.bin','wb').write(P.astype('<f4').tobytes()+A.tobytes()+T.astype('<u4').tobytes()); json.dump(js,open(TMP+'w.bin.json','w')); subprocess.check_call(['node',HERE+'../people/simplify.mjs',TMP+'w.bin',TMP+'wo.bin']); r=json.load(open(TMP+'wo.bin.json'))[0]; I=np.fromfile(TMP+'wo.bin','<u4').reshape(-1,3); o=0; L=[]
    for c in r: L.append(I[o:o+int(c)]); o+=int(c)
    return L
if __name__=='__main__':
    K=json.loads(open(HERE+'opts.json').read()) if os.path.exists(HERE+'opts.json') else {}
    for n in sys.argv[1:]: make(n,**K.get(n,{}))
    merge()
