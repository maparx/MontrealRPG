"""The sculpture of the civilian: wool coat, tuque, scarf, jeans and boots. Each add() is one piece, as in warrior.py.

Lengths are in metres. The figure faces -y, its left side is +x and z points up.
"""
from sdf import *
from paths import OUT
B=Body(OUT+'/body_civilian.npz');H=B.head;EYES=B.d['eyes']
C=lambda h:np.array([(int(h[i:i+2],16)/255)**2.2 for i in(1,3,5)])
parts=[]
def add(*a,**k): parts.append(Part(*a,**k))
def mirror(P): Q=P.copy();Q[:,0]=np.abs(Q[:,0]);return Q
def mixc(a,b,t): return a+(b-a)*np.clip(t,0,1)[:,None]
z=lambda P:P[:,2]
S,E,HA=H['upperarm_l'],H['lowerarm_l'],H['hand_l'];K,F=H['calf_l'],H['foot_l']
zero=lambda P:np.zeros(len(P))
# ---------- surfaces: each returns colour, roughness, metalness
def wool(c1,c2,wet=.0):
    a,b=C(c1),C(c2)
    def m(P,N,c,ao):
        big=fbm(P,(6,6,4),4,6);f=noise(P,(210,210,210),2);g=noise(P,(520,520,520),3);col=mixc(b*np.ones((len(P),1)),a,big*1.5-.25)*(.62+.45*f+.3*g)[:,None]
        col=mixc(col,b*.25,np.clip(-c,0,1)*.6);col=mixc(col,a*1.5,np.clip(c,0,1)*.25)
        d=sm(.75,.5,z(P)+.12*(big-.5))*wet;return col*(1-.45*d)[:,None],.93-.2*d,zero(P)
    return m
def denim(P,N,c,ao):
    w=noise(P,(420,420,90),4);big=fbm(P,(7,7,5),4,16);worn=np.exp(-((z(P)-K[2]-.02)/.07)**2)*sm(.0,-.05,P[:,1]-K[1])+.6*np.exp(-((z(P)-.76)/.1)**2)*sm(.02,-.06,P[:,1])
    col=mixc(C('#16191f')*np.ones((len(P),1)),C('#3a424f'),.25+.45*(big-.4)+.55*worn)*(.7+.6*w)[:,None];col=mixc(col,C('#07090d'),np.clip(-c,0,1)*.6)
    mud=sm(.30,.08,z(P)+.1*(big-.5));return mixc(col,C('#1d1712'),mud*.7),.9-.15*mud,zero(P)
def leather(c1,c2):
    a,b=C(c1),C(c2)
    def m(P,N,c,ao):
        big=fbm(P,(16,16,16),4,3);f=fbm(P,(110,110,110),2,5);col=mixc(b*np.ones((len(P),1)),a,big*1.6-.3)*(.75+.5*f)[:,None]
        col=mixc(col,a*2.2,np.clip(c,0,1)*.4);col=mixc(col,b*.3,np.clip(-c,0,1)*.7);return col,np.clip(.52+.25*(f-.5),.3,.9),zero(P)
    return m
nap=lambda P:.0011*(fbm(P,(120,120,120),2,13)-.5)+.0012*(fbm(P,(28,28,28),2,14)-.5)
# ---------- head
def region(d,r,k=.004): return smax(d,r,k)
hc=(EYES[0]+EYES[1])/2*[0,1,1]+A(0,.075,.02)   # middle of the skull
def front_of_face():
    "The free body has an open mouth with a hollow behind it. This is how far forward its skin comes, by x and z, so that it can be filled"
    q=B.V[B.Q];k=np.linspace(0,1,9);u,v=(g.ravel()[None,:,None] for g in np.meshgrid(k,k));q=q[(q[:,:,2].max(1)>1.5)&(q[:,:,1].min(1)<EYES[0][1]+.03)]
    S=((q[:,None,0]*(1-u)+q[:,None,1]*u)*(1-v)+(q[:,None,3]*(1-u)+q[:,None,2]*u)*v).reshape(-1,3);n=61;G=np.full((n,n),9.);i=np.round((S[:,[0,2]]-[-.06,EYES[0][2]-.11])/.002).astype(int);ok=((i>=0)&(i<n)).all(1)
    np.minimum.at(G,(i[ok,0],i[ok,1]),S[ok,1]);from scipy.ndimage import distance_transform_edt;G=G[tuple(distance_transform_edt(G>8,return_distances=False,return_indices=True))];return gaussian_filter(G,.8).astype(np.float32)
