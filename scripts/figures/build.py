"""Turns a sculpture into a light mesh and paints its pictures: colour, bumps, surface and glow."""
import os,sys;os.environ.setdefault('NUMBA_NUM_THREADS','1');
import importlib,time,numpy as np
from sdf import *
from paths import OUT
name=sys.argv[1];SIZE=int(sys.argv[2]);M=importlib.import_module(name);T0=time.time()
def log(*a): print(round(time.time()-T0),*a,flush=True)
def decimate(V,F,n):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True);m=bpy.data.meshes.new('m');m.from_pydata(V.tolist(),[],F.tolist());o=bpy.data.objects.new('o',m);bpy.context.scene.collection.objects.link(o)
    w=o.modifiers.new('w','WELD');w.merge_threshold=.0009
    d=o.modifiers.new('d','DECIMATE');d.ratio=n/len(F);d.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();V2=np.empty(len(e.vertices)*3,np.float32);e.vertices.foreach_get('co',V2);F2=np.array([p.vertices[:] for p in e.polygons]);return V2.reshape(-1,3).astype(float),F2
def low(i):
    p=M.parts[i];V,F=p.cubes()
    # drop crumbs
    from scipy.sparse import coo_matrix;from scipy.sparse.csgraph import connected_components
    n,l=connected_components(coo_matrix((np.ones(len(F)*2),(np.r_[F[:,0],F[:,1]],np.r_[F[:,1],F[:,2]])),shape=(len(V),)*2),directed=False);c=np.bincount(l);F=F[c[l[F[:,0]]]>60]
    u=np.unique(F);r=np.zeros(len(V),int);r[u]=np.arange(len(u));V,F=V[u],r[F]
    # hidden inside other pieces: leave out, judged on the full mesh so that borders are clean
    if not hasattr(p,'xf'):
        h=np.full(len(V),9.)
        for j,q in enumerate(M.parts):
            if j==i or hasattr(q,'xf'): continue
            k=((V>q.lo)&(V<q.hi)).all(1)
            if k.any(): h[k]=np.minimum(h[k],q.f(V[k]))
        F=F[~(h[F]<-p.keep_margin if hasattr(p,'keep_margin') else h[F]<-.007).all(1)]
        u=np.unique(F);r=np.zeros(len(V),int);r[u]=np.arange(len(u));V,F=V[u],r[F]
    want=int(p.tris*getattr(M,'DENSITY',1));
    for _ in range(3):
        if len(F)>want*1.05: V,F=decimate(V,F,want)
    return V,F
def raster(uv,F,S):
    import numba as nb
    @nb.njit
    def go(uv,F,S):
        I=np.full((S,S),-1,np.int32);Bc=np.zeros((S,S,3),np.float32)
        for t in range(len(F)):
            a,b,c=uv[F[t,0]],uv[F[t,1]],uv[F[t,2]];x0=int(max(min(a[0],b[0],c[0])-1,0));x1=int(min(max(a[0],b[0],c[0])+2,S));y0=int(max(min(a[1],b[1],c[1])-1,0));y1=int(min(max(a[1],b[1],c[1])+2,S))
            den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(den)<1e-9: continue
            for y in range(y0,y1):
                for x in range(x0,x1):
                    px=x+.5;py=y+.5;u=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/den;v=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/den;w=1-u-v
                    if u>=-1e-4 and v>=-1e-4 and w>=-1e-4: I[y,x]=t;Bc[y,x,0]=u;Bc[y,x,1]=v;Bc[y,x,2]=w
        return I,Bc
    return go(uv,F,S)
def vnorm(V,F):
    a,b,c=(V[F[:,i]] for i in range(3));n=np.cross(b-a,c-a);r=np.zeros_like(V)
    k={};key=np.round(V*1e5).astype(np.int64);_,g=np.unique(key,axis=0,return_inverse=True);g=g.ravel();acc=np.zeros((g.max()+1,3))
    for i in range(3): np.add.at(acc,g[F[:,i]],n)
    r=acc[g];return r/np.maximum(L(r)[:,None],1e-12)
