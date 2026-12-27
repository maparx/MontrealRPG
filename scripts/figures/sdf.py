"""Shapes described by distance: basic solids, plates, noise, and the free human body that everything grows from."""
import numpy as np, numba as nb, os
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
@nb.njit(parallel=True,fastmath=True,cache=True)
def tri(G,P,o,h,wrap):
    n=len(P);r=np.empty(n,np.float32);X,Y,Z=G.shape
    for i in nb.prange(n):
        a=(P[i,0]-o[0])/h;b=(P[i,1]-o[1])/h;c=(P[i,2]-o[2])/h
        if not wrap:
            a=min(max(a,0.),X-1.001);b=min(max(b,0.),Y-1.001);c=min(max(c,0.),Z-1.001)
        ia=int(np.floor(a));ib=int(np.floor(b));ic=int(np.floor(c));u=a-ia;v=b-ib;w=c-ic
        if wrap:
            u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
            ia%=X;ib%=Y;ic%=Z;ja=(ia+1)%X;jb=(ib+1)%Y;jc=(ic+1)%Z
        else: ja=ia+1;jb=ib+1;jc=ic+1
        r[i]=((G[ia,ib,ic]*(1-w)+G[ia,ib,jc]*w)*(1-v)+(G[ia,jb,ic]*(1-w)+G[ia,jb,jc]*w)*v)*(1-u)+((G[ja,ib,ic]*(1-w)+G[ja,ib,jc]*w)*(1-v)+(G[ja,jb,ic]*(1-w)+G[ja,jb,jc]*w)*v)*u
    return r
_R=np.random.default_rng(7).random((64,64,64),dtype=np.float32)
Z3=np.zeros(3)
def noise(P,f,seed=0): return tri(_R,(P*np.asarray(f,float)+seed*7.31).astype(np.float64),Z3,1.,True)
def fbm(P,f,o=4,seed=0):
    r=0;a=.5;t=0;f=np.asarray(f,float)
    for i in range(o): r=r+a*noise(P,f*2**i,seed+i);t+=a;a*=.5
    return r/t
def ridge(P,f,o=3,seed=0):
    r=0;a=.5;t=0
    for i in range(o): r=r+a*(1-np.abs(2*noise(P,np.asarray(f,float)*2**i,seed+i)-1));t+=a;a*=.5
    return r/t
def cells(P,f,seed=0):
    "worley: nearest and second nearest distance"
    return _cells((P*np.asarray(f,float)).astype(np.float64),seed)
@nb.njit(parallel=True,fastmath=True,cache=True)
def _cells(P,seed):
    n=len(P);A=np.empty((n,3),np.float32)
    for i in nb.prange(n):
        x,y,z=P[i];ix=int(np.floor(x));iy=int(np.floor(y));iz=int(np.floor(z));d1=9.;d2=9.;idn=0.
        for a in range(-1,2):
            for b in range(-1,2):
                for c in range(-1,2):
                    q=((ix+a)*73856093)^((iy+b)*19349663)^((iz+c)*83492791)^(seed*2654435)
                    q=(q*1103515245+12345)&0x7fffffff;r1=(q%1000)/1000.;q=(q*1103515245+12345)&0x7fffffff;r2=(q%997)/997.;q=(q*1103515245+12345)&0x7fffffff;r3=(q%991)/991.
                    d=((ix+a+r1-x)**2+(iy+b+r2-y)**2+(iz+c+r3-z)**2)**.5
                    if d<d1: d2=d1;d1=d;idn=r1
                    elif d<d2:d2=d
        A[i,0]=d1;A[i,1]=d2;A[i,2]=idn
    return A
