"""Moves the skeleton with recorded movements and writes the figure as one glTF file."""
import sys;
import importlib,json,struct,io,numpy as np
from scipy.spatial.transform import Rotation as Rn
from PIL import Image
from paths import OUT,RECORDED
name,cfgname,dst=sys.argv[1:4];C=importlib.import_module(cfgname)
L=lambda v:np.linalg.norm(v,axis=-1)
m=np.load(OUT+'/%s_mesh.npz'%name);bd=np.load(C.BODY);bones=[str(b) for b in bd['bones']];par=bd['parent'];head=bd['head'].copy()
head[0]=0
an=np.load(RECORDED);sb=[str(b) for b in an['bones']];rest=an['rest'];si={b:i for i,b in enumerate(sb)};src=lambda b:si['root' if b=='Root' else b]
def rm(a): u,_,v=np.linalg.svd(a);return u@v
# source rest: joints
sh={b:rest[src(b)][:3,3] for b in bones};th={b:head[i] for i,b in enumerate(bones)}
def swing(a,b):
    a=a/L(a);b=b/L(b);v=np.cross(a,b);c=a@b
    return Rn.from_rotvec(v/max(L(v),1e-9)*np.arctan2(L(v),c)).as_matrix()
def fr(h,mid,ix,pk): x=mid-h;x=x/L(x);y=ix-pk;y=y-x*(x@y);y=y/L(y);return np.stack([x,y,np.cross(x,y)],1)
child={'upperarm':'lowerarm','lowerarm':'hand','thigh':'calf','calf':'foot'}
AL={}
for i,b in enumerate(bones):
    base,_,s=b.rpartition('_')
    if base in child: k=child[base]+'_'+s;p=np.eye(3) if base in('upperarm','thigh') else AL[bones[par[i]]];AL[b]=swing(p@(th[k]-th[b]),sh[k]-sh[b])@p
    elif base=='hand': g=lambda d:fr(d['hand_'+s],d['middle_01_'+s],d['index_01_'+s],d['pinky_01_'+s]);AL[b]=g(sh)@g(th).T
    elif any(b.startswith(f) for f in('index','middle','ring','pinky','thumb')):
        n=int(b[-3]);p=AL[bones[par[i]]]
        if n<3: k=b[:-3]+str(n+1)+b[-2:];AL[b]=swing(p@(th[k]-th[b]),sh[k]-sh[b])@p
        else: AL[b]=p
    else: AL[b]=np.eye(3)
leg=lambda d:L(d['thigh_l']-d['calf_l'])+L(d['calf_l']-d['foot_l'])
SC=leg(th)/leg(sh)
V=m['pv'];W=m['w'];foot=np.nonzero((W[:,[bones.index(b) for b in('foot_l','foot_r','ball_l','ball_r')]].sum(1)>.5))[0][::5]
def fk(Rw,pel):
    "world rotations and places of all bones"
    pos=np.zeros((len(bones),3))
    for i,b in enumerate(bones):
        p=par[i]
        if b=='pelvis': pos[i]=pel
        elif p>=0: pos[i]=pos[p]+Rw[p]@(head[i]-head[p])
    return pos
def ik(Rw,pos,s,goal,handR,limb=('upperarm','lowerarm','hand')):
    "bends one arm or leg so that its end reaches the goal"
    u,l,h=(bones.index(x+'_'+s) for x in limb);a,b,c=pos[u],pos[l],pos[h];la,lb=L(b-a),L(c-b);d=goal-a;dl=min(L(d),(la+lb)*.995);d=d/L(d)
    pole=b-a;pole=pole-d*(pole@d);pole/=max(L(pole),1e-6);ca=(la*la+dl*dl-lb*lb)/(2*la*dl);nb=a+d*la*ca+pole*la*np.sqrt(max(1-ca*ca,0));nc=a+d*dl
    r1=swing(b-a,nb-a);r2=swing(r1@(c-b),nc-nb)
    old=Rw[h].copy();Rw[u]=r1@Rw[u];Rw[l]=r2@r1@Rw[l];D=handR@old.T
    for i,x in enumerate(bones):
        q=i
        while q>=0 and q!=h: q=par[q]
        if q==h: Rw[i]=D@Rw[i]