def union_grid():
    lo=np.min([p.lo for p in M.parts if not hasattr(p,'xf')],0)-.05;hi=np.max([p.hi for p in M.parts if not hasattr(p,'xf')],0)+.05;h=.009;n=((hi-lo)/h).astype(int)+1
    G=np.stack(np.meshgrid(*[lo[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'),-1).reshape(-1,3);D=np.full(len(G),.2,np.float32)
    for p in M.parts:
        if hasattr(p,'xf'): continue
        k=((G>np.asarray(p.lo)-.02)&(G<np.asarray(p.hi)+.02)).all(1);D[k]=np.minimum(D[k],p.f(G[k]))
    return D.reshape(n),lo,h
def bake(job):
    i,P,N,T,Bt,UG=job
    if i<len(M.parts):
        p=M.parts[i];Q=P.copy()
        for _ in range(4): Q-=np.clip(p.f(Q),-.01,.01)[:,None]*N*.85
        far=np.abs(p.f(Q))>.004;Q[far]=P[far]
        g=grad(p.f,Q);bad=(g*N).sum(1)<.15;Nf=grad(p.fine,Q,.0008);Nf[bad]=N[bad];g[bad]=N[bad]
        c=np.clip(.9*curvature(p.f,Q,.0032) if p.name.rstrip('lr-1') in getattr(M,'THIN',()) else .6*curvature(p.f,Q,.004)+.6*curvature(p.f,Q,.011),-1,1);ao=1
        if hasattr(p,'xf'): ao=np.ones(len(Q))
        else:
            D,lo,h=UG;ao=np.ones(len(Q))
            for d,w in((.02,.25),(.05,.3),(.10,.25),(.17,.2)): ao-=w*np.clip((d-tri(D,Q+g*d+0.,lo,h,False))/d,0,1.2)
            ao=np.clip(ao*1.08,.08,1)
        r=p.mat(Q,g,c,ao)
    else:
        s=M.sheets[i-len(M.parts)];Q=P;f=lambda q:((q-Q)*N).sum(1)-s[4](q);Nf=grad(f,Q,.0015);r=s[3](Q,N,np.zeros(len(Q)),1);ao=np.ones(len(Q))
    em=r[3] if len(r)>3 else np.zeros(len(P))
    nt=np.c_[(Nf*T).sum(1),(Nf*Bt).sum(1),np.maximum((Nf*N).sum(1),.08)];nt/=L(nt)[:,None]
    return i,np.clip(r[0],0,1).astype(np.float32),nt.astype(np.float32),np.c_[ao,r[1],r[2],em].astype(np.float32)
if __name__=='__main__':
    from multiprocessing import get_context;import xatlas;from PIL import Image
    from scipy.ndimage import distance_transform_edt
    pool=get_context('spawn').Pool(4)
    lows=pool.map(low,range(len(M.parts)),chunksize=1);log('low',{p.name:len(l[1]) for p,l in zip(M.parts,lows)},sum(len(l[1]) for l in lows))
    allm=[(i,V,F) for i,(V,F) in enumerate(lows)]+[(len(M.parts)+k,s[1],s[2]) for k,s in enumerate(getattr(M,'sheets',[]))]
    at=xatlas.Atlas();sc=getattr(M,'TEXEL',{})
    nm=[p.name for p in M.parts]+[s[0] for s in getattr(M,'sheets',[])]
    for i,V,F in allm: at.add_mesh((V*sc.get(nm[i],1)).astype(np.float32),F.astype(np.uint32),vnorm(V,F).astype(np.float32))
    co=xatlas.ChartOptions();co.max_cost=9.;co.normal_deviation_weight=.7;co.max_iterations=3;po=xatlas.PackOptions();po.resolution=SIZE;po.padding=5;po.bilinear=True;po.texels_per_unit=0
    # find the density that fills the square
    TOP=int(SIZE*.955);at.generate(co,po);log('atlas',at.width,at.height,at.chart_count)
    k=min(SIZE/at.width,TOP/at.height);log('fill',k)
    UG=union_grid();log('union');jobs=[];meta=[];out=dict(pv=[],pn=[],uv=[],f=[],w=[],part=[]);base=0;sheets={}
    cap=lambda n:np.array_split(np.arange(n),max(1,n//150000))
    col=np.zeros((SIZE,SIZE,3),np.float32);nor=np.zeros_like(col);nor[...,2]=1;orm=np.zeros((SIZE,SIZE,4),np.float32);orm[...,:2]=1;mask=np.zeros((SIZE,SIZE),bool)
    for m,(i,V,F) in enumerate(allm):
        vm,ix,uv=at.get_mesh(m);uv=np.asarray(uv,float)*[at.width*k,at.height*k];V2=V[vm];N2=vnorm(V,F)[vm];ix=ix.astype(np.int64)
        I,Bc=raster(uv,ix,SIZE);y,x=np.nonzero(I>=0);t=I[y,x];b=Bc[y,x][:,:,None].astype(float)
        P=(V2[ix[t]]*b).sum(1);N=(N2[ix[t]]*b).sum(1);N/=np.maximum(L(N)[:,None],1e-9)
        e1=V2[ix[:,1]]-V2[ix[:,0]];e2=V2[ix[:,2]]-V2[ix[:,0]];d1=uv[ix[:,1]]-uv[ix[:,0]];d2=uv[ix[:,2]]-uv[ix[:,0]];det=d1[:,0]*d2[:,1]-d2[:,0]*d1[:,1];det=np.where(np.abs(det)<1e-9,1e-9,det)[:,None]
        T=(e1*d2[:,1:]-e2*d1[:,1:])/det;Bt=-(e2*d1[:,:1]-e1*d2[:,:1])/det   # green points up the picture, as in glTF
        T,Bt=T[t],Bt[t];T=T-N*(N*T).sum(1)[:,None];T/=np.maximum(L(T)[:,None],1e-9);Bt=Bt-N*(N*Bt).sum(1)[:,None];Bt-=T*(T*Bt).sum(1)[:,None];Bt/=np.maximum(L(Bt)[:,None],1e-9)
        mask[y,x]=True
        for s in cap(len(P)): jobs.append((i,P[s],N[s],T[s],Bt[s],UG if m==-1 else UG));meta.append((y[s],x[s]))
        p=M.parts[i] if i<len(M.parts) else None
        if p is None: s=M.sheets[i-len(M.parts)];sheets[s[0]]=(V2,N2,uv/SIZE,ix,s[5]);continue
        W=p.bind(V2)
        if hasattr(p,'xf'): V2=V2@p.xf[0].T+p.xf[1];N2=N2@p.xf[0].T
        out['pv'].append(V2);out['pn'].append(N2);out['uv'].append(uv/SIZE);out['f'].append(ix+base);out['w'].append(W);out['part'].append(np.full(len(V2),i));base+=len(V2)
    log('jobs',len(jobs),mask.mean())
    for (yy,xx),(i,c,n,o) in zip(meta,pool.imap(bake,jobs,chunksize=1)): col[yy,xx]=c;nor[yy,xx]=n;orm[yy,xx]=o
    log('baked')
    if hasattr(M,'tufts'):   # hair cards share a strip at the end of the picture
        cells=M.TUFTS;hh=SIZE-TOP-6;ww=hh*2;y0=TOP+4
        v,u=np.mgrid[0:hh,0:ww];rg=np.random.default_rng(5)
        for q in range(4):
            x0=8+q*(ww+8);st=np.interp(v/hh*23+1.5*np.sin(u/ww*3),np.arange(26),rg.random(26));tt=u/ww;cc=np.array(cells[0])*(1-tt[...,None])+np.array(cells[1])*tt[...,None];cc=cc*(.45+.9*st[...,None])
            col[y0:y0+hh,x0:x0+ww]=cc;orm[y0:y0+hh,x0:x0+ww]=np.stack([.35+.65*tt,.9+0*tt,0*tt,0*tt],-1);nor[y0:y0+hh,x0:x0+ww]=[0,0,1];mask[y0:y0+hh,x0:x0+ww]=True
        cell=[(np.array([8+q*(ww+8)+3,y0+2])/SIZE,np.array([ww-6,hh-4])/SIZE) for q in range(4)]
        V2,N2,uv,ix,W=M.tufts(cell);out['pv'].append(V2);out['pn'].append(N2);out['uv'].append(uv);out['f'].append(ix+base);out['w'].append(W);out['part'].append(np.full(len(V2),99))
    ix=distance_transform_edt(~mask,return_distances=False,return_indices=True);col=col[tuple(ix)];nor=nor[tuple(ix)];orm=orm[tuple(ix)]
    s=np.where(col<=.0031308,col*12.92,1.055*np.maximum(col,1e-9)**(1/2.4)-.055)
    im=lambda a:Image.fromarray(np.clip(a*255+.5,0,255).astype(np.uint8))
    o=OUT+'/'+name
    im(s).save(o+'_colour.png');im(nor*.5+.5).save(o+'_normal.png');im(orm[...,:3]).save(o+'_orm.png')
    if orm[...,3].max()>0: im(s*orm[...,3:]).save(o+'_glow.png')
    d={k:np.concatenate(v) for k,v in out.items()}
    for n,(a,b,c,e,bone) in sheets.items(): d.update({'sheet_%s_v'%n:a,'sheet_%s_n'%n:b,'sheet_%s_uv'%n:c,'sheet_%s_f'%n:e,'sheet_%s_bone'%n:bone})
    np.savez(o+'_mesh.npz',**d);log('done',len(d['pv']),'points',len(d['f']),'triangles')
