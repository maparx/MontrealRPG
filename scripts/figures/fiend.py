"""The sculpture of the fiend. warrior.py explains how a sculpture is written."""
from sdf import *
from paths import OUT
B=Body(OUT+'/body_fiend.npz');H=B.head;z=lambda P:P[:,2]
C=lambda h:np.array([(int(h[i:i+2],16)/255)**2.2 for i in(1,3,5)])
parts=[]
def add(*a,**k): parts.append(Part(*a,**k))
def mixc(a,b,t): return a+(b-a)*np.clip(t,0,1)[:,None]
def mir(P): Q=P.copy();Q[:,0]=np.abs(Q[:,0]);return Q
S,E,HA=H['upperarm_l'],H['lowerarm_l'],H['hand_l'];TH,K,F=H['thigh_l'],H['calf_l'],H['foot_l']
# ---------- flesh
hd=A(0,-.10,1.925)           # middle of the skull, pushed forward
def skull(Q):
    c=lambda *v:hd+A(*v)
    d=ell(Q,c(0,.035,.03),(.092,.130,.090));d=smin(d,ell(Q,c(0,-.075,-.030),(.064,.085,.062)),.05)
    d=smin(d,capsule(Q,c(0,-.105,.036),c(.075,-.070,.052),.024,.026),.022)
    d=smin(d,tube(Q,[c(.086,.0,-.015),c(.076,-.07,-.022),c(.040,-.135,-.032)],[.018,.024,.016]),.018)
    return d
def jaw(Q):
    c=lambda *v:hd+A(*v);return tube(Q,bez(c(.080,.005,-.050),c(.078,-.12,-.150),c(0,-.165,-.118),7),[.026,.027,.027,.026,.025,.025,.028])
def flesh(P):
    Q=mir(P);b=B(P,.004)
    cut=(P-A(0,-.03,1.82))@nrm(A(0,-.35,1));b=smax(b,cut,.03)
    b=smin(b,capsule(Q,A(.02,.03,1.80),S+A(-.02,.02,.035),.070,.062),.06)          # neck muscle to the shoulders
    b=smin(b,capsule(Q,A(0,.02,1.74),hd+A(0,.05,-.02),.095,.070),.05)                # thick neck
    b=smin(b,ell(Q,S+A(.035,.0,.0),(.092,.088,.098)),.035)
    b=smin(b,ell(Q,A(.075,.085,1.62),(.10,.075,.15)),.05)                            # hump
    b=smin(b,capsule(Q,E+(HA-E)*.12,E+(HA-E)*.5,.068,.060),.035)
    b=smin(b,ell(Q,A(.095,-.115,1.585),(.095,.055,.075),rot((0,1,0),18)),.03)
    b=smin(b,capsule(Q,TH+(K-TH)*.25+A(.02,-.02,0),TH+(K-TH)*.72,.102,.076),.045);b=smin(b,capsule(Q,K+(F-K)*.12+A(0,.028,0),K+(F-K)*.42+A(0,.03,0),.058,.050),.03)
    b=smax(b,-ell(Q,A(0,-.17,1.31),(.115,.075,.12)),.06)                             # starved belly
    s=skull(Q);j=jaw(Q);h=smin(s,smin(j,capsule(Q,hd+A(.07,.02,-.05),A(.05,.0,1.78),.035,.05),.03),.025)
    b=smin(b,h,.035)
    b=smax(b,-ell(Q,hd+A(0,-.115,-.076),(.052,.085,.030)),.012)                      # open mouth
    b=smax(b,-ell(Q,hd+A(.041,-.128,.010),(.024,.030,.017),rot((0,1,0),-14)),.010)   # eye sockets
    b=smax(b,-capsule(Q,hd+A(.008,-.165,-.022),hd+A(.012,-.15,-.004),.009,.005),.006)
    x=Q[:,0];front=sm(.10,-.02,P[:,1])
    m=sm(1.33,1.40,z(P))*sm(1.63,1.54,z(P))*sm(.035,.07,x)*sm(.27,.2,x)
    b=b-.0085*m*(np.sin((z(P)+.42*x*np.sign(P[:,1]+.05)*-1+.0)*2*np.pi/.046))        # ribs
    v=sm(1.15,1.25,z(P))*sm(.05,.0,x)*sm(.0,.05,P[:,1]);b=b-.010*v*(1+np.sin(z(P)*2*np.pi/.055))
    limb=sm(.30,.36,x)+sm(1.05,.95,z(P));t=np.where(x>.3,(Q@nrm(HA-S)),z(P))
    b=b-.0035*np.clip(limb,0,1)*(ridge(P,(16,16,7),2,60)-.5)*2                         # sinews
    return b-.006*(fbm(P,(11,11,9),3,61)-.5)
