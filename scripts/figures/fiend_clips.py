"""The movements of the fiend: which recordings, and what changes in them."""
import numpy as np
from paths import OUT
GAIN=1.5;METAL=1;BODY=OUT+'/body_fiend.npz';PICTURE=1024
CLIPS=dict(idle=dict(src='zombie-idle-2',loop=True),run=dict(src='zombie-run',loop=True,moves=True),attack=dict(src='zombie-scratch',hand='hand_r',cut=(0,40)),hurt=dict(src='hit-chest'),fall=dict(src='death-B',ground='first'))

def POSTURE(clip,t):
    if clip=='idle': return [('spine_01',(1,0,0),-12),('neck_01',(1,0,0),-14),('head',(1,0,0),-14)]
    if clip=='attack': return [('neck_01',(1,0,0),-10),('head',(1,0,0),-12)]
    return []
