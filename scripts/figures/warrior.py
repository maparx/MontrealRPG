"""The sculpture of the warrior. Each add() is one piece: its shape, surface, bones and number of triangles.

Lengths are in metres. The figure faces -y, its left side is +x and z points up.
"""
from sdf import *
from paths import OUT
B=Body(OUT+'/body_warrior.npz');H=B.head
C=lambda h:np.array([(int(h[i:i+2],16)/255)**2.2 for i in(1,3,5)])
parts=[]
def add(*a,**k): parts.append(Part(*a,**k))
def side(P,s): Q=P.copy();Q[:,0]*=s;return Q     # work on the left, mirrored
def mixc(a,b,t): return a+(b-a)*np.clip(t,0,1)[:,None]
# ---------- surfaces: each returns colour, roughness, metalness
def steel(tint='#55575c',rim=None,brass=0,wear=1.):
    T=C(tint);BR=C('#8d6a35')
    def m(P,N,c,ao):
        big=fbm(P,(9,9,9),4,1);fine=fbm(P,(60,60,60),3,2);scr=noise(P,(40,40,420),3)*noise(P,(300,30,60),4)
        col=T*(.55+.75*big+.25*(fine-.5))[:,None];ro=.46+.28*(big-.4)+.12*fine;me=np.full(len(P),.92)
        dark=sm(.52,.72,big*.6+fine*.5);col=mixc(col,C('#1c1a1b'),dark*.7);ro=ro+.18*dark
        rust=sm(.56,.7,fbm(P,(16,16,10),4,9)+.35*np.clip(-c,0,.5));col=mixc(col,C('#4a2a18')*(.5+fine)[:,None],rust*.6);me=me-.65*rust;ro=ro+.25*rust
        if rim is not None:
            r=rim(P);b=sm(.0,1.,r);col=mixc(col,BR*(.45+.9*big)[:,None],b);ro=ro*(1-b)+b*(.36+.2*fine);me=me*(1-b)+b*.95
        e=np.clip(c*wear*1.1*(.5+fine),0,1);col=mixc(col,C('#a5a19a'),e*.6);ro=ro-.16*e;me=np.clip(me+.3*e,0,1)
        g=np.clip(-c*1.2,0,1);col=mixc(col,C('#120f0d'),g*.75);me=me*(1-.5*g);ro=ro+.2*g
        return col*(1+.4*scr[:,None]*(1-rust[:,None])),np.clip(ro,.2,.95),me
    return m
def leather(c1='#4a3020',c2='#1f140d'):
    a,b=C(c1),C(c2)
    def m(P,N,c,ao):
        big=fbm(P,(14,14,14),4,3);f=fbm(P,(90,90,90),2,5);col=mixc(b*np.ones((len(P),1)),a,big*1.5-.25)*(.75+.5*f)[:,None]
        e=np.clip(c,0,1);col=mixc(col,C('#8a6846'),e*.55);col=mixc(col,C('#0d0906'),np.clip(-c,0,1)*.7)
        return col,np.clip(.62+.2*(f-.5)-.12*e,.3,.95),np.zeros(len(P))
    return m
def cloth(c1,c2,dirt=0.):
    a,b=C(c1),C(c2)
    def m(P,N,c,ao):
        big=fbm(P,(7,7,5),4,6);f=noise(P,(260,260,260),2);col=mixc(b*np.ones((len(P),1)),a,big*1.7-.35)*(.7+.6*f)[:,None]
        col=mixc(col,C('#0b0908'),np.clip(-c,0,1)*.6);col=mixc(col,C('#3b332b'),sm(.75,.3,P[:,2])*dirt*(.4+big))
        return col,np.full(len(P),.93),np.zeros(len(P))
    return m
dent=lambda P:.0016*(fbm(P,(22,22,22),3,11)-.5)*2+.0006*(fbm(P,(110,110,110),2,12)-.5)
grain=lambda P:.0014*(ridge(P,(60,60,60),2,13)-.5)+.0012*(fbm(P,(25,25,25),2,14)-.5)
def rivet(P,pts,r=.0055):
    d=np.full(len(P),9.)
    for p in pts: d=np.minimum(d,L(P-p)-r)
    return d