def crack(P):
    c=cells(P+.05*np.c_[noise(P,(9,9,9),70),noise(P,(9,9,9),71),noise(P,(9,9,9),72)],(11,11,8),3);l=1-sm(.02,.085,c[:,1]-c[:,0])
    Q=mir(P);w=sm(.24,.10,L((Q-A(.0,-.15,1.60))*[1,.6,.75]))+sm(.16,.05,L((Q-HA)*[1,1,1])-.05)*.9+sm(.13,.05,L(Q-A(0,-.12,1.80)))+.8*sm(.12,.05,L((Q-A(0,.16,1.62))*[1,1,.45]))
    return l,np.clip(w*(.35+1.1*noise(P,(6,6,6),73)),0,1)
def fleshh(P):
    l,w=crack(P);p=cells(P,(95,95,95),5);return .0016*(ridge(P,(48,48,30),3,62)-.55)*2+.0010*(p[:,0]-.5)-.006*l*np.clip(w*1.6,0,1)
def fleshm(P,N,c,ao):
    big=fbm(P,(6,6,6),4,63);f=fbm(P,(45,45,45),3,64);v=1-np.abs(2*noise(P,(17,17,9),65)-1)
    col=mixc(C('#4a434b')*np.ones((len(P),1)),C('#7d716b'),(big-.3)*1.7);col=mixc(col,C('#5a2620'),sm(.50,.68,fbm(P,(9,9,7),3,66)+.12*np.clip(c,-1,1))*.75)
    col=mixc(col,C('#2b2330'),sm(.86,.99,v)*.65);col=col*(.55+.9*f)[:,None]
    x=np.abs(P[:,0]);dark=np.maximum(sm(L(HA-S)*.62,L(HA-S)*1.05,(mir(P)-S)@nrm(HA-S))*(x>.3),sm(.62,.10,z(P)));col=mixc(col,C('#1b1719')*(.5+f)[:,None],dark*.88)   # burnt hands and feet
    col=mixc(col,C('#b3a08c'),np.clip(c,0,1)*.45);col=mixc(col,C('#160b0b'),np.clip(-c,0,1)*.8)
    m=L((mir(P)-hd-A(0,-.09,-.076))*[1,.8,1.3]);col=mixc(col,C('#3b0a07'),sm(.062,.040,m)*.9)
    l,w=crack(P);e=l*sm(.25,.6,w);halo=sm(.0,1,w)*.0;col=mixc(col,C('#141012'),np.clip(w*1.2,0,1)*(1-l)*.55);col=mixc(col,C('#ff6a1c'),e)
    inn=sm(.045,.020,m)*.35;col=mixc(col,C('#ff4a10'),inn);e=np.maximum(e*.85,inn)
    return col,np.clip(.58-.16*f+.25*dark,.3,.95),np.zeros(len(P)),e
def fb(P): return B.weights(P)
hb=lambda P:B.weights(P,['head'])
add('flesh',flesh,B.V.min(0)-.05,B.V.max(0)+A(.05,.06,.08),fleshm,fb,4300,fleshh,res=.005)
# ---------- eyes
add('eyes',lambda P:L(mir(P)-hd-A(.041,-.108,.011))-.0165,hd+A(-.08,-.16,-.03),hd+A(.08,-.05,.05),lambda P,N,c,ao:(np.tile(C('#ff8a2a'),(len(P),1)),np.full(len(P),.3),np.zeros(len(P)),np.ones(len(P))),hb,80,res=.004)
# ---------- horns, spikes, teeth and claws
def bone(tip,root,f):
    a,b=C(root),C(tip)
    def m(P,N,c,ao):
        t=f(P);n=fbm(P,(30,30,30),3,80);col=mixc(a*np.ones((len(P),1)),b,t*(.6+.8*n))*(.6+.8*n)[:,None];col=mixc(col,C('#d9ccb0'),np.clip(c,0,1)*.4);col=mixc(col,C('#120d0a'),np.clip(-c,0,1)*.8);return col,.42+.3*n,np.zeros(len(P))
    return m
