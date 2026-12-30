# Процедурные бесшовные текстуры: X_a (цвет), X_n (нормаль), X_r (AO, шероховатость, высота)
import numpy as np, sys, os, math
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFilter, ImageFile; ImageFile.MAXBLOCK=1<<24
O=os.path.dirname(os.path.abspath(__file__))+'/../../assets/tex/'; R=np.random.default_rng
def fbm(n,beta,seed,lo=1,hi=1e9,an=1):
    f=np.fft.fft2(R(seed).standard_normal((n,n))); k=np.fft.fftfreq(n)*n; kx,ky=np.meshgrid(k,k); r=np.hypot(kx*an,ky); r[0,0]=1; a=r**(-beta/2)*(r>=lo)*(r<=hi); a[0,0]=0; x=np.real(np.fft.ifft2(f*a)); return (x-x.mean())/x.std()
def worley(n,c,seed,k=2):
    p=R(seed).random((c,2))*n; q=np.concatenate([p+[dx*n,dy*n] for dx in(-1,0,1) for dy in(-1,0,1)]); y,x=np.mgrid[:n,:n]; d,i=cKDTree(q).query(np.stack([y.ravel(),x.ravel()],1)+.5,k=k); return d.reshape(n,n,k),(i%c).reshape(n,n,k)
def norm(h,s):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*s; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*s; z=np.ones_like(h); l=np.sqrt(dx*dx+dy*dy+1); return np.stack([-dx/l,dy/l,z/l],-1)*.5+.5
def ao(h,r,k): return np.clip(1-np.maximum(0,nd.gaussian_filter(h,r,mode='wrap')-h)*k,0,1)
def sv(name,a,h,ns,rough,aok=(6,1.5),q=88):
    f=lambda x:Image.fromarray((np.clip(x,0,1)*255+.5).astype('u1')); hn=(h-h.min())/(h.max()-h.min()+1e-9)
    f(a).save(O+name+'_a.jpg',quality=q,subsampling=0,optimize=True); f(norm(h,ns)).save(O+name+'_n.jpg',quality=q,subsampling=0,optimize=True); f(np.stack([ao(h,*aok),rough,hn],-1)).save(O+name+'_r.jpg',quality=q-4,subsampling=0,optimize=True)
s01=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def asphalt():
    n=1024; d,i=worley(n,16000,1); e=np.clip((d[...,1]-d[...,0])/3.2,0,1); g=R(2).random(16000)[i[...,0]]; d2,i2=worley(n,52000,3); e2=np.clip((d2[...,1]-d2[...,0])/2,0,1); g2=R(4).random(52000)[i2[...,0]]
    h=(e**.6*(.45+.55*g))*.75+(e2**.7*(.3+.7*g2))*.35+fbm(n,1.6,5,2,24)*.05; h=nd.gaussian_filter(h,.6,mode='wrap')
    base=.105+.05*(g-.5)*e+.035*(g2-.5)+fbm(n,2.2,6,1,40)*.009; light=(g>.93)*e*.10; c=np.stack([base*1.02+light,base+light,base*.985+light*.95],-1); c*=(.55+.45*s01(.1,.7,h))[...,None]; c=np.clip(c,0,1)**(1/2.2)
    sv('asphalt',c,h,2.4,np.clip(.82-.12*g*e+fbm(n,2,7,1,30)*.03,0,1),(3,1.6))
def masks():   # R трещины, G залитые швы, B низкие места (лужи), масштаб 14 м
    n=1024; wx,wy=fbm(n,3,11,1,60)*9,fbm(n,3,12,1,60)*9; y,x=np.mgrid[:n,:n]; W=lambda a:nd.map_coordinates(a,[(y+wy)%n,(x+wx)%n],order=1,mode='wrap')
    d,_=worley(n,34,13); c=1-s01(0,2.4,W(d[...,1]-d[...,0])); gate=s01(.1,.9,fbm(n,3,14,1,10)); d2,_=worley(n,1500,15); al=(1-s01(0,1.8,W(d2[...,1]-d2[...,0])))*s01(1.15,1.7,fbm(n,3,16,1,12)); cr=np.clip(c*gate+al,0,1)*s01(-1.6,.4,fbm(n,1.5,17,8,200))
    d3,_=worley(n,9,18); tar=(1-s01(3,7,W(d3[...,1]-d3[...,0])+fbm(n,1.8,19,8,120)*1.2))*s01(-.2,.3,fbm(n,3,20,1,5)); pud=fbm(n,3.4,21,1,30)*.17+.5
    Image.fromarray((np.clip(np.stack([cr,tar,pud],-1),0,1)*255).astype('u1')).save(O+'road_m.jpg',quality=90,subsampling=0)
