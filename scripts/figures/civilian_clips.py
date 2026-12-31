"""The movements of the civilian: which recordings, and what changes in them."""
from paths import OUT
GAIN=2.0;METAL=0.;BODY=OUT+'/body_civilian.npz';PICTURE=1536
CLIPS=dict(idle=dict(src='idle-a',loop=True),walk=dict(src='walk',loop=True,moves=True,stride=1.15),run=dict(src='jog',loop=True,moves=True,stride=.62),sprint=dict(src='sprint',loop=True,moves=True,stride=.75),
 dash=dict(src='jog',cut=(24,32),rate=.8,ground='first'))
def POSTURE(clip,t):
    if clip=='run': return [('spine_01',(1,0,0),-6),('head',(1,0,0),-6)]
    if clip=='dash': return [('spine_01',(1,0,0),14),('head',(1,0,0),-10)]
    return []
