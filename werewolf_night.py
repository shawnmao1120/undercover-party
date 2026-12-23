"""Moonshadow Village Alpha 5: recurring server-authoritative night."""
import secrets
import werewolf_ai as ai
import werewolf_history as history
from collections import Counter
RNG=secrets.SystemRandom()
NIGHT_SECONDS=45
WITCH_SECONDS=30
def grave_start(g,previous):
 # The only valid source is an actual public ballot exile from the immediately
 # preceding day. Other deaths (including immune Fool flips) are not exiles.
 g['grave_result']={}
 history_by_seat=g.setdefault('grave_history',{})
 target=(g.get('day') or {}).get('exiled')
 if not (previous>0 and target in g['dead'] and g.get('death_causes',{}).get(target)=='exile' and any(e.get('cycle')==previous and e.get('type')=='exile' and e.get('target')==target for e in g.get('timeline',[]))):target=None
 for i,r in g['roles'].items():
  if r!='gravedigger' or i in g['dead']:continue
  result=dict(cycle=g['cycle'],day=previous,target=target,alignment=('wolf' if ai.is_wolf(g['roles'][target]) else 'village') if target is not None else None)
  g['grave_result'][i]=result
  if target is not None:
   rows=history_by_seat.setdefault(i,[])
   if not any(e['cycle']==result['cycle'] for e in rows):rows.append(dict(result))
   del rows[:-20]

def start(g,ps,now):
 previous=g.get('cycle',0)
 g['cycle']=previous+1
 g.setdefault('dead',[]);g.setdefault('potions',{'heal':True,'poison':True});g.setdefault('seer_history',{});g.setdefault('last_guard',None)
 g.update(active_charm=None,charm_submitted=False,stage='night',deadline=now+NIGHT_SECONDS,choices={},wolf_proposals={},wolf_chat=[],wolf_chat_seq=0,wolf_chat_at={},wolf_bot_review=set(),seer_result={},victim=None,protected=None,witch_choice=None,casualties=[],night_causes={},rev=g['rev']+1)
 grave_start(g,previous)
 history.add(g,'night')
 # Wolf bots propose and confirm later so human teammates can participate.
 # Other computer actions are selected privately, only once.
 for p in ps:
  i=p['id'];role=ai.base_role(g['roles'][i])
  if i not in g['dead'] and p.get('bot') and role in ('seer','guard'):
   targets=eligible(g,i,role)
   g['choices'][i]=ai.target(g,i,targets,role)
def eligible(g,i,role):
 role=ai.base_role(role)
 if i in g['dead']:return []
 if role=='wolf':return [k for k,v in g['roles'].items() if (ai.wolf_self_kill(g) or not ai.is_wolf(v)) and k not in g['dead']]
 if role=='seer':return [k for k in g['roles'] if k!=i and k not in g['dead']]
 if role=='guard':return [k for k in g['roles'] if k not in g['dead'] and k!=g['last_guard']]
 if role=='witch':return [k for k in g['roles'] if k!=i and k not in g['dead']]
 return []
def charm_targets(g,i):
 if g['stage']!='night' or g['roles'].get(i)!='wolfbeauty' or i in g['dead'] or i not in g['confirmed']:return []
 return [j for j in g['roles'] if j not in g['dead'] and not ai.is_wolf(g['roles'][j]) and j!=g.get('last_charm')]

def save_charm(g,i,target):
 if g['roles'].get(i)!='wolfbeauty' or g['stage']!='night' or g.get('charm_submitted') or i not in g['confirmed'] or i not in g['revealed']:raise ValueError('目前無法魅惑或已提交')
 if target is not None and (not isinstance(target,str) or target not in charm_targets(g,i)):raise ValueError('魅惑目標無效')
 if i in g['dead']:raise ValueError('已出局')
 g.update(charm_submitted=True,active_charm=target,rev=g['rev']+1)

