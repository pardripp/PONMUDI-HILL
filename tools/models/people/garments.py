from assemble import *
import cloth
def grid(nu,nv,wrap=False):
    F=[]; 
    for j in range(nv-1):
        for i in range(nu-1): a=j*nu+i; F.append((a,a+1,a+nu+1,a+nu))
    return F
def ring(P,y,pad,n=120):
    """body outline at height y as radius over angle (0 = front, + = left)"""
    q=P[np.abs(P[:,1]-y)<.025]; c=np.array([0,(q[:,2].max()+q[:,2].min())/2]); a=np.arctan2(q[:,0],q[:,2]-c[1]); r=np.hypot(q[:,0],q[:,2]-c[1]); th=np.linspace(-np.pi,np.pi,n+1); R=np.zeros(n+1)
    for i,t in enumerate(th): d=np.abs((a-t+np.pi)%(2*np.pi)-np.pi); R[i]=r[d<.22].max() if (d<.22).any() else 0
    R[R==0]=R[R>0].mean(); from scipy.ndimage import gaussian_filter1d; R=gaussian_filter1d(R,2,mode='wrap'); return lambda t:np.interp((t+np.pi)%(2*np.pi)-np.pi,th,R)+pad,c
def skirt(P,colT,top=1.0,hem=.07,turns=1.22,full=1.14,start=-.35,pleats=0,nu=150,nv=44,seed=1,flare=.02,**kw):
    """a cloth wrapped round the waist and left to fall. start = angle of the inner edge"""
    rnd=np.random.default_rng(seed); ph=rnd.uniform(0,6.28,4); body=P; ys=np.linspace(top,hem,nv); out=[]; uv=[]; hipr=None
    maxR=[ring(body,y,.012)[0] for y in np.arange(top,.72,-.03)]
    for j,y in enumerate(ys):
        v=j/(nv-1); Rt,c=ring(body,max(y,.80),.012)
        for i in range(nu):
            u=i/(nu-1); th=start+u*turns*2*np.pi
            r=max(Rt(th),*(f(th) for f in maxR if True)) if y<.8 else Rt(th); r=max(r,.0)+.006*max(0,(u*turns-(turns-1)))*8*(1 if u*turns>1 else 0)*.2+.005*(u*turns>1)
            g=ss(0,.25,v); r+=g*(full-1)*.16*(np.sin(th*7+ph[0])+.6*np.sin(th*11+ph[1])+.5*np.sin(th*4+ph[2]))*.5+flare*v
            if pleats: 
                d=(th+np.pi)%(2*np.pi)-np.pi; w=np.exp(-(d/.42)**4); r+=w*(.012+.03*g)*(1+np.sin(d*pleats))*.75
            out.append((np.sin(th)*r+c[0],y,np.cos(th)*r+c[1])); uv.append((u,1-v))
    out=np.array(out); pin=np.repeat((np.arange(nv)<3)*1.0,nu); F=grid(nu,nv); Q=cloth.drape(out,F,pin,P,colT,**kw); return Q,F,np.array(uv)
def nearest_normals(P,T):
    n=np.zeros_like(P); f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]); [np.add.at(n,T[:,k],f) for k in range(3)]; return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def pallu(P,colT,nu=26,nv=90,width=.42,tail=.75,**kw):
    """saree end: from the right hip across the chest, over the left shoulder, hanging behind"""
    from scipy.spatial import cKDTree; N=nearest_normals(P,colT); tr=cKDTree(P)
    ctrl=np.array([[-.175,.99,-.02],[-.13,1.04,.13],[-.03,1.13,.17],[.05,1.24,.165],[.105,1.36,.11],[.125,1.435,.0],[.12,1.37,-.11],[.12,1.2,-.165],[.12,1.0,-.18],[.12,1.0-tail*.5,-.2],[.12,1.0-tail,-.2]])
    acr=np.array([[0,-1,.1],[.25,-1,0],[.5,-.85,0],[.62,-.7,0],[.8,-.2,.35],[.75,0,.1],[.8,-.1,0],[.95,0,0],[1,0,0],[1,0,0],[1,0,0]],float); acr/=np.linalg.norm(acr,axis=1,keepdims=True); wd=np.array([.3,.42,.42,.38,.27,.23,.3,.4,.44,.46,.47])
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ctrl,axis=0),axis=1))]; from scipy.interpolate import PchipInterpolator as I; s=np.linspace(0,d[-1],nv); C,A2,Wd=I(d,ctrl)(s),I(d,acr)(s),I(d,wd)(s)*width/.42; out=[]; uv=[]
    for j in range(nv):
        for i in range(nu):
            u=i/(nu-1)-.5; p=C[j]+A2[j]*u*Wd[j]; _,k=tr.query(p); h=(p-P[k])@N[k]; p=p+N[k]*max(0,.016+.006*np.sin(u*38)-h) if j<nv*.62 else p; out.append(p); uv.append((i/(nu-1),j/(nv-1)))
    out=np.array(out); pin=np.zeros(nu*nv); pin[:nu*3]=1; sh=np.argmax(C[:,1]); pin[(sh-1)*nu:(sh+2)*nu]=1; F=grid(nu,nv); Q=cloth.drape(out,F,pin,P,colT,**kw); return Q,F,np.array(uv)
def body_weights(Q,P,W,skirt=False,hem=None):
    """skin weights for cloth: nearest body points; for skirts the legs are shared smoothly between left and right"""
    from scipy.spatial import cKDTree; d,i=cKDTree(P).query(Q,k=6); w=(W[i]*(1/(d+.01))[...,None]).sum(1); w/=w.sum(1,keepdims=True)
    if skirt:
        y=Q[:,1]; L=ss(-.13,.13,Q[:,0]); w=np.zeros((len(Q),15)); up=ss(.80,1.0,y); lo=ss(.62,.36,y) if False else 1-ss(.36,.62,y); w[:,0]=up
        for S,m in (('L',L),('R',1-L)): w[:,RI['thigh'+S]]=(1-up)*(1-lo)*m; w[:,RI['shin'+S]]=(1-up)*lo*m
    return w
