from collections import deque
import os,secrets
messages=deque(maxlen=1500); blocks={}; muted={}; rates={}; seq=0

def act(a,d,rooms,visitors,now):
 global seq
 v=d.get('visitor'); profile=visitors.get(v)
 if not profile:raise ValueError('請先連線')
 uid=profile.setdefault('public_id',secrets.token_hex(12)); room=rooms.get(d.get('code')); p=next((q for q in room['players'] if q['token']==d.get('token') and q.get('visitor')==v),None) if room else None
 active=bool(p and room.get('game') not in ('gomoku','go','xiangqi','chess','reversi') and room['phase'] not in ('lobby','end')); dead=bool(active and room.get('game')!='avalon' and not p['alive'])
 # Also enforce restrictions when a client omits room credentials.
 for rr in rooms.values():
  if rr.get('game') not in ('gomoku','go','xiangqi','chess','reversi') and rr['phase'] not in ('lobby','end') and any(q.get('visitor')==v for q in rr['players']):active=True
 scope=d.get('scope','global'); target=d.get('target'); code=d.get('code'); blocked=blocks.setdefault(uid,set()); admin=bool(os.environ.get('CHAT_ADMIN_KEY')) and secrets.compare_digest(str(d.get('key','')),os.environ['CHAT_ADMIN_KEY'])
 if a=='chat_block':
  if target in blocked:blocked.remove(target)
  else:blocked.add(target)
 elif a=='chat_mute':
  if not admin:raise ValueError('需要管理員金鑰')
  muted[target]=now+600
 elif a in ('chat_send','chat_announce','chat_invite'):
  if not profile.get('name'):raise ValueError('請先輸入暱稱')
  if muted.get(uid,0)>now:raise ValueError('目前已禁言')
  if now-rates.get(uid,0)<1:raise ValueError('請稍候再傳送')
  text=str(d.get('text','')).strip()[:500]; invite=None
  if a=='chat_announce':
   if not admin:raise ValueError('需要管理員金鑰')
   scope='announcement'
  else:
   if active and not (scope=='dead' and dead and a=='chat_send'):raise ValueError('遊戲進行中僅允許淘汰者聊天及正式發言')
   if scope not in ('global','room','private','dead'):raise ValueError('無效頻道')
   if scope in ('room','dead') and not p:raise ValueError('請先加入房間')
   if scope=='dead' and not dead:raise ValueError('僅淘汰者可使用')
   if scope=='private' and not any(x.get('public_id')==target for x in visitors.values()):raise ValueError('玩家不在線')
   if a=='chat_invite':
    if not p or room['phase']!='lobby' or room['password']:raise ValueError('僅可邀請加入公開等待房')
    scope='private';invite=code;text='邀請你加入 '+room['name']
    if not any(x.get('public_id')==target for x in visitors.values()):raise ValueError('玩家不在線')
  if not text:raise ValueError('請輸入訊息')
  rates[uid]=now;seq+=1;messages.append(dict(id=seq,sender=uid,name='系統公告' if scope=='announcement' else profile['name'],text=text,scope=scope,target=target,code=code,invite=invite))
 def visible(m):
  if m['sender'] in blocked:return False
  if m['scope']=='announcement':return True
  if active and not dead:return False
  if active and m['scope']!='dead':return False
  if m['scope']=='global':return True
  if m['scope']=='private':return uid in (m['sender'],m['target'])
  if m['scope']=='room':return bool(p and m['code']==code)
  return bool(dead and m['code']==code)
 return dict(messages=[m for m in messages if visible(m)],self=uid,blocked=list(blocked),active=active,dead=dead)