torso=['spine_03','spine_02','spine_01','pelvis','clavicle_l','clavicle_r']
def rigid(**w):
    def b(P): W=np.zeros((len(P),len(B.bones)));  [W.__setitem__((slice(None),B.bones.index(k)),v) for k,v in w.items()];return W
    return b
# ---------- under layer: padded cloth, mail on the arms and hips
z=lambda P:P[:,2]
def under(P):
    d=B(P,.006)-.011
    f=.0055*np.sin(z(P)*95+6*fbm(P,(6,6,3),2,20))*sm(.03,.0,np.abs(d))
    return d-f*(sm(.62,.5,z(P))*sm(.28,.36,z(P))+sm(1.02,.9,z(P))*sm(.6,.7,z(P))*.7)
def ismail(P): return np.maximum(sm(.19,.22,np.abs(P[:,0]))*sm(1.19,1.23,z(P)),sm(1.05,1.03,z(P))*sm(.74,.76,z(P)))
def mailh(P,su=125.,sv=140.):
    u=np.where(np.abs(P[:,0])>.19,P[:,1]*su+P[:,0]*30,np.arctan2(P[:,1],P[:,0])*.17*su);v=z(P)*sv
    r=np.floor(v);uu=u+.5*(r%2);a=uu-np.floor(uu)-.5;b=v-r-.5
    return .0022*np.exp(-((np.sqrt(a*a+b*b)-.36)/.13)**2)
def underh(P): m=ismail(P);return m*mailh(P)+(1-m)*grain(P)
_w=cloth('#3a332d','#171412',1.)
def underm(P,N,c,ao):
    a,r,m=_w(P,N,c,ao);k=ismail(P);h=mailh(P)/.0022;big=fbm(P,(9,9,9),3,1)
    s=C('#6a6b6e')*(.08+.95*h*(.5+big))[:,None];return mixc(a,s,k),r*(1-k)+k*.42,m*(1-k)+k*(.35+.6*h)
add('under',under,B.V.min(0)-.03,A(.7,.12,1.7),underm,lambda P:B.weights(P),3600,underh,res=.006)
# ---------- mail skirt, hanging to mid thigh
def skirt(P):
    t=z(P);r=A(.185,.145);k=1+.42*sm(1.12,.72,t);fold=.012*np.sin(np.arctan2(P[:,1],P[:,0])*9+2*fbm(P,(3,3,3),2,31))*sm(1.05,.75,t)
    q=np.c_[P[:,0]/r[0],(P[:,1]-.005)/r[1]]/k[:,None];d=(L(q)-1)*.15*k-fold
    hem=.735+.015*np.sin(np.arctan2(P[:,1],P[:,0])*7)
    return smax(np.abs(d)-.006,np.maximum(hem-t,t-1.12),.004)
def skirtm(P,N,c,ao):
    h=mailh(P)/.0022;big=fbm(P,(9,9,9),3,1);rust=sm(.5,.68,fbm(P,(12,12,8),3,8))
    s=C('#63646a')*(.08+.95*h*(.5+big))[:,None];return mixc(s,C('#3c2113')*(.3+h)[:,None],rust*.5),np.full(len(P),.42)+.3*rust,(.35+.6*h)*(1-.6*rust)
def legs(P):
    "follows the thighs, more so further down and to the sides"
    W=np.zeros((len(P),len(B.bones)));a=sm(1.06,.74,z(P))*.75;l=sm(-.1,.1,P[:,0]);W[:,B.bones.index('pelvis')]=1-a;W[:,B.bones.index('thigh_l')]=a*l;W[:,B.bones.index('thigh_r')]=a*(1-l);return W
add('skirt',skirt,(-.33,-.3,.7),(.33,.3,1.14),skirtm,legs,1100,mailh,res=.005)
# ---------- cuirass with an over-plate and belly bands
def holes(P): s=side(P,1);s[:,0]=np.abs(s[:,0]);return .118-capsule(s,A(.215,-.02,1.52),A(.5,-.02,1.42),0.)
def cuiras_r(P):
    neck=.105-capsule(P,A(0,-.03,1.60),A(0,-.06,1.9),0.)
    return np.maximum.reduce([holes(P),neck,1.225-z(P)+.0*P[:,0],z(P)-1.66])
