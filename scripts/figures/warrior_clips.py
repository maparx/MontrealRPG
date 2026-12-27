"""The movements of the warrior: which recordings, and what changes in them."""
import numpy as np
from paths import OUT
GAIN=3.0;METAL=0.6;BODY=OUT+'/body_warrior.npz';PICTURE=1536
CLIPS=dict(idle=dict(src='polearm-idle',loop=True),walk=dict(src='walk',loop=True,moves=True),run=dict(src='polearm-run',loop=True,moves=True),
 attack=dict(src='two-handed-horizontal-swing',hand='hand_r',cut=(4,29)),fall=dict(src='death-B',ground='first'))
import sys;
L=lambda v:np.linalg.norm(v,axis=-1)
def POSTURE(clip,t):
    if clip=='run': return [('spine_01',(1,0,0),-9),('head',(1,0,0),-10)]
    if clip=='idle': return [('head',(1,0,0),-4)]
    return []
_g={}
def FIX(clip,Rw,pel,fk,ik,bones,head):
    "the left hand holds the sword below the right one"
    if clip in('fall','fallc','hurt','walk','jog','swa','swb','swi','idle'): return
    if not _g:
        import warrior as W;_g['r']=W.grip('r');_g['l']=W.grip('l')
    c,u,h,p=_g['r'];r=bones.index('hand_r');l=bones.index('hand_l');pos=fk(Rw,pel);R=Rw[r]
    cl,ul,hl,pl=_g['l'];at=pos[r]+R@(c-u*.155-head[r]);up=R@u
    # keep the recorded turn of the left hand around the grip, but lay its fist along it
    cur=Rw[l]@ul;v=np.cross(cur,up);s=L(v);a=np.arctan2(s,cur@up);from scipy.spatial.transform import Rotation as Rn
    HR=Rn.from_rotvec(v/max(s,1e-9)*a).as_matrix()@Rw[l];ik(Rw,pos,'l',at-HR@(cl-head[l]),HR)
