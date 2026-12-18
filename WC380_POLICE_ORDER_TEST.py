"""Deterministic ordering and repeated-search regression using synthetic identifiers."""
import runpy
from unittest.mock import patch
import whitechapel as wc
base=runpy.run_path('WC380_REVEAL_TEST.py')
fixture,call=(base[k] for k in ('fixture','call'))
c,j,p,r=fixture()
try:
 q='third';r['members'][q]='第三人';r['ready'][q]=True;r['order']=[j,p,q]
 r['g'].update(phase='action',done=[],checked={},trail=['TEST_MATCH'])
 r['p']=['TEST_P0','TEST_P1','TEST_P2','TEST_P3','TEST_P4']
 def state(token,i=4,mode='search'):return wc.act(dict(action='wc_state',code=c,token=token,i=i,mode=mode))
 def click(token,i,id,key):return wc.act(dict(action='wc_click',code=c,token=token,i=i,mode='search',id=id,policeTurn=key))
 def legal(r,i,mode):return {'TEST_MISS','TEST_MATCH'}-set(r['g']['checked'].get(str(i),[]))
 with patch.object(wc,'legal',side_effect=legal):
  a=state(p);b=state(q)
  assert a['turnInfo']['currentDetective']==0 and a['turnInfo']['active'] and not b['turnInfo']['active']
  assert a['legal']==['TEST_MATCH','TEST_MISS'] and not b['legal']
  k=a['turnInfo']['policeTurn']
  after=click(p,0,'TEST_MISS',k)
  assert after['turnInfo']['currentDetective']==0 and after['turnInfo']['active']
  assert after['legal']==['TEST_MATCH'] and after['turnInfo']['policeTurn']!=k
  try:click(p,0,'TEST_MATCH',k)
  except ValueError:pass
  else:raise AssertionError('stale search accepted')
  after=click(p,0,'TEST_MATCH',after['turnInfo']['policeTurn'])
  assert after['turnInfo']['currentDetective']==1 and not after['turnInfo']['active']
  assert state(q)['turnInfo']['active']
  assert not state(j)['turnInfo']['active']
  # Remaining players advance in fixed index order; no manual select/skip.
  for i in range(1,5):
   token=p if i%2==0 else q
   a=state(token);assert a['turnInfo']['currentDetective']==i and a['turnInfo']['active']
   wc.act(dict(action='wc_pass',code=c,token=token,i=i,mode='search',policeTurn=a['turnInfo']['policeTurn']))
  assert state(j)['g']['phase']=='jack' and state(j)['turnInfo']['active']
 print('PASS repeated searches hold current detective until verified completion, stale search rejected, order advances')
finally:wc.R.pop(c,None)