def cuir(P):
    x=np.abs(P[:,0]);front=sm(.02,-.06,P[:,1]);b=B(P,.022)
    off=.030+.016*np.exp(-x/.028)*front+.012*np.exp(-((x-.095)/.06)**2-((z(P)-1.44)/.07)**2)*front
    r=cuiras_r(P);d=plate(b,r,off,.005,.007)
    line=np.maximum(z(P)-(1.345-.30*x+.10*sm(.0,.05,x)*0)+.05*np.cos(x*22)*front*.5,holes(P)+.014)
    return np.minimum(d,plate(b,np.maximum(line,1.215-z(P)),off+.010,.004,.006))
def bands(P):
    d=np.full(len(P),9.)
    for i in range(4):
        t=1.235-.034*i;zz=z(P)-.18*np.maximum(0,-P[:,1]-.05)*0;b=B(P,.03);off=.030+.010*i+.10*np.clip(t-zz,0,.05)
        d=np.minimum(d,plate(b,np.abs(zz-t+.02)-.022,off,.003,.005,.003))
    return smax(d,np.abs(P[:,0])-.24,.004)
def cuir_all(P): return np.minimum(cuir(P),bands(P))
def brassrim(P): return np.exp(-(cuiras_r(P)/.011)**2)*(z(P)>1.26)
rv=[A(s*x,-.2,zz) for s in(-1,1) for x,zz in[(.05,1.33)]]
add('cuirass',cuir_all,(-.27,-.25,1.08),(.27,.2,1.68),steel('#55575c',brassrim),lambda P:B.weights(P,torso),2300,dent)
# ---------- belts, buckle, pouches
def belt(P):
    b=B(P,.035);zz=z(P)-1.095+.06*P[:,0]
    d=smax(np.abs(b-.072)-.009,np.abs(zz)-.026,.006)
    q=A(0,-.215,1.093);bk=np.minimum(smax(box(P,q,(.045,.014,.040),None,.01),-box(P,q,(.026,.03,.022),None,.005),.004),ell(P,q+A(0,-.004,0),(.02,.016,.018)))
    return d,bk
def pouch(P):
    d=np.full(len(P),9.)
    for c,h,a in[(A(-.205,-.11,1.03),(.030,.045,.05),-50),(A(.225,-.03,1.02),(.026,.05,.055),80),(A(.13,.16,1.03),(.05,.03,.05),0)]:
        R=rot((0,0,1),a);e=box(P,c,h,R,.018);fl=box(P,c+A(0,0,.018),np.array(h)*[1.08,1.08,.6],R,.016);d=np.minimum(d,smin(e,fl,.004))
    return d
def strap(P):
    b=B(P,.022);n=nrm(A(.62,0,.78));u=(P-A(0,0,1.40))@n
    return smax(smax(np.abs(b-.052)-.006,np.abs(u)-.024,.005),np.maximum(1.13-z(P),z(P)-1.60),.004)
def bl(P): a,k=belt(P);return np.minimum(np.minimum(a,k),np.minimum(pouch(P),strap(P)))
_l,_s=leather(),steel('#7a6238')
def blm(P,N,c,ao):
    a=_l(P,N,c,ao);b=_s(P,N,c,ao);k=(belt(P)[1]<.0015).astype(float);return mixc(a[0],b[0],k),a[1]*(1-k)+b[1]*k,b[2]*k
add('belts',bl,(-.32,-.3,.94),(.32,.27,1.66),blm,lambda P:B.weights(P,torso),1500,grain)
# ---------- tassets: plates over the hips
def tasset(P):
    Q=side(P,1);Q[:,0]=np.abs(Q[:,0]);d=np.full(len(P),9.)
    c=A(.0,.0,0);ang=np.arctan2(Q[:,1]-.0,Q[:,0]);r=L(Q[:,:2]*[1,1.22])
    for i in range(4):
        t=1.075-.062*i;flare=.212+.018*i+.30*np.clip(t-z(P),0,.09)
        w=.62-.035*i;reg=np.maximum(np.abs(z(P)-t+.036)-.040,(np.abs(ang+.42)-w)*.2)
        d=np.minimum(d,smax(np.abs(r-flare-.004*np.exp(-(reg/.007)**2))-.0045,reg,.004))
    return d