clips={}
for out,c in C.CLIPS.items():
    A=an['clip_'+c['src']];a,b=c.get('cut',(0,len(A)-1));sp=c.get('rate',1.);n=int(round((b-a)/sp))+1;fs=np.clip(a+np.arange(n)*sp,a,b);RW=[];PP=[]
    for f in fs:
        i0=int(f);i1=min(i0+1,len(A)-1);t=f-i0;Rw=np.zeros((len(bones),3,3))
        for i,bn in enumerate(bones):
            k=src(bn);r0=rm(A[i0,k,:3,:3])@rm(rest[k][:3,:3]).T;r1=rm(A[i1,k,:3,:3])@rm(rest[k][:3,:3]).T
            r=r0@Rn.from_rotvec(Rn.from_matrix(r0.T@r1).as_rotvec()*t).as_matrix();Rw[i]=r@AL[bn]
        k=si['pelvis'];pel=((A[i0,k,:3,3]*(1-t)+A[i1,k,:3,3]*t)-sh['pelvis'])*SC+th['pelvis']
        # posture changes on top of the recording: turns a bone and everything above it
        for bn,axis,deg in C.POSTURE(out,(f-a)/max(b-a,1)):
            top=bones.index(bn);D=Rn.from_rotvec(np.radians(deg)*np.array(axis,float)).as_matrix()
            for i in range(len(bones)):
                q=i
                while q>=0 and q!=top: q=par[q]
                if q==top: Rw[i]=D@Rw[i]
        if 'stride' in c: # shorter or longer steps, with the feet on the ground just as long
            pos=fk(Rw,pel)
            for s in 'lr': h=bones.index('foot_'+s);ik(Rw,pos,s,pos[h]*[1,c['stride'],1]+[0,pel[1]*(1-c['stride']),0],Rw[h].copy(),('thigh','calf','foot'))
        if hasattr(C,'FIX'): C.FIX(out,Rw,pel,fk,ik,bones,head)
        RW.append(Rw);PP.append(pel)
    RW=np.array(RW);PP=np.array(PP)
    if c.get('loop'): # close the loop exactly
        RW[-1]=RW[0];PP[-1]=PP[0]
    # stand on the ground: the lowest sole of the clip (or of its first frame when it falls)
    low=[]
    for Rw,p in zip(RW,PP):
        pos=fk(Rw,p);M=np.einsum('bij,vj->bvi',Rw,V[foot])+(pos-np.einsum('bij,bj->bi',Rw,head))[:,None];low.append(np.einsum('vb,bv->v',W[foot],M[:,:,2]).min())
    low=np.array(low);g=c.get('ground','min');dz=-(low.min() if g=='min' else low[0]);PP[:,2]+=dz
    if g=='each': PP[:,2]+=-(low-low[0])*1.0-0
    clips[out]=(RW,PP)
    fl=[bones.index('foot_l'),bones.index('foot_r')];posf=np.array([fk(r,p)[fl] for r,p in zip(RW,PP)])
    if c.get('loop') and c.get('moves'):
        v=np.diff(posf[:,:,1],axis=0)*30;h=posf[:-1,:,2]
        for s in(0,1): st=h[:,s]<h[:,s].min()+.03;print(out,'speed',v[st,s].mean().round(2),'stance frames',np.nonzero(st)[0],'side',posf[st.nonzero()[0],s,0].mean().round(3),'len',(len(RW)-1)/30, 'under body', (np.abs(posf[:-1,s,1]-PP[:-1,1])+5*~st).argmin()/30)
    if c.get('hand'):
        hp=np.array([fk(r,p)[bones.index(c['hand'])] for r,p in zip(RW,PP)]);print(out,'len',(len(RW)-1)/30,'hand speed',(L(np.diff(hp,axis=0))*30).round(1),'forward',(-hp[:,1]).round(2),'side',hp[:,0].round(2))
# --- write
Z=np.array([[1,0,0],[0,0,1],[0,-1,0]],float)  # our z up, facing -y -> glTF y up, facing z
buf=bytearray();views=[];acc=[]
def put(b,target=None):
    while len(buf)%4: buf.append(0)
    v=dict(buffer=0,byteOffset=len(buf),byteLength=len(b));buf.extend(b)
    if target: v['target']=target
    views.append(v);return len(views)-1
def ac(a,typ,ct,mm=False,norm=False,target=None):
    d=dict(bufferView=put(a.tobytes(),target),componentType=ct,count=len(a),type=typ)
    if mm: d['min']=a.reshape(len(a),-1).min(0).tolist();d['max']=a.reshape(len(a),-1).max(0).tolist()
    if norm: d['normalized']=True
    acc.append(d);return len(acc)-1
f32=lambda a:a.astype(np.float32)
used=(W>.01).any(0);
nodes=[];
for i,b in enumerate(bones):
    p=par[i];t=Z@(head[i]-(head[p] if p>=0 else 0));nodes.append(dict(name=b,translation=[float(x) for x in t],children=[j for j in range(len(bones)) if par[j]==i]))
def prim(v,n,uv,f,w=None):
    o=np.argsort(-w,1)[:,:4] if w is not None else None;at=dict(POSITION=ac(f32(v@Z.T),'VEC3',5126,True),NORMAL=ac(f32(n@Z.T),'VEC3',5126),TEXCOORD_0=ac(f32(uv),'VEC2',5126))
    if w is not None:
        ww=np.take_along_axis(w,o,1);ww[ww<.02]=0;ww/=ww.sum(1,keepdims=True);o=np.where(ww>0,o,0);at['JOINTS_0']=ac(o.astype(np.uint8),'VEC4',5121);at['WEIGHTS_0']=ac(f32(ww),'VEC4',5126)
    return dict(attributes=at,indices=ac(f.astype(np.uint32).ravel()[:,None],'SCALAR',5125),material=0)
