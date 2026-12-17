"""Waiting-room lifecycle. Never evict seats from a game in progress."""
import hashlib,os,time,secrets
from collections import OrderedDict
def grace_value():
 try:return max(5,min(1800,int(os.environ.get('PARTY_WAIT_GRACE_SECONDS','180'))))
 except ValueError:return 180
WAIT_GRACE=grace_value()
IDLE_ROOM=1800
RETENTION=900
REMOVED=OrderedDict()
CHESS={'gomoku','go','xiangqi','chess','reversi'}
class RoomGone(ValueError):
 def __init__(self,message,reason=None):
  super().__init__(message);self.reason=reason

def fingerprint(code,token):
 return (code,hashlib.sha256(token.encode()).hexdigest()) if isinstance(token,str) and token else None
def remember(code,players,reason,now):
 for q in players:
  if q.get('bot'):continue
  key=fingerprint(code,q.get('token'))
  if key:REMOVED[key]=(reason,now);REMOVED.move_to_end(key)
 prune_retired(now)
def prune_retired(now):
 while REMOVED and (len(REMOVED)>4096 or now-next(iter(REMOVED.values()))[1]>RETENTION):REMOVED.popitem(last=False)
def reason(code,token,now):
 key=fingerprint(code,token);row=REMOVED.get(key)
 return row[0] if row and now-row[1]<=RETENTION else None
def expired(now,q):
 return not q.get('bot') and now-q.get('seen',0)>=WAIT_GRACE
def prune(rooms,now,drop):
 for code,r in list(rooms.items()):
  ps=r.get('players',[])
  if not ps or now-r.get('last',now)>IDLE_ROOM:
   remember(code,ps,'room_expired',now);drop(code,r);continue
  if r.get('phase')!='lobby' or r.get('ranked'):continue
  removed=[q for q in ps if expired(now,q)]
  humans=[q for q in ps if not q.get('bot') and q not in removed]
  if not humans:
   remember(code,ps,'waiting_expired',now);drop(code,r);continue
  if not removed:continue
  old_host=r.get('ch_host',ps[0]['id'])
  remember(code,removed,'seat_expired',now);ps[:]=[q for q in ps if q not in removed]
  if r['game'] in CHESS:
   # Empty seated slots are filled in the same order as an explicit waiting-room leave.
   for i,q in enumerate(ps):q['spectator']=i>=2
   if not any(q['id']==old_host for q in ps[:2]):r['ch_host']=ps[0]['id']
   new_host=r.get('ch_host',ps[0]['id'])
   r['swap']=False
  else:
   if ps[0].get('bot'):
    first=next(q for q in ps if not q.get('bot'));ps.remove(first);ps.insert(0,first)
   new_host=ps[0]['id']
  for q in ps:
   q['ready']=bool(q.get('bot'));q.pop('wc_choice',None)
  if old_host!=new_host:
   r.pop('_prefs15',None);r.pop('_owner15',None)
  r['_waiting121']={'at':int(now),'message':f'已釋放 {len(removed)} 個逾時離線座位'+('，房主已轉移' if old_host!=new_host else '')+'；請重新確認準備狀態。'}
def action_context123(r):
 ps=r.get('players',[])
 phase=r.get('phase')
 # Turn changes do not invalidate a confirmation, but room/seat/host/stage changes do.
 stage=phase if phase in ('lobby','end') else 'active'
 signature=(stage,r.get('ch_host',ps[0]['id'] if ps else None),tuple((p['id'],bool(p.get('bot')),bool(p.get('spectator'))) for p in ps))
 previous=r.get('_actionContext123')
 if not previous or previous[0]!=signature:
  previous=(signature,secrets.token_hex(12));r['_actionContext123']=previous
 return previous[1]
def decorate(r,out,now):
 if not isinstance(out,dict) or 'players' not in out:return out
 out['actionContext123']=action_context123(r)
 if r.get('phase')!='lobby':return out
 out['roomId117']=r.setdefault('room_id117',secrets.token_hex(12))
 states={q['id']:q for q in r['players']}
 for q in out['players']:
  p=states.get(q.get('id'))
  if p:
   q['online']=bool(p.get('bot') or now-p.get('seen',0)<30)
   if not q['online']:q['holdSeconds121']=max(0,int(WAIT_GRACE-(now-p.get('seen',0))))
 out['waiting121']={'grace':WAIT_GRACE,'event':r.get('_waiting121') if now-r.get('_waiting121',{}).get('at',0)<60 else None}
 return out
