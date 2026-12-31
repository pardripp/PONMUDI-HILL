"""Sculpts animals from muscle and bone volumes (signed distance fields), y up, z forward, metres."""
import numpy as np
from scipy.interpolate import PchipInterpolator as Pch
from skimage import measure
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b+(a-b)*h-k*h*(1-h)
class Body:
    def __init__(s,res): s.res=res*float(__import__('os').environ.get('RES','1')); s.pr=[]; s.sub=[]; s.bones={}; s.eyes=[]
    def add(s,bone,f,box,k,sub=False): (s.sub if sub else s.pr).append((bone,f,np.array(box,float),k))
    def cap(s,bone,a,b,ra,rb=None,k=.04,sx=1.,sub=False):
        a,b=np.array(a,float),np.array(b,float); rb=ra if rb is None else rb; S=np.array([sx,1,1]); a2,b2=a/S,b/S; ab=b2-a2; L=ab@ab+1e-12
        def f(X): p=X/S; t=np.clip(((p-a2)@ab)/L,0,1); return (np.linalg.norm(p-a2-t[...,None]*ab,axis=-1)-(ra+(rb-ra)*t))*min(1,sx)
        r=max(ra,rb)*max(1,sx)+k*2.2/min(1,sx)+.004; s.add(bone,f,[np.minimum(a,b)-r,np.maximum(a,b)+r],k,sub)
    def chain(s,bone,pts,rs,k=.04,sx=1.):
        if isinstance(bone,str) and len(pts)>2 or len(pts)>4: # follow a smooth curve through the joints
            P=np.array(pts,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; from scipy.interpolate import CubicSpline; C=CubicSpline(t,P); r=Pch(t,rs)
            for i in range(len(pts)-1):
                q=np.linspace(t[i],t[i+1],4)
                for a,b in zip(q[:-1],q[1:]): s.cap(bone if isinstance(bone,str) else bone[i],C(a),C(b),float(r(a)),float(r(b)),k,sx)
            return
        for i in range(len(pts)-1): s.cap(bone if isinstance(bone,str) else bone[i],pts[i],pts[i+1],rs[i],rs[i+1],k,sx)
    def ell(s,bone,c,r,k=.04,rot=0,yaw=0,sub=False):
        c,r=np.array(c,float),np.array(r,float); ca,sa=np.cos(rot),np.sin(rot); cy,sy=np.cos(yaw),np.sin(yaw)
        def f(X):
            p=X-c; x=p[...,0]*cy-p[...,2]*sy; zz=p[...,0]*sy+p[...,2]*cy; y=p[...,1]*ca-zz*sa; z=p[...,1]*sa+zz*ca; q=np.stack([x,y,z],-1); a=np.linalg.norm(q/r,axis=-1); b=np.linalg.norm(q/(r*r),axis=-1); return a*(a-1)/np.maximum(b,1e-6)
        R=r.max()+k*3+.004; s.add(bone,f,[c-R,c+R],k,sub)
    def loft(s,bone,org,pitch,st,k=.05,n=2.0):
        """stations [u, centre, half width, up, down(, roundness)] along an axis that starts at org and climbs by pitch"""
        st=np.array([list(q)+[n]*(6-len(q)) for q in st],float); u=st[:,0]; I=[Pch(u,st[:,i]) for i in range(1,6)]; o=np.array(org,float); c,q=np.cos(pitch),np.sin(pitch); u0,u1=u[0],u[-1]
        def f(X):
            p=X-o; U=p[...,2]*c+p[...,1]*q; Vv=-p[...,2]*q+p[...,1]*c; uc=np.clip(U,u0,u1); cv,w,up,dn,e=[g(uc) for g in I]; d=Vv-cv; h=np.where(d>0,up,dn); w=np.maximum(w,1e-3); h=np.maximum(h,1e-3); r=(np.abs(p[...,0]/w)**e+np.abs(d/h)**e)**(1/e); m=np.minimum(w,h); side=(r-1)*np.where(r>1,np.sqrt(w*h),m)*.92; out=np.abs(U-uc); return np.where(out>0,np.hypot(np.maximum(side,0),out)+np.minimum(side,0)*0,side)
        R=st[:,2:5].max()+np.abs(st[:,1]).max()+k*2.2+.004; e0,e1=o+[0,q*u0,c*u0],o+[0,q*u1,c*u1]; s.add(bone,f,[np.minimum(e0,e1)-R,np.maximum(e0,e1)+R],k)
        return lambda U,x=0,v=None,side=None:o+np.array([x,q*U+c*v,c*U-q*v])
    def field(s,X,flat=True):
        D=np.full(X.shape[:-1],.5); sh=X.shape[:-1]; F=X.reshape(-1,3); d=D.reshape(-1)
        for b,f,box,k in s.pr:
            m=np.where(((F>=box[0])&(F<=box[1])).all(1))[0]
            if len(m): d[m]=smin(f(F[m]),d[m],k)
        for b,f,box,k in s.sub:
            m=np.where(((F>=box[0])&(F<=box[1])).all(1))[0]
            if len(m): d[m]=-smin(f(F[m]),-d[m],k)
        d=-smin(-d,F[:,1]-.001,.012) # stand flat on the ground
        return d.reshape(sh)
    def mesh(s):
        lo=np.min([p[2][0] for p in s.pr],0)-.02; hi=np.max([p[2][1] for p in s.pr],0)+.02; lo[0]=-s.res*2; ax=[np.arange(lo[i],hi[i]+s.res,s.res) for i in range(3)]; shp=[len(a) for a in ax]; D=np.zeros(shp,np.float32); step=24
        for i in range(0,shp[0],step):
            G=np.stack(np.meshgrid(ax[0][i:i+step],ax[1],ax[2],indexing='ij'),-1); G2=G.copy(); G2[...,0]=np.abs(G2[...,0]); D[i:i+step]=s.field(G2)
        # mirror into a full field so there is no seam down the middle
        full=np.concatenate([D[4:][::-1],D[2:]],0) if False else None
        x0=ax[0]; pos=D[2:]; xs=x0[2:]; F=np.concatenate([pos[1:][::-1],pos],0); V,T,_,_=measure.marching_cubes(F,0); V=V*s.res; V[:,0]-=(len(pos)-1)*s.res; V[:,1]+=ax[1][0]; V[:,2]+=ax[2][0]; T=T.copy()
        # keep the largest piece
        from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        _,l=connected_components(coo_matrix((np.ones(len(T)*2),(np.r_[T[:,0],T[:,1]],np.r_[T[:,1],T[:,2]])),(len(V),len(V))),False); big=np.argmax(np.bincount(l)); T=T[l[T[:,0]]==big]; u=np.unique(T); m=-np.ones(len(V),int); m[u]=np.arange(len(u)); return V[u],m[T]
    def grad(s,P,e=.004):
        f=lambda q:s.field(np.abs(q*[1,0,0])+q*[0,1,1]); return np.stack([f(P+np.eye(3)[i]*e)-f(P-np.eye(3)[i]*e) for i in range(3)],1)/(2*e)
    def weights(s,P,names,sig=.03,smooth=None):
        """how near every bone's own volumes are, turned into soft weights. Sided bones only take their own side"""
        n=len(P); A=np.abs(P*[1,0,0])+P*[0,1,1]; D=np.full((n,len(names)),9.)
        for b,f,box,k in s.pr:
            d=f(A)
            for j,nm in enumerate(names):
                base=nm[:-2] if nm[-2:] in('.L','.R') else nm
                if base!=b: continue
                if nm[-2:] in('.L','.R'): d2=d+np.maximum(0,(-P[:,0] if nm[-1]=='L' else P[:,0]))*3
                else: d2=d
                D[:,j]=np.minimum(D[:,j],d2)
        D-=D.min(1,keepdims=True); W=np.exp(-D/sig); W/=W.sum(1,keepdims=True); return W
def fbm(P,f,oct=3,seed=0):
    """smooth 3D noise, 0 to 1"""
    r=np.random.default_rng(seed); G=r.random((32,32,32)).astype(np.float32); out=0; a=.5; tot=0
    for o in range(oct):
        q=P*f*2**o+seed*7.3; i=np.floor(q).astype(int); t=q-i; t=t*t*(3-2*t); v=0
        for dx in(0,1):
            for dy in(0,1):
                for dz in(0,1): v=v+G[(i[...,0]+dx)%32,(i[...,1]+dy)%32,(i[...,2]+dz)%32]*np.where(dx,t[...,0],1-t[...,0])*np.where(dy,t[...,1],1-t[...,1])*np.where(dz,t[...,2],1-t[...,2])
        out=out+a*v; tot+=a; a*=.5
    return out/tot
