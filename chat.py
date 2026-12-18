from collections import deque
from contextlib import closing
import os,secrets,hashlib,re
import social, notice119, profile120
messages=deque(maxlen=1500); blocks={}; muted={}; rates={}; seq=0
# Invitation state is deliberately transient, like lobby presence. No private credentials leave the server.
invites={}
INVITE_TTL=120
INVITE_HISTORY=600
CHESS=('gomoku','go','xiangqi','chess','reversi')
def cap(room):
 return min(2,room.get('capacity',2)) if room.get('game') in CHESS else room.get('capacity',10 if room.get('game')=='avalon' else 12)
def can_join(room):
 return bool(room and room.get('phase')=='lobby' and not room.get('password') and room.get('count',len(room['players']))<cap(room))
def public_profile(visitors,uid):
 return next(((v,p) for v,p in visitors.items() if p.get('public_id')==uid), (None,None))
def seats(room,vid,now):
 return room and any(q.get('visitor')==vid and not q.get('bot') and not q.get('spectator') and now-q.get('seen',now)<30 for q in room['players'])
def busy_player(vid,rooms,sgs,now):
 return any(seats(r,vid,now) for r in (*rooms.values(),*sgs.values()))
def set_status(i,status,now):
 i['status']=status;i['updated']=now
 if status!='pending' and all(k in i for k in ('target','sender','id')):notice119.safe_mark(i['target'],i['sender'],'invite',i['id'])
def check_invites(rooms,visitors,now,sgs):
 # One DB connection per sweep (only when invitations are pending).
 pending=[i for i in invites.values() if i['status']=='pending']
 denied=set()
 if pending:
  with closing(social.connect()) as c:
   denied={i['id'] for i in pending if social.is_blocked(c,i['target'],i['sender'],blocks) or not profile120.allowed(c,i['target'],i['sender'],'roomInvites')}
 for ident,i in list(invites.items()):
  if i['status']!='pending':
   if now-i['updated']>INVITE_HISTORY:del invites[ident]
   continue
  rr=(sgs if i['game']=='sgs' else rooms).get(i['invite'])
  sv,sp=public_profile(visitors,i['sender']);tv,tp=public_profile(visitors,i['target'])
  same=rr and rr.get('chat_id')==i['_channel'] and rr.get('room_id117')==i.get('roomId117')
  if same and tv and seats(rr,tv,now):set_status(i,'joined',now)
  elif now>=i['expires']:set_status(i,'expired',now)
  elif not same or not can_join(rr) or not sv or not seats(rr,sv,now):set_status(i,'invalid',now)
  elif (tp and tp.get('inviteEnabled') is False) or i['sender'] in blocks.get(i['target'],()) or i['target'] in blocks.get(i['sender'],()) or ident in denied:set_status(i,'unavailable',now)
 # Limit memory without silently evicting unexpired invitations.
 if len(invites)>900:
  for ident,i in sorted(invites.items(),key=lambda x:x[1]['updated']):
   if len(invites)<=900:break
   if i['status']!='pending':del invites[ident]
def prune_transient377(now):
 # Only entries already expired by the public behavior. Nonempty block
 # preferences, message history and live invitations remain untouched.
 for uid,stamp in list(rates.items()):
  if now-stamp>=60:rates.pop(uid,None)
 for uid,until in list(muted.items()):
  if now>=until:muted.pop(uid,None)
 for uid,targets in list(blocks.items()):
  if not targets:blocks.pop(uid,None)
 for ident,i in list(invites.items()):
  if i['status']=='pending' and now>=i['expires']:set_status(i,'expired',now)
  elif i['status']!='pending' and now-i['updated']>INVITE_HISTORY:invites.pop(ident,None)

def invite_view(i,uid):
 return {k:v for k,v in i.items() if not k.startswith('_')}|{'direction':'in' if i['target']==uid else 'out'}