def save_choice(g,i,d):
 role=ai.base_role(g['roles'][i])
 if i in g['dead']:raise ValueError('已出局，不能使用夜間技能')
 if i not in g['revealed']:raise ValueError('請先查看自己的身分')
 if d.get('option')=='charm':
  if 'target' not in d:raise ValueError('請明確選擇魅惑對象或放棄')
  save_charm(g,i,d.get('target'));return
 if g['stage']=='night' and role in ('wolf','seer','guard'):
  if i in g['choices']:raise ValueError('你已確認今晚的行動')
  if 'target' not in d:raise ValueError('請明確選擇目標或放棄')
  target=d.get('target')
  if d.get('option') not in (None,'pass') or d.get('option')=='pass' and target is not None:raise ValueError('無效行動種類')
  if target is not None and (not isinstance(target,str) or target not in eligible(g,i,role)):raise ValueError('無效行動目標')
  g['choices'][i]=target
  if role=='seer' and target is not None:g['seer_result'][i]={'target':target,'alignment':'wolf' if ai.is_wolf(g['roles'][target]) else 'village'}
 elif g['stage']=='witch' and role=='witch':
  if g['witch_choice'] is not None:raise ValueError('你已確認今晚的行動')
  option=d.get('option');target=d.get('target')
  if option=='pass' and target is None:g['witch_choice']={'option':'pass','target':None}
  elif option=='heal' and ai.witch_can_heal(g,i) and target==g['victim']:
   g['potions']['heal']=False;g['witch_choice']={'option':'heal','target':target}
  elif option=='poison' and g['potions']['poison'] and isinstance(target,str) and target in eligible(g,i,role):
   g['potions']['poison']=False;g['witch_choice']={'option':'poison','target':target}
  elif option=='heal' and g['victim']==i and g['cycle']>1:raise ValueError('女巫第二夜起不可自救')
  else:raise ValueError('無效藥劑或目標')
 else:raise ValueError('目前無法使用此角色技能')
 g['rev']+=1
def discuss(g,i,d,now):
 # Team-only, night-only, living confirmed wolves. Proposals never count as votes.
 if g['stage']!='night' or now>=g['deadline'] or not ai.is_wolf(g['roles'].get(i)) or i in g['dead'] or i not in g['confirmed'] or i not in g['revealed']:
  raise ValueError('目前無法參與狼群討論')
 kind=d.get('kind')
 if kind=='suggest':
  if i in g['choices']:raise ValueError('已確認襲擊，不能更改提議')
  if 'target' not in d:raise ValueError('請明確選擇提議目標或放棄')
  target=d.get('target')
  if target is not None and (not isinstance(target,str) or target not in eligible(g,i,'wolf')):raise ValueError('無效提議目標')
  g.setdefault('wolf_proposals',{})[i]=target
 elif kind=='chat':
  text=d.get('text')
  if not isinstance(text,str) or not text.strip() or len(text.strip())>160:raise ValueError('請輸入 1～160 字')
  times=g.setdefault('wolf_chat_at',{})
  if i in times and now-times[i]<0.7:raise ValueError('請稍候再傳送')
  times[i]=now
  bot_pack_message(g,i,text.strip())
 else:raise ValueError('無效討論操作')
 g['rev']+=1

def pack_view(g):
 proposals=g.get('wolf_proposals',{})
 rows=[{'id':k,'status':'confirmed' if k in g['choices'] else 'suggested' if k in proposals else 'waiting','target':g['choices'][k] if k in g['choices'] else proposals.get(k)}
    for k,r in g['roles'].items() if ai.is_wolf(r) and k not in g['dead']]
 # A live preview of confirmed attack votes only. Null is abstention, not a
 # candidate and not a vote against the leading target. No final outcome
 # is promised until the night deadline, including any AI takeovers.
 totals=Counter(v['target'] for v in rows if v['status']=='confirmed' and v['target'] is not None)
 high=max(totals.values(),default=0)
 leaders=[k for k,v in totals.items() if v==high]
 summary=dict(confirmed=sum(v['status']=='confirmed' for v in rows),suggested=sum(v['status']=='suggested' for v in rows),waiting=sum(v['status']=='waiting' for v in rows),abstained=sum(v['status']=='confirmed' and v['target'] is None for v in rows),leaders=leaders,leaderVotes=high)
 return {'targets':[k for k,r in g['roles'].items() if (ai.wolf_self_kill(g) or not ai.is_wolf(r)) and k not in g['dead']],
  'votes':rows,'summary':summary,
  'chat':[dict(m) for m in g.get('wolf_chat',[])],
  'chatSeq':g.get('wolf_chat_seq',len(g.get('wolf_chat',[])))}

