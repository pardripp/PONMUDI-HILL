from people import *
def n(**k): # friendly names for face targets
    o={}
    for a,w in k.items(): o[a.replace('__','/').replace('_','-')]=w
    return o
def tset(*p): return {a:w for a,w in p}
KH=(150,122,76)
CS='male_casualsuit'
solid=lambda x:'outfit_'+x+'_solid.jpg'
SH=lambda col,pat=None:(CS+'03',dye(solid(CS+'03'),col,pat)); TE=lambda col,pat=None:(CS+'04',dye(solid(CS+'04'),col,pat)); JE=lambda col=None:(CS+'02',img('outfit_'+CS+'02.jpg') if col is None else dye(solid(CS+'02'),col)); FT=lambda col,pat=None:('female_casualsuit01',dye(solid('female_casualsuit01'),col,pat)); FJ=lambda col=None:('female_casualsuit01',img('outfit_female_casualsuit01.jpg') if col is None else dye(solid('female_casualsuit01'),col))
MU=dict(top=1.01,hem=.055,turns=1.25,full=1.12,start=-.5); LU=dict(top=1.0,hem=.46,turns=1.3,full=1.25,start=-.6,flare=.035)
def cast(): return {
 'rider1':dict(g='male',age=.02,weight=.48,muscle=.58,grip=True,skin=('young','male'),dark=.45,hair='short02',beard=.5,moustache=.8,outfit=dict(shirt=SH((226,222,212),check([((150,60,52),0,.12),((60,80,110),.5,.1)],90)),pants=JE(),shoes='shoes05'),face=tset(('nose/nose-scale-horiz-incr',.3),('chin/chin-width-incr',.4))),
 'rider2':dict(g='male',age=.05,weight=.55,muscle=.5,grip=True,skin=('young','male'),dark=.55,tone=(.97,.92,.88),hair='short04',moustache=.9,outfit=dict(shirt=TE((58,104,84)),pants=JE((72,70,72)),shoes='shoes02'),face=tset(('mouth/mouth-lowerlip-volume-incr',.4),('head/head-fat-incr',.3))),
 'driver':dict(g='male',age=.38,weight=.72,muscle=.45,grip=True,skin=('middleage','male'),dark=.5,hair='short04',moustache=1,haircol=(30,26,24),outfit=dict(shirt=TE(KH),pants=JE((104,84,54)),shoes='shoes02'),face=tset(('nose/nose-scale-horiz-incr',.6),('neck/neck-double-incr',.5),('head/head-fat-incr',.5))),
 'kaadan':dict(g='male',age=.03,weight=.5,muscle=.68,grip=True,skin=('young','male'),dark=.38,hair='short02',beard=1,moustache=1,outfit=dict(shirt=TE((38,46,58)),pants=JE(),shoes='shoes05'),face=tset(('head/head-rectangular',.5),('chin/chin-prominent-incr',.3),('nose/nose-hump-incr',.4))),
 'ammavan':dict(g='male',age=.62,weight=.46,muscle=.4,skin=('old','male'),dark=.5,tone=(.93,.95,.95),hair='short04',haircol=(176,172,166),moustache=1,chandanam=1,barefoot=1,outfit=dict(shirt=SH((238,236,228)),skirts=[dict(a=MU,tex=tex_mundu())],towel=tex_mundu(400,900,(226,220,204),(150,60,50))),face=tset(('nose/nose-hump-incr',.6),('ears/l-ear-scale-incr',.6),('ears/r-ear-scale-incr',.6),('cheek/l-cheek-volume-decr',.6),('cheek/r-cheek-volume-decr',.6))),
 'chettan':dict(g='male',age=.3,weight=.62,muscle=.55,skin=('middleage','male'),dark=.58,tone=(.96,.93,.9),hair='short04',moustache=1,barefoot=1,outfit=dict(shirt=SH((96,142,170),check([((235,235,230),0,.1),((40,70,100),.4,.22)],64)),skirts=[dict(a=LU,tex=tex_lungi())]),face=tset(('nose/nose-scale-horiz-incr',.7),('mouth/mouth-lowerlip-volume-incr',.5),('head/head-square',.4))),
 'chaya':dict(g='male',age=.45,weight=.66,muscle=.5,skin=('middleage','male'),dark=.55,hair='short04',haircol=(70,64,60),moustache=1,beard=.35,barefoot=1,outfit=dict(shirt=TE((236,234,226)),skirts=[dict(a=LU,tex=tex_lungi(base=(126,38,40),l1=(230,220,190),l2=(40,60,100)))],towel=tex_lungi(400,900,(214,110,60),(240,230,210),(120,40,30))),face=tset(('stomach/stomach-tone-decr',.6),('head/head-round',.7),('nose/nose-point-width-incr',.6))),
 'sir':dict(g='male',age=.22,weight=.5,muscle=.45,skin=('middleage','male'),dark=.36,hair='short02',moustache=.95,outfit=dict(shirt=SH((196,212,226),stripe((130,150,180),26,.2)),pants=JE((62,64,72)),shoes='shoes02'),face=tset(('head/head-oval',.6),('nose/nose-scale-vert-incr',.3))),
 'student':dict(g='male',age=0,weight=.4,muscle=.42,skin=('young','male'),dark=.4,hair='culturalibre_hair_05',beard=.25,moustache=.45,outfit=dict(shirt=TE((196,146,44)),pants=JE(),shoes='shoes05'),face=tset(('head/head-invertedtriangular',.5),)),
 'amma':dict(g='female',age=.32,weight=.62,muscle=.4,skin=('middleage','female'),dark=.42,hair='elvs_reverse_french_braid_bun',bindi=(150,20,26),lips=.4,jasmine=1,barefoot=1,outfit=dict(shirt=FT((58,24,70)),crop=1.09,skirts=[dict(a=dict(top=1.045,hem=.04,turns=1.1,full=1.15,start=-1.2,pleats=34,flare=.035),tex=tex_saree(base=(148,28,58)))],pallu=dict(tex=tex_saree(500,1500,(148,28,58),horiz=True).transpose(Image.FLIP_TOP_BOTTOM) if False else tex_saree(500,1500,(148,28,58),horiz=True))),face=tset(('head/head-round',.5),('nose/nose-scale-horiz-incr',.2))),
 'ammumma':dict(g='female',age=.66,weight=.5,muscle=.35,skin=('old','female'),dark=.44,tone=(.95,.95,.94),hair='rehmanpolanski_hair_bun_brown',haircol=(186,182,176),chandanam=1,barefoot=1,outfit=dict(shirt=FT((226,222,208)),crop=1.085,skirts=[dict(a=dict(top=1.045,hem=.05,turns=1.15,full=1.12,start=-1.2,pleats=26,flare=.03),tex=tex_mundu())],pallu=dict(tex=pil(np.concatenate([arr(tex_mundu(500,1500))],0)))),face=tset(('cheek/l-cheek-volume-decr',.7),('cheek/r-cheek-volume-decr',.7))),
 'chechi':dict(g='female',age=.08,weight=.48,muscle=.42,skin=('young','female'),dark=.36,hair='braid01',bindi=(40,16,20),lips=.5,barefoot=1,outfit=dict(shirt=FT((24,104,116)),pants=FJ((226,206,160)),skirts=[dict(over=True,a=dict(top=1.03,hem=.5,turns=1.0,full=1.35,start=1.2,flare=.05),tex=tex_saree(1200,520,(24,104,116),(214,166,70),(232,214,160)))]),face=tset(('head/head-oval',.7),)),
 'kutty':dict(g='female',age=.0,weight=.45,muscle=.45,skin=('young','female'),dark=.44,hair='ponytail01',bindi=(20,14,14),lips=.4,outfit=dict(shirt=FT((214,92,72)),pants=JE(),shoes='shoes05'),face=tset(('head/head-invertedtriangular',.4),('nose/nose-scale-horiz-incr',.25))),
 'picker':dict(g='female',age=.4,weight=.5,muscle=.5,skin=('middleage','female'),dark=.6,tone=(.95,.9,.86),hair='rehmanpolanski_hair_bun_brown',bindi=(150,20,26),barefoot=1,outfit=dict(shirt=FT((196,150,60),check([((120,60,40),0,.2)],80)),skirts=[dict(a=dict(top=1.0,hem=.16,turns=1.15,full=1.2,start=-1.2,pleats=22,flare=.04),tex=tex_saree(base=(40,92,70),border=(210,120,50),motif=(210,190,120)))]),face=tset(('nose/nose-scale-horiz-incr',.4),)),
}
HERE=__import__('os').path.dirname(__import__('os').path.abspath(__file__))+'/'
def export(name,s,out=HERE+'out'):
    os.makedirs(out,exist_ok=True); t0=time.time(); s['face']={'expression/units/caucasian/mouth-corner-puller':s.get('smile',.35),'expression/units/caucasian/eyebrows-left-up':.12,'expression/units/caucasian/eyebrows-right-up':.12,**s.get('face',{})}; parts=person(s); A_,col,nrm=assemble(parts,1024); P,W,U,T,K=A_['P'],A_['W'],A_['UV'],A_['T'],A_['K']; P=P.astype(float); res=[]
    a=np.asarray(col).copy(); Image.fromarray(a).save(f'{out}/{name}.png'); nrm.resize((512,512),Image.LANCZOS).save(f'{out}/{name}_n.png')
    from pack import normals; import subprocess
    # weld by position so smoothing groups survive, then simplify by group
    kt=K[T[:,0]]; yt=P[T][:,:,1].mean(1); pn=A_['PI'][T[:,0]]; nm=[p.name for p in parts]; hairish=np.isin(pn,[i for i,x in enumerate(nm) if x=='hair']); tiny=np.isin(pn,[i for i,x in enumerate(nm) if x in('brow','lash')]); head=(kt==0)&(yt>1.44)&~tiny; rest=~(hairish|tiny|head)
    N=normals(P,T,False); G=[(head,[3000,900,240],['LockBorder']),(rest,[5200,1700,520],[]),(tiny,[400,60,1],[]),(hairish,[2600,800,260],[])]
    A2=np.c_[U,N*1.0].astype('<f4'); js=dict(n=len(P),na=A2.shape[1],weights=[1.2,1.2,.25,.25,.25],groups=[]); b=P.astype('<f4').tobytes()+A2.tobytes()
    for m,t,fl in G: b+=T[m].astype('<u4').tobytes(); js['groups'].append(dict(t=int(m.sum()),targets=t,flags=fl,sloppy=False))
    open('/tmp/s.bin','wb').write(b); json.dump(js,open('/tmp/s.bin.json','w')); subprocess.check_call(['node',HERE+'simplify.mjs','/tmp/s.bin','/tmp/o.bin']); r=json.load(open('/tmp/o.bin.json')); I=np.fromfile('/tmp/o.bin','<u4').reshape(-1,3); o=0; S=[[None]*3 for _ in G]
    for g in range(len(G)):
        for l in range(3): S[g][l]=I[o:o+int(r[g][l])]; o+=int(r[g][l])
    L=[]
    for l in range(3):
        e=[]
        for gs in((0,1),(2,3)):
            t2=np.concatenate([S[g][l] for g in gs if not (g==2 and l==2)]); u=np.unique(t2); mp=np.zeros(len(P),int); mp[u]=np.arange(len(u)); e.append((P[u],W[u],U[u],K[u],mp[t2],N[u],A_['M'][u]))
        L.append(e)
    import pickle; pickle.dump(L,open(f'{out}/{name}.pkl','wb')); print(name,'density',round(A_['density']),'raw',len(T),'lods',r,f'{time.time()-t0:.0f}s')
if __name__=='__main__':
    C=cast(); 
    for k in (sys.argv[1:] or C): export(k,C[k])