def concrete():
    n=1024; h=fbm(n,2.2,31,2,300)*.1; p=worley(n,900,32)[0][...,0]; r=R(33).random(900); hole=np.zeros((n,n)); d,i=worley(n,900,32); hole=(1-s01(0,1,d[...,0]/(1+3.4*r[i[...,0]]**3))); h=h-hole*.7; st=fbm(n,2.6,34,1,60); v=.42+st*.035+fbm(n,1.2,35,20,400)*.012-hole*.12; dr=np.clip(fbm(n,2.4,36,2,80,.12),0,3)*.03; v-=dr; c=np.stack([v*1.01,v,v*.97],-1); sv('concrete',np.clip(c,0,1)**(1/2.2)*1.0,h,2.2,np.clip(.78+st*.04,0,1),(5,.9))
def rock():
    n=1024; w=fbm(n,2.9,41,1,200); rid=1-np.abs(fbm(n,2.6,42,2,200))*.9; st=np.sin((np.mgrid[:n,:n][0]/n*2*np.pi*9)+w*2.6)*.18; d,i=worley(n,160,43); f=np.clip((d[...,1]-d[...,0])/22,0,1)**.5; h=w*.35+rid*.5+st+f*.5+fbm(n,1.7,44,20,500)*.07; g=fbm(n,2.4,45,1,40); v=.22+.045*g+.10*(nd.gaussian_filter(h,1.2,mode='wrap')-nd.gaussian_filter(h,18,mode='wrap')); c=np.stack([v*1.07+.012*w,v*1.0,v*.90],-1); sv('rock',np.clip(c,0,1)**(1/2.2),h,5.5,np.clip(.8+.06*g,0,1),(10,.75))
def grass():
    n=1024; rg=R(51); h=np.zeros((n,n)); im=Image.new('L',(n*2,n*2),0); col=Image.new('RGB',(n*2,n*2),(26,24,14)); a=ImageDraw.Draw(im); b=ImageDraw.Draw(col)
    for k in range(26000):
        x,y=rg.random(2)*n*2; an=rg.random()*6.28; l=14+rg.random()*34; t=k/26000; dx,dy=math.cos(an)*l,math.sin(an)*l; g=rg.random(); c=(int(38+60*g*t+22*(g>.8)),int(52+62*t*(.5+g*.5)),int(20+16*t))
        for ox in(-n*2,0,n*2):
            for oy in(-n*2,0,n*2):
                if -60<x+ox<n*2+60 and -60<y+oy<n*2+60: a.line((x+ox,y+oy,x+ox+dx,y+oy+dy),fill=int(40+215*t),width=3); b.line((x+ox,y+oy,x+ox+dx,y+oy+dy),fill=c,width=3)
    h=np.asarray(im.resize((n,n),Image.LANCZOS))/255.; c=np.asarray(col.resize((n,n),Image.LANCZOS))/255.; c=c*(1+fbm(n,3,52,1,20)*.10)[...,None]*.9; sv('grass',c,h*1.0,1.6,np.full((n,n),.86),(5,1.1),84)
def salt():
    n=1024; y,x=np.mgrid[:n,:n]; wx,wy=fbm(n,2.8,61,1,90)*7,fbm(n,2.8,62,1,90)*7; d,i=worley(n,70,63); W=lambda a:nd.map_coordinates(a,[(y+wy)%n,(x+wx)%n],order=1,mode='wrap'); e=W(d[...,1]-d[...,0]); rim=np.exp(-((e-9)/8)**2); cr=1-s01(0,5,e); h=rim*.5-cr*.6+fbm(n,1.8,64,6,400)*.12; v=.40+.05*fbm(n,2.4,65,1,60)+.14*rim-.2*cr; c=np.stack([v*1.04,v*.97,v*.88],-1); sv('salt',np.clip(c,0,1)**(1/2.2),h,2.6,np.clip(.8-.1*rim,0,1),(6,.8))
def bark():
    n=512; f=fbm(n,2.2,71,2,200,.22); h=1-np.abs(f)*.8+fbm(n,1.8,72,10,250,.5)*.12; v=.12+.06*h+fbm(n,2.4,73,1,20)*.012; c=np.stack([v*1.12,v,v*.84],-1); sv('bark',np.clip(c,0,1)**(1/2.2),h,3,np.full((n,n),.88),(5,.8))
