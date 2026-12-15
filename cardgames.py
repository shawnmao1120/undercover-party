import career
import random
GAMES=('mine','cats')
LIMIT={'mine':(3,10),'cats':(2,5)}
PATH=['NS','EW','NE','ES','SW','NW','NES','ESW','NSW','NEW','NESW']
def act(r,p,a,d,host,code,now):
 ps=r['players']; ids=[q['id'] for q in ps]; me=p['id']; game=r['game']; lo,hi=LIMIT[game]; g=r.get('cg'); phase=r['phase']
 def log(s):g['log'].append(s);g['log']=g['log'][-80:]
 def end(w):
  r['phase']='end';g['winner']=w
  career.record(game,ps,['win' if q['id'] in w else 'loss' for q in ps])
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
    dx,dy,opp=dirs[c];n=f'{x+dx},{y+dy}'
    if n in board and opp in board[n] and n not in seen:seen.add(n);todo.append(n)
  return seen
 if a=='settings':
  if not host or phase!='lobby':raise ValueError('僅房主可在等待時修改')
  cap=int(d['capacity']);
  if not max(lo,len(ps))<=cap<=hi:raise ValueError('人數上限不合法')
  r['capacity']=cap;r['name']=str(d.get('roomName',r['name']))[:40]
  for q in ps:q['ready']=False
 elif a=='ready' and phase=='lobby':p['ready']=not p['ready']
 elif a=='leave':
  if phase=='playing':raise ValueError('遊戲中請先由房主結束')
  ps.remove(p);return {'left':True}
 elif a in ('restart_game','end_game'):
  if not host:raise ValueError('僅房主')
  r['phase']='lobby';r.pop('cg',None);g=None
  for q in ps:q['ready']=False
 elif a=='start':
  if not host or phase!='lobby' or not lo<=len(ps)<=r['capacity'] or not all(q['ready'] or q is p for q in ps):raise ValueError('人數不足或玩家未準備')
  g={'hands':{i:[] for i in ids},'turn':ids[0],'dead':[],'log':[],'discard':[],'pending':None,'extra':1,'peek':{},'winner':[]};r['cg']=g;r['phase']='playing'
  if game=='cats':
   deck=['attack']*4+['skip']*4+['peek']*5+['shuffle']*4+['favor']*4+['cat']*20;random.shuffle(deck);g['deck']=deck
   for i in ids:
    g['hands'][i]=['defuse'];[draw(i) for _ in range(7)]
   deck.extend(['bomb']*(len(ids)-1)+['defuse']*(6-len(ids)));random.shuffle(deck)
  else:
   roles=['bad']*max(1,(len(ids)-1)//3)+['good']*(len(ids)-max(1,(len(ids)-1)//3));random.shuffle(roles);g.update(roles=dict(zip(ids,roles)),board={'0,0':'NESW'},gold=random.choice([-2,0,2]),revealed=[],broken=[],deck=PATH*4+['break','repair','rock','map']*5);random.shuffle(g['deck'])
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
    j=int(d['index']);c=h[j];mode=d.get('mode');k=str(d.get('cell',''));b=g['board']
    if mode!='discard':
     if c in PATH:
      if me in g['broken']:raise ValueError('工具已損壞')
      x,y=map(int,k.split(','));
      if not -5<=x<=9 or not -5<=y<=5 or k in b or (x==8 and y in (-2,0,2)):raise ValueError('無效位置')
      if d.get('rotate'):c=c.translate(str.maketrans('NESW','SWNE'))
      linked=False;reach=reachable()
      for side,dx,dy,opp in [('N',0,-1,'S'),('E',1,0,'W'),('S',0,1,'N'),('W',-1,0,'E')]:
       n=f'{x+dx},{y+dy}'
       if n in b:
        if (side in c)!=(opp in b[n]):raise ValueError('道路不吻合')
        if side in c and n in reach:linked=True
      if not linked:raise ValueError('必須連接起點')
      b[k]=c
      for yy in (-2,0,2):
       if yy not in g['revealed'] and f'7,{yy}' in reachable() and 'E' in b[f'7,{yy}']:
        g['revealed'].append(yy);b[f'8,{yy}']='NESW'
        if yy==g['gold']:end([i for i in ids if g['roles'][i]=='good'])
     elif c=='rock':
      if k not in b or k=='0,0' or k in [f'8,{y}' for y in (-2,0,2)]:raise ValueError('不能移除')
      del b[k]
     elif c in ('break','repair'):
      if target not in ids:raise ValueError('請選玩家')
      if c=='break' and target not in g['broken']:g['broken'].append(target)
      elif c=='repair' and target in g['broken']:g['broken'].remove(target)
      else:raise ValueError('工具狀態不符')
     elif c=='map':g['peek'][me]=['金礦位於 '+str(g['gold'])]
    h.pop(j);g['discard'].append(c);draw(me);log(p['name']+' '+('棄牌' if mode=='discard' else '使用 '+c))
    if r['phase']=='playing':
     if not any(g['hands'].values()):end([i for i in ids if g['roles'][i]=='bad'])
     else:
      nextturn()
      while not g['hands'][g['turn']]:nextturn()
 out=dict(code=code,token=p['token'],me=me,host=host,game=game,phase=r['phase'],name=r['name'],capacity=r['capacity'],players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar','🐱'),ready=q['ready'],wins=q['wins'],games=q['games'],count=len(g['hands'][q['id']]) if g else 0,dead=q['id'] in g['dead'] if g else False,broken=q['id'] in g.get('broken',[]) if g else False) for q in ps])
 if g:out.update({k:g[k] for k in ('turn','log','discard','pending','extra','winner')},hand=g['hands'][me],remaining=len(g['deck']),peek=g['peek'].get(me,[]),board=g.get('board',{}),revealed=g.get('revealed',[]),role=g.get('roles',{}).get(me),gold=g.get('gold') if r['phase']=='end' else None)
 return out
