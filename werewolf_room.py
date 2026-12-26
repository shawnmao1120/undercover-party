"""Original Moonshadow Village social deduction prototype, V1.1.2 voice recovery update.
Private role reveal, night actions and dawn preview.
"""
import secrets
import re,json
from hashlib import sha256
import werewolf_night as night
import werewolf_day as day
import werewolf_cycle as cycle
import werewolf_history as history
import werewolf_voice as voice
import werewolf_ai as ai
from collections import Counter
BUILD_VERSION='1.1.2'
ROLES={'wolf':'狼人','villager':'平民','seer':'預言家','witch':'女巫','hunter':'獵人','guard':'守衛','idiot':'白癡','whitewolf':'白狼王','knight':'騎士','wolfbeauty':'狼美人','gravedigger':'守墓人'}
# Composition is public, actual assignments remain server-only.
SPECIALS=('seer','witch','hunter','guard')
def composition(n,mode='classic'):
 if type(n) is not int or not 6<=n<=12:raise ValueError('狼人殺需要 6～12 個座位')
 if mode=='balanced':
  wolves=1 if n==6 else 2
  specials=['seer','witch']+(['hunter'] if n>=7 else [])+(['guard'] if n>=8 else [])
 elif mode=='classic':
  wolves=2 if n<=8 else 3 if n<=11 else 4
  specials=['seer','witch']+(['hunter'] if n>=7 else [])+(['guard'] if n>=9 else [])
 else:raise ValueError('角色配置模式無效')
 return ['wolf']*wolves+specials+['villager']*(n-wolves-len(specials))
def default_settings(n):
 deck=composition(n,'balanced')
 return dict(mode='balanced',difficulty='normal',speechSeconds=30,voteSeconds=30,wolfSelfKill=True,idiot=False,whitewolf=False,knight=False,wolfbeauty=False,gravedigger=False,wolfCount=deck.count('wolf'),**{k:k in deck for k in SPECIALS})
def settings_for(n,stored=None,patch=None):
 base=default_settings(n)
 if stored is not None:
  if not isinstance(stored,dict):raise ValueError('房間設定格式錯誤')
  base.update(stored)
 if patch is not None:
  if not isinstance(patch,dict) or set(patch)-set(base):raise ValueError('狼人殺設定欄位無效')
  base.update(patch)
 mode=base['mode']
 if mode not in ('balanced','classic','custom'):raise ValueError('角色配置模式無效')
 if base['difficulty'] not in ('easy','normal','hard'):raise ValueError('電腦難度無效')
 if type(base['speechSeconds']) is not int or base['speechSeconds'] not in (15,30,45,60,90,120):raise ValueError('發言時間無效')
 if type(base['voteSeconds']) is not int or base['voteSeconds'] not in (15,30,45,60,90):raise ValueError('投票時間無效')
 if type(base['gravedigger']) is not bool:raise ValueError('守墓人角色設定無效')
 if type(base['wolfbeauty']) is not bool:raise ValueError('狼美人角色設定無效')
 if type(base['knight']) is not bool:raise ValueError('騎士角色設定無效')
 if type(base['whitewolf']) is not bool:raise ValueError('白狼王角色設定無效')
 if type(base['idiot']) is not bool:raise ValueError('白癡角色設定無效')
 if type(base['wolfSelfKill']) is not bool:raise ValueError('狼人自刀設定無效')
 if mode!='custom':
  deck=composition(n,mode);base.update(wolfCount=deck.count('wolf'),**{k:k in deck for k in SPECIALS})
 else:
  if type(base['wolfCount']) is not int or not 1<=base['wolfCount']<=4 or base['wolfCount']*2>=n:raise ValueError('狼人需至少一位且少於全場一半')
  if any(type(base[k]) is not bool for k in SPECIALS):raise ValueError('特殊角色設定無效')
  if n-base['wolfCount']-sum(base[k] for k in SPECIALS)<1:raise ValueError('請保留至少一位平民，或減少特殊角色')
 if base['wolfCount']<int(base['whitewolf'])+int(base['wolfbeauty']):raise ValueError('狼人數不足以配置兩名進階狼人')
 if n-base['wolfCount']-sum(base[k] for k in SPECIALS)<1+int(base['idiot'])+int(base['knight'])+int(base['gravedigger']):raise ValueError('進階角色需替換平民，並保留至少一名平民')
 return base