def leaves():
    S=2; n=1024*S; im=Image.new('RGBA',(n,n//2),(0,0,0,0)); d=ImageDraw.Draw(im); rg=R(81)
    def leaf(x,y,a,l,w,c):
        p=[]; 
        for t in np.linspace(0,1,9): p.append((x+math.cos(a)*l*t-math.sin(a)*w*math.sin(math.pi*t**.8),y+math.sin(a)*l*t+math.cos(a)*w*math.sin(math.pi*t**.8)))
        for t in np.linspace(1,0,9): p.append((x+math.cos(a)*l*t+math.sin(a)*w*math.sin(math.pi*t**.8),y+math.sin(a)*l*t-math.cos(a)*w*math.sin(math.pi*t**.8)))
        d.polygon(p,fill=c); d.line((x,y,x+math.cos(a)*l*.9,y+math.sin(a)*l*.9),fill=tuple(int(v*1.25) for v in c[:3])+(255,),width=S)
    c0=n//4; 
    for k in range(9): a=rg.random()*6.28; d.line((c0,c0,c0+math.cos(a)*c0*.8,c0+math.sin(a)*c0*.8),fill=(48,36,24,255),width=3*S)
    for k in range(520):
        r=math.sqrt(rg.random())*c0*.84; a=rg.random()*6.28; t=k/520; g=rg.random(); v=.45+.55*t; leaf(c0+math.cos(a)*r,c0+math.sin(a)*r,a+rg.normal()*.9,(26+rg.random()*20)*S,(6+rg.random()*4)*S,(int((52+34*g)*v),int((86+30*g)*v),int((30+12*g)*v),255))
    # лапа хвои: справа
    x0=n//2; w=n//2; hh=n//2
    def twig(x,y,a,l,lv):
        x1,y1=x+math.cos(a)*l,y+math.sin(a)*l; d.line((x,y,x1,y1),fill=(58,42,28,255),width=(4-lv)*S)
        m=int(l/(3.2*S))
        for k in range(m):
            t=k/m; px,py=x+(x1-x)*t,y+(y1-y)*t
            for s in(-1,1): b=a+s*(.75+rg.random()*.35); q=(20+rg.random()*12)*S*(1-.35*t); v=.5+.5*rg.random(); d.line((px,py,px+math.cos(b)*q,py+math.sin(b)*q),fill=(int(34*v+8),int(66*v+8),int(38*v+10),255),width=2*S-1)
        if lv<2:
            for k in range(3,13):
                t=k/13; 
                for s in(-1,1): twig(x+(x1-x)*t,y+(y1-y)*t,a+s*(.75-.2*t),l*(.42 if lv==0 else .3)*(1-t*.72),lv+1 if lv else 2)
    twig(x0+6*S,hh//2,0,w*.93,0); im=im.resize((1024,512),Image.LANCZOS); a=np.asarray(im).astype(float); al=a[...,3:]/255; 
    b=a[...,:3]*al; w_=al.copy()
    for s in(2,6,16,40): b=b+nd.gaussian_filter(a[...,:3]*al,(s,s,0))*(1-np.clip(w_,0,1))*1.0; w_=w_+nd.gaussian_filter(al,(s,s,0))*(1-np.clip(w_,0,1))
    rgb=np.clip(b/np.maximum(w_,1e-3),0,255); Image.fromarray(np.concatenate([rgb,a[...,3:]],-1).astype('u1')).save(O+'leaf.webp',quality=86,alpha_quality=90,method=6)
def smoke():
    n=256; out=np.zeros((512,512)); y,x=np.mgrid[:n,:n]/n*2-1; r=np.hypot(x,y)
    for k in range(4):
        w=fbm(n,2.9,90+k,1,60); w2=fbm(n,2.9,95+k,1,60); q=np.clip(1-np.hypot(x+w*.09,y+w2*.09)*1.12,0,1); den=q**.8*(.62+.30*fbm(n,2.5,100+k,2,80)); den=np.clip(den*1.35,0,1)*s01(1,.62,r); out[(k//2)*n:(k//2+1)*n,(k%2)*n:(k%2+1)*n]=den
    a=(out*255).astype('u1'); g=nd.gaussian_filter(out,3); lit=np.clip(.62+(np.roll(g,6,0)-np.roll(g,-6,0))*-2.2,0,1); Image.fromarray(np.stack([(lit*255).astype('u1')]*3+[a],-1)).save(O+'smoke.webp',quality=82,alpha_quality=88,method=6)
def water():
    n=512; h=fbm(n,2.6,111,3,120); Image.fromarray((np.clip(norm(h,.9),0,1)*255).astype('u1')).save(O+'water_n.jpg',quality=88,subsampling=0)
globals()[sys.argv[1]]()
