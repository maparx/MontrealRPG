"""Shapes the free human body into the build of each figure, with its skeleton. Writes body_<figure>.npz."""
import numpy as np,gzip,json,os
from paths import BODY_DATA as P,OUT
def load():
    V=[];F=[];grp=None;G={};
    for l in open(P+'3dobjs/base.obj'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='g': grp=s[1]
        elif s[0]=='f':
            f=[int(x.split('/')[0])-1 for x in s[1:]]
            G.setdefault(grp,[]).append(f)
    return np.array(V),G
def target(name):
    p=P+'targets/'+name+'.target.gz'
    I=[];D=[]
    for l in gzip.open(p,'rt'):
        if l[0]=='#' or not l.strip(): continue
        s=l.split(); I.append(int(s[0])); D.append([float(x) for x in s[1:4]])
    return np.array(I),np.array(D)
def build(targets,height):
    V,G=load()
    for n,w in targets.items():
        i,d=target(n); V[i]+=w*d
    J={}
    def j(cube): 
        idx=sorted({i for f in G[cube] for i in f}); return V[idx].mean(0)
    rig=json.load(open(P+'rigs/standard/rig.game_engine.json'))
    names=[];parents={};heads={};tails={}
    def pt(s):
        if s['strategy']=='CUBE': return j(s['cube_name'])
        if s['strategy']=='MEAN': return V[s['vertex_indices']].mean(0)
        if s['strategy']=='VERTEX': return V[s['vertex_index']]
        raise Exception(s)
    bones=rig.get('bones',rig)
    for n,b in bones.items(): parents[n]=b['parent'];heads[n]=pt(b['head']);tails[n]=pt(b['tail'])
    order=[]
    def add(n):
        order.append(n)
        for c in bones:
            if parents[c]==n: add(c)
    add('Root')
    # to z up, facing -y, metres
    quads=np.array([f for f in G['body'] if len(f)==4]); 
    used=np.unique(quads); 
    T=lambda a: np.stack([a[...,0],-a[...,2],a[...,1]],-1)
    B=T(V); zmin=B[used,2].min(); s=height/(B[used,2].max()-zmin)
    f=lambda a:(T(a)-[0,0,zmin])*s
    W=np.zeros((len(V),len(order)),np.float32)
    ws=json.load(open(P+'rigs/standard/weights.game_engine.json'))['weights']
    for k,b in enumerate(order):
        for i,w in ws.get(b,[]): W[i,k]=w
    remap=-np.ones(len(V),int);remap[used]=np.arange(len(used))
    W=W[used];W/=np.maximum(W.sum(1,keepdims=True),1e-6)
    eye={}
    for e in 'lr':
        ix=np.unique([i for q in G['helper-%s-eye'%e] for i in q]); eye[e]=f(V[ix]).mean(0)
    return dict(V=f(V)[used],Q=remap[quads],W=W,bones=np.array(order),parent=np.array([order.index(parents[n]) if parents[n] else -1 for n in order]),
      head=np.array([f(heads[n]) for n in order]),tail=np.array([f(tails[n]) for n in order]),eyes=np.array([eye['l'],eye['r']]))
def sym(d,n,w): d[n.replace('@','l-')]=w; d[n.replace('@','r-')]=w
M='macrodetails/'
war={M+'caucasian-male-young':1,M+'universal-male-young-maxmuscle-averageweight':1,M+'height/male-young-maxmuscle-averageweight-maxheight':.6,M+'proportions/male-young-maxmuscle-averageweight-idealproportions':.5,'torso/torso-vshape-incr':.5,'head/head-scale-vert-decr':.0}
sym(war,'arms/@upperarm-shoulder-muscle-incr',.7);sym(war,'arms/@lowerarm-scale-horiz-incr',.4);sym(war,'hands/@hand-scale-incr',.6)
mon={M+'african-male-old':.5,M+'asian-male-old':.5,M+'universal-male-old-maxmuscle-minweight':1,M+'height/male-young-maxmuscle-averageweight-maxheight':1,'torso/torso-vshape-incr':1,'torso/measure-shoulder-dist-incr':1,
 'torso/torso-muscle-dorsi-incr':1,'torso/torso-scale-horiz-incr':.6,'arms/measure-lowerarm-length-incr':1,'arms/measure-upperarm-length-incr':.8,'neck/measure-neck-height-decr':.8}
for n,w in [('arms/@lowerarm-muscle-incr',1),('arms/@lowerarm-scale-horiz-incr',1),('arms/@upperarm-shoulder-muscle-incr',1),('hands/@hand-scale-incr',1.6),('hands/@hand-fingers-length-incr',1),('hands/@hand-fingers-diameter-incr',.6),('feet/@foot-scale-incr',1)]: sym(mon,n,w)
# half man, half woman and of average build, so that anyone can see themselves in the hero
civ={M+'caucasian-male-young':.5,M+'caucasian-female-young':.5}
if __name__=='__main__':
    for n,t,h in [('warrior',war,1.88),('fiend',mon,2.02),('civilian',civ,1.75)]:
        d=build(t,h); os.makedirs(OUT,exist_ok=True);np.savez(OUT+'/body_%s.npz'%n,**d); print(n,d['V'].min(0),d['V'].max(0),len(d['V']))
        for b,h_ in zip(d['bones'],d['head']): 
            if not any(x in b for x in('index','ring','pinky','middle_02','middle_03','thumb')) and not b.endswith('_r'): print(b,h_.round(3))