def role_deck(n,cfg):
 cfg=settings_for(n,cfg)
 if cfg['mode']!='custom':deck=composition(n,cfg['mode'])
 else:
  deck=['wolf']*cfg['wolfCount']+[k for k in SPECIALS if cfg[k]]
  deck+=['villager']*(n-len(deck))
 if cfg['whitewolf']:deck[deck.index('wolf')]='whitewolf'
 if cfg['wolfbeauty']:deck[deck.index('wolf')]='wolfbeauty'
 if cfg['idiot']:deck[deck.index('villager')]='idiot'
 if cfg['knight']:deck[deck.index('villager')]='knight'
 if cfg['gravedigger']:deck[deck.index('villager')]='gravedigger'
 return deck
# Server-owned presets: only composition fields change; timers/difficulty/self-kill stay intact.
ADVANCED_ROLES=('idiot','whitewolf','knight','wolfbeauty','gravedigger')
ADVANCED_BOARDS={
 8:('白狼王與騎士',2,('seer','witch','hunter','whitewolf','knight')),
 9:('魅惑與墓語',2,('seer','witch','guard','wolfbeauty','gravedigger','idiot')),
 10:('銀月對決',3,('seer','witch','hunter','guard','whitewolf','knight')),
 11:('迷霧墓園',3,('seer','witch','hunter','guard','wolfbeauty','gravedigger','idiot')),
 12:('月影全明星',3,(*SPECIALS,*ADVANCED_ROLES)),
}
def board_presets(n):
 if n not in ADVANCED_BOARDS:return []
 specs=[('classic','經典板型',dict(mode='classic',**{k:False for k in ADVANCED_ROLES})),
        ('balanced','基礎平衡板型',dict(mode='balanced',**{k:False for k in ADVANCED_ROLES}))]
 label,wolves,enabled=ADVANCED_BOARDS[n]
 specs.append(('advanced',label,dict(mode='custom',wolfCount=wolves,**{k:k in enabled for k in (*SPECIALS,*ADVANCED_ROLES)})))
 return [dict(id=f'{n}-{key}',label=label,composition=dict(Counter(role_deck(n,cfg))),settings=cfg) for key,label,cfg in specs]
def preset_patch(n,key):
 found=next((p for p in board_presets(n) if p['id']==key),None)
 if found is None:raise ValueError('板型不存在或房間人數已變更')
 return dict(found['settings'])
def reset_ready(r):
 for q in r['players']:q['ready']=bool(q.get('bot'))
def host_player(r):return next((p for p in r['players'] if not p.get('bot')),None)
def reset(r):
 h=host_player(r)
 if h and r['players'][0] is not h:r['players'].remove(h);r['players'].insert(0,h)
 # Seats taken over during a prior match become ordinary bots at the next lobby.
 names={p['name'] for p in r['players'] if not p.get('takeover')}
 for p in r['players']:
  if p.get('bot') and p.pop('takeover',False):
   j=1
   while '電腦 '+str(j) in names:j+=1
   p['name']='電腦 '+str(j);names.add(p['name']);p['avatar']=''
 r['phase']='lobby';r.pop('werewolf',None);r.pop('wolf_voice_lobby',None);reset_ready(r)
def begin(r,now):
 cfg=settings_for(len(r['players']),r.get('wolfSettings'));deck=role_deck(len(r['players']),cfg);secrets.SystemRandom().shuffle(deck)
 r['werewolf']={'match_id':secrets.token_hex(12),'auto_takeover':r.get('game')=='werewolf','started_at':now,'stage':'identity','rev':0,'cycle':0,'dead':[],'death_causes':{},'hunter_used':False,'timeline':[],'settings':dict(cfg),'ai_difficulty':cfg['difficulty'],'deadline':now+60,'roles':dict(zip((p['id'] for p in r['players']),deck)),'revealed':set(),'confirmed':{p['id'] for p in r['players'] if p.get('bot')}}
 r.pop('wolf_voice_lobby',None);r['phase']='playing'
def tick(r,now):
 _step(r,now)
 if r.get('werewolf'):
  cycle.resolve_charm(r['werewolf'])
  history.record(r['werewolf'],r['players'],now,ROLES)