def sm(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def smin(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k;return np.minimum(a,b)-h*h*k*.25
def smax(a,b,k): return -smin(-a,-b,k)
def L(v): return np.sqrt((v*v).sum(-1))
def A(*x): return np.array(x,float)
def nrm(v): return v/np.linalg.norm(v)
def ax(P,a,b):
    "t along the line, 0..1, and distance from it"
    d=b-a;l=np.linalg.norm(d);t=(P-a)@d/l/l
    return t,L(P-a-t[:,None]*d)
def capsule(P,a,b,r1,r2=None):
    r2=r1 if r2 is None else r2;d=b-a;t=np.clip((P-a)@d/(d@d),0,1)
    return L(P-a-t[:,None]*d)-(r1+(r2-r1)*t)
def tube(P,pts,rs):
    "smooth curved horn through points"
    r=None
    for i in range(len(pts)-1):
        c=capsule(P,pts[i],pts[i+1],rs[i],rs[i+1]);r=c if r is None else np.minimum(r,c)
    return r
def bez(a,b,c,n=10): t=np.linspace(0,1,n)[:,None];return (1-t)**2*a+2*t*(1-t)*b+t*t*c
def ell(P,c,r,R=None):
    q=P-c
    if R is not None: q=q@R
    r=np.asarray(r,float);k=L(q/r);return k*(k-1)/np.maximum(L(q/r/r),1e-6)
def box(P,c,h,R=None,r=0):
    q=P-c
    if R is not None: q=q@R
    q=np.abs(q)-(np.asarray(h,float)-r);return L(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def frame(x,up=(0,0,1)):
    "columns: x, y, z axes with x given"
    x=nrm(np.asarray(x,float));y=nrm(np.cross(np.asarray(up,float),x));return np.stack([x,y,np.cross(x,y)],1)
def rot(axis,deg):
    a=np.radians(deg);x,y,z=nrm(np.asarray(axis,float));c,s=np.cos(a),np.sin(a);K=np.array([[0,-z,y],[z,0,-x],[-y,x,0]])
    return np.eye(3)+s*K+(1-c)*K@K
def plate(base,region,off,rim=.004,w=.007,k=.005):
    "a solid plate `off` above base, inside region<0, with a raised rim"
    return smax(base-off-rim*np.exp(-(region/w)**2),region,k)
class Body:
    H=.005
    def __init__(s,path):
        d=np.load(path);s.d=d;s.V=d['V'];s.Q=d['Q'];s.W=d['W'];s.bones=[str(b) for b in d['bones']];s.head={b:d['head'][i] for i,b in enumerate(s.bones)};s.parent=d['parent'];s.tail={b:d['tail'][i] for i,b in enumerate(s.bones)}
        c=path.replace('.npz','_grid.npz');s.tree=cKDTree(s.V)
        if not os.path.exists(c):
            T=np.concatenate([s.Q[:,[0,1,2]],s.Q[:,[0,2,3]]]);a,b,e=(s.V[T[:,i]] for i in range(3))
            N=np.cross(b-a,e-a);vn=np.zeros_like(s.V)
            for i in range(3): np.add.at(vn,T[:,i],N)
            vn/=np.maximum(L(vn)[:,None],1e-12)
            Ar=L(N)/2;cnt=np.maximum(1,(Ar/3e-6)).astype(int);ix=np.repeat(np.arange(len(T)),cnt);r=np.random.default_rng(1).random((len(ix),2));f=r.sum(1)>1;r[f]=1-r[f];u=np.c_[1-r.sum(1),r]
            S=(s.V[T[ix]]*u[:,:,None]).sum(1);SN=(vn[T[ix]]*u[:,:,None]).sum(1);SN/=np.maximum(L(SN)[:,None],1e-9)
            lo=s.V.min(0)-.14;hi=s.V.max(0)+.14;n=((hi-lo)/s.H).astype(int)+1
            kt=cKDTree(S)
            def near(G):
                dd,i=kt.query(G,workers=4);v=G-S[i];dt=(v*SN[i]).sum(1);return np.clip(np.where(dd<.006,dt,np.sign(dt)*dd),-.15,.15).astype(np.float32)
            from scipy.ndimage import map_coordinates
            k=5;m=(n+k-1)//k+1;g=np.stack(np.meshgrid(*[lo[i]+np.arange(m[i])*k*s.H for i in range(3)],indexing='ij'),-1).reshape(-1,3);co=near(g).reshape(m)
            ii=np.stack(np.meshgrid(*[np.arange(x) for x in n],indexing='ij'),-1).reshape(-1,3).astype(np.int32)
            D=tri(co,ii.astype(np.float32),np.zeros(3),float(k),False);q=np.abs(D)<.045;D[q]=near(lo+ii[q]*s.H);D=D.reshape(n)
            np.savez(c,D=D,lo=lo)
        g=np.load(c);s.lo=g['lo'];s.D=g['D'];s.blur={}
    def __call__(s,P,blur=0):
        if blur not in s.blur: s.blur[blur]=gaussian_filter(s.D,blur/s.H).astype(np.float32) if blur else gaussian_filter(s.D,.8)
        return tri(s.blur[blur],P,s.lo,s.H,False)
    def weights(s,P,only=None,k=6):
        d,i=s.tree.query(P,k=k,workers=4);w=1/(d+.004)**2;w/=w.sum(1,keepdims=True);W=(s.W[i]*w[:,:,None]).sum(1)
        if only is not None:
            m=np.array([any(b.startswith(o) for o in only) for b in s.bones]);W=W*m;z=W.sum(1)<1e-4;W[z]=0;W[z,s.bones.index(only[0])]=1
        return W/W.sum(1,keepdims=True)
def grad(f,P,e=.0012):
    K=np.array([[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1]],float);g=0
    for k in K: g=g+k*f(P+k*e)[:,None]
    return g/np.maximum(L(g)[:,None],1e-9)
def curvature(f,P,e): 
    "positive on edges that stick out, negative in creases"
    r=-6*f(P)
    for a in range(3):
        for s in(-1,1): q=P.copy();q[:,a]+=s*e;r=r+f(q)
    return r/e
class Part:
    def __init__(s,name,f,lo,hi,mat,bind,tris,h=None,res=.004,project=True,keep=True,offset_ok=.02): s.__dict__.update(locals());s.h=h or (lambda P:np.zeros(len(P)))
    def fine(s,P): return s.f(P)-s.h(P)
    def cubes(s,res=None):
        from skimage.measure import marching_cubes
        r=res or s.res;lo=np.asarray(s.lo,float);n=((np.asarray(s.hi)-lo)/r).astype(int)+1
        # rough look first, then only the blocks near the surface in full detail
        k=5;m=(n+k-1)//k;mid=lambda i:lo[i]+(np.arange(m[i])*k+(k-1)/2)*r
        g=np.stack(np.meshgrid(*[mid(i) for i in range(3)],indexing='ij'),-1).reshape(-1,3);c=s.f(g);reach=k*r*.87+.012
        near=np.argwhere((np.abs(c)<reach).reshape(m));full=np.repeat(np.repeat(np.repeat(c.reshape(m),k,0),k,1),k,2).astype(np.float32)
        o=np.stack(np.meshgrid(*[np.arange(k)]*3,indexing='ij'),-1).reshape(-1,3);I=(near[:,None]*k+o[None]).reshape(-1,3)
        for q in np.array_split(I,max(1,len(I)//500000)): full[q[:,0],q[:,1],q[:,2]]=s.f(lo+q*r)
        D=full
        D=np.pad(D,1,constant_values=.05);V,F,_,_=marching_cubes(D,0);V=(V-1)*r+lo
        return V,F[:,::-1]
