import career
import mine_ai
import cardgames_legacy
import random
import secrets
import copy
import logging
GAMES=('mine','cats')
LIMIT={'mine':(3,10),'cats':(2,5)}
TOOLS={'pickaxe':'十字鎬','cart':'礦車','lamp':'礦燈'}
PATH=['NS','EW','NE','ES','SW','NW','NES','ESW','NSW','NEW','NESW']
DEAD_PATH=['N!','E!','NE!','ES!','SW!','NW!','NS!','EW!','NESW!']
DUAL=['repair_pickaxe_cart','repair_pickaxe_lamp','repair_cart_lamp']
def mine_deck():
 # 40 playable tunnel cards and 27 action cards.
 return ['NS']*4+['EW']*3+['NE']*4+['ES']*4+['NES']*5+['ESW']*5+['NESW']*6+DEAD_PATH+['break_'+t for t in TOOLS]*3+['repair_'+t for t in TOOLS]*2+DUAL+['rock']*3+['map']*6

STAT_KEYS=('road','rock','break','repair','map','discard','reveal','gold','good_rounds','good_wins','bad_rounds','bad_wins')
def mine_performance(g):
 rows=[dict(id=i,**v,gold_total=g['scores'][i],titles=[]) for i,v in g['stats'].items()]
 for key,title in [('road','最佳礦工'),('break','破壞大師'),('repair','修復專家'),('gold_total','黃金之王')]:
  best=max((v[key] for v in rows),default=0)
  for v in rows:
   if best>0 and v[key]==best:v['titles'].append(title)
 return sorted(rows,key=lambda v:-v['gold_total'])

def finish_rewards(r,now):
 g=r['cg']; ps=r['players']; ids=[q['id'] for q in ps]
 for i in ids:
  role=g['roles'][i];g['stats'][i][role+'_rounds']+=1;g['stats'][i][role+'_wins']+=int(i in g['winner'])
 g['history'].append(dict(number=g['number'],winner=list(g['winner']),awards=dict(g['awards'])))
 g['match_over']=g['number']==g.get('rounds',3)
 g['reward']=None;g['next_at']=None if g['match_over'] else now+5
 if g['match_over']:
  g['champions']=[i for i in ids if g['scores'][i]==max(g['scores'].values())]
  career.record('mine_ai' if any(q.get('bot') for q in ps) else 'mine',ps,['win' if q['id'] in g['champions'] else 'loss' for q in ps],match=g['match_id'])
  for q in ps:q['games']+=1;q['wins']+=int(q['id'] in g['champions'])

def pick_gold(r,me,index,now,automatic=False):
 g=r['cg']; reward=g.get('reward')
 if not reward or (not automatic and now>=reward['deadline']) or reward['order'][0]!=me or type(index) is not int or not 0<=index<len(reward['cards']):raise ValueError('無效黃金選擇')
 value=reward['cards'].pop(index);g['scores'][me]+=value;g['awards'][me]+=value;reward['order'].pop(0);g['revision']+=1
 if not reward['cards']:finish_rewards(r,now)
 else:reward['deadline']=now+20

OFFLINE_AFTER=30

def ai_controls(p,now,room=None):
 return bool(p.get("bot") or p.get("manual_takeover")) or (bool((room or {}).get("offline_takeover",True)) and now-p.get("seen",now)>=OFFLINE_AFTER)

def reward_tick(r,code,now):
 if r['phase']!='end':return
 g=r['cg']; reward=g.get('reward')
 if reward:
  me=reward['order'][0];p=next(q for q in r['players'] if q['id']==me)
  if ai_controls(p,now,r) or now>=reward['deadline']:pick_gold(r,me,random.randrange(len(reward['cards'])),now,automatic=True)
 elif g.get('next_at') is not None and now>=g['next_at']:
  _act(r,r['players'][0],'next_round',{'round':g['round'],'revision':g['revision'],'internal':True},True,code,now)

TURN_OPTIONS=(30,45,60,90,120,180,0)
AI_OPTIONS=("easy","normal","hard")
def turn_clock(r,now):
 g=r['cg']; duration=r.get('turn_seconds',60);g['turn_deadline']=now+duration if duration else None