def bot_pack_target(g,i,ps,use_bots=True):
 # Read ONLY living wolf teammates' explicit choices / proposals. Human
 # confirmed decisions take precedence, then human proposals, then pack consensus.
 targets=eligible(g,i,'wolf')
 allies=[p for p in ps if p['id']!=i and ai.is_wolf(g['roles'].get(p['id'])) and p['id'] not in g['dead']]
 proposals=g.get('wolf_proposals',{})
 def tally(group,locked):
  # None is an explicit abstention only when the teammate submitted it.
  legal=set(targets)|{None}
  if locked:return Counter(g['choices'][p['id']] for p in group if p['id'] in g['choices'] and g['choices'][p['id']] in legal)
  return Counter(proposals[p['id']] for p in group if p['id'] not in g['choices'] and p['id'] in proposals and proposals[p['id']] in legal)
 humans=[p for p in allies if not p.get('bot')]
 bots=[p for p in allies if p.get('bot')]
 pools=[(humans,True,'confirmed'),(humans,False,'suggested')]
 if use_bots and ai.difficulty(g)!='easy':pools.extend([(bots,True,'consensus'),(allies,False,'consensus')])
 for group,locked,source in pools:
  votes=tally(group,locked)
  if votes:
   lead=max(votes.values());pool=[j for j in targets if votes.get(j)==lead]
   # Explicit unanimous/leading abstention is a tactical option, not missing
   # input. A tie with an attack retains the legal target rather than inventing
   # a team's agreement. Final tally rules remain unchanged.
   if not pool and votes.get(None)==lead:return None,source
   # A teammate can propose/confirm a wolf (including this bot itself).
   # Respect the consensus even when every leading candidate is a wolf.
   chosen=ai.target(g,i,pool,'wolf')
   return (chosen if chosen is not None else max(pool,key=lambda j:(ai.noise(g,g['cycle'],j,'pack-self-consensus'),j))),source
 # Rare shared hard-AI first-night bluff, only if at least two wolves and a
 # witch is in the public configuration. No private potion/protection peek.
 team=[j for j in targets if ai.is_wolf(g['roles'][j])]
 if ai.wolf_self_kill(g) and ai.difficulty(g)=='hard' and g['cycle']==1 and len(team)>=2 and g.get('settings',{}).get('witch') is True and ai.noise(g,1,'pack-self-bluff')<.12:
  return max(team,key=lambda j:(ai.public_suspicion(g).get(j,0),ai.noise(g,1,j,'pack-self-target'),j)),'independent'
 return ai.target(g,i,targets,'wolf'),'independent'

def bot_pack_message(g,i,text):
 messages=g.setdefault('wolf_chat',[])
 g['wolf_chat_seq']=g.get('wolf_chat_seq',len(messages))+1
 messages.append({'id':i,'text':text});del messages[:-50]

