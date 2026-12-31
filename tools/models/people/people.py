import sys,json,os,time
from garments import *
from spec import skin_tex,split
from scipy.ndimage import gaussian_filter
RNG=np.random.default_rng
def strokes(im,mask,col,n,ln,seed=1,droop=.35,alpha=170,w=1):
    """hair strokes in skin-map space; down the face is +x"""
    r=RNG(seed); L=Image.new('RGBA',im.size,(0,0,0,0)); d=ImageDraw.Draw(L); ys,xs=np.where(mask>r.random(mask.shape)*.999); 
    if len(xs)==0: return im
    for i in r.integers(0,len(xs),n):
        x,y=xs[i],ys[i]; s=np.sign(y-1054); a=r.normal(0,.35)+droop*s*1.0; l=ln*r.uniform(.6,1.3); c=np.array(col)*r.uniform(.6,1.25); d.line([(x,y),(x+np.cos(a)*l,y+np.sin(a)*l)],fill=(*[int(v) for v in np.clip(c,0,255)],int(alpha*r.uniform(.6,1))),width=w)
    return Image.alpha_composite(im,L)
def face_masks():
    y,x=np.mgrid[0:2048,0:2048].astype(np.float32); dy=np.abs(y-1054)
    lip=((x-1861)/36)**2+(dy/50)**2<1
    mst=np.clip(1-np.abs(x-(1822+dy**2*.0085))/15,0,1)**.5*(dy<54)*np.clip((56-dy)/10,0,1)*(x>1808)
    brd=np.clip((x-(1812+np.clip(118-dy,0,200)*.62))/14,0,1)*np.clip((2010-x-(dy*.25))/25,0,1)*np.clip((150-dy)/18,0,1)*(~lip)*(1-np.clip((44-dy)/10,0,1)*(x<1880)*(x>1800)*0)
    brd=np.where((dy<50)&(x<1888),0,brd)
    return mst*(~lip),brd
MST,BRD=face_masks()
def make_skin(s):
    t=pil(skin_tex(s['skin'],s.get('dark',.42),tuple(s.get('tone',(1.0,.94,.9))))).convert('RGBA'); hc=s.get('haircol',(24,18,15)); r=s.get('seed',1)
    if s['skin'][1]=='male': # everyday stubble shadow
        a=arr(t); k=(BRD*.25+MST*.2)*s.get('stubble',.7); k=gaussian_filter(k,3)[...,None]; a[...,:3]=a[...,:3]*(1-k)+a[...,:3]*np.array([.45,.45,.5])*k; t=pil(a)
    if s.get('moustache'): m=np.clip(MST*s['moustache'],0,1); t=strokes(t,m,hc,5200,13,r,.95,235,2)
    if s.get('beard'): t=strokes(t,np.clip(BRD*s['beard'],0,1),hc,16000,11,r+1,.25,215,2)
    d=ImageDraw.Draw(t)
    if s.get('bindi'): d.ellipse([1664,1049,1674,1059],fill=(*s['bindi'],255))
    if s.get('chandanam'): d.rounded_rectangle([1628,1048,1668,1060],4,fill=(222,190,130,235)); d.ellipse([1655,1051,1662,1057],fill=(170,40,30,255))
    a=arr(t); 
    if s.get('lips'): 
        y,x=np.mgrid[0:2048,0:2048]; m=gaussian_filter(((((x-1861)/30)**2+((y-1054)/42)**2)<1).astype(np.float32),4)[...,None]; a[...,:3]=a[...,:3]*(1-m*s['lips'])+a[...,:3]*np.array([1.18,.72,.72])*m*s['lips']
    return pil(a)
def dye(name,col,pattern=None,gain=1.35):
    im=img(name); a=arr(im); g=a[...,:3]@[.3,.59,.11]; med=np.median(g[g>.05]); g=np.clip(g/med,0,1.6)[...,None]; H,W=g.shape[:2]; c=np.ones((H,W,3),np.float32)*np.array(col)/255
    if pattern is not None: c=pattern(W,H,c)
    return pil(np.dstack([np.clip(c*(g*.85+.15),0,1),np.ones((H,W))]))