add('tassets',tasset,(-.36,-.33,.80),(.36,.22,1.09),steel('#4d4f55',lambda P:0*z(P)),legs,1700,dent,res=.0032)
# ---------- shoulders
S,E,HA=H['upperarm_l'],H['lowerarm_l'],H['hand_l'];arm=nrm(E-S)
def paul(P,big):
    Q=P;d=np.full(len(P),9.);c=S+A(.012,.0,.022);t=(Q-c)@arm;up=(Q-c)@nrm(np.cross(arm,A(0,1,0)));up=up*np.sign(nrm(np.cross(arm,A(0,1,0)))[2])
    rad=L(np.c_[up,(Q-c)[:,1]*.92])
    g=1.13 if big else 1.
    dome=ell(Q,c+arm*.005,(.150*g,.140*g,.132*g),frame(arm))
    top=-up-.035    # open underneath
    r0=np.maximum(np.maximum(t-.055,-t-.085),top);d=np.minimum(d,smax(np.abs(plate(dome,r0,0,.007,.009)+.006)-.006,r0,.004))
    for i in range(4 if big else 3):
        t0=.035+.044*i;R=(.137-.010*i)*g+.22*np.clip(t-t0,0,.07)
        reg=np.maximum(np.abs(t-t0-.030)-.032,-up-.03+.01*i);d=np.minimum(d,smax(np.abs(rad-R-.004*np.exp(-(reg/.007)**2))-.0045,reg,.004))
    # raised guard towards the neck, and a keel along the top
    if big:
        u=np.clip(-.015-t,0,.2);reg=np.maximum(np.maximum(t+.012,-t-.105+.25*np.abs(Q[:,1]-c[1])),-up+.055);d=np.minimum(d,smax(np.abs(rad-.158-.75*u-.005*np.exp(-(reg/.008)**2))-.006,reg,.004))
        for k,(a,l) in enumerate([(-.02,.12),(.045,.10),(.11,.08)]):
            b=c+arm*a+nrm(np.cross(A(0,1,0),arm))*(-1 if np.cross(A(0,1,0),arm)[2]<0 else 1)*(.158-.010*k)
            n=nrm(A(.30,0,.95)+arm*.25);d=smin(d,capsule(Q,b-n*.01,b+n*l*.95,.021,.0015),.014)
    else:
        kd=smax(np.abs(Q[:,1]-c[1])-.006,np.maximum(np.abs(dome)-.02,np.maximum(np.abs(t+.01)-.08,-up)),.006);d=smin(d,kd,.012)
    return d
def pb(s):
    o='lr'[s<0];return rigid(**{'upperarm_'+o:.6,'clavicle_'+o:.4})
def paulrim(P,s,big):
    Q=side(P,s);c=S+A(.012,0,.022);t=(Q-c)@arm;r=np.exp(-((t-.052)/.008)**2)+np.exp(-((t+.082)/.008)**2);return r
for s,big in[(1,True),(-1,False)]:
    lo,hi=A(.10,-.21,1.24),A(.46,.18,1.85);l,h=(lo,hi) if s>0 else(A(-.46,-.21,1.24),A(-.10,.18,1.85))
    add('pauldron'+str(s),lambda P,s=s,big=big:paul(side(P,s),big),l,h,steel('#54565c',lambda P,s=s,big=big:paulrim(P,s,big)),pb(s),1500 if big else 1200,dent)
# ---------- arms: elbow cops, vambraces, gauntlets
def armp(P,s):
    Q=side(P,s);b=B(P,.012);ta,ra=ax(Q,E,HA);ax2=nrm(HA-E);back=nrm(np.cross(ax2,A(0,0,1)));out=(Q-E)@nrm(A(.55,.75,.35))
    flare=.018+.022*sm(.35,.02,ta)+.012*sm(.8,1.0,ta);reg=np.maximum(.16-ta,ta-.99)*.3
    v=plate(b,reg*.9,flare,.004,.007);keel=.0
    cop=ell(Q,E+nrm(A(.55,.75,.35))*.012,(.068,.075,.070));cop=smax(np.abs(cop)-.006,-(out+.02),.006)
    wing=smax(np.abs(ell(Q,E+A(.03,.03,.01),(.030,.095,.085),frame(nrm(A(.55,.75,.35)))))-.005,-(out-.012),.004)
    d=np.minimum(v,np.minimum(cop,wing));
    for i in range(3):   # leather straps
        pass
    return d
def armw(s):
    o='lr'[s<0]
    return lambda P:B.weights(P,['lowerarm_'+o,'upperarm_'+o])