FRONT=front_of_face()[:,:,None].repeat(2,2)
def headf(P):
    d=B(P,0);y=tri(FRONT,np.c_[P[:,0],P[:,2],zero(P)],A(-.06,EYES[0][2]-.11,0),.002,False)
    d=np.minimum(d,smax((y-P[:,1])*.8,ell(P,A(0,EYES[0][1]+.018,EYES[0][2]-.050),(.049,.075,.042)),.006))
    for e in EYES: d=np.minimum(d,L(P-e)-.0125)
    return region(d,1.44-z(P))
def skin(P,N,c,ao):
    n=len(P);Q=mirror(P);big=fbm(P,(18,18,18),3,3);col=C('#8d6049')*(.85+.3*big)[:,None]*np.ones((n,1));e=EYES[0]*[np.sign(EYES[0][0]),1,1];front=P[:,1]<hc[1]-.03
    ch=np.exp(-L((Q-A(.043,e[1]-.005,e[2]-.042))/[.026,.04,.02])**2);nose=np.exp(-L((P-A(0,e[1]-.035,e[2]-.038))/[.014,.03,.014])**2);col=mixc(col,C('#a04c3a'),.45*ch+.4*nose)     # cold cheeks
    d=(Q-e)[:,[0,2]];soc=np.exp(-L(d/[.024,.016])**2);col=mixc(col,C('#3d221a'),.55*soc*front)
    eye=sm(1.1,.85,L(d/[.0145,.0062]))*front;iris=sm(1.1,.8,L(d/.0058));col=mixc(col,mixc(C('#8f8a84')*np.ones((n,1)),C('#150e0a'),iris),eye)
    lash=np.exp(-((d[:,1]-.0065+22*(d[:,0])**2)/.0016)**2)*sm(.018,.014,np.abs(d[:,0]))*front;brow=np.exp(-((d[:,1]-.021+14*(d[:,0]-.002)**2)/.0038)**2)*sm(.026,.018,np.abs(d[:,0]-.002))*front
    col=mixc(col,C('#120a07'),np.maximum(.85*lash,.75*brow*(.6+.6*noise(P,(400,200,120),9))))
    m=A(0,0,e[2]-.066);lip=np.exp(-L((P[:,[0,2]]-m[[0,2]])/[.021,.0075])**4)*front;col=mixc(col,C('#7c382f'),.7*lip)
    col=mixc(col,C('#2b130d'),np.clip(-c,0,1)*.5);return col,.62-.2*eye,zero(P)
add('head',headf,(-.11,-.2,1.42),(.11,.12,1.76),skin,lambda P:B.weights(P,['head','neck_01']),1700,lambda P:.0005*(fbm(P,(300,300,300),2,5)-.5),res=.0028)
def hairf(P):
    a=P[:,1]-hc[1];wave=.010*(ridge(P,(30,30,7),2,61)-.5);d=B(P,.01)-.019-wave
    line=np.maximum(-.022-a+.25*np.maximum(1.66-z(P),0),1.535+.10*sm(.05,-.03,a)-.02-z(P)+.008*np.sin(P[:,0]*90+P[:,1]*70))   # behind the temples and down to the nape
    return region(d,line,.012)