meshes=[dict(name=name,primitives=[prim(V,m['pn'],m['uv'],m['f'],W)])]
nodes.append(dict(name=name,mesh=0,skin=0));body=len(nodes)-1
for k in m.files:
    if k.startswith('sheet_') and k.endswith('_v'):
        n=k[6:-2];b=bones.index(str(m['sheet_%s_bone'%n]));meshes.append(dict(name=n,primitives=[prim(m[k]-head[b],m['sheet_%s_n'%n],m['sheet_%s_uv'%n],m['sheet_%s_f'%n])]));nodes.append(dict(name=n,mesh=len(meshes)-1));nodes[b]['children'].append(len(nodes)-1)
for n in nodes:
    if not n.get('children',1): n.pop('children')
ib=np.zeros((len(bones),4,4),np.float32)
for i in range(len(bones)): q=np.eye(4);q[:3,3]=-(Z@head[i]);ib[i]=q.T
skin=dict(joints=list(range(len(bones))),inverseBindMatrices=ac(ib.reshape(-1,16),'MAT4',5126),skeleton=0)
anims=[]
for k,(RW,PP) in clips.items():
    tm=ac(f32(np.arange(len(RW))/30)[:,None],'SCALAR',5126,True);ch=[];sm=[]
    for i,b in enumerate(bones):
        p=par[i];loc=RW[:,i] if p<0 else np.einsum('nji,njk->nik',RW[:,p],RW[:,i]);loc=Z@loc@Z.T;q=Rn.from_matrix(loc).as_quat()
        for j in range(1,len(q)): q[j]*=1 if q[j]@q[j-1]>=0 else -1
        sm.append(dict(input=tm,output=ac(f32(q),'VEC4',5126),interpolation='LINEAR'));ch.append(dict(sampler=len(sm)-1,target=dict(node=i,path='rotation')))
        if b=='pelvis': sm.append(dict(input=tm,output=ac(f32((PP-0)@Z.T),'VEC3',5126),interpolation='LINEAR'));ch.append(dict(sampler=len(sm)-1,target=dict(node=i,path='translation')))
    anims.append(dict(name=k,channels=ch,samplers=sm))
import os
images=[];tex=[]
def pic(kind,size=None,mode='webp',q=88):
    f=OUT+'/%s_%s.png'%(name,kind)
    if not os.path.exists(f): return None
    im=Image.open(f)
    if size: im=im.resize((size,size),Image.LANCZOS)
    if kind=='colour':   # brighter, because the game is lit by a low winter sun; bright values bend instead of clipping
        x=(np.asarray(im.convert('RGB'),float)/255)**2.2*C.GAIN;x=x/(1+np.maximum(x-.3,0)*.9);im=Image.fromarray((np.clip(x,0,1)**(1/2.2)*255+.5).astype(np.uint8))
    if kind=='orm': x=np.asarray(im.convert('RGB')).copy();x[...,0]=255-(255-x[...,0].astype(int))*.75;x[...,2]=x[...,2]*C.METAL;im=Image.fromarray(x)
    b=io.BytesIO();im.convert('RGB').save(b,'JPEG',quality=q,subsampling=0 if kind=='normal' else 2,optimize=True);print(kind,len(b.getvalue()))
    images.append(dict(name=kind,bufferView=put(b.getvalue()),mimeType='image/jpeg'));tex.append(dict(source=len(images)-1,sampler=0));return dict(index=len(tex)-1)
S=C.PICTURE
mat=dict(name=name,doubleSided=True,pbrMetallicRoughness=dict(baseColorTexture=pic('colour',S)),normalTexture=pic('normal',S,q=90));o=pic('orm',S,q=86);mat['pbrMetallicRoughness']['metallicRoughnessTexture']=o;mat['occlusionTexture']=o
g=pic('glow',S//2,q=80)
if g: mat['emissiveTexture']=g;mat['emissiveFactor']=[1,1,1]
while len(buf)%4: buf.append(0)
J=json.dumps(dict(asset=dict(version='2.0',generator='MontrealRPG sculptor'),scene=0,scenes=[dict(nodes=[0,body])],nodes=nodes,meshes=meshes,skins=[skin],materials=[mat],textures=tex,samplers=[dict(magFilter=9729,minFilter=9987)],images=images,animations=anims,accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(buf))]),separators=(',',':')).encode();J+=b' '*(-len(J)%4)
open(dst,'wb').write(struct.pack('<4sIIII',b'glTF',2,28+len(J)+len(buf),len(J),0x4e4f534a)+J+struct.pack('<II',len(buf),0x4e4942)+buf);print(dst,(28+len(J)+len(buf))/1e6,'MB',len(V),'points',len(m['f']),'triangles','bones used',used.sum())