def _step(r,now):
 if r['phase']!='playing':return
 g=r['werewolf']
 if g['stage']=='identity' and (len(g['confirmed'])==len(r['players']) or now>=g['deadline']):
  night.start(g,r['players'],now)
 elif g['stage'] in ('night','witch'):
  night.tick(g,r['players'],now)
  if g['stage']=='dawn':
   for i in g['casualties']:cycle.mark(g,[i],g['night_causes'][i])
   linked=cycle.resolve_charm(g)
   if linked:
    g['casualties'].append(linked);g['night_causes'][linked]='charm'
    for e in reversed(g['timeline']):
     if e['type']=='dawn' and e['cycle']==g['cycle']:
      e['dead'].append(linked);break
   day.start(g,now)
 elif g['stage']=='dawn' and now>=g['deadline']:
  if not cycle.hunter_or_continue(g,r['players'],now,'dawn') and not cycle.check(g,now):day.tick(g,r['players'],now)
 elif g['stage']=='day_end':
  if not cycle.hunter_or_continue(g,r['players'],now,'day') and not cycle.check(g,now):
   if g['cycle']>=cycle.MAX_CYCLES:cycle.finish(g,now,'draw','達到回合上限')
   else:night.start(g,r['players'],now)
 elif g['stage']=='knight_result' and now>=g['deadline']:
  if not (g['day']['duel']['success'] and cycle.hunter_or_continue(g,r['players'],now,'day')) and not cycle.check(g,now):day.tick(g,r['players'],now)
 elif g['stage']=='hunter':cycle.hunter_tick(g,r['players'],now)
 elif g['stage']=='hunter_result' and now>=g['deadline']:
  if not cycle.check(g,now):
   if g['hunter_origin']=='dawn':g['stage']='dawn';g['deadline']=now;day.tick(g,r['players'],now)
   elif g['cycle']>=cycle.MAX_CYCLES:cycle.finish(g,now,'draw','達到回合上限')
   else:night.start(g,r['players'],now)
 elif g['stage'] not in ('finished','hunter_result') and g.get('day'):day.tick(g,r['players'],now)
def lobby_voice(r):
 # This context has no actual roles, and is invalidated before any identity is dealt.
 g=r.setdefault('wolf_voice_lobby',dict(match_id='lobby-'+secrets.token_hex(12),stage='lobby',cycle=0,rev=0,roles={},muted=set(),mute_all=False,host=None))
 ids={p['id'] for p in r['players'] if not p.get('bot')}
 h=host_player(r);hid=h['id'] if h else None
 if set(g['roles'])!=ids or g['host']!=hid:
  g['roles']={i:'waiting' for i in ids};g['host']=hid;g['muted'].intersection_update(ids);g['muted'].discard(hid);g['rev']+=1
 return g

def lobby_voice_view(r,i):
 g=lobby_voice(r)
 return dict(match_id=g['match_id'],stage='lobby',cycle=0,rev=g['rev'],voicePolicy=voice.policy(g,i),muted=sorted(g['muted']),muteAll=g['mute_all'])