def hand(P,s):
    Q=side(P,s);b=B(P,.003);hd=nrm(H['middle_01_l']-HA);t=(Q-HA)@hd;d=smax(b-.0065,-(t+.03),.004)
    n=nrm(np.cross(H['index_01_l']-HA,H['pinky_01_l']-HA));n=n if n[2]>0 else -n;up=(Q-HA)@n
    for i in range(3): reg=np.maximum(np.abs(t-.022-.032*i)-.021,-(up-.004));d=np.minimum(d,plate(B(P,.008),reg,.013+.10*np.clip(t-.022-.032*i,0,.03),.002,.004,.003))
    for f in('index','middle','ring','pinky'):
        for k in(1,2):
            j=H['%s_0%d_l'%(f,k)];j2=H['%s_0%d_l'%(f,k+1)];tt,rr=ax(Q,j,j2);d=np.minimum(d,smax(np.abs(rr-.0155)-.0025,np.maximum(np.abs(tt-.45)-.32,0)*.03-((Q-j)@n)*.8-.001,.003))
    return d
def handm(P,N,c,ao):
    a=leather('#33241a','#130d09')(P,N,c,ao);b=steel('#4f5156')(P,N,c,ao);k=sm(.0085,.0105,B(P,.003));return mixc(a[0],b[0],k),a[1]*(1-k)+b[1]*k,b[2]*k
for s in(1,-1):
    o='lr'[s<0];m=lambda a,b:(a,b) if s>0 else(A(-b[0],a[1],a[2]),A(-a[0],b[1],b[2]))
    l,h=m(A(.28,-.32,1.08),A(.62,.14,1.43));add('vambrace'+o,lambda P,s=s:armp(P,s),l,h,steel('#505258',lambda P,s=s:0*z(P)),armw(s),1100,dent)
    l,h=m(A(.50,-.47,.93),A(.68,-.17,1.24));add('hand'+o,lambda P,s=s:hand(P,s),l,h,handm,lambda P,o=o:B.weights(P,['hand_'+o,'lowerarm_'+o]+[f+'_0' for f in('index','middle','ring','pinky','thumb')]),1200,lambda P:.4*grain(P),res=.003)
# ---------- legs
K,F=H['calf_l'],H['foot_l']
def legp(P,s):
    Q=side(P,s);b=B(P,.012);t=z(P);kc=K+A(.0,-.035,.015)
    front=Q[:,1]-K[1]+.0
    cu=plate(b,np.maximum(np.maximum(.60-t,t-.90),(Q[:,1]-(.03)))*1.,.026+.02*np.exp(-np.abs(Q[:,0]-.13)/.02)*sm(0,-.05,Q[:,1])*.6)
    gr=plate(b,np.maximum(.115-t,t-.475),.021+.017*np.exp(-np.abs(Q[:,0]-.175)/.014)*sm(0,-.05,Q[:,1])+.014*sm(.40,.475,t),.004)
    kn=ell(Q,kc,(.070,.070,.075));kn=np.minimum(kn,capsule(Q,kc+A(0,-.045,.0),kc+A(0,-.085,.02),.022,.004));kn=smax(np.abs(kn)-.008,front-.02,.005)
    d=np.minimum(np.minimum(cu,gr),kn)
    for i,(dz,r) in enumerate([(.062,.074),(-.062,.072),(.10,.080),(-.095,.070)]):
        reg=np.maximum(np.abs(t-kc[2]-dz)-.028,front-.03);d=np.minimum(d,smax(np.abs(L((Q-kc-A(0,.012,0))[:,:2])-r-.002)-.005,reg,.004))
    fan=smax(np.abs(ell(Q,kc+A(.055,.03,0),(.022,.075,.075)))-.005,-(Q[:,0]-K[0]-.045),.004)
    return np.minimum(d,fan)
def legw(o): return lambda P:B.weights(P,['calf_'+o,'thigh_'+o])
def foot(P,s):
    Q=side(P,s);b=B(P,.010);t=-(Q[:,1]-F[1]);d=smax(b-.016,z(P)-.17,.005)
    for i in range(6): reg=np.maximum(np.abs(t-.0-.035*i)-.024,.012-z(P));d=np.minimum(d,plate(b,np.maximum(reg,z(P)-.15),.021+.12*np.clip(t-.0-.035*i,0,.03),.002,.004,.003))
    toe=capsule(Q,A(.2,-.18,.035),A(.2,-.255,.028),.05,.014);return smax(smin(d,toe,.02),.0-z(P)+.001,.003)