def hairm(P,N,c,ao): s=ridge(P,(150,150,14),2,62);return mixc(C('#120b07')*np.ones((len(P),1)),C('#35261b'),s*.9-.1),.6+.2*s,zero(P)
add('hair',hairf,(-.14,-.16,1.50),(.14,.15,1.77),hairm,lambda P:B.weights(P,['head']),700,lambda P:.003*(ridge(P,(110,110,12),2,63)-.5),res=.0035)
def brim(P): return z(P)-(EYES[0][2]+.036)+.16*(P[:,1]-hc[1])
def tuquef(P):
    t=brim(P);b=B(P,.018);top=np.clip(t-.075,0,.2);slouch=ell(P,hc+A(0,.028,.078),(.088,.104,.080))
    d=smin(b-.013,slouch,.03);fold=smax(np.abs(b-.019)-.0075,np.abs(t-.026)-.028,.009)
    return smin(region(d,-t,.004),fold,.005)
def ribs(P): a=np.arctan2(P[:,0],P[:,1]-hc[1]);k=58;return a*k/2/np.pi
def tuqueh(P):
    r=ribs(P);t=brim(P);pr=np.abs(np.sin(np.pi*r));fade=sm(.145,.10,t);st=np.abs(np.sin(np.pi*(t*150+.5*np.floor(r))));return .0030*pr*fade+.0009*st+.0015*(fbm(P,(40,40,40),2,3)-.5)
_oc=wool('#94713a','#4f391a')
def tuquem(P,N,c,ao): r=_oc(P,N,c,ao);p=np.abs(np.sin(np.pi*ribs(P)));return r[0]*(.55+.6*p)[:,None],r[1],r[2]
add('tuque',tuquef,(-.15,-.2,1.60),(.15,.19,1.86),tuquem,lambda P:B.weights(P,['head']),1100,tuqueh,res=.0035)
# ---------- scarf, two loose turns
def ring(P,c,r,tilt,fat,s):
    a=np.arctan2(P[:,0],-(P[:,1]-c[1]));q=L((P-c)[:,:2]/[1.,1.02]);zc=c[2]+tilt*np.cos(a)+.008*np.sin(2*a+s);f=fat*(1+.18*np.sin(3*a+s)+.1*np.sin(7*a+2*s))
    u,v=q-r,z(P)-zc;return np.sqrt((u/1.0)**2+(v/1.35)**2)-f+.0022*np.sin(5*np.arctan2(v,u)+3*a+s)
NK=H['neck_01']
def scarff(P): return smin(ring(P,NK+A(0,-.012,-.008),.083,-.026,.029,1.),ring(P,NK+A(0,-.018,.034),.073,-.012,.024,3.),.008)
def knit(P): a=np.arctan2(P[:,0],-(P[:,1]-NK[1]));return .0013*np.abs(np.sin(a*70))+.0010*np.abs(np.sin(z(P)*520+a*30))
add('scarf',scarff,(-.16,-.18,1.39),(.16,.14,1.62),_oc,lambda P:B.weights(P,['spine_03','neck_01']),1100,knit,res=.0035)
# ---------- coat, down to the waist
cx=lambda P:P[:,0]-.028                      # the edge that lies on top
def thick(P):
    "heavy wool hides the shape of the chest"
    q=P-A(0,-.005,1.19);return smin(B(P,.032)+.004,(L(q[:,:2]/[.155,.119])-1)*.12+.55*np.maximum(np.abs(q[:,2])-.05,0),.05)
def coatf(P):
    Q=mirror(P);ta,ra=ax(Q,E,HA);tu,ru=ax(Q,S,E);arm=sm(.17,.24,Q[:,0]+.35*np.maximum(1.33-z(P),0));b=B(P,.018)*arm+thick(P)*(1-arm)
    elbow=np.exp(-((ta)/.16)**2)*arm;f=.0035*np.sin(ta*42+4*fbm(P,(9,9,9),2,20))*elbow+.0022*np.sin(z(P)*62+9*P[:,0]+5*fbm(P,(5,5,5),2,21))*(1-arm)*sm(1.22,1.05,z(P))
    d=b-.021-.004*arm-.005*sm(.75,1.,ta)*arm-f
    front=sm(-.03,-.07,P[:,1])*(1-arm)
    over=sm(.004,-.002,cx(P))*sm(-.13,-.12,P[:,0]*0-.12+.0*P[:,0]);d=d-.006*front*sm(.003,-.003,cx(P))*sm(1.40,1.38,z(P))
    end=np.maximum((ta-.93)*.27*(Q[:,0]>.33)-1.*(Q[:,0]<=.33),.998-z(P)-1.*(Q[:,0]>.25));neck=np.maximum(z(P)-1.462-9*(Q[:,0]>.14),.074-L((P-NK)[:,:2])-.9*np.maximum(1.425-z(P),0))
    return smax(d,np.maximum(end,neck),.004)
