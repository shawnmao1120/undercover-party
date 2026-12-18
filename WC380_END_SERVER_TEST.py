"""Verify terminal-state reveal for all outcomes with synthetic game tokens."""
import time
from unittest.mock import patch
import whitechapel as wc

code='ENDQA';j='role-a';p='role-b'
r=dict(members={j:'A',p:'B'},p=['D']*5,last=time.time(),host=j,name='QA',capacity=2,privacy='private',password='',mode='four',assignment='random',ready={j:True,p:True},choice={},chat=[],order=[j,p],events=[])
def setup(phase,**kw):
    r['g']=dict(phase=phase,night=1,turn=1,hide='H',jack='J',targets=[],used=[],trail=['J'],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None)
    r['g'].update(kw);wc.R[code]=r
def action(t,a='state',**kw):return wc.act(dict(action='wc_'+a,code=code,token=t,**kw))
def verify_end():
    for t in [j,p]:
        g=action(t)['g'];assert g['phase']=='end';assert g['resultReveal']==dict(hide='H',position=r['g']['jack'])
try:
    with patch.object(wc,'legal',return_value={'H','J'}):
        setup('action');assert 'resultReveal' not in action(p)['g'];action(p,'click',id='J',mode='arrest',i=0);verify_end()
        setup('action',turn=15,done=[0,1,2,3]);action(p,'pass',i=4);verify_end()
        setup('jack',night=4);action(j,'click',id='H',mode='walk');verify_end()
        setup('jack');action(j,'click',id='H',mode='walk');assert action(p)['g']['phase']=='nightEnd';assert 'resultReveal' not in action(p)['g']
        print('PASS arrest, timeout, final return, continuing-night privacy')
finally:wc.R.pop(code,None)
