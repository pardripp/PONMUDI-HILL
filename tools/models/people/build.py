from mh import *
import colorsys
RB=['pelvis','chest','head','armL','armR','foreL','foreR','handL','handR','thighL','thighR','shinL','shinR','footL','footR']; RI={k:i for i,k in enumerate(RB)}
SHJ=np.array([.18,1.345,-.005]); EL=1.085; WR=.835; HIP=np.array([.095,.9,0]); KN=.48; AN=.085; WA=1.08; NK=1.45
def side(n): return n[-1] if n[-2:] in('.L','.R') else ''
def rmap(n):
    s=side(n); b=n.split('.')[0]
    if b in('root','spine05'): return {'pelvis':1}
    if b=='pelvis': return {'pelvis':1}
    if b=='spine04': return {'pelvis':.55,'chest':.45}
    if b in('spine03','spine02','spine01','clavicle','breast','shoulder01'): return {'chest':1}
    if b=='neck01': return {'chest':.6,'head':.4}
    if b.startswith('upperarm'): return {'arm'+s:1}
    if b.startswith('lowerarm'): return {'fore'+s:1}
    if b.startswith(('wrist','metacarpal','finger')): return {'hand'+s:1}
    if b.startswith('upperleg'): return {'thigh'+s:1}
    if b.startswith('lowerleg'): return {'shin'+s:1}
    if b.startswith(('foot','toe')): return {'foot'+s:1}
    return {'head':1}
MAPM=np.zeros((len(BONES),15))
for i,n in enumerate(BONES):
    for k,w in rmap(n).items(): MAPM[i,RI[k]]=w
