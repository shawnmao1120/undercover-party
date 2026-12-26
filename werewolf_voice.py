"""Moonshadow voice signaling: bounded, room/seat/scope authenticated.
No media is stored or proxied. Scope policy is enforced for signaling; browser
clients must also close/mute peer media when scope / speaker permissions change.
"""
import re
from werewolf_ai import is_wolf
from collections import deque
SID=re.compile(r'^[A-Za-z0-9_-]{16,64}$')
# Signaling presence and queued metadata have separate bounded lifetimes.
# A slow HTTP round trip must not silently erase a current generation.
# This does NOT extend the browser's fail-closed 4.5-second media authorization.
SESSION_TTL=35
SIGNAL_TTL=25
MAX_QUEUE=72
MAX_BYTES=160_000
MAX_RATE=160
MAX_JOINS=8

def policy(g,i):
 if not g or i not in g.get('roles',{}):return dict(scope=None,canSpeak=False,label='尚未開局')
 stage=g['stage'];dead=i in g.get('dead',[]);d=g.get('day') or {};prefix=f"{g['match_id']}:{g['cycle']}:{stage}:"
 if stage=='lobby':
  muted=i!=g.get('host') and (g.get('mute_all') or i in g.get('muted',set()))
  return dict(scope=prefix+'public',canSpeak=not muted,label='房主已靜音' if muted else '等待房交流')
 # The finished room is public. No secret channel before the role is confirmed.
 if stage=='finished':return dict(scope=prefix+'public',canSpeak=True,label='賽後交流')
 if i not in g.get('confirmed',set()) or i not in g.get('revealed',set()):return dict(scope=None,canSpeak=False,label='確認身分後開啟')
 if stage=='last_words' and i==d.get('exiled'):return dict(scope=prefix+'council',canSpeak=True,label='最後遺言')
 if dead:return dict(scope=prefix+'departed',canSpeak=True,label='死亡頻道')
 if stage=='night' and is_wolf(g['roles'][i]):return dict(scope=prefix+'pack',canSpeak=True,label='狼人密談')
 if stage=='discussion':return dict(scope=prefix+'council',canSpeak=d.get('speaker')==i,label='村莊議會')
 if stage=='last_words':return dict(scope=prefix+'council',canSpeak=False,label='聆聽遺言')
 return dict(scope=None,canSpeak=False,label='此階段靜音')

def _table(g,ps,now):
 table=g.setdefault('voice_sessions',{})
 humans={p['id'] for p in ps if not p.get('bot')}
 for i in list(g.get('voice_generations',{})):
  if i not in humans:del g['voice_generations'][i]
 for i in list(g.get('voice_limits',{})):
  if i not in humans:del g['voice_limits'][i]
 for i,e in list(table.items()):
  if i not in humans:del table[i];continue
  if now-e['seen']>SESSION_TTL:
   e['active']=False;e['queue']=[];e['bytes']=0
  scope=policy(g,i)['scope']
  if e['scope']!=scope:
   e['scope']=scope;e['queue']=[];e['bytes']=0
  else:
   e['queue']=[m for m in e['queue'] if now-m['at']<=SIGNAL_TTL]
   e['bytes']=sum(m['size'] for m in e['queue'])
 return table

def _clean(body):
 if not isinstance(body,dict):raise ValueError('語音連線資料無效')
 kind=body.get('type')
 if kind in ('offer','answer'):
  sdp=body.get('sdp')
  if not isinstance(sdp,str) or not 1<=len(sdp.encode('utf-8'))<=16000 or not sdp.startswith('v=0'):raise ValueError('語音描述無效')
  # Audio-only signaling. A malicious offer must not negotiate video/data.
  media=[x[2:].split(' ',1)[0].lower() for x in sdp.splitlines() if x.startswith('m=')]
  if any(k!='audio' for k in media) or len(media)>1:raise ValueError('僅支援單一語音軌')
  return {'type':kind,'sdp':sdp}
 if kind=='candidate':
  c=body.get('candidate');mid=body.get('sdpMid');line=body.get('sdpMLineIndex')
  if not isinstance(c,str) or len(c)>2048 or (mid is not None and (not isinstance(mid,str) or len(mid)>32)) or (line is not None and (type(line) is not int or not 0<=line<=16)):raise ValueError('語音候選資料無效')
  if not c.startswith('candidate:'):raise ValueError('語音候選資料無效')
  return {'type':kind,'candidate':c,'sdpMid':mid,'sdpMLineIndex':line}
 raise ValueError('不支援的語音訊息')

def rate_limit(queue,limit,now,message):
 while queue and now-queue[0]>10:queue.popleft()
 if len(queue)>=limit:raise ValueError(message)
 queue.append(now)