hz=bez(hd+A(.066,.010,.085),hd+A(.33,.10,.10),hd+A(.285,-.16,.335),14);hr=np.linspace(1,0,14)**.8*.047+.004
hz2=bez(hd+A(.080,.050,.040),hd+A(.20,.12,.0),hd+A(.17,-.01,-.13),9);hr2=np.linspace(1,0,9)**.8*.028+.003
def along(P,pts):
    from scipy.spatial import cKDTree
    f=np.concatenate([np.linspace(pts[i],pts[i+1],12,endpoint=False) for i in range(len(pts)-1)]);return cKDTree(f).query(mir(P))[1]/len(f)
def horns(P):
    Q=mir(P);d=np.minimum(tube(Q,hz,hr)+.0035*np.sin(along(P,hz)*150)*sm(.8,.2,along(P,hz)),tube(Q,hz2,hr2))
    for a,b,r in[((.02,-.09,.075),(.032,-.135,.125),.013),((.052,-.06,.085),(.085,-.09,.135),.013),((.085,-.03,-.10),(.125,-.06,-.135),.013),((.06,-.09,-.13),(.085,-.135,-.175),.012)]: d=np.minimum(d,capsule(Q,hd+A(*a),hd+A(*b),r,.0015))
    return d
add('horns',horns,hd+A(-.36,-.24,-.22),hd+A(.36,.18,.40),bone('#c9b693','#1d1614',lambda P:np.where(P[:,2]>hd[2]+.05,along(P,hz),.7)**1.3),hb,900,lambda P:.0015*(ridge(P,(25,25,60),2,81)-.5),res=.004)
def teeth(P):
    Q=mir(P);d=np.full(len(P),9.);r=np.random.default_rng(4)
    for i,t in enumerate(np.linspace(.0,1,6)):
        a=-np.pi/2+t*1.25;p=hd+A(.050*np.cos(a)+.0,-.090+.070*np.sin(a),-.046);l=.034 if i in(1,2) else .02+.008*r.random();d=np.minimum(d,capsule(Q,p+A(0,.004,.012),p+A(0,-.004,-l),.0075,.0012))
        q=hd+A(.055*np.cos(a),-.090+.068*np.sin(a),-.108);l=.036 if i==2 else .018+.01*r.random();d=np.minimum(d,capsule(Q,q+A(0,0,-.01),q+A(0,-.004,l),.0075,.0012))
    return d
add('teeth',teeth,hd+A(-.08,-.19,-.15),hd+A(.08,.0,.0),bone('#d8c9a2','#6d5a3c',lambda P:np.full(len(P),.8)),hb,420,res=.0032)
sp=[]
for i in range(9):
    t=i/8;zz=1.80-.62*t;q=A(0,.30,zz);
    for _ in range(12): q=q-A(0,1,0)*np.clip(flesh(q[None])[0],-.05,.05)
    l=.05+.13*np.sin(np.pi*(t*.8+.12));sp.append((q-A(0,.02,0),q+nrm(A(0,1,.75-.5*t))*l,.022-.006*t))
for a,l in[((.10,.10,.16),.10),((.17,.06,.13),.085),((.035,.11,.115),.075)]:
    q=A(.20,.02,1.60)+A(*a);dr=nrm(q-A(.16,.0,1.60))
    for _ in range(12): q=q-dr*np.clip(flesh(q[None])[0],-.05,.05)
    sp.append((q-dr*.02,q+dr*l,.021));
el=nrm(A(.35,.85,.35));sp.append((E+el*.02,E+el*.17,.026))
def spikes(P): Q=mir(P);return np.minimum.reduce([capsule(Q,a,b,r,.0015) for a,b,r in sp])
def spt(P):
    Q=mir(P);t=np.zeros(len(P));best=np.full(len(P),9.)
    for a,b,r in sp: d=capsule(Q,a,b,r,.0015);u=np.clip((Q-a)@(b-a)/((b-a)@(b-a)),0,1);k=d<best;t[k]=u[k];best[k]=d[k]
    return t
add('spikes',spikes,(-.62,-.12,1.05),(.62,.42,2.05),bone('#bfae8d','#2a1d18',spt),fb,900,res=.005)
cl=[]
for f in('index','middle','ring','pinky','thumb'):
    a=H[f+'_03_l'];b=B.tail[f+'_03_l'];d=nrm(b-a);dn=nrm(d+A(0,0,-.35));cl.append((b-d*.012,b+dn*(.085 if f!='thumb' else .065),.0135))
