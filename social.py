import avatars377a
"""Guest-scoped social graph. Visitor credentials never appear in social responses."""
import hashlib,re,secrets,time
from contextlib import closing
import career, notice119

MAX_FRIENDS=100
MAX_PENDING=30
REQUEST_TTL=7*86400
RECENT_TTL=30*86400
def valid(v):
 return isinstance(v,str) and bool(re.fullmatch(r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',v))
def uid(v):
 # v is a random, private 128-bit guest credential. Only a one-way identifier is shared.
 return hashlib.sha256(('party-world-social-v1:'+v).encode()).hexdigest()[:24] if valid(v) else secrets.token_hex(12)
def connect():
 c=career.connect()
 c.execute('CREATE TABLE IF NOT EXISTS social_profiles (id TEXT PRIMARY KEY, visitor TEXT NOT NULL UNIQUE, name TEXT NOT NULL, avatar TEXT NOT NULL, seen INTEGER NOT NULL)')
 c.execute('CREATE TABLE IF NOT EXISTS social_links (lo TEXT NOT NULL, hi TEXT NOT NULL, sender TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(lo,hi))')
 c.execute('CREATE INDEX IF NOT EXISTS social_links_hi ON social_links(hi,state)')
 c.execute('CREATE TABLE IF NOT EXISTS social_blocks (owner TEXT NOT NULL, target TEXT NOT NULL, PRIMARY KEY(owner,target))')
 c.execute('CREATE INDEX IF NOT EXISTS social_blocks_target ON social_blocks(target)')
 return c
def register(v,p,now):
 if not valid(v) or not p.get('name'):return
 # Limit disk writes from the 3-second lobby heartbeat; save edits immediately.
 name=p['name']; avatar=avatars377a.normalize(p['avatar']); last=p.get('_social_saved')
 if last and last[:2]==(name,avatar) and now-last[2]<60:return
 with closing(connect()) as c,c:
  c.execute('INSERT INTO social_profiles VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,avatar=excluded.avatar,seen=excluded.seen',(p['public_id'],v,name,avatar,int(now)))
 p['_social_saved']=(name,avatar,now)
def blocked_for(user):
 with closing(connect()) as c:
  return {r[0] for r in c.execute('SELECT target FROM social_blocks WHERE owner=?',(user,))}
def set_block(user,target,on):
 with closing(connect()) as c,c:
  if on:
   c.execute('INSERT OR IGNORE INTO social_blocks VALUES (?,?)',(user,target))
   c.execute('DELETE FROM social_links WHERE lo=? AND hi=?',tuple(sorted((user,target))))
   notice119.drop_pair(c,user,target)
  else:c.execute('DELETE FROM social_blocks WHERE owner=? AND target=?',(user,target))
def is_blocked(c,a,b,blocks):
 return b in blocks.get(a,()) or a in blocks.get(b,()) or bool(c.execute('SELECT 1 FROM social_blocks WHERE (owner=? AND target=?) OR (owner=? AND target=?)',(a,b,b,a)).fetchone())
def own_link(c,a,b):
 return c.execute('SELECT sender,state,created,updated FROM social_links WHERE lo=? AND hi=?',tuple(sorted((a,b)))).fetchone()
def links_count(c,a,state,direction=None):
 sql='SELECT COUNT(*) FROM social_links WHERE (lo=? OR hi=?) AND state=?'
 args=[a,a,state]
 if direction:sql+=' AND sender'+('=?' if direction=='out' else '!=?');args.append(a)
 return c.execute(sql,args).fetchone()[0]
def expired(c,now,me):
 c.execute("UPDATE social_links SET state='expired',updated=? WHERE (lo=? OR hi=?) AND state='pending' AND created<=?",(now,me,me,now-REQUEST_TTL))
 # Keep short rejection cooldown; do not grow unbounded with old non-friend records.
 c.execute("DELETE FROM social_links WHERE (lo=? OR hi=?) AND state NOT IN ('accepted','pending') AND updated<?",(me,me,now-REQUEST_TTL))
def has_played(c,v,peer,now):
 return bool(c.execute('SELECT 1 FROM results a JOIN results b ON a.match=b.match AND a.game=b.game AND b.visitor=? WHERE a.visitor=? AND a.ts>=? LIMIT 1',(peer,v,now-RECENT_TTL)).fetchone())
def recent(c,v,me,now,blocks):
 # Match records are authoritative, only completed results, no waiting-room or spectator records.
 query="""WITH peers AS (
 SELECT p.id,p.name,p.avatar,b.game,a.ts,COUNT(*) OVER(PARTITION BY p.id) AS total,
 ROW_NUMBER() OVER(PARTITION BY p.id ORDER BY a.ts DESC,a.match DESC) AS rn
 FROM results a JOIN results b ON a.match=b.match AND a.game=b.game AND a.visitor!=b.visitor
 JOIN social_profiles p ON p.visitor=b.visitor
 WHERE a.visitor=? AND a.ts>=?
 AND NOT EXISTS(SELECT 1 FROM social_blocks sb WHERE (sb.owner=? AND sb.target=p.id) OR (sb.target=? AND sb.owner=p.id))
 ) SELECT id,name,avatar,game,ts,total FROM peers WHERE rn=1 ORDER BY ts DESC,id LIMIT 30"""
 return [dict(id=i,name=n,avatar=avatars377a.normalize(a),game='mine' if g=='mine_ai' else g,ts=t,count=x) for i,n,a,g,t,x in c.execute(query,(v,now-RECENT_TTL,me,me)) if not is_blocked(c,me,i,blocks)]
def view(c,v,me,now,blocks,include_recent):
 friends=[];incoming=[];outgoing=[]
 query="""SELECT p.id,p.name,p.avatar,l.sender,l.state,l.created,l.updated
 FROM social_links l JOIN social_profiles p ON p.id=CASE WHEN l.lo=? THEN l.hi ELSE l.lo END
 WHERE (l.lo=? OR l.hi=?) AND l.state IN ('accepted','pending') ORDER BY l.updated DESC,p.id"""
 for i,n,a,s,state,created,updated in c.execute(query,(me,me,me)):
  if is_blocked(c,me,i,blocks):continue
  item=dict(id=i,name=n,avatar=avatars377a.normalize(a),created=created)
  if state=='accepted':friends.append(item)
  else:
   item['expires']=created+REQUEST_TTL
   (outgoing if s==me else incoming).append(item)
 result=dict(friends=friends,incoming=incoming,outgoing=outgoing,blocked=sorted(blocks.get(me,())),self=me)
 if include_recent:result['recent']=recent(c,v,me,now,blocks)
 return result
def act(action,d,visitors,now,blocks,active=False):
 v=d.get('visitor');p=visitors.get(v) if isinstance(v,str) else None
 if not valid(v) or not p or not p.get('name'):raise ValueError('請先在大廳設定暱稱')
 me=p['public_id'];now=int(now);register(v,p,now)
 with closing(connect()) as c,c:
  expired(c,now,me)
  if action!='social_list':
   if active:raise ValueError('請於遊戲結束後管理好友')
   target=d.get('target')
   if not isinstance(target,str) or not re.fullmatch('[0-9a-f]{24}',target) or target==me:raise ValueError('請選擇其他玩家')
   if action in ('social_find','social_request_id'):
    # Exact shared public ID, no prefix/name enumeration. At most 12 attempts/minute per connected identity.
    stamps=[t for t in p.get('_id_search379',[]) if now-t<60]
    if len(stamps)>=12:raise ValueError('查詢太頻繁，請稍後再試')
    p['_id_search379']=stamps+[now]
   q=c.execute('SELECT visitor,name,avatar FROM social_profiles WHERE id=?',(target,)).fetchone()
   if not q or is_blocked(c,me,target,blocks):raise ValueError('目前無法聯絡此玩家')
   pair=tuple(sorted((me,target)));link=own_link(c,me,target)
   if action=='social_find':
    import profile120
    if not (link and link[1] in ('accepted','pending')) and not profile120.allowed(c,target,me,'friendRequests'):raise ValueError('目前無法聯絡此玩家')
    relationship='friends' if link and link[1]=='accepted' else ('outgoing' if link[0]==me else 'incoming') if link and link[1]=='pending' and link[2]>now-REQUEST_TTL else ''
    return dict(player=dict(id=target,name=q[1],avatar=avatars377a.normalize(q[2])),relationship=relationship)
   if action in ('social_request','social_request_id'):
    import profile120
    if not profile120.allowed(c,target,me,'friendRequests'):raise ValueError('這位玩家暫不接受好友申請')
    if link and link[1]=='accepted':raise ValueError('已是好友')
    if link and link[1]=='pending':raise ValueError('已有待回覆的好友申請')
    if link and now-link[3]<(86400 if link[1]=='declined' else 60):raise ValueError('請稍後再送出好友申請')
    expired(c,now,target)
    other=visitors.get(q[0])
    if action=='social_request' and not (other and other.get('name')) and not has_played(c,v,q[0],now):raise ValueError('僅可申請在線玩家或近期一起遊玩的玩家')
    if links_count(c,me,'accepted')>=MAX_FRIENDS or links_count(c,target,'accepted')>=MAX_FRIENDS:raise ValueError('好友名單已滿')
    if links_count(c,me,'pending','out')>=MAX_PENDING or links_count(c,target,'pending','in')>=MAX_PENDING:raise ValueError('好友申請已達上限')
    c.execute('INSERT INTO social_links VALUES (?,?,?,?,?,?) ON CONFLICT(lo,hi) DO UPDATE SET sender=excluded.sender,state=excluded.state,created=excluded.created,updated=excluded.updated',(*pair,me,'pending',now,now))
    notice119.emit(c,target,me,p['name'],'friend_request',now,ref=str(now))
   elif action in ('social_accept','social_decline','social_cancel','social_remove'):
    if not link:raise ValueError('好友關係或申請已不存在')
    sender,state,_,_=link
    if action=='social_remove':
     if state!='accepted':raise ValueError('對方不是好友')
     next_state='removed'
    else:
     if state!='pending' or (sender==me)!=(action=='social_cancel'):raise ValueError('你無法處理這筆好友申請')
     next_state={'social_accept':'accepted','social_decline':'declined','social_cancel':'cancelled'}[action]
     if next_state=='accepted' and (links_count(c,me,'accepted')>=MAX_FRIENDS or links_count(c,target,'accepted')>=MAX_FRIENDS):raise ValueError('好友名單已滿')
    c.execute('UPDATE social_links SET state=?,updated=? WHERE lo=? AND hi=?',(next_state,now,*pair))
    if action in ('social_accept','social_decline'):
     notice119.mark_ref(c,me,target,'friend_request',str(link[2]))
     notice119.emit(c,target,me,p['name'],'friend_accepted' if action=='social_accept' else 'friend_declined',now)
    elif action=='social_cancel':notice119.mark_ref(c,target,me,'friend_request',str(link[2]))
   else:raise ValueError('未知好友操作')
  return view(c,v,me,now,blocks,d.get('includeRecent') is True)
