from build import *
TX=A+'textures/'
@lru_cache(None)
def img(n): return Image.open(TX+n).convert('RGBA')
def arr(im): return np.asarray(im).astype(np.float32)/255
def pil(a): return Image.fromarray((np.clip(a,0,1)*255+.5).astype('u1'))
class Part:
    """verts P (rest space), W (15), faces as list of (vertex ids, uv ids), uv, image RGBA, prio = texel density, kind"""
    def __init__(s,name,P,W,F,FU,uv,im,prio=1,kind='cloth',two=False,nrm=None,morph=None): s.morph=morph; s.__dict__.update(name=name,P=P,W=W,F=F,FU=FU,uv=uv,im=im,prio=prio,kind=kind,two=two,nrm=nrm)
def tris(F,FU):
    T,U=[],[]
    for f,u in zip(F,FU):
        for k in range(1,len(f)-1): T.append((f[0],f[k],f[k+1])); U.append((u[0],u[k],u[k+1]))
    return np.array(T),np.array(U)
def islands(U,n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    r=np.r_[U[:,0],U[:,1]]; c=np.r_[U[:,1],U[:,2]]; _,l=connected_components(coo_matrix((np.ones(len(r)),(r,c)),(n,n)),False); return l[U[:,0]]
def assemble(parts,size=1024,pad=3):
    """bake all parts into one atlas; returns dict of flat triangle soup with shared vertices"""
    rects=[]; data=[]
    for pi,p in enumerate(parts):
        T,U=tris(p.F,p.FU); keep=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]); T,U=T[keep],U[keep]; lab=islands(U,len(p.uv)); data.append((T,U))
        w,h=p.im.size
        for l in np.unique(lab):
            q=lab==l; uv=p.uv[U[q]]*[w,h]; uv[...,1]=h-uv[...,1]; a=uv[:,1]-uv[:,0]; b=uv[:,2]-uv[:,0]; au=np.abs(a[:,0]*b[:,1]-a[:,1]*b[:,0]).sum()/2; X=p.P[T[q]]; aw=np.linalg.norm(np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]),axis=1).sum()/2
            if au<1e-9 or aw<1e-10: au,aw=max(au,1),max(aw,1e-7)
            mn,mx=uv.reshape(-1,2).min(0),uv.reshape(-1,2).max(0); pr=p.prio(X.reshape(-1,3).mean(0)) if callable(p.prio) else p.prio
            rects.append(dict(p=pi,q=np.where(q)[0],mn=mn,mx=mx,k=pr*np.sqrt(aw/au)))
    def place(D):
        R=[]; 
        for r in rects: 
            k=min(r['k']*D,1.6); wh=np.ceil((r['mx']-r['mn'])*k).astype(int)+2*pad+1; R.append((wh[0],wh[1],k,False) if wh[0]<=wh[1] or wh[1]<24 else (wh[1],wh[0],k,True))
        order=sorted(range(len(R)),key=lambda i:(-R[i][1],-R[i][0])); sky=np.zeros(size,int); pos=[None]*len(R)
        for i in order:
            w,h=R[i][:2]
            if w>size: return None
            best=None
            from scipy.ndimage import maximum_filter1d
            m=maximum_filter1d(sky,w,origin=-(w//2) if w>1 else 0)[:size-w+1]; x=int(np.argmin(m)); best=(x,int(sky[x:x+w].max()))
            if best[1]+h>size: return None
            pos[i]=best; sky[best[0]:best[0]+w]=best[1]+h
        return R,pos
    lo,hi=50,6000
    for _ in range(16):
        m=(lo+hi)/2
        if place(m): lo=m
        else: hi=m
    R,pos=place(lo); col=Image.new('RGBA',(size,size),(40,30,26,0)); nrm=Image.new('RGB',(size,size),(128,128,255)); newuv=[np.zeros((len(d[1]),3,2)) for d in data]
    for r,(w,h,k,turn),(x,y) in zip(rects,R,pos):
        if turn: w,h=h,w
        p=parts[r['p']]; T,U=data[r['p']]; W,H=p.im.size; uv=p.uv[U[r['q']]]*[W,H]; uv[...,1]=H-uv[...,1]; o=r['mn']-pad/k; loc=(uv-o)*k; L2=np.stack([loc[...,1],w-loc[...,0]],-1) if turn else loc; newuv[r['p']][r['q']]=(L2+[x,y])/size
        box=(o[0],o[1],o[0]+w/k,o[1]+h/k)
        def grab(im,fill): return im.transform((w*2,h*2),Image.EXTENT,box,Image.BICUBIC).resize((w,h),Image.BOX) if k>.5 else im.resize((w,h),Image.BOX,box=tuple(np.clip(box,0,[W,H,W,H]))) if min(box)>=0 and box[2]<=W and box[3]<=H else im.transform((w*4,h*4),Image.EXTENT,box,Image.BILINEAR).resize((w,h),Image.BOX)
        ci=grab(p.im,None); mk=Image.new('L',(w,h),0); d=ImageDraw.Draw(mk)
        for t in loc: d.polygon([tuple(v) for v in t],fill=255,outline=255)
        mk=mk.filter(ImageFilter.MaxFilter(pad*2+1)); 
        if p.kind!='hair': ci.putalpha(255)
        if turn: ci=ci.transpose(Image.ROTATE_90); mk0=mk; mk=mk.transpose(Image.ROTATE_90)
        col.paste(ci,(x,y),mk)
        if p.nrm is not None: ni=p.nrm.resize(p.im.size) if p.nrm.size!=p.im.size else p.nrm; gi=grab(ni,None).convert('RGB'); 
        if p.nrm is not None:
            if turn: q=np.asarray(gi).astype(int); gi=Image.fromarray(np.dstack([q[...,1],255-q[...,0],q[...,2]]).astype('u1')).transpose(Image.ROTATE_90)
            nrm.paste(gi,(x,y),mk)
    out=dict(P=[],W=[],UV=[],T=[],K=[],PI=[],M=[]); base=0
    for pi,p in enumerate(parts):
        T,U=data[pi]; key={}; idx=np.zeros_like(T); vs=[]; us=[]
        for t in range(len(T)):
            for c in range(3):
                u=newuv[pi][t,c]; kk=(T[t,c],round(u[0]*8192),round(u[1]*8192)); i=key.get(kk)
                if i is None: i=key[kk]=len(vs); vs.append(T[t,c]); us.append(u)
                idx[t,c]=i
        out['P'].append(p.P[vs]); out['W'].append(p.W[vs]); out['UV'].append(us); out['T'].append(idx+base); out['K'].append(np.full(len(vs),['skin','cloth','hair','eye'].index(p.kind if p.kind in('skin','cloth','hair','eye') else 'cloth'))); out['M'].append(np.stack([m[vs] for m in p.morph],1) if p.morph is not None else np.zeros((len(vs),2,3))); out['PI'].append(np.full(len(vs),pi)); base+=len(vs)
    out={k:np.concatenate(v) for k,v in out.items()}; out['density']=lo; return out,col,nrm