toe=B.V[(B.V[:,2]<.05)&(B.V[:,0]>.05)];
for x0 in(-.055,-.018,.018,.05):
    k=toe[np.abs(toe[:,0]-(H['ball_l'][0]+x0))<.012];q=k[k[:,1].argmin()];q=A(q[0],q[1],.028);cl.append((q+A(0,.02,.006),q+A(x0*.25,-.062,-.024),.0145))
def claws(P): Q=mir(P);return np.minimum.reduce([capsule(Q,a,(a+b)/2+A(0,0,.012),r,r*.75) for a,b,r in cl]+[capsule(Q,(a+b)/2+A(0,0,.012),b,r*.75,.0012) for a,b,r in cl])
lim=[f+'_0' for f in('index','middle','ring','pinky','thumb')]+['ball_l','ball_r','foot_l','foot_r']
add('claws',claws,(-.9,-.75,.0),(.9,.0,1.32),bone('#4a3f38','#0d0a0a',lambda P:np.full(len(P),.6)),lambda P:B.weights(P,['hand_l']+['hand_r']+lim),900,res=.006 if False else .005)
# ---------- rags around the hips, a collar and broken shackles
def rag(P):
    t=z(P);an=np.arctan2(P[:,0],-P[:,1]);k=1+.38*sm(1.20,.80,t);q=np.c_[P[:,0]/.178,(P[:,1]-.0)/.150]/k[:,None]
    d=(L(q)-1)*.15*k-.014*np.sin(an*8+3*fbm(P,(4,4,3),2,90))*sm(1.18,1.0,t);hem=.90-.13*np.cos(an*2)*1+.06*np.abs(np.sin(an*5.5+.6))+.03*np.sin(an*17)
    d=smax(np.abs(d)-.006,np.maximum(hem-t,t-1.19),.004);b=smax(np.abs(d*0+(L(q)-1)*.15*k-.006)-.012,np.abs(t-1.165)-.016,.006);return np.minimum(d,b)
def ragm(P,N,c,ao):
    b=fbm(P,(8,8,5),4,91);f=noise(P,(240,240,240),92);col=mixc(C('#1a1210')*np.ones((len(P),1)),C('#54392a'),b*1.6-.3)*(.6+.8*f)[:,None];col=mixc(col,C('#3a0d08'),sm(.55,.7,fbm(P,(7,7,5),3,93))*.6);return col,np.full(len(P),.94),np.zeros(len(P))
def legs(P):
    W=np.zeros((len(P),len(B.bones)));a=sm(1.14,.82,z(P))*.8;l=sm(-.1,.1,P[:,0]);I=B.bones.index;W[:,I('pelvis')]=1-a;W[:,I('thigh_l')]=a*l;W[:,I('thigh_r')]=a*(1-l);return W
add('rag',rag,(-.36,-.32,.68),(.36,.32,1.21),ragm,legs,900,lambda P:.0012*noise(P,(300,300,120),94),res=.005)
fa=nrm(HA-E);wr=HA-fa*.055
def iron(P):
    Q=mir(P);t=(Q-wr)@fa;r=L(Q-wr-t[:,None]*fa);d=smax(np.abs(r-.058)-.009,np.abs(t)-.030,.006)
    p=nrm(np.cross(fa,A(0,1,0)));p=-p if p[2]>0 else p;c=wr+p*.066
    for i in range(4):
        u=c+p*(.012+.034*i);R=frame(p,(0,1,0) if i%2 else fa);q=(Q-u)@R;x=np.maximum(np.abs(q[:,0])-.012,0);d=np.minimum(d,np.sqrt((np.sqrt(x*x+q[:,1]**2)-.0135)**2+q[:,2]**2)-.0052)
    return d
def ironm(P,N,c,ao):
    b=fbm(P,(30,30,30),4,95);col=mixc(C('#3d3d40')*np.ones((len(P),1)),C('#4d2614'),sm(.4,.6,b))*(.5+b)[:,None];col=mixc(col,C('#8f8a80'),np.clip(c,0,1)*.6);return col,.45+.35*b,np.clip(.95-1.1*sm(.4,.6,b),.1,1)
add('iron',iron,(-.82,-.50,.95),(.82,.0,1.38),ironm,lambda P:B.weights(P,['lowerarm_l','lowerarm_r']),1000,lambda P:.001*fbm(P,(90,90,90),2,96),res=.0042)
THIN=('rag',);TEXEL=dict(flesh=1.,horns=.9,teeth=1.2,claws=.7,spikes=.7,rag=.7,eyes=1.5)
