"""Reads recorded movements and writes where every bone is, 30 times per second."""
import bpy,numpy as np,sys
from paths import MOVEMENTS as R,RECORDED
C=('combat/melee/animation-human-two-handed-horizontal-swing',
   'combat/melee/animation-human-polearm-idle',
   'combat/melee/animation-human-polearm-run',
   'locomotion/animation-human-walk',
   'combat/reactions/animation-human-death-B',
   'combat/reactions/animation-human-hit-chest',
   'zombie/animation-human-zombie-idle-2',
   'zombie/animation-human-zombie-run',
   'zombie/animation-human-zombie-scratch',
   'idles/animation-human-idle-a','locomotion/animation-human-jog','locomotion/animation-human-sprint')
bpy.ops.wm.open_mainfile(filepath=R+'rigs/rig-human.blend')
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
sc=bpy.context.scene
bones=[b.name for b in arm.data.bones if b.use_deform]
out={'bones':np.array(bones),'parents':np.array([ (b.parent.name if b.parent else '') for b in arm.data.bones if b.use_deform]),
 'rest':np.array([np.array(arm.matrix_world@arm.data.bones[b].matrix_local) for b in bones]),
 'len':np.array([arm.data.bones[b].length for b in bones])}
ad=arm.animation_data_create()
for c in C:
    f=R+'rigs/human/'+c+'.blend'
    with bpy.data.libraries.load(f) as (a,b): b.actions=list(a.actions)
    acts=[x for x in b.actions]
    act=acts[0]
    ad.action=act
    if act.slots: ad.action_slot=act.slots[0]
    for pb in arm.pose.bones: pb.matrix_basis.identity()
    s,e=act.frame_range
    n=int(round((e-s)/24*30))+1
    M=[]
    for i in range(n):
        t=s+i*24/30; sc.frame_set(int(t),subframe=t-int(t)); 
        ev=arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        M.append([np.array(arm.matrix_world@ev.pose.bones[b].matrix) for b in bones])
    k=c.split('human-')[-1]; out['clip_'+k]=np.array(M)
np.savez_compressed(RECORDED,**out)