for s in(1,-1):
    o='lr'[s<0];m=lambda a,b:(a,b) if s>0 else(A(-b[0],a[1],a[2]),A(-a[0],b[1],b[2]))
    l,h=m(A(.02,-.2,.1),A(.31,.17,.92));add('leg'+o,lambda P,s=s:legp(P,s),l,h,steel('#4e5056',lambda P:0*z(P)),legw(o),1500,dent)
    l,h=m(A(.08,-.3,0),A(.32,.14,.19));add('foot'+o,lambda P,s=s:foot(P,s),l,h,steel('#46484d'),lambda P,o=o:B.weights(P,['foot_'+o,'ball_'+o,'calf_'+o]),800,dent)
# ---------- helmet: closed, with a keel, a T-shaped opening and brass edges
hc=A(0,-.052,1.775)
def slit(P):
    x=np.abs(P[:,0]);eye=np.maximum(np.abs(z(P)-(1.776+.10*x))-.0095,x-.074);nose=np.maximum(x-.0075-.09*np.clip(1.765-z(P),0,.2)*.55,np.maximum(z(P)-1.776,1.655-z(P)))
    return np.where(P[:,1]<-.05,np.minimum(eye,nose),.1)
def helmb(P):
    x=np.abs(P[:,0]);d=ell(P,hc+A(0,.006,.012),(.112,.138,.150))
    j=ell(P,hc+A(0,-.022,-.075),(.092,.118,.115));d=smin(d,j,.05)
    keel=smax(np.abs(P[:,0])-.004-.05*np.clip(-(L((P-hc)[:,1:])-.155),0,1)*0,np.maximum(np.abs(L((P-hc-A(0,.008,.012))[:,1:]/[.150,.166])-1)*.15-.018,1.80-z(P)),.006)
    return smin(d-.012*np.exp(-x/.02)*sm(0,-.08,P[:,1]),keel,.016)
def helm(P):
    b=helmb(P);cut=1.622+.05*sm(-.12,.02,P[:,1])-.035*np.exp(-np.abs(P[:,0])/.03)*sm(-.08,-.14,P[:,1])
    s=slit(P);d=smax(smax(np.abs(b+.005)-.005-.0045*np.exp(-(np.maximum(s,0)/.007)**2)*(s>-.004),-s,.003),cut-z(P),.004)
    band=smax(np.abs(b-.002)-.0045,np.abs(z(P)-1.838+.12*(P[:,1]+.05)*0)-.011,.003);d=np.minimum(d,band)
    neckl=[]
    for i in range(3): r=.098+.012*i;zz=1.655-.026*i;q=L((P-A(0,-.035,0))[:,:2]*[1,.93]);d=np.minimum(d,smax(np.abs(q-r-.35*np.clip(zz-z(P),0,.05))-.004,np.maximum(np.abs(z(P)-zz+.012)-.020,-.0*q),.003))
    return d
def helmr(P): s=slit(P);return np.maximum(np.exp(-(np.maximum(s-.004,0)/.006)**2)*(P[:,1]<-.08),np.exp(-((z(P)-1.838)/.010)**4)*(helmb(P)>.000))
def helmh(P):
    x=np.abs(P[:,0]);h=dent(P)
    for i in range(3):
        for k in range(4): h=h-.004*sm(.0055,.0035,L(np.c_[x-.036-.014*i,z(P)-1.715+.017*k+.004*i]))*(P[:,1]<-.08)
    return h