def turn_tick(r,code,now):
 if r['phase']!='playing':return False
 g=r['cg']; deadline=g.get('turn_deadline')
 if deadline is None or now<deadline:return False
 p=next(q for q in r['players'] if q['id']==g['turn'])
 if not g['hands'][p['id']]:return False
 _act(r,p,'play',dict(index=random.randrange(len(g['hands'][p['id']])),mode='discard'),p is r['players'][0],code,now)
 return True

def act(r,p,a,d,host,code,now):
 if r['game']!='mine':return cardgames_legacy.act(r,p,a,d,host,code,now)
 if a not in ('create','join','state','settings','ready','transfer_host','leave','restart_game','end_game','start','play','next_round','bot_add','bot_fill','bot_remove','gold_pick','takeover'):raise ValueError('無效操作')
 if a in ('play','gold_pick') and p.get('manual_takeover'):raise ValueError('請先取消託管')
 if a in ('play','state') and turn_tick(r,code,now) and a=='play':raise ValueError('回合已逾時')
 if a=='play' and r['phase']!='playing':raise ValueError('尚未開局')
 if a=='play' and r['phase']=='playing':
  g=r['cg']
  if d.get('round')!=g['round'] or type(d.get('revision')) is not int or d['revision']!=g['revision']:raise ValueError('操作已過期，請重新選牌')
  if type(d.get('index')) is not int or ('rotate' in d and type(d['rotate']) is not bool):raise ValueError('無效手牌或旋轉')
 before=copy.deepcopy(r.get('cg')) if a=='play' else None
 try:
  if a=='next_round':raise ValueError('下一輪自動開始')
  if a=='gold_pick':reward_tick(r,code,now)
  if a=='state':reward_tick(r,code,now);bot_tick(r,code,now)
  return _act(r,p,a,d,host,code,now)
 except Exception:
  if before is not None:r['cg'].clear();r['cg'].update(before);r['phase']='playing'
  raise