def lapel(P):
    b=thick(P);x=np.abs(P[:,0]);t=z(P);w=.030+.055*sm(1.20,1.36,t)-.35*np.maximum(t-1.375,0);notch=np.maximum(0,.012-np.abs(t-1.352+.35*(x-.08)))*(x>.062)*2.2
    r=np.maximum.reduce([x-w+notch,1.185-t-.0*x,t-1.45,P[:,1]+.02]);return smax(np.abs(b-.031)-.0055,r,.005)
def collar(P):
    q=P-NK-A(0,-.006,-.022);a=np.arctan2(q[:,0],-q[:,1]);r=L(q[:,:2]);t=q[:,2];R=.100+.50*np.clip(.03-t,0,.1)
    return smax(np.abs(r-R)-.006,np.maximum(np.abs(t-.002+.02*np.cos(a))-.040,.55-np.abs(a)*1.),.005)
BT=[(s*.052+.0,zz) for s in(1,-1) for zz in(1.165,1.085)]
def buttons(P):
    d=np.full(len(P),9.);b=thick(P)
    for x,t in BT: q=L(np.c_[P[:,0]-x,z(P)-t]);d=np.minimum(d,np.where(P[:,1]<0,smax(np.abs(b-.030)-.0035,q-.0115,.003)-.0012*np.exp(-((q-.009)/.002)**2),9.))
    return d
def coat(P): return np.minimum(coatf(P),buttons(P))
def collars(P): return smin(lapel(P),collar(P),.004)
_co=wool('#5a5a52','#2c2b28',1.);_bt=leather('#3b2618','#160d08')
def seamh(P): return nap(P)-.0016*np.exp(-((np.abs(P[:,0])-.115)/.0022)**2)*(z(P)<1.3)*(P[:,1]>0)-.0016*np.exp(-(P[:,0]/.0022)**2)*(P[:,1]>0)
def coatm(P,N,c,ao): a=_co(P,N,c,ao);b=_bt(P,N,c,ao);k=(buttons(P)<.0015).astype(float);return mixc(a[0],b[0],k),a[1]*(1-k)+.4*k,a[2]
def coatw(P): return B.weights(P,['spine_03','spine_02','spine_01','pelvis','clavicle','upperarm','lowerarm'])
add('coat',coat,(-.56,-.32,.97),(.56,.2,1.54),coatm,coatw,4600,seamh,res=.0042)
add('collar',collars,(-.2,-.24,1.16),(.2,.16,1.54),_co,lambda P:B.weights(P,['spine_03','spine_02','clavicle']),1500,nap,res=.003)
# ---------- belt of the same wool, knotted in front
def beltf(P):
    b=(L((P-A(0,.004,0))[:,:2]/[.184,.148])-1)*.165;d=smax(b-.006,np.abs(z(P)-1.03+.05*P[:,1]-.004*np.sin(P[:,0]*30))-.026,.006)
    k=A(-.02,-.156,1.028);d=smin(d,ell(P,k,(.030,.020,.027)),.008)
    for s,l in((-1,.17),(1,.13)):
        a=k+A(s*.012,-.004,-.01);e=a+A(s*.035,-.012,-l);t,r=ax(P,a,e);w=np.abs((P-a-t[:,None]*(e-a))@nrm(A(1,0,s*.2)));y=np.abs((P-a-t[:,None]*(e-a))[:,1]-.012*np.sin(t*5));d=np.minimum(d,smax(np.maximum(w-.020,y-.0045),np.maximum(-t,t-1)*.15,.004))
    return d