add('helm',helm,(-.17,-.24,1.55),(.17,.16,1.97),steel('#5a5c61',helmr),lambda P:B.weights(P,['head']),2000,helmh,res=.0035)
add('face',lambda P:ell(P,hc+A(0,.0,-.01),(.094,.112,.135)),(-.13,-.2,1.6),(.13,.1,1.93),lambda P,N,c,ao:(np.tile(C('#050404'),(len(P),1)),np.full(len(P),.95),np.zeros(len(P))),lambda P:B.weights(P,['head']),160,res=.01)
# ---------- wolf fur over the shoulders: a dense body, tufts are added in build.py
def furb(P):
    a=np.arctan2(P[:,0],-(P[:,1]-.0));q=L((P-A(0,.012,0))[:,:2]*[.80,1.]);fr=sm(-.02,-.12,P[:,1])
    R=.158;zc=1.622-.055*fr+.012*np.cos(2*a);d=np.sqrt((q-R)**2*.75+(z(P)-zc)**2)-(.060+.016*sm(-.05,.1,P[:,1]))
    d=smin(d,ell(P,A(0,.115,1.55),(.23,.085,.12)),.05)
    return d-.016*(fbm(P,(26,26,14),3,40)-.5)*2
def furh(P): return .006*(ridge(P,(75,75,16),3,41)-.5)
def furm(P,N,c,ao):
    a=fbm(P,(8,8,6),3,42);f=ridge(P,(80,80,14),2,43);col=mixc(C('#2a221c')*np.ones((len(P),1)),C('#7d6f60'),f*.9*(.3+a)+.1*(N[:,2]>0));col=mixc(col,C('#0c0907'),np.clip(-c,0,1)*.8);return col*(.6+.6*a)[:,None],np.full(len(P),.95),np.zeros(len(P))
add('fur',furb,(-.29,-.24,1.42),(.29,.25,1.72),furm,lambda P:B.weights(P,['spine_03','clavicle_l','clavicle_r']),900,furh,res=.005)

# ---------- greatsword, in its own space: the grip is at 0 and the blade points to +z
def sword(P):
    x,y,t=np.abs(P[:,0]),np.abs(P[:,1]),P[:,2]
    w=.044-.013*sm(.15,1.08,t)-.05*np.clip(t-1.02,0,1)*.42;w=np.where(t>1.02,np.minimum(w,(1.17-t)*.14),w)
    w=w+.006*np.exp(-((t-.21)/.03)**2)
    th=.0062*(1-.35*sm(.2,1.1,t));bl=np.maximum((x/np.maximum(w,1e-3)+y/th-1)*th*.9,np.maximum(.10-t,t-1.17))
    bl=np.maximum(bl,-(np.maximum(np.maximum(x-.0065,.0036-y),t-.80)))
    gx=P[:,0];g=smax(np.sqrt((t-.115-.9*x*x)**2+y*y)-(.013-.03*(x-.05)*(x>.05)),x-.155,.004);g=np.minimum(g,ell(P,A(0,0,.118),(.033,.017,.022)));g=np.minimum(g,L(np.c_[x-.155,y,t-.115-.9*.155**2])-.017)
    gr=np.maximum(np.sqrt(x*x+(y*1.15)**2)-.0145-.0014*np.sin(t*420+np.arctan2(P[:,1],P[:,0])),np.maximum(t-.11,-.245-t));pm=ell(P,A(0,0,-.262),(.027,.021,.027));pm=np.minimum(pm,L(P-A(0,0,-.293))-.009)
    return np.minimum(np.minimum(bl,g),np.minimum(gr,pm))
def swordm(P,N,c,ao):
    t=P[:,2];x=np.abs(P[:,0]);st=steel('#8f949b',None,0,.9)(P,N,c,ao);br=steel('#6b5330')(P,N,c,ao);le=leather('#3a2016','#180c08')(P,N,c,ao)
    g=((t<.105)&(t>-.24)&(x<.021)).astype(float);b=((t<.145)&(g<.5)).astype(float)
    col=mixc(mixc(st[0]*1.25,br[0],b),le[0],g);fu=(x<.007)&(t>.16)&(t<.8);col[fu]*=.35
    return col,np.where(g>.5,le[1],np.where(b>.5,br[1],np.clip(st[1]-.12,.2,1))),np.where(g>.5,0,np.where(b>.5,br[2],np.maximum(st[2],.75)))
def grip(o):
    h,i,p,m=(H[k+'_'+o] for k in('hand','index_01','pinky_01','middle_01'));hd=nrm(m-h);up=(i-p);up=nrm(up-hd*(up@hd));n=np.cross(hd,up)
    pal=n if (H['thumb_02_'+o]-h)@n>0 else -n;  # the thumb leans to the side of the palm
    return h+hd*.098+pal*.034,up,hd,pal
