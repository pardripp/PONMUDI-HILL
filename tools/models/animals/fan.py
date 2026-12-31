"""the open train: about 150 feathers painted back to front on one sheet with transparency"""
import numpy as np; from PIL import Image,ImageDraw,ImageFilter
S=2; W,H=1024*S,560*S; im=Image.new('RGBA',(W,H),(30,60,30,0)); cx,cy=W/2,H-26*S; rng=np.random.default_rng(4)
def feather(a,R,k):
    L=Image.new('RGBA',(120*S,int(R)+60*S),(40,80,40,0)); d=ImageDraw.Draw(L); w,h=L.size; m=w/2; ey=46*S
    for t in np.linspace(0,1,150): # barbs
        y=ey+t*(h-ey-8*S); ln=(21*S*(1-t)**.5+5*S)*(.8+.4*rng.random()); g=rng.random(); col=(int(46+40*g),int(104+54*g),int(40+30*g),int(235*(1-.35*t)))
        for q in(-1,1): d.line([(m,y),(m+q*ln*.6,y-ln*.55),(m+q*ln,y-ln*.62)],fill=col,width=S+1)
    d.line([(m,ey),(m,h)],fill=(196,186,140,255),width=S+1)
    for q in range(26): # loose fringe round the eye
        b=q/26*np.pi*2; d.line([(m,ey),(m+np.cos(b)*31*S,ey+np.sin(b)*38*S)],fill=(110,140,52,190),width=S)
    for rx,ry,dy,c in((25,31,0,(118,138,52,255)),(21,26,1,(150,112,46,255)),(17,20.5,2,(176,128,52,255)),(13,15,4,(28,150,160,255)),(9.4,10,5,(20,38,118,255))): d.ellipse([m-rx*S,ey+(dy-ry)*S,m+rx*S,ey+(dy+ry)*S],fill=c)
    d.polygon([(m-4.5*S,ey+16*S),(m,ey+7*S),(m+4.5*S,ey+16*S)],fill=(28,150,160,255)); d.ellipse([m-5*S,ey-1*S,m+1*S,ey+5*S],fill=(44,74,176,255))
    f=.80+.20*k; A=np.asarray(L).astype(float); A[...,:3]*=f*(1+.10*(rng.random()-.5)); return Image.fromarray(np.clip(A,0,255).astype('u1'))
rows=[(1.0,34),(.90,33),(.79,32),(.67,29),(.55,25),(.43,20),(.31,14)]
for i,(r,n) in enumerate(rows):
    order=np.argsort(-np.abs(np.linspace(-1,1,n)))
    for j in order:
        u=(j+.5*(i%2))/(n-1)*2-1; a=np.clip(u,-1,1)*1.60; R=(H-60*S)*.93*r*(1+.02*rng.normal()); f=feather(a,R,1-i/9).resize((int(120*S*(.55+.45*r)),int(R)+int(60*S*(.55+.45*r))),Image.BICUBIC); w,h=f.size; c=Image.new('RGBA',(2*h,2*h),(40,80,40,0)); c.paste(f,(h-w//2,0)); c=c.rotate(-np.degrees(a),Image.BICUBIC); im.alpha_composite(c.crop((max(0,int(h-cx)),max(0,int(h-cy)),2*h,2*h)),(max(0,int(cx-h)),max(0,int(cy-h)))) if True else None
A=np.asarray(im).astype(float); y,x=np.mgrid[0:H,0:W]; d=np.hypot(x-cx,y-cy)/(H); k=np.clip(d/.42,.35,1)[...,None]; A[...,:3]*=k; im=Image.fromarray(A.astype('u1')).resize((1024,560),Image.LANCZOS); im.save(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'../../../assets/wild/fan.webp'),quality=86,method=6,alpha_quality=90); print(im.getbbox())
