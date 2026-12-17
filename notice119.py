"""Bounded per-guest social notification history; no private message text or room credentials."""
import re,secrets
from contextlib import closing
import career
TTL=30*86400
MAX=150
KINDS=('friend_request','friend_accepted','friend_declined','invite','private','friend_online')
ID_RE=re.compile('[0-9a-f]{24}')
def valid_id(v):return isinstance(v,str) and ID_RE.fullmatch(v) is not None
def ensure(c):
 c.execute('CREATE TABLE IF NOT EXISTS notices119 (id TEXT PRIMARY KEY, owner TEXT NOT NULL, actor TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, detail TEXT NOT NULL, ts INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)')
 c.execute('CREATE INDEX IF NOT EXISTS notices119_owner_ts ON notices119(owner,ts DESC,id DESC)')
 c.execute('CREATE TABLE IF NOT EXISTS notices119_migrated (owner TEXT PRIMARY KEY)')
def prune(c,owner,now):
 c.execute('DELETE FROM notices119 WHERE owner=? AND ts<?',(owner,int(now)-TTL))
 c.execute('DELETE FROM notices119 WHERE owner=? AND id IN (SELECT id FROM notices119 WHERE owner=? ORDER BY ts DESC,rowid DESC LIMIT -1 OFFSET ?)',(owner,owner,MAX))
def emit(c,owner,actor,name,kind,now,ref='',detail=''):
 if not valid_id(owner) or not valid_id(actor) or owner==actor or kind not in KINDS:return
 ensure(c)
 c.execute('INSERT INTO notices119 VALUES (?,?,?,?,?,?,?,?,0)',(secrets.token_hex(16),owner,actor,str(name)[:24],kind,str(ref)[:64],str(detail)[:100],int(now)))
 prune(c,owner,now)
def safe_emit(owner,actor,name,kind,now,ref='',detail=''):
 try:
  with closing(career.connect()) as c,c:emit(c,owner,actor,name,kind,now,ref,detail)
 except Exception as e:print('Notice delivery unavailable:',type(e).__name__,flush=True)
def mark_ref(c,owner,actor,kind,ref=None):
 ensure(c)
 where='owner=? AND actor=? AND kind=?';args=[owner,actor,kind]
 if ref is not None:where+=' AND ref=?';args.append(ref)
 c.execute('UPDATE notices119 SET seen=1 WHERE '+where,args)
def safe_mark(owner,actor,kind,ref=None):
 try:
  with closing(career.connect()) as c,c:mark_ref(c,owner,actor,kind,ref)
 except Exception as e:print('Notice read update unavailable:',type(e).__name__,flush=True)
def drop_pair(c,a,b):
 ensure(c)
 c.execute('DELETE FROM notices119 WHERE (owner=? AND actor=?) OR (owner=? AND actor=?)',(a,b,b,a))
def friend_online(c,actor,name,recipients,now):
 # Recipients must be currently connected AND have opted into online notifications;
 # no flood of historical online notices when opening the lobby or reloading.
 if not recipients:return
 ensure(c)
 friends=c.execute("SELECT CASE WHEN lo=? THEN hi ELSE lo END FROM social_links WHERE (lo=? OR hi=?) AND state='accepted'",(actor,actor,actor)).fetchall()
 for (owner,) in friends:
  if owner not in recipients:continue
  if c.execute('SELECT 1 FROM social_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',(owner,actor,actor,owner)).fetchone():continue
  # At most one arrival reminder per pair per 60 seconds.
  if c.execute("SELECT 1 FROM notices119 WHERE owner=? AND actor=? AND kind='friend_online' AND ts>?",(owner,actor,int(now)-60)).fetchone():continue
  emit(c,owner,actor,name,'friend_online',now)
def safe_online(actor,name,recipients,now):
 try:
  with closing(career.connect()) as c,c:friend_online(c,actor,name,recipients,now)
 except Exception as e:print('Online notice unavailable:',type(e).__name__,flush=True)
def act(action,d,owner,now,active,blocks):
 if not valid_id(owner):raise ValueError('請先設定暱稱')
 if active:
  if action!='notice_list':raise ValueError('請於遊戲結束後管理通知')
  return {'items':[],'unread':0,'suspended':True}
 with closing(career.connect()) as c,c:
  ensure(c);prune(c,owner,now)
  # Import still-pending friend requests from the previous release once, without replaying handled requests.
  if c.execute('INSERT OR IGNORE INTO notices119_migrated VALUES (?)',(owner,)).rowcount:
   for actor,name,created in c.execute("SELECT l.sender,p.name,l.created FROM social_links l JOIN social_profiles p ON p.id=l.sender WHERE (l.lo=? OR l.hi=?) AND l.sender!=? AND l.state='pending' AND l.created>?",(owner,owner,owner,int(now)-7*86400)).fetchall():
    if not c.execute("SELECT 1 FROM notices119 WHERE owner=? AND actor=? AND kind='friend_request' AND ref=?",(owner,actor,str(created))).fetchone():emit(c,owner,actor,name,'friend_request',created,str(created))
  # A blocked relationship must never reveal old private notifications.
  if action=='notice_read':
   ident=d.get('id')
   if not isinstance(ident,str) or not re.fullmatch('[0-9a-f]{32}',ident):raise ValueError('無效通知識別')
   c.execute('UPDATE notices119 SET seen=1 WHERE owner=? AND id=?',(owner,ident))
  elif action=='notice_read_all':c.execute('UPDATE notices119 SET seen=1 WHERE owner=?',(owner,))
  elif action=='notice_read_peer':
   peer=d.get('target')
   if not valid_id(peer):raise ValueError('無效玩家')
   mark_ref(c,owner,peer,'private')
  elif action!='notice_list':raise ValueError('未知通知操作')
  items=[]
  for i,a,n,k,ref,detail,t,seen in c.execute('SELECT id,actor,name,kind,ref,detail,ts,seen FROM notices119 WHERE owner=? ORDER BY ts DESC,rowid DESC LIMIT ?',(owner,MAX)):
   if a in blocks.get(owner,()) or owner in blocks.get(a,()):continue
   # Online switch suppresses future personal reminders; historical events remain readable.
   items.append(dict(id=i,actor=a,name=n,kind=k,ref=ref,detail=detail,ts=t,read=bool(seen)))
  return dict(items=items,unread=sum(not x['read'] for x in items),suspended=False)