def bot_pack_tick(g,ps,now):
 # Stagger proposals and confirmations. All decisions are bounded and
 # computed once per step, independent of how often clients poll.
 proposals=g.setdefault('wolf_proposals',{})
 for p in ps:
  i=p['id']
  if not p.get('bot') or not ai.is_wolf(g['roles'].get(i)) or i in g['dead'] or i in g['choices']:continue
  propose_at=g['deadline']-NIGHT_SECONDS+2+4*ai.noise(g,g['cycle'],i,'pack-propose')
  confirm_at=g['deadline']-7-4*ai.noise(g,g['cycle'],i,'pack-confirm')
  if now>=confirm_at:
   target,source=bot_pack_target(g,i,ps)
   g['choices'][i]=target
   if target is None:msg={'confirmed':'我跟隨隊友已確認的方向，選擇放棄襲擊。','suggested':'我參考隊友的提議，確認放棄襲擊。','consensus':'我同意目前的共同方向，確認放棄襲擊。','independent':'我已確認放棄襲擊。'}[source]
   else:
    label=ai.label(g,target)
    msg={'confirmed':'我跟隨隊友已確認的方向，選擇 '+label+'。','suggested':'我參考隊友的提議，確認 '+label+'。','independent':'我依照目前公開線索，確認 '+label+'。','consensus':'我同意狼群目前的共同方向，確認 '+label+'。'}[source]
   bot_pack_message(g,i,msg);g['rev']+=1
  elif now>=propose_at and i not in proposals:
   target,source=bot_pack_target(g,i,ps,False)
   proposals[i]=target
   msg=('我先提議 '+ai.label(g,target)+'：'+ai.pack_reason(g,i,target)+'。大家有其他想法嗎？') if target else ('我參考隊友的提議，先選擇放棄襲擊。' if source in ('confirmed','suggested') else '目前沒有合適的目標，我先保留。')
   bot_pack_message(g,i,msg);g['rev']+=1
  elif i in proposals and ai.difficulty(g)!='easy' and now>=g['deadline']-NIGHT_SECONDS+13+5*ai.noise(g,g['cycle'],i,'pack-review'):
   reviewed=g.setdefault('wolf_bot_review',set())
   if i not in reviewed:
    reviewed.add(i);old=proposals[i];target,source=bot_pack_target(g,i,ps)
    if target is not None or source!='independent':
     proposals[i]=target
     msg=(('我調整提議，改選 ' if target!=old else '我再核對過，仍支持 ')+ai.label(g,target)+'。'+ai.pack_reason(g,i,target)+'。') if target is not None else ('我參考隊友的方向，改成放棄襲擊。' if old is not None else '我仍支持放棄襲擊。')
     bot_pack_message(g,i,msg);g['rev']+=1

def tick(g,ps,now):
 if g['stage']=='night':bot_pack_tick(g,ps,now)
 # Fixed-duration night stages avoid revealing whether a human special has acted.
 if g['stage']=='night' and now>=g['deadline']:
  # A deliberately abandoned seat becomes a bot; preserve any submitted choice.
  for p in ps:
   i=p['id'];role=ai.base_role(g['roles'][i])
   if ai.automated(g,p,now) and i not in g['dead'] and role in ('wolf','seer','guard') and i not in g['choices']:
    g['choices'][i]=bot_pack_target(g,i,ps)[0] if role=='wolf' else ai.target(g,i,eligible(g,i,role),role)
    ai.record_auto(g,p,now,'night')
  beauty=next((p for p in ps if g['roles'][p['id']]=='wolfbeauty' and p['id'] not in g['dead']),None)
  if beauty and not g.get('charm_submitted') and ai.automated(g,beauty,now):
   i=beauty['id'];targets=charm_targets(g,i)
   # Avoid the wolf team's likely attack, which may make the link redundant.
   votes_preview=Counter(g['choices'].get(j) for j,r in g['roles'].items() if ai.is_wolf(r) and g['choices'].get(j))
   attack=votes_preview.most_common(1)[0][0] if votes_preview else None
   pool=[j for j in targets if j!=attack] or targets
   g.update(charm_submitted=True,active_charm=ai.target(g,i,pool,'wolf'))
   ai.record_auto(g,beauty,now,'charm')
  g['last_charm']=g.get('active_charm')
  votes=Counter(g['choices'].get(i) for i,r in g['roles'].items() if ai.is_wolf(r) and g['choices'].get(i))
  top=votes.most_common()
  g['victim']=top[0][0] if top and (len(top)==1 or top[0][1]>top[1][1]) else None
  g['protected']=next((g['choices'].get(i) for i,r in g['roles'].items() if r=='guard'),None)
  # Seer AI is private and cannot be impersonated by humans.
  for i,r in g['roles'].items():
   if r=='seer' and g['choices'].get(i) is not None and i not in g['seer_result']:
    t=g['choices'][i];g['seer_result'][i]={'target':t,'alignment':'wolf' if ai.is_wolf(g['roles'][t]) else 'village'}
  g['last_guard']=g['protected']
  for i,result in g['seer_result'].items():g['seer_history'].setdefault(i,[]).append(dict(result,cycle=g['cycle']))
  g.update(stage='witch',deadline=now+WITCH_SECONDS,rev=g['rev']+1,wolf_proposals={},wolf_chat=[],wolf_chat_seq=0,wolf_chat_at={},wolf_bot_review=set())
  witch=next((p for p in ps if g['roles'][p['id']]=='witch' and p['id'] not in g['dead']),None)
  if witch:
   wid=witch['id']
   if g['victim'] is not None and (witch.get('bot') or wid in g['confirmed']):
    seen=g.setdefault('witch_seen',{}).setdefault(wid,[])
    if g['victim'] not in seen:seen.append(g['victim'])
   if witch.get('bot'):bot_witch(g,wid)
 elif g['stage']=='witch' and now>=g['deadline']:
  witch=next((p for p in ps if g['roles'][p['id']]=='witch' and p['id'] not in g['dead'] and ai.automated(g,p,now)),None)
  if witch and g['witch_choice'] is None:
   wid=witch['id']
   if g['victim'] is not None:
    seen=g.setdefault('witch_seen',{}).setdefault(wid,[])
    if g['victim'] not in seen:seen.append(g['victim'])
   bot_witch(g,wid);ai.record_auto(g,witch,now,'night')
  w=g['witch_choice'] or {'option':'pass','target':None};dead=[]
  if g['victim'] and g['victim']!=g['protected'] and not (w['option']=='heal' and w['target']==g['victim']):dead.append(g['victim'])
  causes={i:'wolf' for i in dead}
  if w['option']=='poison':
   if w['target'] not in dead:dead.append(w['target'])
   causes[w['target']]='poison'
  g['night_causes']=causes
  history.add(g,'dawn',dead=list(dead))
  g.update(casualties=dead,stage='dawn',deadline=0,rev=g['rev']+1)