add('belt',beltf,(-.26,-.24,.82),(.26,.2,1.09),wool('#4a4943','#22211f'),lambda P:B.weights(P,['pelvis','spine_01']),1100,nap,res=.004)
# ---------- jeans
def jeansf(P):
    t=z(P);Q=mirror(P);loose=.009+.010*sm(.5,.2,t);k=np.exp(-((t-K[2])/.07)**2);an=sm(.32,.12,t)
    f=.0045*np.sin(t*95+26*Q[:,0]+6*fbm(P,(9,9,6),2,22))*(.55*k+an)+.002*np.sin(t*50+30*P[:,0])*sm(.75,.85,t)
    return smax(B(P,.014)-loose-f,np.maximum(t-.955,.115+.02*np.sin(P[:,1]*30)-t),.004)
def jeansh(P): Q=mirror(P);side=np.exp(-((Q[:,1]-F[1]-.01)/.002)**2)*(Q[:,0]>.15);return .0006*np.sin((P[:,0]+P[:,2])*1500)*.5+.0014*side+.0009*(fbm(P,(50,50,30),2,7)-.5)
add('jeans',jeansf,(-.27,-.2,.09),(.27,.17,.97),denim,lambda P:B.weights(P,['pelvis','thigh','calf']),2300,jeansh,res=.0045)
# ---------- boots
def sole(P):
    Q=mirror(P);a=F[:2]*[1,1];t=Q[:,1];cxl=.190+.012*sm(-.05,-.20,t)-.004;hw=.041+.010*np.exp(-((t+.145)/.05)**2)-.006*np.exp(-((t+.03)/.03)**2)
    toe=np.sqrt(np.maximum(0,(-.145-t))**2+0);hw=np.sqrt(np.maximum(hw**2-(toe*.72)**2,0));heel=np.maximum(0,t-.015);hw=np.sqrt(np.maximum(hw**2-(heel*1.0)**2,0))
    r=np.maximum(np.abs(Q[:,0]-cxl)-hw,np.maximum(t-.057,-.222-t));return cxl,r
def bootf(P):
    Q=mirror(P);t=z(P);b=B(P,.022)-.0085;_,r=sole(P);sh=ell(Q,A(.196,-.145,.038),(.050,.078,.040));d=smin(b,sh,.02)
    d=smax(d,np.maximum(.012-t,t-.205),.004);d=np.minimum(d,smax(np.abs(b-.004)-.007,np.abs(t-.190)-.013,.006))
    s=smax(r-.003,np.maximum(t-.021,-t)+.0,.004);arch=smax(-(.0095-t),-(np.abs(P[:,1]+.055)-.028),.003);s=np.maximum(s,-arch*0-9);return np.minimum(d,s)
def booth(P):
    Q=mirror(P);l=.0025*np.exp(-((((z(P)-.05)*28+3*np.abs(Q[:,0]-.192))%1-.5)/.17)**2)*sm(.03,.018,np.abs(Q[:,0]-.192))*(P[:,1]<-.055)*(z(P)>.05)
    return l+.0008*(fbm(P,(90,90,90),2,8)-.5)-.0015*(np.sin(P[:,1]*420)>.2)*(z(P)<.012)