def check(cols,step,wid=.3):
    def f(W,H,c):
        y,x=np.mgrid[0:H,0:W]; 
        for i,(cc,o,w) in enumerate(cols):
            m=(((x/step+o)%1)<w)*.5+(((y/step+o)%1)<w)*.5; c=c*(1-m[...,None])+np.array(cc)/255*m[...,None]
        return c.astype(np.float32)
    return f
def stripe(col,step,w): 
    def f(W,H,c): x=np.mgrid[0:H,0:W][1]; m=(((x/step)%1)<w)[...,None]; return (c*(1-m)+np.array(col)/255*m).astype(np.float32)
    return f
def weave(w,h,base,seed=1):
    r=RNG(seed); n=gaussian_filter(r.normal(0,1,(h,w)),(12,1.2))*2.2+gaussian_filter(r.normal(0,1,(h,w)),(1,9))*1.6; return np.ones((h,w,3),np.float32)*np.array(base)/255*(1+.045*n[...,None])
def tex_mundu(w=1400,h=700,base=(236,230,214),band=(196,146,46)):
    a=weave(w,h,base,3); g=np.array(band)/255; 
    for x0,x1 in((8,34),(40,45)): a[:,w-x1:w-x0]=g*(1+.12*np.sin(np.arange(h)*.9))[:,None,None]
    a[h-22:h-6]=g; a[h-28:h-25]=g; return pil(np.dstack([a,np.ones((h,w))]))
def tex_lungi(w=1400,h=700,base=(52,84,128),l1=(225,225,215),l2=(150,44,40)):
    a=weave(w,h,base,4); y,x=np.mgrid[0:h,0:w]; 
    for c,st,of,wd in((l1,56,0,.07),(l2,112,.45,.16),((20,30,50),56,.5,.28)):
        m=(((x/st+of)%1)<wd)*.5+(((y/st+of)%1)<wd)*.5; a=a*(1-m[...,None])+np.array(c)/255*m[...,None]
    return pil(np.dstack([a,np.ones((h,w))]))