unit=lambda v:v/np.linalg.norm(v)
def rot_to(a,b):
    a,b=unit(a),unit(b); v=np.cross(a,b); c=a@b
    if c>1-1e-9: return np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def axang(ax,t):
    ax=unit(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
class Refit:
    """Maps a MakeHuman body in its own pose onto the game skeleton standing with arms down"""
    def __init__(s,V,grip=True,curl=None):
        J=lambda n,e='head':joint(V,n+'____'+e); s.grip=grip
        top=V[:13380,1].max(); bot=V[:13380,1].min(); s.sc=1.70/(top-bot)
        s.fk={}  # finger curls
        for S in 'LR':
            kn=[J(f'finger{k}-1.{S}') for k in range(1,6)]; w=J(f'wrist.{S}'); fwd=unit(kn[2]-w); acr=unit(kn[1]-kn[4]); back=unit(np.cross(fwd,acr))*(1 if S=='R' else -1)
            # back must point away from the palm: thumb lies towards the palm side
            if back@(J(f'finger1-3.{S}')-(kn[1]+kn[2])/2)>0: back=-back
            s.fk[S+'frame']=(w,fwd,back,unit(kn[1]-kn[4]))
            for k in range(1,6):
                M=np.eye(4); 
                for q in range(1,4):
                    h=J(f'finger{k}-{q}.{S}'); 
                    if k==1: ang=np.radians(([12,26,30] if grip else [4,8,10])[q-1]); d=unit(J(f'finger1-{q}.{S}','tail')-h); ax=np.cross(d,unit(kn[4]-kn[0]))
                    else: ang=np.radians(([52,74,42] if grip else [[0,0,0],[10,18,10],[14,20,12],[17,23,13],[20,26,14]][k-1])[q-1]); ax=np.cross(unit(kn[k-1]-w),-back)
                    ax=unit(ax); R=np.eye(4); R[:3,:3]=axang(ax,ang); R[:3,3]=h-R[:3,:3]@h; M=M@R; s.fk[f'finger{k}-{q}.{S}']=M
        for S,sg in(('L',1),('R',-1)):
            c=J('clavicle.'+S); R=np.eye(4); R[:3,:3]=axang(np.array([0,0,1.]),-sg*np.radians(9)); R[:3,3]=c-R[:3,:3]@c; s.fk['shrug'+S]=R
        J0=J
        def J(n,e='head'):
            q=J0(n,e); S=n[-1]
            return (s.fk['shrug'+S]@np.append(q,1))[:3] if n[-2:] in('.L','.R') and n.startswith(('upperarm','lowerarm','wrist','finger','metacarpal')) else q
        k=s.sc; hipm=(J('upperleg01.L')+J('upperleg01.R'))/2; nk=J('neck01'); shy=J('upperarm01.L')[1]
        ky=(1.345-.9)/((shy-hipm[1])); M={}
        def aff(R,a,b): m=np.eye(4); m[:3,:3]=R; m[:3,3]=b-R@a; return m
        M['pelvis']=M['chest']=aff(np.diag([k,ky,k]),hipm,np.array([0,.9,0]))
        n1=(M['chest']@np.append(nk,1))[:3]; M['head']=aff(np.eye(3)*k,nk,np.array([0,NK-.01,n1[2]]))
        s.tw={}
        for S,sg in(('L',1),('R',-1)):
            def seg(a,b,A,B):
                d=unit(b-a); st=np.linalg.norm(B-A)/np.linalg.norm(b-a); return aff(rot_to(b-a,B-A)@(np.eye(3)*k+(st-k)*np.outer(d,d)),a,A)
            sh,el,wr=J('upperarm01.'+S),J('lowerarm01.'+S),J('wrist.'+S); X=np.array([sg,1,1]); Sh,E,W=SHJ*X,np.array([sg*.18,EL,0]),np.array([sg*.18,WR,0])
            M['arm'+S]=seg(sh,el,Sh,E); M['fore'+S]=seg(el,wr,E,W); hp,kn,an=J('upperleg01.'+S),J('lowerleg01.'+S),J('foot.'+S); H,K,Ak=HIP*X,np.array([sg*.095,KN,0]),np.array([sg*.095,AN,0]); M['thigh'+S]=seg(hp,kn,H,K); M['shin'+S]=seg(kn,an,K,Ak)
            toe=J('toe3-1.'+S)-an; toe[1]=0; M['foot'+S]=aff(rot_to(toe,np.array([sg*.06,0,1.]))*k,an,Ak); f=M['foot'+S]; 
            sole=V[:13380][W0[:13380][:,[BONES.index('foot.'+S)]].sum(1)>.5]; f[1,3]-=(sole@f[:3,:3].T+f[:3,3])[:,1].min()-.004
            w,fw,bk,_=s.fk[S+'frame']; Rs=s.fk['shrug'+S][:3,:3]; fw,bk=Rs@fw,Rs@bk; bk=unit(bk-fw*(bk@fw)); src=np.stack([np.cross(bk,fw),bk,fw],1); tb=np.array([0,0,1.]) if grip else np.array([sg*1.,0,.25]); tb=unit(tb); tf=np.array([0,-1.,0]); dst=np.stack([np.cross(tb,tf),tb,tf],1); M['hand'+S]=aff(dst@src.T*k,wr,W)
            n0=M['fore'+S][:3,:3]@bk; n0=unit(n0*[1,0,1]); s.tw[S]=np.arctan2(np.cross(n0,tb)[1],n0@tb)
        s.M=M
    def __call__(s,P,W):
        """P in body space, W weights over body bones -> rest-pose metres, weights over 15 bones"""
        n=len(P); H=np.c_[P,np.ones(n)]; Q=np.zeros((n,4)); tot=np.zeros(n)
        for f,M in s.fk.items():
            if f.startswith('finger'): w=W[:,BONES.index(f)]; Q+=w[:,None]*(H@M.T); tot+=w
        Q+=(1-tot)[:,None]*H
        for S in 'LR':
            ix=[BONES.index(b+'.'+S) for b in('shoulder01','upperarm01','upperarm02','lowerarm01','lowerarm02','wrist')]+[i for i,b in enumerate(BONES) if b.endswith('.'+S) and b.startswith(('metacarpal','finger'))]; w=W[:,ix].sum(1)+.6*W[:,BONES.index('clavicle.'+S)]; Q=Q*(1-w)[:,None]+w[:,None]*(Q@s.fk['shrug'+S].T)
        R=W@MAPM; R/=R.sum(1,keepdims=True); O=np.zeros((n,3))
        for i,b in enumerate(RB):
            w=R[:,i]
            if w.max()<1e-6: continue
            p=(Q@s.M[b].T)[:,:3]
            if b.startswith('fore'):
                S=b[-1]; sg=1 if S=='L' else -1; t=ss(EL-.03,WR+.02,p[:,1])*0; t=np.clip((EL-.02-p[:,1])/(EL-WR-.03),0,1)*s.tw[S]; x,z=p[:,0]-sg*.18,p[:,2].copy(); c,q=np.cos(t),np.sin(t); p=np.stack([sg*.18+c*x+q*z,p[:,1],-q*x+c*z],1)
            O+=w[:,None]*p
        return O,R
def mush(src,lbs,F,R,it=14):
    """delta mush: where bones blend, keep the original surface detail on a smoothed base"""
    from scipy.sparse import coo_matrix,diags
    n=len(src); e=np.array([(f[i],f[(i+1)%len(f)]) for f in F for i in range(len(f))]); A=coo_matrix((np.ones(len(e)*2),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(n,n)).tocsr(); A.data[:]=1; d=np.maximum(np.asarray(A.sum(1)).ravel(),1); L=diags(1/d)@A
    arm=R[:,3]+R[:,4]; m=np.clip(4*arm*(1-arm)*2.2,0,1); leg=R[:,9]+R[:,10]; m=np.maximum(m,np.clip(4*leg*(1-leg)*1.2,0,.8)); 
    for _ in range(4): m=np.maximum(m,L@m*.95)
    has=d>0; a,b=src.copy(),lbs.copy()
    for _ in range(it): a,b=.5*a+.5*(L@a),.5*b+.5*(L@b)
    nb=np.zeros(n,int); nb[e[:,0]]=e[:,1]
    def fr(X):
        N=np.zeros((n,3)); 
        for f in F: 
            c=np.cross(X[f[1]]-X[f[0]],X[f[2]]-X[f[0]]); N[list(f)]+=c
        N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); t=X[nb]-X; t-=N*(t*N).sum(1,keepdims=True); t/=np.maximum(np.linalg.norm(t,axis=1,keepdims=True),1e-12); return np.stack([t,np.cross(N,t),N],2)
    dl=np.einsum('nji,nj->ni',fr(a),src-a); out=b+np.einsum('nij,nj->ni',fr(b),dl); return lbs*(1-m[:,None])+out*m[:,None]
