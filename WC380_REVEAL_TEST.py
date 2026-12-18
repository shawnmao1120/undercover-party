"""Isolated server view and notification checks using fictional test tokens, not map coordinates."""
import time
from unittest.mock import patch
import whitechapel as wc
def fixture():
    c='UNITTEST';t='secret-role';p='other-role'
    r={'members':{t:'角色一',p:'角色二'},'g':dict(phase='jack',night=1,turn=1,hide='HIDDEN',jack='START',targets=[],used=[],trail=['START'],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None),'p':[],'last':time.time(),'host':t,'name':'local fixture','capacity':2,'privacy':'private','password':'','mode':'four','assignment':'random','ready':{t:True,p:True},'choice':{},'chat':[],'order':[t,p],'events':[]}
    wc.R[c]=r
    return c,t,p,r
def call(c,t,a='state',**kw):return wc.act(dict(action='wc_'+a,code=c,token=t,i=0,**kw))
def assert_private(view):
    for k in ('hide','jack','mid','trail','used','targets','coaches','alleys','resultReveal'):assert k not in view['g'],k
with patch.object(wc,'legal',return_value={'TEST_A','TEST_B'}):
    c,t,p,r=fixture()
    try:
        a=call(c,t,'click',id='TEST_A',mode='coach')
        assert a['g']['phase']=='jack' and a['g']['lastSpecialMove'] is None
        assert not any('馬車' in x['message'] for x in a['events'])
        assert_private(call(c,p))
        a=call(c,t,'click',id='TEST_B',mode='coach')
        pub=call(c,p)
        assert pub['g']['lastSpecialMove']=='coach'
        assert sum(x['message']=='使用了馬車！' for x in pub['events'])==1
        assert_private(pub)
        assert all('TEST_' not in x['message'] for x in pub['events'])
        r['g']['phase']='jack'
        a=call(c,t,'click',id='TEST_A',mode='alley')
        pub=call(c,p);assert pub['g']['lastSpecialMove']=='alley'
        assert sum(x['message']=='使用了小巷！' for x in pub['events'])==1
        assert_private(pub)
        assert all('TEST_' not in x['message'] for x in pub['events'])
        r['g']['phase']='jack'
        call(c,t,'click',id='TEST_B',mode='walk')
        assert call(c,p)['g']['lastSpecialMove'] is None
        # All views remain private at the end of a night in a continuing match.
        r['g']['phase']='nightEnd'
        assert_private(call(c,p))
        call(c,t,'next')
        assert call(c,p)['g']['lastSpecialMove'] is None
        assert_private(call(c,p))
        # Exercise a true terminal transition using synthetic legal test identifiers.
        # At a continuing-night boundary no revelation is authorized.
        r['g'].update(phase='jack',hide='TEST_A',jack='TEST_B')
        call(c,t,'click',id='TEST_A',mode='walk')
        assert call(c,p)['g']['phase']=='nightEnd'
        assert_private(call(c,p))
        call(c,t,'next')
        r['g'].update(phase='jack',hide='TEST_A',jack='TEST_B',night=4)
        call(c,t,'click',id='TEST_A',mode='walk')
        reveal=call(c,p)['g']
        assert reveal['phase']=='end'
        assert reveal['resultReveal']=={'hide':'TEST_A','position':'TEST_A'}
        assert call(c,t)['g']['resultReveal']==reveal['resultReveal']
        for k in ('hide','jack','mid','trail','used','targets','coaches','alleys'):assert k not in reveal,k
        # Reset must fully remove result reveal.
        call(c,t,'restart')
        assert call(c,p)['g'] is None
        print('PASS public special-event notice only after completion; no location/history disclosure during game or intermediate night; final two markers only; reset')
    finally:wc.R.pop(c,None)