def bot_witch(g,i):
 if g['witch_choice'] is not None:return
 choice=ai.witch_decision(g,i,eligible(g,i,'witch'))
 g['witch_choice']=choice
 if choice['option'] in ('heal','poison'):g['potions'][choice['option']]=False

def view(g,i,role):
 real_role=role;role=ai.base_role(role)
 if g['stage']=='identity':return {}
 out={'casualties':g['casualties'] if g['stage'] not in ('night','witch') else []}
 if role is None:return out
 if role=='seer':out['history']=g.get('seer_history',{}).get(i,[])
 if role=='gravedigger' and i in g['confirmed'] and i in g['revealed']:
  out['grave']={'result':dict(g['grave_result'][i]) if i in g.get('grave_result',{}) else None,'history':[dict(e) for e in g.get('grave_history',{}).get(i,[])]}
 if i in g['dead']:return out
 if real_role=='wolfbeauty' and g['stage']=='night' and i in g['confirmed'] and i in g['revealed']:
  out['charm']=dict(acted=bool(g.get('charm_submitted')),target=g.get('active_charm'),eligible=[] if g.get('charm_submitted') else charm_targets(g,i))
 if role=='wolf' and g['stage']=='night' and i in g['confirmed'] and i in g['revealed']:out['pack']=pack_view(g)
 if role in ('wolf','seer','guard'):
  out['acted']=i in g['choices'];out['target']=g['choices'].get(i)
  if g['stage']=='night' and not out['acted']:out['eligible']=eligible(g,i,role)
  if role=='seer' and i in g['seer_result']:out['result']=g['seer_result'][i]
 if role=='witch' and g['stage'] in ('witch','dawn'):
  out.update(acted=g['witch_choice'] is not None,potions=dict(g['potions']),victim=g['victim'],witch_choice=g['witch_choice'])
  if g['stage']=='witch' and not out['acted']:
   out['eligible']=eligible(g,i,role)
   out['healAllowed']=ai.witch_can_heal(g,i)
   out['selfHealBlocked']=g['victim']==i and g['cycle']>1
 return out