_bo=leather('#38291f','#15100c')
def bootm(P,N,c,ao): r=_bo(P,N,c,ao);s=sm(.024,.019,z(P));mud=sm(.075,.02,z(P)+.05*(fbm(P,(14,14,14),3,9)-.5));col=mixc(r[0],C('#0d0b0a'),s);return mixc(col,C('#2a2119'),mud*.5),r[1]*(1-s)+.85*s,r[2]
add('boots',bootf,(-.29,-.25,-.004),(.29,.1,.215),bootm,lambda P:B.weights(P,['foot_l','foot_r','calf','ball']),1700,booth,res=.0036)
# ---------- knitted gloves
for s in(1,-1):
    o='lr'[s<0];m=lambda a,b:(a,b) if s>0 else(A(-b[0],a[1],a[2]),A(-a[0],b[1],b[2]))
    def hand(P,s=s):
        Q=P*[s,1,1];hd=nrm(H['middle_01_l']-HA);t=(Q-HA)@hd;b=B(P,.002);cuff=smax(np.abs(b-.008)-.006,np.abs(t+.022)-.022,.004);return np.minimum(smax(b-.0045,-(t+.04),.004),cuff)
    l,h=m(A(.40,-.40,.86),A(.60,-.08,1.13));add('hand'+o,hand,l,h,wool('#3a352f','#1b1815'),lambda P,o=o:B.weights(P,['hand_'+o,'lowerarm_'+o]+[f+'_0' for f in('index','middle','ring','pinky','thumb')]),900,lambda P:.0007*np.abs(np.sin(z(P)*600)),res=.003)
# ---------- loose cloth: the lower coat, open in front, and the end of the scarf
def sheet(nx,nz,fn):
    u,v=np.meshgrid(np.linspace(-1,1,nx),np.linspace(0,1,nz));V=fn(u.ravel(),v.ravel());i=np.arange(nx*nz).reshape(nz,nx);a,b,c,d=i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]
    alt=(np.add.outer(np.arange(nz-1),np.arange(nx-1))%2).astype(bool)
    F=np.concatenate([np.stack([a,b,c],-1)[alt],np.stack([a,c,d],-1)[alt],np.stack([a,b,d],-1)[~alt],np.stack([b,c,d],-1)[~alt]]);return V,F
def tails(u,v):
    "u goes from the left front edge around the back to the right one"
    a=-u*np.radians(186);k=sm(0,.24,v);rx=.172+.045*k+.075*v;ry=.136+.046*k+.085*v;lap=.012*sm(.93,1.,u)-.004*sm(-.93,-1.,u);fold=.010*np.sin(a*6)*v
    return np.c_[np.sin(a)*(rx+lap+fold),.004+.02*k+np.cos(a)*(ry+lap+fold),1.045-.545*v]
def tailm(P,N,c,ao):
    r=_co(P,N,c,ao);x=np.abs(P[:,0]);pk=(np.abs(z(P)-.905)<.004)|(np.abs(z(P)-.955)<.003);pk=pk&(x>.10)&(P[:,1]<.02);hem=np.exp(-((z(P)-.522)/.003)**2)
    return r[0]*(.62*(1-.6*pk-.35*hem))[:,None],r[1],r[2]
def tailh(P): x=np.abs(P[:,0]);flap=(x>.10)*(P[:,1]<.02)*sm(.902,.906,z(P))*sm(.958,.954,z(P));return nap(P)+.0035*flap+.0012*sm(.522,.519,z(P))
def scarfend(u,v): return np.c_[-.045+u*.052,.112+.055*v+.012*np.cos(u*3)*0,1.485-.43*v]
def stripes(P,N,c,ao): r=_oc(P,N,c,ao);s=((np.abs(z(P)-1.115)<.012)|(np.abs(z(P)-1.16)<.006)).astype(float);fr=sm(1.085,1.075,z(P))*(noise(P,(260,5,5),7)>.5);return mixc(r[0],C('#2b211a'),s+.8*fr),r[1],r[2]
sheets=[('coat_tails',*sheet(25,11,tails),tailm,tailh,'pelvis'),('scarf_end',*sheet(4,10,scarfend),stripes,lambda P:.0014*np.abs(np.sin(P[:,0]*330))+.0009*np.abs(np.sin(z(P)*420)),'spine_03')]
TEXEL=dict(head=1.7,tuque=1.1,hair=.9,jeans=.75,boots=.9,coat_tails=.8,scarf_end=.8)
THIN=('hand','collar')