def _act(r,p,a,d,host,code,now):
 ps=r['players']; ids=[q['id'] for q in ps]; me=p['id']; game=r['game']; lo,hi=LIMIT[game]; g=r.get('cg'); phase=r['phase']
 def log(s):g['log'].append(s);g['log']=g['log'][-80:]
 def end(w):
  if game=='mine':
   r['phase']='end';g['winner']=w
   g['awards']=dict.fromkeys(ids,0);g['next_at']=None
   if g['gold'] in g['revealed']:
    pile=g['gold_cards']; cards=[pile.pop() for _ in range(min(len(w),len(pile)))];start=ids.index(me)
    order=[ids[(start-j)%len(ids)] for j in range(len(ids)) if ids[(start-j)%len(ids)] in w]
    g['reward']=dict(cards=cards,order=order[:len(cards)],deadline=now+20)
    if not cards:finish_rewards(r,now)
   else:
    points={1:4,2:3,3:3,4:2}[len(w)]
    for i in w:g['scores'][i]+=points;g['awards'][i]=points
    finish_rewards(r,now)
   return
  career.record(game,ps,['win' if q['id'] in w else 'loss' for q in ps])
  r['phase']='end';g['winner']=w
  for q in ps:q['games']+=1;q['wins']+=int(q['id'] in w)
 def nextturn():
  live=[i for i in ids if i not in g['dead']]; cur=g['turn'];g['turn']=next(ids[(ids.index(cur)+j)%len(ids)] for j in range(1,len(ids)+1) if ids[(ids.index(cur)+j)%len(ids)] in live)
 def draw(i):
  if g['deck']:g['hands'][i].append(g['deck'].pop())
 def reachable():
  board=g['board']; seen={'0,0'}; todo=['0,0']; dirs={'N':(0,-1,'S'),'E':(1,0,'W'),'S':(0,1,'N'),'W':(-1,0,'E')}
  while todo:
   k=todo.pop();x,y=map(int,k.split(','))
   for c in board[k]:
    if c=='!' or board[k].endswith('!'):continue
    dx,dy,opp=dirs[c];n=f'{x+dx},{y+dy}'
    if n in board and opp in board[n] and n not in seen:seen.add(n);todo.append(n)
  return seen
 if a=='takeover':
  if p.get('bot') or phase not in ('playing','end') or not g or g.get('match_over'):raise ValueError('目前無法託管')
  if type(d.get('enabled')) is not bool:raise ValueError('託管設定不合法')
  if bool(p.get('manual_takeover'))!=d['enabled']:
   p['manual_takeover']=d['enabled']
   if g.get('turn')==me:r.pop('_mine_bot_clock',None)
 elif a in ('bot_add','bot_fill','bot_remove'):
  if not host or phase!='lobby':raise ValueError('僅房主可在等待時管理電腦')
  if a=='bot_remove':
   target=next((q for q in ps if q.get('bot') and q['id']==d.get('target')),None)
   if not target:raise ValueError('只能移除電腦')
   ps.remove(target)
  else:
   count=r['capacity']-len(ps) if a=='bot_fill' else 1
   if not 0<count<=r['capacity']-len(ps):raise ValueError('房間已滿')
   for _ in range(count):
    n=next(i for i in range(1,11) if all(q['name']!=f'電腦 {i}' for q in ps))
    ps.append(dict(id=secrets.token_hex(5),token=secrets.token_urlsafe(24),name=f'電腦 {n}',avatar='🤖',bot=True,ready=True,seen=now,wins=0,games=0))
  for q in ps:q['ready']=bool(q.get('bot'))
 elif a=='settings':
  if not host or phase!='lobby':raise ValueError('僅房主可在等待時修改')
  cap=d.get('capacity',r['capacity']); duration=d.get('turn_seconds',r.get('turn_seconds',60))
  difficulty=d.get('ai_difficulty',r.get('ai_difficulty','normal'))
  if difficulty not in AI_OPTIONS:raise ValueError('電腦難度不合法')
  if type(cap) is not int or type(duration) is not int or duration not in TURN_OPTIONS:raise ValueError('設定不合法')
  if not max(lo,len(ps))<=cap<=hi:raise ValueError('人數上限不合法')
  rules=dict(r.get('mine_rules',dict(mode='classic',rounds=3,bad=0,hand=0,goal_x=8)))
  incoming=d.get('mine_rules',{})
  if not isinstance(incoming,dict) or set(incoming)-set(rules):raise ValueError('規則不合法')
  rules.update(incoming)
  if rules['mode'] not in ('classic','custom') or any(type(rules[k]) is not int for k in ('rounds','bad','hand','goal_x')) or rules['rounds'] not in (1,3,5,7) or rules['bad'] not in range(5) or rules['hand'] not in (0,4,5,6) or rules['goal_x'] not in (6,8,10):raise ValueError('規則不合法')
  if rules['mode']=='custom' and rules['bad']>min(4,(len(ps)-1)//2):raise ValueError('壞矮人必須少於好矮人')
  offline=d.get('offline_takeover',r.get('offline_takeover',True))
  if type(offline) is not bool:raise ValueError('託管設定不合法')
  r['offline_takeover']=offline
  r['mine_rules']=rules
  r['ai_difficulty']=difficulty;r['turn_seconds']=duration;r['capacity']=cap;r['name']=str(d.get('roomName',r['name']))[:40]
  for q in ps:q['ready']=bool(q.get('bot'))
 elif a=='ready' and phase=='lobby':
  if game=='mine':
   if not isinstance(d.get('ready'),bool):raise ValueError('準備狀態不合法')
   p['ready']=d['ready']
  else:p['ready']=not p['ready']
 elif game=='mine' and a=='transfer_host':
  if not host or phase=='playing':raise ValueError('僅房主可在等待或結算時轉移')
  target=next((q for q in ps if q['id']==d.get('target') and q is not p and not q.get('bot')),None)
  if not target or now-target.get('seen',now)>=OFFLINE_AFTER:raise ValueError('請選擇在線玩家')
  ps.remove(target);ps.insert(0,target);host=False
 elif game=='mine' and a=='ready':raise ValueError('僅等待時可準備')
 elif a=='leave':
  if phase=='playing' or (game=='mine' and phase=='end' and g and not g['match_over']):raise ValueError('遊戲中請先由房主結束')
  ps.remove(p)
  if game=='mine':
   r.pop('cg',None);r['phase']='lobby'
   for q in ps:q['ready']=bool(q.get('bot'));q.pop('manual_takeover',None)
  if not any(not q.get('bot') for q in ps):ps.clear()
  elif ps[0].get('bot'):
   new=next(q for q in ps if not q.get('bot'));ps.remove(new);ps.insert(0,new)
  return {'left':True}
 elif a=='gold_pick':
  if phase!='end' or d.get('round')!=g['round'] or type(d.get('revision')) is not int or d.get('revision')!=g['revision']:raise ValueError('選牌已過期')
  pick_gold(r,me,d.get('index'),now)
 elif a in ('restart_game','end_game'):
  if not host:raise ValueError('僅房主')
  if a=='restart_game' and phase!='lobby' and not g.get('match_over'):raise ValueError('尚未完成所有輪次')
  r['phase']='lobby';r.pop('cg',None);g=None
  for q in ps:q['ready']=bool(q.get('bot'));q.pop('manual_takeover',None)
 elif a in ('start','next_round'):
  if a=='next_round':
   if game!='mine' or not host or phase!='end' or not g or g['match_over'] or d.get('round')!=g['round'] or type(d.get('revision')) is not int or d.get('revision')!=g['revision']:raise ValueError('無法開始下一輪')
   previous=g
  else:previous=None
  if a=='start' and (not host or phase!='lobby' or not lo<=len(ps)<=r['capacity'] or not all(q['ready'] or q is p for q in ps)):raise ValueError('人數不足或玩家未準備')
  rules=r.get('mine_rules',{}) if r.get('mine_rules',{}).get('mode')=='custom' else {}
  if rules.get('bad',0)>min(4,(len(ids)-1)//2):raise ValueError('請重新設定壞矮人數量')
  if a=='start':
   for q in ps:q.pop('manual_takeover',None)
  g={'hands':{i:[] for i in ids},'turn':ids[0],'dead':[],'log':[],'discard':[],'pending':None,'extra':1,'peek':{},'winner':[]};r['cg']=g;r['phase']='playing'
  if game=='cats':
   deck=['attack']*4+['skip']*4+['peek']*5+['shuffle']*4+['favor']*4+['cat']*20;random.shuffle(deck);g['deck']=deck
   for i in ids:
    g['hands'][i]=['defuse'];[draw(i) for _ in range(7)]
   deck.extend(['bomb']*(len(ids)-1)+['defuse']*(6-len(ids)));random.shuffle(deck)
  else:
   g.update(match_id=previous['match_id'] if previous else secrets.token_hex(16),round=secrets.token_hex(16),revision=0,events=[],number=previous['number']+1 if previous else 1,scores=copy.deepcopy(previous['scores']) if previous else dict.fromkeys(ids,0),history=copy.deepcopy(previous['history']) if previous else [],match_over=False,champions=[])
   g['stats']=copy.deepcopy(previous['stats']) if previous else {i:dict.fromkeys(STAT_KEYS,0) for i in ids}
   g.update(rounds=rules.get('rounds',3),goal_x=rules.get('goal_x',8))
   g['gold_cards']=list(previous['gold_cards']) if previous else [1]*16+[2]*8+[3]*4
   if not previous:
    # Custom matches reserve enough rewards for every possible winning miner.
    if rules: g['gold_cards']*=max(1,(g['rounds']*len(ids)+27)//28)
    random.shuffle(g['gold_cards'])
   g['turn']=ids[(g['number']-1)%len(ids)]
   bad=rules.get('bad') or {3:1,4:1,5:2,6:2,7:3,8:3,9:3,10:4}[len(ids)];roles=['bad']*bad+['good']*(len(ids)-bad);random.shuffle(roles);g.update(roles=dict(zip(ids,roles)),board={'0,0':'NESW'},gold=random.choice([-2,0,2]),revealed=[],broken=[],tools={i:[] for i in ids},goalpaths={y:random.choice(['NE','ES','SW','NW']) for y in (-2,0,2)},deck=mine_deck());random.shuffle(g['deck'])
   for i in ids:
    for _ in range(rules.get('hand') or (6 if len(ids)<=5 else 5 if len(ids)<=7 else 4)):draw(i)
   turn_clock(r,now)
 elif a in ('play','draw','insert','give'):
  if phase!='playing':raise ValueError('尚未開局')
  h=g['hands'][me]; pending=g['pending']; target=d.get('target')
  if pending:
   if pending['id']!=me:raise ValueError('等待其他玩家操作')
   if pending['type']=='insert' and a=='insert':g['deck'].insert(max(0,min(len(g['deck']),int(d.get('position',0)))),'bomb');g['pending']=None;g['extra']-=1
   elif pending['type']=='give' and a=='give':
    j=int(d['index']);card=h.pop(j);g['hands'][pending['to']].append(card);g['pending']=None
   else:raise ValueError('請完成指定操作')
   if g['extra']==0:nextturn();g['extra']=1
  else:
   if g['turn']!=me:raise ValueError('非你的回合')
   if game=='cats':
    if a=='draw':
     if not g['deck']:raise ValueError('牌堆已空')
     c=g['deck'].pop();g['peek'].pop(me,None)
     if c=='bomb':
      if 'defuse' in h:h.remove('defuse');g['discard'].append('defuse');g['pending']={'type':'insert','id':me};log(p['name']+' 拆除炸彈')
      else:
       g['dead'].append(me);log(p['name']+' 淘汰');live=[i for i in ids if i not in g['dead']]
       if len(live)==1:end(live)
       else:nextturn();g['extra']=1
     else:h.append(c);g['extra']-=1
    elif a=='play':
     j=int(d['index']);c=h[j]
     if c in ('defuse','bomb'):raise ValueError('不能主動使用')
     if c in ('favor','cat') and (target not in ids or target==me or target in g['dead'] or not g['hands'][target]):raise ValueError('請選有效玩家')
     if c=='cat' and h.count('cat')<2:raise ValueError('需要兩張貓咪')
     h.pop(j);g['discard'].append(c);log(p['name']+' 使用 '+c)
     if c=='attack':g['extra']=g['extra']+2 if g['extra']>1 else 2;nextturn()
     if c=='skip':g['extra']-=1
     if c=='peek':g['peek'][me]=g['deck'][-3:][::-1]
     if c=='shuffle':random.shuffle(g['deck']);g['peek']={}
     if c=='favor':g['pending']={'type':'give','id':target,'to':me}
     if c=='cat':h.remove('cat');g['discard'].append('cat');h.append(g['hands'][target].pop(random.randrange(len(g['hands'][target]))))
    else:raise ValueError('無效操作')
    if g['extra']==0 and not g['pending'] and r['phase']=='playing':nextturn();g['extra']=1
   else:
    if a!='play':raise ValueError('請出牌或棄牌')
    j=int(d['index'])
    if not 0<=j<len(h):raise ValueError('無效手牌')
    c=h[j];original=c;events=[];mode=d.get('mode');k=str(d.get('cell',''));b=g['board'];tools=g['tools']
    if mode not in (None,'discard',''):raise ValueError('無效操作')
    if mode!='discard':
     if c in PATH or c in DEAD_PATH:
      if tools[me]:raise ValueError('工具已損壞')
      x,y=map(int,k.split(','));k=f'{x},{y}'
      if not -5<=x<=max(9,g['goal_x']+1) or not -5<=y<=5 or k in b or (x==g['goal_x'] and y in (-2,0,2)):raise ValueError('無效位置')
      if d.get('rotate') is True:c=c.translate(str.maketrans('NESW','SWNE'))
      linked=False;reach=reachable()
      for side,dx,dy,opp in [('N',0,-1,'S'),('E',1,0,'W'),('S',0,1,'N'),('W',-1,0,'E')]:
       n=f'{x+dx},{y+dy}'
       if n in b:
        if (side in c)!=(opp in b[n]):raise ValueError('道路不吻合')
        if side in c and n in reach and not b[n].endswith('!'):linked=True
      if not linked:raise ValueError('必須連接起點')
      b[k]=c;events.append(dict(kind='road',cell=k))
      changed=True
      while changed and r['phase']=='playing':
       changed=False;reach=reachable()
       for yy in (-2,0,2):
        if yy in g['revealed']:continue
        entries=[]
        for side,dx,dy,opp in [('N',0,-1,'S'),('E',1,0,'W'),('S',0,1,'N'),('W',-1,0,'E')]:
         n=f'{g['goal_x']+dx},{yy+dy}'
         if n in reach and not b[n].endswith('!') and opp in b[n]:entries.append(side)
        if not entries:continue
        g['revealed'].append(yy);changed=True
        base=g['goalpaths'][yy];flipped=base.translate(str.maketrans('NESW','SWNE'))
        b[f"{g['goal_x']},{yy}"]=base if entries[0] in base else flipped
        events.append(dict(kind='gold' if yy==g['gold'] else 'reveal',cell=f"{g['goal_x']},{yy}"))
        log('發現'+('黃金礦藏' if yy==g['gold'] else '岩石礦藏'))
        if yy==g['gold']:end([i for i in ids if g['roles'][i]=='good']);break
     elif c=='rock':
      if k not in b or k=='0,0' or k in [f"{g['goal_x']},{y}" for y in (-2,0,2)]:raise ValueError('不能移除')
      del b[k];events.append(dict(kind='rock',cell=k))
     elif c.startswith(('break_','repair_')):
      if target not in ids:raise ValueError('請選玩家')
      action,tool=c.split('_',1)
      if c in DUAL:
       choices=tool.split('_');tool=d.get('tool')
       if tool not in choices:raise ValueError('請選擇卡牌上的其中一種工具')
      if tool not in TOOLS:raise ValueError('無效工具')
      if action=='break' and tool not in tools[target]:tools[target].append(tool)
      elif action=='repair' and tool in tools[target]:tools[target].remove(tool)
      else:raise ValueError('工具狀態不符')
      g['broken']=[i for i in ids if tools[i]]
      events.append(dict(kind=action,id=target,tool=tool))
      log(p['name']+' '+('破壞' if action=='break' else '修復')+' '+next(q['name'] for q in ps if q['id']==target)+' 的'+TOOLS[tool])
     elif c=='map':
      if k not in [f"{g['goal_x']},{y}" for y in (-2,0,2)]:raise ValueError('請選擇一個礦藏')
      yy=int(k.split(',')[1]);g['peek'][me]=[v for v in g['peek'].get(me,[]) if not v.startswith(('上' if yy==-2 else '中' if yy==0 else '下')+'礦藏：')]+[('上' if yy==-2 else '中' if yy==0 else '下')+'礦藏：'+('黃金' if yy==g['gold'] else '岩石')]
     else:raise ValueError('未知卡牌')
    if mode=='discard':events.append(dict(kind='discard'))
    elif c=='map':events.append(dict(kind='map'))
    h.pop(j);g['discard'].append(original);draw(me);log(p['name']+' '+('棄牌' if mode=='discard' else '使用地圖卡' if c=='map' else '使用 '+c))
    if r['phase']=='playing':
     if not any(g['hands'].values()):end([i for i in ids if g['roles'][i]=='bad'])
     else:
      nextturn()
      while not g['hands'][g['turn']]:nextturn()
      turn_clock(r,now)
    if r['phase']=='end':
     g['end_reason']='gold' if g['gold'] in g['revealed'] else 'exhausted'
     events.append(dict(kind='result'))
    for e in events:
     if e['kind'] in STAT_KEYS:g['stats'][me][e['kind']]+=1
    g['revision']+=1
    g['events'].extend(dict(e,seq=g['revision'],order=i,actor=me) for i,e in enumerate(events))
 out=dict(code=code,token=p['token'],me=me,host=host,game=game,phase=r['phase'],name=r['name'],capacity=r['capacity'],players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar','🐱'),ready=q['ready'],wins=q['wins'],games=q['games'],count=len(g['hands'][q['id']]) if g else 0,dead=q['id'] in g['dead'] if g else False,broken=q['id'] in g.get('broken',[]) if g else False) for q in ps])
 if game=='mine':
  out['offline_takeover']=r.get('offline_takeover',True)
  out['mine_rules']=r.get('mine_rules',dict(mode='classic',rounds=3,bad=0,hand=0,goal_x=8))
  out['ai_difficulty']=r.get('ai_difficulty','normal')
  out['turn_seconds']=r.get('turn_seconds',60)
  if r['phase']=='playing':
   deadline=g.get('turn_deadline');out['turn_left']=max(0,int(deadline-now+0.999)) if deadline is not None else None
  for q in out['players']:
   src=next(v for v in ps if v['id']==q['id']);q.update(online=bool(src.get('bot')) or now-src.get('seen',now)<OFFLINE_AFTER,host=src is ps[0],bot=bool(src.get('bot')),manual_takeover=bool(src.get('manual_takeover')) and r['phase'] in ('playing','end') and not g.get('match_over'),ai_takeover=r['phase'] in ('playing','end') and not g.get('match_over') and not src.get('bot') and ai_controls(src,now,r))
 if game=='mine' and g:
  out.update(rounds=g['rounds'],goal_x=g['goal_x'],round=g['round'],revision=g['revision'],events=copy.deepcopy(g['events']),number=g['number'],scores=g['scores'] if g['match_over'] else {me:g['scores'][me]},history=g['history'] if g['match_over'] else [dict(number=h['number'],winner=h['winner'],awards={me:h['awards'][me]}) for h in g['history']],match_over=g['match_over'],champions=g['champions'])
  if g['match_over']:out['performance']=mine_performance(g)
  for q in out['players']:q['tools']=list(g['tools'][q['id']])
 if g:out.update({k:g[k] for k in ('turn','log','discard','pending','extra','winner')},hand=g['hands'][me],remaining=len(g['deck']),peek=g['peek'].get(me,[]),board=g.get('board',{}),revealed=g.get('revealed',[]),role=g.get('roles',{}).get(me),gold=g.get('gold') if r['phase']=='end' else None)
 if game=='mine' and g:
  if r['phase']=='end':
   reward=g.get('reward');out.update(roles=dict(g['roles']),end_reason=g.get('end_reason'),reward=dict(turn=reward['order'][0],cards=[None]*len(reward['cards']) if reward['order'][0]==me else [],count=len(reward['cards']),seconds=max(0,int(reward['deadline']-now+0.999))) if reward else None,next_seconds=max(0,int(g['next_at']-now+0.999)) if g.get('next_at') is not None else None,my_award=g.get('awards',{}).get(me,0))
  out['discard']=[None]*len(g['discard'])
  out['board']={k:v for k,v in g['board'].items() if k not in {f"{g['goal_x']},{y}" for y in (-2,0,2) if y not in g['revealed']}}
 return copy.deepcopy(out) if game=='mine' else out


def bot_tick(r,code,now):
 if r.get('phase')!='playing':r.pop('_mine_bot_clock',None);return
 g=r['cg']; p=next((q for q in r['players'] if q['id']==g['turn'] and ai_controls(q,now,r)),None)
 if not p:r.pop('_mine_bot_clock',None);return
 key=(g['round'],g['revision']); clock=r.get('_mine_bot_clock')
 if not clock or clock[0]!=key:r['_mine_bot_clock']=(key,now+1.0);return
 if now<clock[1]:return
 v=_act(r,p,'state',{},False,code,now)
 try:
  d=mine_ai.choose(v,r.get("ai_difficulty","normal"))
  if not isinstance(d,dict):raise ValueError('invalid AI decision')
 except Exception:
  logging.exception('Mine AI decision failed; using legal discard')
  d=dict(index=0,mode='discard',round=g['round'],revision=g['revision'])
 before=copy.deepcopy(g)
 try:_act(r,p,'play',d,False,code,now)
 except (ValueError,TypeError,KeyError):
  g.clear();g.update(before);r['phase']='playing'
  _act(r,p,'play',dict(index=0,mode='discard',round=g['round'],revision=g['revision']),False,code,now)
 r.pop('_mine_bot_clock',None)