def act(a,d,rooms,visitors,now,sgs=None):
 global seq
 v=d.get('visitor'); profile=visitors.get(v)
 if not profile:raise ValueError('請先連線')
 uid=profile.setdefault('public_id',social.uid(v)); room=rooms.get(d.get('code')); p=next((q for q in room['players'] if q['token']==d.get('token') and q.get('visitor')==v),None) if room else None
 sgs=sgs or {}
 if d.get('chatGame')=='sgs':
  room=sgs.get(d.get('code'))
  proof=hashlib.sha256(str(d.get('secret','')).encode()).hexdigest()
  p=next((q for q in room['players'] if q['visitor']==v and secrets.compare_digest(q['proof'],proof)),None) if room else None
 channel=room.setdefault('chat_id',secrets.token_hex(16)) if p else None
 active=bool(p and room.get('game') not in CHESS and room['phase'] not in ('lobby','end')); dead=bool(active and room.get('game')!='avalon' and not p.get('alive',True))
 # Also enforce restrictions when a client omits room credentials.
 for rr in (*rooms.values(),*sgs.values()):
  if rr.get('game') not in CHESS and rr['phase'] not in ('lobby','end') and any(q.get('visitor')==v for q in rr['players']):active=True
 scope=d.get('scope','global'); target=d.get('target'); code=d.get('code')
 if target is not None and not isinstance(target,str):raise ValueError('無效玩家')
 blocked=blocks.get(uid,set()); admin=bool(os.environ.get('CHAT_ADMIN_KEY')) and secrets.compare_digest(str(d.get('key','')),os.environ['CHAT_ADMIN_KEY'])
 check_invites(rooms,visitors,now,sgs)
 if a=='chat_invite_pref':
  if type(d.get('enabled')) is not bool:raise ValueError('無效邀請設定')
  profile['inviteEnabled']=d['enabled']
 elif a in ('chat_invite_decline','chat_invite_cancel','chat_invite_check'):
  ident=d.get('inviteId')
  i=invites.get(ident) if isinstance(ident,str) else None
  if not i or (i['sender'] if a=='chat_invite_cancel' else i['target'])!=uid:raise ValueError('邀請不存在或不屬於你')
  if a=='chat_invite_check':
   if active or busy_player(v,rooms,sgs,now):raise ValueError('請先離開目前房間')
   if i['status']!='pending':raise ValueError('邀請已失效，請重新確認')
  else:
   decision='declined' if a=='chat_invite_decline' else 'cancelled'
   if i['status']=='pending':set_status(i,decision,now)
   elif i['status']!=decision:raise ValueError('邀請已處理或失效，請重新同步')
 elif a=='chat_block':
  if not target or not re.fullmatch(r'[0-9a-f]{24}',target) or target==uid:raise ValueError('請選擇其他玩家')
  on=target not in blocked
  if on and len(blocked)>=200:raise ValueError('封鎖名單已滿')
  if social.valid(v) and profile.get('name'):social.set_block(uid,target,on)
  if on:blocked.add(target);blocks[uid]=blocked
  else:
   blocked.remove(target)
   if not blocked:blocks.pop(uid,None)
 elif a=='chat_mute':
  if not admin:raise ValueError('需要管理員金鑰')
  muted[target]=now+600
 elif a in ('chat_send','chat_announce','chat_invite'):
  if not profile.get('name'):raise ValueError('請先輸入暱稱')
  if muted.get(uid,0)>now:raise ValueError('目前已禁言')
  if now-rates.get(uid,0)<1:raise ValueError('請間隔 1 秒再傳送，訊息尚未送出')
  text=str(d.get('text','')).strip()[:500]; invite=None; ident=None
  if a=='chat_announce':
   if not admin:raise ValueError('需要管理員金鑰')
   scope='announcement'
  else:
   if active and not (scope=='dead' and dead and a=='chat_send'):raise ValueError('遊戲進行中僅允許淘汰者聊天及正式發言')
   if scope not in ('global','room','private','dead'):raise ValueError('無效頻道')
   if scope in ('room','dead') and not p:raise ValueError('請先加入房間')
   if scope=='dead' and not dead:raise ValueError('僅淘汰者可使用')
   if a=='chat_invite':scope='private'
   tv,tp=public_profile(visitors,target) if scope=='private' else (None,None)
   if scope=='private':
    if not target or target==uid:raise ValueError('請選擇其他玩家')
    if not tp or not tp.get('name'):raise ValueError('玩家不在線或未設定暱稱')
    if target in blocked or uid in blocks.get(target,()):raise ValueError('目前無法聯絡此玩家')
    if a=='chat_send' and not profile120.contact_policy(target,uid,'privateMessages'):raise ValueError('這位玩家的私訊隱私設定不允許此訊息')
    if a=='chat_invite' and not profile120.contact_policy(target,uid,'roomInvites'):raise ValueError('這位玩家的邀請隱私設定不允許此邀請')
   if a=='chat_invite':
    if not p or p.get('spectator') or not can_join(room):raise ValueError('僅可邀請加入有空位的公開等待房')
    if tp.get('inviteEnabled') is False:raise ValueError('這位玩家暫不接受邀請')
    if busy_player(tv,rooms,sgs,now):raise ValueError('對方目前不在大廳')
    if any(i['sender']==uid and i['target']==target and i['_channel']==channel and i['status']=='pending' for i in invites.values()):raise ValueError('已送出邀請，請等待對方回覆')
    if sum(i['sender']==uid and i['status']=='pending' for i in invites.values())>=8 or sum(i['target']==target and i['status']=='pending' for i in invites.values())>=12 or len(invites)>=1000:raise ValueError('邀請數量已達上限，請稍後再試')
    if any(i['sender']==uid and i['target']==target and now-i['created']<15 for i in invites.values()):raise ValueError('請間隔 15 秒再邀請同一位玩家')
    generation=room.setdefault('room_id117',secrets.token_hex(12))
    scope='private';invite=code;text='邀請你加入 '+room['name'];ident=secrets.token_hex(16)
    invites[ident]=dict(id=ident,sender=uid,target=target,name=profile['name'],targetName=tp['name'],roomName=room['name'],game=room['game'],invite=code,created=now,expires=now+INVITE_TTL,updated=now,status='pending',roomId117=generation,_channel=channel)
  if not text:raise ValueError('請輸入訊息')
  rates[uid]=now;seq+=1;messages.append(dict(id=seq,sender=uid,name='系統公告' if scope=='announcement' else profile['name'],text=text,scope=scope,target=target,code=code if invite else None,invite=invite,inviteId=ident,game=room['game'] if invite else None,channel=channel if scope in ('room','dead') or invite else None))
  if scope=='private':
   if a=='chat_invite':notice119.safe_emit(target,uid,profile['name'],'invite',now,ref=ident,detail=room['name'])
   elif a=='chat_send':notice119.safe_emit(target,uid,profile['name'],'private',now)
 elif a!='chat_poll':
  raise ValueError('未知聊天室操作')
 check_invites(rooms,visitors,now,sgs)
 def visible(m):
  if m['sender'] in blocked:return False
  if m['scope']=='announcement':return True
  if active and not dead:return False
  if active and m['scope']!='dead':return False
  if m['scope']=='global':return True
  if m['scope']=='private':
   other=m['target'] if m['sender']==uid else m['sender']
   return uid in (m['sender'],m['target']) and other not in blocked and uid not in blocks.get(other,())
  if m['scope']=='room':return bool(p and m.get('channel')==channel)
  return bool(dead and m.get('channel')==channel)
 def message_view(m):
  out={k:v for k,v in m.items() if k!='channel'}
  if m.get('invite'):
   i=invites.get(m.get('inviteId'))
   out['inviteStatus']=i['status'] if i else 'expired'
   if not i or i['status']!='pending':out['invite']=None
  return out
 own=[invite_view(i,uid) for i in invites.values() if uid in (i['sender'],i['target']) and (i['target'] if i['sender']==uid else i['sender']) not in blocked and uid not in blocks.get(i['target'] if i['sender']==uid else i['sender'],())]
 own.sort(key=lambda i:(i['status']=='pending',i['created']),reverse=True)
 return dict(serverNow=now,messages=[message_view(m) for m in messages if visible(m)],invites=[] if active else own[:60],self=uid,blocked=list(blocked),active=active,dead=dead,inviteEnabled=profile.get('inviteEnabled',True))