gc,gu,gh,gp=grip('r')
SW=np.stack([gh,np.cross(gu,gh),gu],1)
add('sword',sword,(-.19,-.04,-.31),(.19,.04,1.19),swordm,rigid(hand_r=1.),900,lambda P:.35*dent(P)*(P[:,2]>.15),res=.0035)
parts[-1].xf=(SW,gc)
# ---------- loose cloth: cape and tabard, as flat meshes
rng=np.random.default_rng(3)
def sheet(nx,nz,fn,rag):
    u,v=np.meshgrid(np.linspace(-1,1,nx),np.linspace(0,1,nz));end=1-rag*np.abs(np.sin(np.arange(nx)*2.4+1)+.4*rng.random(nx))
    v=v*np.where(v>0,end[None,:],1);V=fn(u.ravel(),v.ravel());i=np.arange(nx*nz).reshape(nz,nx);a,b,c,d=i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]
    alt=(np.add.outer(np.arange(nz-1),np.arange(nx-1))%2).astype(bool)
    F=np.concatenate([np.stack([a,b,c],-1)[alt],np.stack([a,c,d],-1)[alt],np.stack([a,b,d],-1)[~alt],np.stack([b,c,d],-1)[~alt]]);return V,F
def cape(u,v): w=.215+.13*v;return np.c_[u*w,.185+.05*(1-u*u)+.045*v-.07*u*u*(1-v),1.53-1.22*v]
def tab(s): 
    def f(u,v): return np.c_[u*(.085+.012*v),s*(.195+.085*v-.02*u*u)+.005,1.075-.56*v]
    return f
red=cloth('#5a1712','#1d0706',.9)
def capem(P,N,c,ao):
    r=red(P,N,c,ao);e=sm(.55,.30,z(P)+.12*(noise(P,(30,30,8),50)-.5));col=mixc(r[0],C('#0d0808'),e*.75);return col,r[1],r[2]
def sheeth(P): return .003*(fbm(P,(26,26,5),3,51)-.5)*2+.0007*noise(P,(330,330,330),52)
sheets=[('cape',*sheet(13,15,cape,.09),capem,sheeth,'spine_03'),('tabard_front',*sheet(5,9,tab(-1),.10),capem,sheeth,'pelvis'),('tabard_back',*sheet(5,9,tab(1),.10),capem,sheeth,'pelvis')]
TEXEL=dict(helm=1.35,cuirass=1.1,under=.75,face=.3,cape=.8,sword=.9)
TUFTS=[(.030,.023,.018),(.23,.185,.14)]
def tufts(cell):
    "leaves of fur along the mantle, pointing out and down"
    r=np.random.default_rng(11);p=[q for q in parts if q.name=='fur'][0];V,F=p.cubes(.012);N=grad(p.f,V)
    ok=(N[:,2]>-.45);ids=r.permutation(np.nonzero(ok)[0]);S=[]
    for i in ids:
        if all(((V[i]-V[j])**2).sum()>.021**2 for j in S): S.append(i)
        if len(S)>=430: break
    Vs=[];Ns=[];U=[];Fs=[]
    for i in S:
        n=N[i];out=V[i]*[1,1,0];out=out/max(np.linalg.norm(out),1e-6);d=nrm(n*.55+out*.35+A(0,.05,-.75)+.35*(r.random(3)-.5));w=nrm(np.cross(n,d));l=.055+.04*r.random();b=len(Vs);a=V[i]-n*.006
        W=.013+.006*r.random();q=[a-w*W,a+w*W,a+d*l*.55+n*.012-w*W*.75,a+d*l*.55+n*.012+w*W*.75,a+d*l+n*.004+A(0,0,-.012)]
        Vs+=q;nn=nrm(n+.3*out);Ns+=[nn]*5;o,s=cell[r.integers(4)];U+=[o+s*u for u in([0,0],[0,1],[.55,.1],[.55,.9],[1,.5])];g=np.cross(q[1]-q[0],q[3]-q[0])@nn>0;Fs+=[x if g else x[::-1] for x in([b,b+1,b+3],[b,b+3,b+2],[b+2,b+3,b+4])]
    Vs=np.array(Vs);root=np.repeat(Vs[::5],5,0);return Vs,np.array(Ns),np.array(U),np.array(Fs),p.bind(root)

THIN=('skirt','tassets','pauldron','vambrace','eg','leg','hand','foot','helm','he')
