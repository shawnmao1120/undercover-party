"""Home outcome regressions using mocked legal choices, not map coordinates."""
import runpy
from unittest.mock import patch
import whitechapel as wc
base=runpy.run_path('WC380_REVEAL_TEST.py')
fixture,call,assert_private=(base[k] for k in ('fixture','call','assert_private'))
with patch.object(wc,'legal',return_value={'TEST_A','TEST_B'}):
 for room_mode,night,move_mode in [('one',1,'walk'),('four',1,'walk'),('four',4,'walk'),('one',1,'search'),('one',1,'coach'),('one',1,'alley')]:
  c,t,p,r=fixture()
  try:
   r['mode']=room_mode
   r['g'].update(night=night,hide='TEST_A',jack='TEST_B')
   if move_mode=='coach':
    result=call(c,t,'click',id='TEST_B',mode='coach')
    assert result['g']['phase']=='jack'
   result=call(c,t,'click',id='TEST_A',mode=move_mode)
   pub=call(c,p)
   assert pub['g']['phase']==result['g']['phase']
   if move_mode in ('coach','alley'):
    assert result['g']['phase']=='move'
    assert result['g']['jack']==result['g']['hide']
    assert_private(pub)
    assert all('本局結束：' not in event['message'] and '夜結束：' not in event['message'] for event in pub['events'])
   else:
    assert result['g']['result']=='傑克勝利'
    if room_mode=='four' and night<4:
     assert result['g']['phase']=='nightEnd'
     assert result['turnInfo']['active'] and not pub['turnInfo']['active']
     assert_private(pub)
     assert sum('夜結束：傑克勝利' in event['message'] for event in pub['events'])==1
     try:call(c,p,'next')
     except ValueError:pass
     else:raise AssertionError('unauthorized next')
     after=call(c,t,'next')
     assert after['g']['phase']=='setup' and after['g']['night']==night+1 and not after['g']['result']
     assert_private(call(c,p))
    else:
     assert result['g']['phase']=='end'
     assert pub['g']['resultReveal']=={'hide':'TEST_A','position':'TEST_A'}
     assert not result['turnInfo']['active'] and not pub['turnInfo']['active']
     assert sum(event['message']=='本局結束：傑克勝利' for event in pub['events'])==1
   assert not any('TEST_' in event['message'] for event in pub['events'])
  finally:wc.R.pop(c,None)
print('PASS home arrival: single-night, continuing four-night, final night, stale mode normalization, special-mode unchanged, private state, next-night authorization and public outcome')