def tex_saree(w=1400,h=700,base=(150,30,60),border=(206,160,60),motif=(222,180,90),horiz=False,seed=5):
    a=weave(w,h,base,seed); y,x=np.mgrid[0:h,0:w]; sx,sy=70,64; qx=(x+(y//sy%2)*sx/2)%sx-sx/2; qy=y%sy-sy/2; m=(np.abs(qx)*1.0+np.abs(qy)*.72<9)&~(np.abs(qx)+np.abs(qy)<3.5); a[m]=np.array(motif)/255
    b=np.array(border)/255; 
    def band(t,L): # t distance from hem
        z=(t<L)&(t>6); zz=(np.abs(((x if not horiz else y)/22%1)-.5)*22+np.abs((t-L*.5))<L*.33); return z,zz
    t=(h-1-y) if not horiz else np.minimum(x,w-1-x); z,zz=band(t,54); a[z]=b*.92; a[z&zz]=np.array(base)/255*.8; a[(t<62)&(t>57)]=b
    if horiz: e=h-1-y; p=e<h*.16; a[p]=b*.9; q=p&((np.abs((x/40%1)-.5)*2+np.abs((e/40%1)-.5)*2)<.7); a[q]=np.array(base)/255
    return pil(np.dstack([a,np.ones((h,w))]))
def sel(p,P,W,ymin=None,ymax=None,comp=None):
    fl,_=split(P,p.F,p.FU); k=np.ones(len(p.F),bool)
    if comp is not None:
        ids,ct=np.unique(fl,return_counts=True); k&=np.isin(fl,[i for i in ids if comp(P[np.unique(np.concatenate([p.F[j] for j in np.where(fl==i)[0]]))])])
    if ymin is not None: k&=np.array([P[f][:,1].mean()>=ymin for f in p.F])
    if ymax is not None: k&=np.array([P[f][:,1].mean()<=ymax for f in p.F])
    return [f for f,q in zip(p.F,k) if q],[f for f,q in zip(p.FU,k) if q],np.unique(np.concatenate([f for f,q in zip(p.F,k) if q]))
armw=lambda W:W[:,[RI[k] for k in('armL','armR','foreL','foreR','handL','handR')]].sum(1)
def cut(P,W,F,uv,FU,y):
    """trim a garment to a straight hem at height y (sleeves are left alone)"""
    T,U=tris(F,FU); P,W,uv=list(P),list(W),list(uv); nT,nU=[],[]; memo={}; am=armw(np.array(W))
    def mid(a,b,k,l):
        t=(y-P[a][1])/(P[b][1]-P[a][1]); q=(min(a,b),max(a,b)); 
        if q not in memo: memo[q]=len(P); P.append(P[a]+(P[b]-P[a])*t); W.append(W[a]+(W[b]-W[a])*t)
        uv.append(uv[k]+(uv[l]-uv[k])*t); return memo[q],len(uv)-1
    for t,u in zip(T,U):
        if am[t[am[t].size and slice(None)]].mean()>.5: nT.append(tuple(t)); nU.append(tuple(u)); continue
        up_=[P[i][1]>=y for i in t]
        if all(up_): nT.append(tuple(t)); nU.append(tuple(u)); continue
        if not any(up_): continue
        a,b=[],[]
        for i in range(3):
            j=(i+1)%3
            if up_[i]: a.append(t[i]); b.append(u[i])
            if up_[i]!=up_[j]: m=mid(t[i],t[j],u[i],u[j]); a.append(m[0]); b.append(m[1])
        for i in range(1,len(a)-1): nT.append((a[0],a[i],a[i+1])); nU.append((b[0],b[i],b[i+1]))
    return np.array(P),np.array(W),[np.array(t) for t in nT],np.array(uv),[np.array(t) for t in nU]
def person(s,cache={}):
    V=macro(s['g'],s.get('age',.2),s.get('muscle',.5),s.get('weight',.5),.5,s.get('race',(.28,.27,.45)),s.get('face',{})); rf=Refit(V,s.get('grip',False)); BP,BW=rf(V[:13380],W0[:13380]); BP=mush(V[:13380]*rf.sc,BP,[f for f in BF if f.max()<13380],BW); parts=[]; hide=np.zeros(NV,bool); up=lambda P:P[:,1].mean()>.95; low=lambda P:P[:,1].mean()<.95
    F=BF[(BF<13380).all(1)]; T=np.r_[F[:,[0,1,2]],F[:,[0,2,3]]]
    def prox(n,tx,prio=1,kind='cloth',nr=None,hidey=None,off=0,**kw):
        p=Proxy(n); w=p.weights(); S0=p.fit(V); P,W=rf(S0,w); P=mush(S0*rf.sc,P,p.F,W) if kind=='cloth' else P; cr=kw.pop('crop',None); f,fu,vs=sel(p,P,W,**kw);
        if cr: P,W,f,p.uv,fu=cut(P,W,f,p.uv,fu,cr); vs=np.unique(np.concatenate(f))
        parts.append(Part(n,P,W,f,fu,p.uv,tx,prio,kind,nrm=img(nr).convert('RGB') if nr else None))
        if kind=='cloth':
            d=p.dele[p.dele<13380]; y=BP[d][:,1]; am=armw(BW[d])>.5; av=vs[armw(W[vs])>.5]; bv=vs[armw(W[vs])<=.5]; y0,y1=P[bv][:,1].min(),P[bv][:,1].max(); a0=P[av][:,1].min() if len(av) else 9; hide[d[np.where(am,y>a0+.03,(y>y0+.03 if y0>.3 else y>.0)&(y<y1+.02))]]=1
        return P,vs
    o=s['outfit']; colT=None
    if 'shirt' in o: src,tx=o['shirt']; prox('outfit_'+src,tx,1.05,nr='outfit_'+src+'_normal.jpg',comp=up,crop=o.get('crop'))
    if 'pants' in o: src,tx=o['pants']; prox('outfit_'+src,tx,.9,nr='outfit_'+src+'_normal.jpg',comp=low)
    if 'shoes' in o: prox('shoes_'+o['shoes'],img('outfit_'+o['shoes']+'.jpg'),.9)
    # colliders for cloth: body and shirt without the arms
    arm=lambda W:W[:,[RI[k] for k in('armL','armR','foreL','foreR','handL','handR')]].sum(1)>.35
    def collider(shirt=True):
        Ps,Ts,n=[BP],[T[~arm(BW)[T].any(1)]],len(BP)
        for p in parts:
            if p.kind=='cloth' and p.name.startswith('outfit') and shirt: t,_=tris(p.F,p.FU); Ps.append(p.P); Ts.append(t[~arm(p.W)[t].any(1)]+n); n+=len(p.P)
        P=np.concatenate(Ps); t=np.concatenate(Ts); u=np.unique(t); m=-np.ones(len(P),int); m[u]=np.arange(len(u)); return P[u],m[t]
    def add(n,Q,Fq,uv,tx,skirt_=False,prio=1): parts.append(Part(n,Q,body_weights(Q,BP,BW,skirt_),Fq,Fq,uv,tx,prio,'cloth'))
    for g in o.get('skirts',[]):
        cp,ct=collider(g.get('over',False)); Q,Fq,uv=skirt(cp,ct,**g['a']); add('skirt',Q,Fq,uv,g['tex'],True,.8); y=BP[:,1]; h=g['a'].get('hem',.07); tp=g['a'].get('top',1.0); hide[:13380]|=(y>h+.10)&(y<tp-.05)&~arm(BW)
        if g.get('over') is False:
            pass
    if 'pallu' in o: cp,ct=collider(True); sk=[p for p in parts if p.name=='skirt'][0]; Q,Fq,uv=pallu(np.r_[cp],ct,**o['pallu'].get('a',{})); add('pallu',Q,Fq,uv,o['pallu']['tex'],False,1.0)
    if 'towel' in o:
        cp,ct=collider(True); Q,Fq,uv=pallu(cp,ct,nu=14,nv=70,width=.13,tail=.12,**{}) if False else towel(cp,ct); add('towel',Q,Fq,uv,o['towel'],False,1.0)
    sk=make_skin(s); headprio=lambda c:3.3 if c[1]>1.5 else 1.5 if abs(c[0])>.13 and c[1]>.6 else .9
    # moustache and beard stand off the skin a little
    uvv=np.zeros((13380,2)); uvv[F.ravel()]=BUV[BFU[(BF<13380).all(1)].ravel()]; px=np.clip((uvv*[2048,-2048]+[0,2048]).astype(int),0,2047); N=nearest_normals(BP,T); lift=MST[px[:,1],px[:,0]]*.0042*min(1,s.get('moustache',0))+gaussian_filter(BRD,4)[px[:,1],px[:,0]]*.0035*min(1,s.get('beard',0)); BP2=BP+N*lift[:,None]
    from scipy.spatial import cKDTree
    cl=np.concatenate([p.P[np.unique(np.concatenate(p.F))] for p in parts if p.kind=='cloth']); d,i=cKDTree(cl).query(BP); h=((cl[i]-BP)*N).sum(1); tuck=np.where((d<.03)&(h<.012)&(h>-.02),np.clip(.006-h,0,.02),0)*(1-ss(.0,.0301,d)*.5); BP2=BP2-N*tuck[:,None]
    keep=~hide[F].any(1); FU=BFU[(BF<13380).all(1)]; used=F[keep]; 
    def mv(*n): 
        v=V.copy()
        for a,w in n: i,d=target('expression/units/caucasian/'+a); v[i]+=w*d
        return v
    VB=mv(('eye-left-closure',1),('eye-right-closure',1)); VT=mv(('mouth-open',.55),('mouth-corner-puller',.2)); mor=[rf(v[:13380],W0[:13380])[0]-rf(V[:13380],W0[:13380])[0] for v in(VB,VT)]
    parts.insert(0,Part('body',BP2,BW,list(used),list(FU[keep]),BUV,sk,headprio,'skin',morph=mor))
    ey=Proxy('eyes_low-poly'); P,W=rf(ey.fit(V),ey.weights()); parts.append(Part('eyes',P,W,ey.F,ey.FU,ey.uv,img(s.get('eyes','eyes_darkbrown.png')),5,'eye'))
    hc=np.array(s.get('haircol',(24,18,15)))/255
    def hairtex(n,col):
        a=arr(img(n)); g=a[...,:3]@[.3,.59,.11]; g=g/max(1e-3,np.median(g[a[...,3]>.5])) if (a[...,3]>.5).any() else g; a[...,:3]=np.clip(np.array(col)*(.35+.65*np.clip(g,0,2.2))[...,None],0,1); return pil(a)
    b=Proxy('eyebrows_'+s.get('brow','eyebrow001')); P,W=rf(b.fit(V),b.weights()); parts.append(Part('brow',P+[0,0,.0012],W,b.F,b.FU,b.uv,hairtex(b.mat['diffuse'],hc*.9),4,'hair'))
    l=Proxy('eyelashes_eyelashes0'+('2' if s['g']=='female' else '1')); P,W=rf(l.fit(V),l.weights()); parts.append(Part('lash',P,W,l.F,l.FU,l.uv,hairtex(l.mat['diffuse'],(.03,.02,.02)),4,'hair',morph=[rf(l.fit(VB),l.weights())[0]-P,P*0]))
    if s.get('hair'):
        h=Proxy('hair_'+s['hair']); P,W=rf(h.fit(V),h.weights()); f=[q[:np.unique(q,return_index=True)[1].size] if len(q)==4 and q[2]==q[3] else q for q in h.F]; parts.append(Part('hair',P,W,h.F,h.FU,h.uv,hairtex(h.mat['diffuse'],hc),1.5,'hair'))
    if s.get('jasmine'): parts.append(jasmine(BP,s))
    return parts
def towel(cp,ct):
    """thorthu folded over the left shoulder"""
    nu,nv=12,60; out=[];uv=[]; 
    for j in range(nv):
        t=j/(nv-1)*2-1
        for i in range(nu): u=i/(nu-1)-.5; z=.03-t*.0; out.append((.115+u*.12,1.475+.01*np.cos(u*20)-abs(t)**1.0*.0,(-t)*.52+.0)); uv.append((i/(nu-1),j/(nv-1)))
    F=grid(nu,nv); pin=np.zeros(nu*nv); m=nv//2; pin[(m-1)*nu:(m+1)*nu]=1; Q=cloth.drape(np.array(out),F,pin,cp,ct,frames=80,stiff=6,bend=.3); return Q,F,np.array(uv)
def jasmine(BP,s):
    """a short string of mullappoo round the bun"""
    r=RNG(3); top=BP[BP[:,1]>1.5]; c=np.array([0,1.595,top[:,2].min()-.018]); P=[];F=[];
    for k in range(46):
        a=np.pi*(-.12+1.24*k/45); q=c+np.array([np.cos(a)*.058,-np.sin(a)*.05+.02,-.012+.006*np.sin(k*2)])+r.normal(0,.003,3); rr=.0085; b=len(P); P+=[q+np.array(v)*rr for v in((1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1))]; F+=[(b+i,b+j,b+l) for i,j,l in((0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5))]
    P=np.array(P); W=np.zeros((len(P),15)); W[:,RI['head']]=1; return Part('jasmine',P,W,F,[(0,1,2)]*len(F),np.array([[.1,.1],[.9,.1],[.5,.9]]),Image.new('RGBA',(8,8),(244,240,222,255)),1,'cloth')
