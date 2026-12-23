"""Bounded public events and idempotent platform career write with deferred retries."""
import json,logging,os,re,sqlite3,tempfile,threading
from pathlib import Path
import career
LOG=logging.getLogger(__name__)
MAX_PENDING=128
_PENDING={}
_LOCK=threading.Lock()
_ACTIVE=set()
_MATCH=re.compile(r"[0-9a-f]{24}")

def add(g,kind,**data):
 g.setdefault('timeline',[]).append(dict(cycle=g.get('cycle',0),type=kind,**data))
 g['timeline']=g['timeline'][-120:]

def _payload(g,ps,labels):
 # Freeze participants at the end of the match, BEFORE a finished player leaves.
 # Retain only what career.record needs, never a session token or private action.
 names=[g['roles'][p['id']] for p in ps]
 result=g['winner']
 outcomes=['draw' if result=='draw' else 'win' if (r in ('wolf','whitewolf','wolfbeauty'))==(result=='wolf') else 'loss' for r in names]
 players=[{'visitor':p.get('visitor') if not p.get('bot') and not p.get('spectator') and career.valid(p.get('visitor')) else None,'bot':bool(p.get('bot')),'spectator':bool(p.get('spectator'))} for p in ps]
 return players,outcomes,[labels[r] for r in names],('mixed' if any(p.get('bot') for p in ps) else 'human')

def _write(match,payload):
 players,outcomes,roles,mode=payload
 career.record('werewolf',players,outcomes,match='werewolf-'+match,roles=roles,mode=mode)

def _outbox():
 # The platform static handler serves an explicit allowlist, never this directory.
 # When the DB is on a persistent volume, its sibling outbox shares that volume.
 return Path(career.DB).resolve().parent/'.werewolf-outbox'

def _file(match):
 if not isinstance(match,str) or not _MATCH.fullmatch(match):raise ValueError('invalid match')
 return _outbox()/(match+'.json')

def _sync_dir(directory):
 fd=os.open(directory,os.O_RDONLY | getattr(os,'O_DIRECTORY',0))
 try:os.fsync(fd)
 finally:os.close(fd)

def _save_spool(match,payload):
 path=_file(match)
 path.parent.mkdir(mode=0o700,parents=True,exist_ok=True)
 temp=None
 try:
  with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=path.parent,prefix='.pending-',delete=False) as f:
   temp=f.name
   json.dump(payload,f,ensure_ascii=False,separators=(',',':'))
   f.flush();os.fsync(f.fileno())
  os.replace(temp,path);_sync_dir(path.parent)
 finally:
  if temp and os.path.exists(temp):os.unlink(temp)

def _remove_spool(match):
 try:
  path=_file(match);path.unlink(missing_ok=True)
 except OSError:
  # Replaying a committed result is harmless because career.record is idempotent.
  LOG.warning('Werewolf career outbox cleanup deferred')

def _load_spool(path):
 with path.open(encoding='utf-8') as f:
  payload=json.loads(f.read(32769))
 if not isinstance(payload,list) or len(payload)!=4:raise ValueError('invalid payload')
 players,outcomes,roles,mode=payload
 if not all(isinstance(v,list) for v in (players,outcomes,roles)) or not 1<=len(players)<=12 or len(players)!=len(outcomes) or len(players)!=len(roles):raise ValueError('invalid players')
 if mode not in ('mixed','human') or any(o not in ('win','loss','draw') for o in outcomes) or any(r not in ('狼人','平民','預言家','女巫','獵人','守衛','白癡','白狼王','騎士','狼美人','守墓人') for r in roles):raise ValueError('invalid results')
 if any(not isinstance(p,dict) or set(p)!={'visitor','bot','spectator'} or type(p['bot']) is not bool or type(p['spectator']) is not bool or (p['visitor'] is not None and not isinstance(p['visitor'],str)) for p in players):raise ValueError('invalid participant')
 return payload

def record(g,ps,now,labels):
 if g['stage']!='finished' or g.get('career_saved') or g.get('career_pending') or now<g.get('career_retry',0):return
 payload=g.get('career_payload')
 if payload is None:
  payload=_payload(g,ps,labels);g['career_payload']=payload
 if not any(not p['bot'] and not p['spectator'] and career.valid(p['visitor']) for p in payload[0]):
  g['career_saved']=True;g.pop('career_payload',None);return
 match=g['match_id']
 with _LOCK:
  if match in _ACTIVE:return
  _ACTIVE.add(match)
 try:
  try:_save_spool(match,payload)
  except OSError:LOG.warning('Werewolf career outbox unavailable; memory fallback')
  try:
   _write(match,payload)
   _remove_spool(match)
   g['career_saved']=True;g.pop('career_payload',None)
  except (sqlite3.Error,OSError):
   with _LOCK:
    if len(_PENDING)<MAX_PENDING or match in _PENDING:
     _PENDING[match]=(g,payload,now+2,0);g['career_pending']=True
    else:g['career_retry']=now+30
   LOG.warning('Werewolf career persistence failed; retry scheduled')
 finally:
  with _LOCK:_ACTIVE.discard(match)

def _recover():
 # Only valid, complete write-ahead files are candidates. A broken file must
 # not block other matches; leave it for operator inspection, do not erase it.
 try:paths=sorted(_outbox().glob('*.json'))
 except OSError:return None
 for path in paths:
  match=path.stem
  if not _MATCH.fullmatch(match):continue
  with _LOCK:
   if match in _ACTIVE or match in _PENDING:continue
   _ACTIVE.add(match)
  try:return match,_load_spool(path)
  except (OSError,ValueError,TypeError):
   with _LOCK:_ACTIVE.discard(match)
   LOG.warning('Invalid werewolf outbox entry skipped')
 return None

def flush_pending(now):
 """Maintenance outside the shared room lock; at most one DB write per call."""
 with _LOCK:
  due=next(((m,v) for m,v in _PENDING.items() if 0<=v[2]<=now and m not in _ACTIVE),None)
  if due:
   match,(g,payload,_,attempt)=due
   _ACTIVE.add(match)
 if not due:
  recovered=_recover()
  if not recovered:return
  match,payload=recovered;g=None;attempt=0
 try:
  try:_write(match,payload)
  except Exception as exc:
   LOG.warning('Werewolf career retry failed: %s',type(exc).__name__)
   with _LOCK:
    if len(_PENDING)<MAX_PENDING or match in _PENDING:
     _PENDING[match]=(g,payload,now+min(60,2**min(attempt+2,6)),attempt+1)
   return
  _remove_spool(match)
  with _LOCK:
   _PENDING.pop(match,None)
   if g is not None:
    g['career_saved']=True;g.pop('career_payload',None);g.pop('career_pending',None)
 finally:
  with _LOCK:_ACTIVE.discard(match)