def act(g,ps,i,d,now):
 if d.get('match_id')!=g['match_id']:raise ValueError('語音對局已更新')
 sid=d.get('voiceSession');op=d.get('voiceOp')
 if not isinstance(sid,str) or not SID.fullmatch(sid):raise ValueError('語音連線識別無效')
 if not any(p['id']==i and not p.get('bot') for p in ps):raise ValueError('語音座位已失效')
 if op not in ('join','leave','resume','poll','signal'):raise ValueError('無效語音操作')
 table=_table(g,ps,now);pol=policy(g,i);e=table.get(i)
 # Budgets are seat-scoped for the match, not reset by new tabs/leave/resume.
 limits=g.setdefault('voice_limits',{}).setdefault(i,dict(joins=deque(),signals=deque()))
 generations=g.setdefault('voice_generations',{})
 # Stale control requests may arrive after a session renews. They must not
 # acknowledge newer messages or retire a newer connection.
 if op in ('poll','leave') and e and e['sid']==sid and 'generation' in d:
  same=type(d['generation']) is int and d['generation']==e.get('generation',0)
  if not same:
   if op=='leave':return dict(**pol,joined=False,peers=[],signals=[],rev=g['rev'])
   raise ValueError('語音連線世代已更新')
 if op=='join':
  if not e or e['sid']!=sid or not e.get('active',True):
   rate_limit(limits['joins'],MAX_JOINS,now,'語音切換過於頻繁，請稍候')
   generation=max(generations.get(i,-1),e.get('generation',0) if e else -1)+1
   generations[i]=generation
   seq=e['seq'] if e and e['sid']==sid else 0
   for x in table.values():
    x['queue']=[m for m in x['queue'] if m['sender']!=i];x['bytes']=sum(m['size'] for m in x['queue'])
   e=table[i]=dict(sid=sid,seen=now,scope=pol['scope'],queue=[],bytes=0,seq=seq,rate=deque(),active=True,generation=generation)
 elif op=='leave':
  if e and e['sid']==sid:del table[i]
  return dict(**pol,joined=False,peers=[],signals=[],rev=g['rev'])
 elif not e or e['sid']!=sid:
  # Old tabs may not silently replace a new tab's session.
  return dict(**pol,joined=False,peers=[],signals=[],rev=g['rev'])
 elif op=='resume':
  renew=d.get('renew') is True
  if renew and 'generation' in d:
   expected=d['generation']
   if type(expected) is not int or expected<0:raise ValueError('語音連線世代無效')
   if expected>e['generation']:raise ValueError('語音連線世代無效')
   if expected!=e['generation']:
    # Renewal already committed, but its reply may have been lost. Return the
    # authoritative generation without flushing the new queue or spending a
    # second renewal budget. An expired session must resume explicitly.
    if not e.get('active',True):
     return dict(**pol,joined=False,canResume=True,generation=e['generation'],peers=[],signals=[],rev=g['rev'])
    renew=False
  if not e.get('active',True) or renew:
   rate_limit(limits['joins'],MAX_JOINS,now,'語音切換過於頻繁，請稍候')
   generation=max(generations.get(i,-1),e.get('generation',0))+1;generations[i]=generation
   e.update(active=True,generation=generation,queue=[],bytes=0)
   for x in table.values():
    x['queue']=[m for m in x['queue'] if m['sender']!=i];x['bytes']=sum(m['size'] for m in x['queue'])
 elif not e.get('active',True):
  return dict(**pol,joined=False,canResume=True,peers=[],signals=[],rev=g['rev'])
 elif op not in ('poll','signal'):raise ValueError('無效語音操作')
 e['seen']=now
 if op=='poll':
  ack=d.get('voiceAck',0)
  if type(ack) is not int or ack<0 or ack>e['seq']:raise ValueError('語音同步識別無效')
  e['queue']=[m for m in e['queue'] if m['seq']>ack];e['bytes']=sum(m['size'] for m in e['queue'])
 if op=='signal':
  target=d.get('to');tsid=d.get('toSession');call=d.get('voiceCall')
  if not isinstance(target,str) or target==i or not isinstance(tsid,str) or not isinstance(call,str) or not SID.fullmatch(call):raise ValueError('語音目標無效')
  other=table.get(target)
  if not pol['scope'] or d.get('voiceScope')!=pol['scope'] or not other or not other.get('active',True) or other['sid']!=tsid or other['scope']!=pol['scope']:
   raise ValueError('語音頻道已更新')
  if ('generation' in d and (type(d['generation']) is not int or d['generation']!=e.get('generation',0))) or ('toGeneration' in d and (type(d['toGeneration']) is not int or d['toGeneration']!=other.get('generation',0))):
   raise ValueError('語音連線世代已更新')
  body=_clean(d.get('signal'))
  rate_limit(limits['signals'],MAX_RATE,now,'語音連線請求過多')
  # Per-recipient sequence, bounded queue, no audio, no public timeline.
  size=len(str(body).encode('utf-8'))+256;other['seq']+=1
  msg=dict(seq=other['seq'],sender=i,senderSession=sid,senderGeneration=e['generation'],targetGeneration=other['generation'],voiceCall=call,signal=body,at=now,size=size)
  other['queue'].append(msg);other['bytes']+=size
  while len(other['queue'])>MAX_QUEUE or other['bytes']>MAX_BYTES:
   old=other['queue'].pop(0);other['bytes']-=old['size']
 peers=[dict(id=j,session=x['sid'],generation=x.get('generation',0),canSpeak=policy(g,j)['canSpeak']) for j,x in table.items() if j!=i and x.get('active',True) and pol['scope'] and x['scope']==pol['scope']]
 signals=[]
 if op in ('join','poll') and pol['scope']:
  for m in e['queue']:
   src=table.get(m['sender'])
   if src and src.get('active',True) and src['scope']==pol['scope'] and src['sid']==m['senderSession'] and src['generation']==m.get('senderGeneration',src['generation']) and e['generation']==m.get('targetGeneration',e['generation']):
    signals.append({k:m[k] for k in ('seq','sender','senderSession','senderGeneration','voiceCall','signal') if k in m})
 return dict(**pol,joined=True,peers=peers,signals=signals,generation=e.get('generation',0),rev=g['rev'])