def snapshot(r,p,code,now):
 ps=r['players'];g=r.get('werewolf');cfg=dict(g['settings']) if g and 'settings' in g else settings_for(r['capacity'],r.get('wolfSettings'))
 out=dict(game='werewolf',werewolfBuild=BUILD_VERSION,code=code,token=p['token'],name=r['name'],capacity=r['capacity'],phase=r['phase'],host=host_player(r) is p,hostId=host_player(r)['id'],me=p['id'],private=bool(r['password']),serverNow=now,players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar',''),ready=bool(q.get('ready')),bot=bool(q.get('bot')),takeover=bool(q.get('takeover')),online=bool(q.get('bot') or now-q.get('seen',0)<30),autoAway=bool(g and g['stage']!='finished' and ai.away(g,q,now))) for q in ps],rolePreview=dict(Counter(role_deck(r['capacity'],cfg))),wolfSettings=cfg)
 if r['phase']=='lobby':
  out['voiceLobby']=lobby_voice_view(r,p['id']);out['boardPresets']=board_presets(r['capacity'])
 if g:
  i=p['id'];role=g['roles'][i] if i in g['revealed'] else None
  out['werewolf']=dict(match_id=g['match_id'],stage=g['stage'],rev=g['rev'],deadline=g['deadline'],composition=dict(Counter(g['roles'].values())),confirmed=i in g['confirmed'],confirmedCount=len(g['confirmed']),role=role,allies=[q['id'] for q in ps if q is not p and ai.is_wolf(g['roles'][q['id']])] if ai.is_wolf(role) else [])
  out['werewolf']['voicePolicy']=voice.policy(g,i)
  # Public speaking window, frozen at phase entry (including bot slots).
  # A takeover during the turn cannot change the original duration.
  if g['stage'] in ('discussion','last_words') and g.get('day'):
   speaker=g['day'].get('speaker' if g['stage']=='discussion' else 'exiled')
   if speaker in g['roles']:
    total=g.get('stage_duration')
    if type(total) is not int or total<=0:
     total=day.BOT_SECONDS if next(q for q in ps if q['id']==speaker).get('bot') else (day.WORDS_SECONDS if g['stage']=='last_words' else cfg['speechSeconds'])
    out['werewolf']['speechClock']=dict(speaker=speaker,duration=total,kind='words' if g['stage']=='last_words' else 'speech')

  out['werewolf']['publicRoles']={g['idiot_revealed']:'idiot'} if g.get('idiot_revealed') else {}
  if g.get('whitewolf_revealed'):out['werewolf']['publicRoles'][g['whitewolf_revealed']]='whitewolf'
  if g.get('knight_revealed'):out['werewolf']['publicRoles'][g['knight_revealed']]='knight'
  if g.get('charm_result'):
   out['werewolf']['charmResult']=dict(g['charm_result']);out['werewolf']['publicRoles'][g['charm_result']['actor']]='wolfbeauty'
  out['werewolf']['night']=night.view(g,i,role)
  out['werewolf']['day']=day.view(g,i)
  if i not in g['confirmed'] and out['werewolf']['day']:
   out['werewolf']['day'].update(canVote=False,candidates=[],canBurst=False,burstTargets=[],canDuel=False,duelTargets=[])
  out['werewolf'].update(cycle=g['cycle'],dead=list(g['dead']),hunter=cycle.view(g,i),timeline=list(g.get('timeline',[])))
  if i not in g['confirmed']:
   out['werewolf']['night'].pop('eligible',None)
   out['werewolf']['night'].pop('charm',None)
   out['werewolf']['night'].pop('grave',None)
   if out['werewolf']['hunter'].get('canAct'):out['werewolf']['hunter'].update(canAct=False,eligible=[])
  # Only this caller's successful request IDs are visible; no private action data.
  receipts=g.get('request_receipts',{}).get(i,{})
  out['werewolf']['acceptedRequests']=list(receipts)[-128:]
  out['werewolf']['autoActions']=list(g.get('auto_actions',{}).get(i,[]))
  if g['stage']=='finished':
   out['werewolf'].update(winner=g['winner'],reason=g['reason'],roles=dict(g['roles']),resultSummary=dict(cycles=g['cycle'],durationSeconds=max(0,int(g.get('finished_at',now)-g.get('started_at',now))),deathCauses=dict(g['death_causes']),survivors=[j for j in g['roles'] if j not in g['dead']],careerSaved=bool(g.get('career_saved'))))
 return out
IDEMPOTENT_ACTIONS={'wolf_reveal','wolf_ack','wolf_night','wolf_day','wolf_hunter','wolf_discuss'}
def act(r,p,a,d,host,code,now):
 # A lost HTTP response must not cause a second vote, potion or shot.
 # Receipt cache is match- and seat-scoped, bounded, and contains only digests.
 rid=d.get('requestId')
 if a not in IDEMPOTENT_ACTIONS or rid is None:
  return _act(r,p,a,d,host,code,now)
 if not isinstance(rid,str) or not re.fullmatch(r'[A-Za-z0-9_-]{16,64}',rid):
  raise ValueError('操作識別碼無效')
 g=r.get('werewolf')
 if r['phase']!='playing' or not g or d.get('match_id')!=g['match_id']:
  raise ValueError('對局已更新')
 fields={k:d[k] for k in ('match_id','cycle','stage','round','kind','target','option','text') if k in d}
 digest=sha256(json.dumps([a,fields],sort_keys=True,ensure_ascii=False).encode()).hexdigest()
 receipts=g.get('request_receipts',{}).get(p['id'],{})
 if rid in receipts:
  if receipts[rid]!=digest:raise ValueError('同一操作識別碼不可變更內容')
  tick(r,now)
  return snapshot(r,p,code,now)
 out=_act(r,p,a,d,host,code,now)
 receipts=g.setdefault('request_receipts',{}).setdefault(p['id'],{})
 receipts[rid]=digest
 while len(receipts)>128:del receipts[next(iter(receipts))]
 out['werewolf']['acceptedRequests']=list(receipts)
 return out
def _act(r,p,a,d,host,code,now):
 ps=r['players'];host=host_player(r) is p
 if a=='leave':
  # Explicit leave retires the token and hands the existing seat to a bot.
  # A dropped connection alone does NOT retire or transfer a seat.
  if r['phase']=='playing':
   tick(r,now)
   if not any(q is not p and not q.get('bot') for q in ps):ps.clear();return {'left':True}
   p.update(bot=True,takeover=True,ready=True,token=secrets.token_urlsafe(24))
   p.pop('visitor',None)
   g=r['werewolf'];g['confirmed'].add(p['id']);g['rev']+=1
   if g['stage']!='finished':history.add(g,'takeover',target=p['id'])
   tick(r,now);return {'left':True}
  ps.remove(p)
  humans=[q for q in ps if not q.get('bot')]
  if not humans:ps.clear()
  else:
   h=humans[0];ps.remove(h);ps.insert(0,h);reset_ready(r)
  return {'left':True}
 if a in ('end_game','restart_game'):
  if not host:raise ValueError('只有房主可以返回等待房')
  if r['phase']!='playing' or r['werewolf']['match_id']!=d.get('match_id'):raise ValueError('對局已更新')
  tick(r,now) # settle an expired phase before intentionally resetting
  reset(r)
 elif a in ('create','join','state'):
  if a=='join':reset_ready(r)
 elif a in ('ready','settings','seat_limit','bot_add','bot_fill','bot_remove','kick','transfer_host','start'):
  if r['phase']!='lobby':raise ValueError('只能在等待房操作')
  if a=='ready':
   if type(d.get('ready')) is not bool:raise ValueError('準備狀態無效')
   p['ready']=d['ready']
  else:
   if not host:raise ValueError('只有房主可以設定')
   if a=='start':
    if len(ps)!=r['capacity'] or any(not q.get('bot') and q is not p and not q.get('ready') for q in ps):raise ValueError('請補滿座位並等候所有玩家準備')
    begin(r,now)
   elif a in ('settings','seat_limit'):
    cap=d.get('capacity',r['capacity'])
    if type(cap) is not int or not max(6,len(ps))<=cap<=12:raise ValueError('人數上限不合法')
    # Validate the whole configuration before mutating capacity, name or readiness.
    patch=d.get('wolfSettings') if 'wolfSettings' in d else None
    if 'wolfSettings' in d and not isinstance(patch,dict):raise ValueError('狼人殺設定格式無效')
    if 'boardPreset' in d:
     if a!='settings' or 'wolfSettings' in d or 'capacity' in d:raise ValueError('請獨立套用預設板型')
     patch=preset_patch(cap,d['boardPreset'])
    cfg=settings_for(cap,r.get('wolfSettings'),patch)
    r['capacity']=cap;r['wolfSettings']=cfg
    if isinstance(d.get('roomName'),str) and d['roomName'].strip():r['name']=d['roomName'].strip()[:40]
    reset_ready(r)
   elif a in ('bot_add','bot_fill'):
    count=r['capacity']-len(ps) if a=='bot_fill' else min(1,r['capacity']-len(ps))
    for _ in range(count):
     names={q['name'] for q in ps};j=1
     while '電腦 '+str(j) in names:j+=1
     ps.append(dict(id=secrets.token_hex(5),token=secrets.token_urlsafe(24),name='電腦 '+str(j),bot=True,ready=True,alive=True,avatar='',seen=now,wins=0,games=0,role='',word=''))
    if count:reset_ready(r)
   else:
    q=next((q for q in ps if q is not p and q['id']==d.get('target')),None)
    if not q or a=='bot_remove' and not q.get('bot') or a=='transfer_host' and q.get('bot'):raise ValueError('無效座位')
    ps.remove(q)
    if a=='transfer_host':ps.insert(0,q)
    reset_ready(r)
 elif a=='wolf_voice_moderate':
  if r['phase']!='lobby' or not host:raise ValueError('僅等待房房主可管理語音')
  g=lobby_voice(r)
  if d.get('match_id')!=g['match_id'] or type(d.get('muted')) is not bool:raise ValueError('語音房間或設定已變更')
  target=d.get('target')
  if target=='all':g['mute_all']=d['muted']
  elif isinstance(target,str) and target in g['roles'] and target!=p['id']:
   if d['muted']:g['muted'].add(target)
   else:g['muted'].discard(target)
  else:raise ValueError('無效語音座位')
  g['rev']+=1
 elif a=='wolf_voice':
  if r['phase']=='playing':
   tick(r,now);g=r['werewolf']
  elif r['phase']=='lobby':g=lobby_voice(r)
  else:raise ValueError('語音尚未開放')
  v=voice.act(g,ps,p['id'],d,now)
  return {'voice':v}
 elif a=='wolf_stats':
  tick(r,now)
  if not history.career.valid(p.get('visitor')):raise ValueError('尚未建立玩家識別，無法查詢個人戰績')
  try:
   v=p['visitor'];data=history.career.read(v);rows=history.career.history(v,game='werewolf')['history']
  except (history.sqlite3.Error,OSError):raise ValueError('戰績讀取暫時無法使用')
  out=snapshot(r,p,code,now);out['wolfCareer']={'stats':data['games'].get('werewolf',{}),'history':rows};return out
 elif a=='wolf_day':
  if r['phase']!='playing':raise ValueError('尚未開局')
  g=r['werewolf'];i=p['id']
  if g['match_id']!=d.get('match_id'):raise ValueError('對局已更新')
  tick(r,now)
  day.act(g,ps,i,d,now)
 elif a=='wolf_discuss':
  if type(d.get('cycle')) is not int:raise ValueError('對局輪次格式無效')
  if r['phase']!='playing':raise ValueError('尚未開局')
  g=r['werewolf'];i=p['id']
  if g['match_id']!=d.get('match_id'):raise ValueError('對局已更新')
  tick(r,now)
  if g['stage']!=d.get('stage') or g['cycle']!=d.get('cycle'):raise ValueError('夜間階段已更新')
  night.discuss(g,i,d,now)
 elif a=='wolf_night':
  if type(d.get('cycle')) is not int:raise ValueError('對局輪次格式無效')
  if r['phase']!='playing':raise ValueError('尚未開局')
  g=r['werewolf'];i=p['id']
  if g['match_id']!=d.get('match_id'):raise ValueError('對局已更新')
  tick(r,now)
  if g['stage']!=d.get('stage') or g['cycle']!=d.get('cycle'):raise ValueError('夜間階段已更新')
  if i not in g['confirmed']:raise ValueError('請先確認自己的身分')
  night.save_choice(g,i,d)
 elif a=='wolf_hunter':
  if type(d.get('cycle')) is not int:raise ValueError('對局輪次格式無效')
  if r['phase']!='playing':raise ValueError('尚未開局')
  g=r['werewolf'];i=p['id']
  if g['match_id']!=d.get('match_id') or g['cycle']!=d.get('cycle') or g['stage']!='hunter' or d.get('stage','hunter')!='hunter':raise ValueError('反擊階段已更新')
  tick(r,now)
  if i not in g['confirmed']:raise ValueError('請先確認自己的身分')
  if 'target' not in d:raise ValueError('請明確選擇反擊對象或放棄')
  cycle.hunter_act(g,i,d.get('target'),now)
 elif a in ('wolf_reveal','wolf_ack'):
  if r['phase']!='playing':raise ValueError('尚未開局')
  g=r['werewolf'];i=p['id']
  if g['match_id']!=d.get('match_id'):raise ValueError('對局已更新')
  if a=='wolf_reveal':
   if i not in g['revealed']:g['revealed'].add(i);g['rev']+=1
  else:
   if i not in g['revealed']:raise ValueError('請先查看自己的身分')
   if i not in g['confirmed']:g['confirmed'].add(i);g['rev']+=1
 else:raise ValueError('不支援此操作')
 tick(r,now)
 return snapshot(r,p,code,now)




