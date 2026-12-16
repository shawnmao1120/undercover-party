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

def gold_awards(g, ids, winners, finder):
 # Base-game gold cards: 16 cards, total 27 nuggets.
 awards=dict.fromkeys(ids,0)
 if g['gold'] in g['revealed']:
  pile=g['gold_cards']; drawn=[pile.pop() for _ in range(min(len(ids),len(pile)))]; drawn.sort(reverse=True)
  start=ids.index(finder); order=[ids[(start-j)%len(ids)] for j in range(len(ids)) if ids[(start-j)%len(ids)] in winners]
  for j,card in enumerate(drawn):awards[order[j%len(order)]]+=card
 else:
  points={1:4,2:3}.get(len(winners),2)
  for i in winners:awards[i]=points
 return awards

def act(r,p,a,d,host,code,now):
 if r['game']!='mine':return cardgames_legacy.act(r,p,a,d,host,code,now)
 if a not in ('create','join','state','settings','ready','transfer_host','leave','restart_game','end_game','start','play','next_round','bot_add','bot_fill','bot_remove'):raise ValueError('無效操作')
 if a=='play' and r['phase']!='playing':raise ValueError('尚未開局')
 if a=='play' and r['phase']=='playing':
  g=r['cg']
  if d.get('round')!=g['round'] or type(d.get('revision')) is not int or d['revision']!=g['revision']:raise ValueError('操作已過期，請重新選牌')
  if type(d.get('index')) is not int or ('rotate' in d and type(d['rotate']) is not bool):raise ValueError('無效手牌或旋轉')
 before=copy.deepcopy(r.get('cg')) if a=='play' else None
 try:
  if a=='state':bot_tick(r,code,now)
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
   awards=gold_awards(g,ids,w,me)
   for i in ids:g['scores'][i]+=awards[i]
   g['history'].append(dict(number=g['number'],winner=list(w),awards=awards))
   g['match_over']=g['number']==3
   if g['match_over']:
    g['champions']=[i for i in ids if g['scores'][i]==max(g['scores'].values())]
    career.record('mine_ai' if any(q.get('bot') for q in ps) else game,ps,['win' if q['id'] in g['champions'] else 'loss' for q in ps],match=g['match_id'])
    for q in ps:q['games']+=1;q['wins']+=int(q['id'] in g['champions'])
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
 if a in ('bot_add','bot_fill','bot_remove'):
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
  cap=int(d['capacity']);
  if not max(lo,len(ps))<=cap<=hi:raise ValueError('人數上限不合法')
  r['capacity']=cap;r['name']=str(d.get('roomName',r['name']))[:40]
  for q in ps:q['ready']=bool(q.get('bot'))
 elif a=='ready' and phase=='lobby':
  if game=='mine':
   if not isinstance(d.get('ready'),bool):raise ValueError('準備狀態不合法')
   p['ready']=d['ready']
  else:p['ready']=not p['ready']
 elif game=='mine' and a=='transfer_host':
  if not host or phase=='playing':raise ValueError('僅房主可在等待或結算時轉移')
  target=next((q for q in ps if q['id']==d.get('target') and q is not p and not q.get('bot')),None)
  if not target or now-target.get('seen',now)>30:raise ValueError('請選擇在線玩家')
  ps.remove(target);ps.insert(0,target);host=False
 elif game=='mine' and a=='ready':raise ValueError('僅等待時可準備')
 elif a=='leave':
  if phase=='playing' or (game=='mine' and phase=='end' and g and not g['match_over']):raise ValueError('遊戲中請先由房主結束')
  ps.remove(p)
  if game=='mine':
   r.pop('cg',None);r['phase']='lobby'
   for q in ps:q['ready']=bool(q.get('bot'))
  if not any(not q.get('bot') for q in ps):ps.clear()
  elif ps[0].get('bot'):
   new=next(q for q in ps if not q.get('bot'));ps.remove(new);ps.insert(0,new)
  return {'left':True}
 elif a in ('restart_game','end_game'):
  if not host:raise ValueError('僅房主')
  r['phase']='lobby';r.pop('cg',None);g=None
  for q in ps:q['ready']=bool(q.get('bot'))
 elif a in ('start','next_round'):
  if a=='next_round':
   if game!='mine' or not host or phase!='end' or not g or g['match_over'] or d.get('round')!=g['round'] or type(d.get('revision')) is not int or d.get('revision')!=g['revision']:raise ValueError('無法開始下一輪')
   previous=g
  else:previous=None
  if a=='start' and (not host or phase!='lobby' or not lo<=len(ps)<=r['capacity'] or not all(q['ready'] or q is p for q in ps)):raise ValueError('人數不足或玩家未準備')
  g={'hands':{i:[] for i in ids},'turn':ids[0],'dead':[],'log':[],'discard':[],'pending':None,'extra':1,'peek':{},'winner':[]};r['cg']=g;r['phase']='playing'
  if game=='cats':
   deck=['attack']*4+['skip']*4+['peek']*5+['shuffle']*4+['favor']*4+['cat']*20;random.shuffle(deck);g['deck']=deck
   for i in ids:
    g['hands'][i]=['defuse'];[draw(i) for _ in range(7)]
   deck.extend(['bomb']*(len(ids)-1)+['defuse']*(6-len(ids)));random.shuffle(deck)
  else:
   g.update(match_id=previous['match_id'] if previous else secrets.token_hex(16),round=secrets.token_hex(16),revision=0,events=[],number=previous['number']+1 if previous else 1,scores=copy.deepcopy(previous['scores']) if previous else dict.fromkeys(ids,0),history=copy.deepcopy(previous['history']) if previous else [],match_over=False,champions=[])
   g['gold_cards']=[1]*8+[2]*5+[3]*3
   random.shuffle(g['gold_cards'])
   g['turn']=ids[(g['number']-1)%len(ids)]
   bad={3:1,4:1,5:2,6:2,7:3,8:3,9:3,10:4}[len(ids)];roles=['bad']*bad+['good']*(len(ids)-bad);random.shuffle(roles);g.update(roles=dict(zip(ids,roles)),board={'0,0':'NESW'},gold=random.choice([-2,0,2]),revealed=[],broken=[],tools={i:[] for i in ids},goalpaths={y:random.choice(['NE','ES','SW','NW']) for y in (-2,0,2)},deck=mine_deck());random.shuffle(g['deck'])
   for i in ids:
    for _ in range(6 if len(ids)<=5 else 5 if len(ids)<=7 else 4):draw(i)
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
      if not -5<=x<=9 or not -5<=y<=5 or k in b or (x==8 and y in (-2,0,2)):raise ValueError('無效位置')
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
         n=f'{8+dx},{yy+dy}'
         if n in reach and not b[n].endswith('!') and opp in b[n]:entries.append(side)
        if not entries:continue
        g['revealed'].append(yy);changed=True
        base=g['goalpaths'][yy];flipped=base.translate(str.maketrans('NESW','SWNE'))
        b[f'8,{yy}']=base if entries[0] in base else flipped
        events.append(dict(kind='gold' if yy==g['gold'] else 'reveal',cell=f'8,{yy}'))
        log('發現'+('黃金礦藏' if yy==g['gold'] else '岩石礦藏'))
        if yy==g['gold']:end([i for i in ids if g['roles'][i]=='good']);break
     elif c=='rock':
      if k not in b or k=='0,0' or k in [f'8,{y}' for y in (-2,0,2)]:raise ValueError('不能移除')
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
      if k not in [f'8,{y}' for y in (-2,0,2)]:raise ValueError('請選擇一個礦藏')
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
    if r['phase']=='end':
     g['end_reason']='gold' if g['gold'] in g['revealed'] else 'exhausted'
     events.append(dict(kind='result'))
    g['revision']+=1
    g['events'].extend(dict(e,seq=g['revision'],order=i,actor=me) for i,e in enumerate(events))
 out=dict(code=code,token=p['token'],me=me,host=host,game=game,phase=r['phase'],name=r['name'],capacity=r['capacity'],players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar','🐱'),ready=q['ready'],wins=q['wins'],games=q['games'],count=len(g['hands'][q['id']]) if g else 0,dead=q['id'] in g['dead'] if g else False,broken=q['id'] in g.get('broken',[]) if g else False) for q in ps])
 if game=='mine':
  for q in out['players']:
   src=next(v for v in ps if v['id']==q['id']);q.update(online=bool(src.get('bot')) or now-src.get('seen',now)<=30,host=src is ps[0],bot=bool(src.get('bot')))
 if game=='mine' and g:
  out.update(round=g['round'],revision=g['revision'],events=copy.deepcopy(g['events']),number=g['number'],scores=g['scores'],history=g['history'],match_over=g['match_over'],champions=g['champions'])
  for q in out['players']:q['tools']=list(g['tools'][q['id']])
 if g:out.update({k:g[k] for k in ('turn','log','discard','pending','extra','winner')},hand=g['hands'][me],remaining=len(g['deck']),peek=g['peek'].get(me,[]),board=g.get('board',{}),revealed=g.get('revealed',[]),role=g.get('roles',{}).get(me),gold=g.get('gold') if r['phase']=='end' else None)
 if game=='mine' and g:
  if r['phase']=='end':out.update(roles=dict(g['roles']),end_reason=g.get('end_reason'))
  out['board']={k:v for k,v in g['board'].items() if k not in {f'8,{y}' for y in (-2,0,2) if y not in g['revealed']}}
 return copy.deepcopy(out) if game=='mine' else out


def bot_tick(r,code,now):
 if r.get('phase')!='playing':r.pop('_mine_bot_clock',None);return
 g=r['cg']; p=next((q for q in r['players'] if q['id']==g['turn'] and q.get('bot')),None)
 if not p:r.pop('_mine_bot_clock',None);return
 key=(g['round'],g['revision']); clock=r.get('_mine_bot_clock')
 if not clock or clock[0]!=key:r['_mine_bot_clock']=(key,now+1.0);return
 if now<clock[1]:return
 v=_act(r,p,'state',{},False,code,now)
 try:
  d=mine_ai.choose(v)
  if not isinstance(d,dict):raise ValueError('invalid AI decision')
 except Exception:
  logging.exception('Mine AI decision failed; using legal discard')
  d=dict(index=0,mode='discard',round=g['round'],revision=g['revision'])
 try:act(r,p,'play',d,False,code,now)
 except (ValueError,TypeError,KeyError):
  act(r,p,'play',dict(index=0,mode='discard',round=g['round'],revision=g['revision']),False,code,now)
 r.pop('_mine_bot_clock',None)
