"""Bot decisions use only the same private/public view available to a human."""
import random
DIR=[('N',0,-1,'S'),('E',1,0,'W'),('S',0,1,'N'),('W',-1,0,'E')]
def choose(v, difficulty="normal"):
 if difficulty not in ("easy", "normal", "hard"):raise ValueError("invalid difficulty")
 gx=v.get('goal_x',8);me=v['me']; good=v['role']=='good'; b=v['board']; players=v['players']; opts=[]
 reach={'0,0'}; todo=list(reach)
 while todo:
  k=todo.pop(); x,y=map(int,k.split(','))
  if b[k].endswith('!'):continue
  for s,dx,dy,o in DIR:
   n=f'{x+dx},{y+dy}'
   if s in b[k] and n in b and o in b[n] and n not in reach:reach.add(n);todo.append(n)
 known={-2:'上礦藏：黃金',0:'中礦藏：黃金',2:'下礦藏：黃金'}
 goals=[y for y,t in known.items() if t in v['peek']] or [y for y in known if y not in v['revealed'] and known[y].replace('黃金','岩石') not in v['peek']] or [0]
 def add(score,i,**kw):opts.append((score+random.random()*.3,dict(index=i,round=v['round'],revision=v['revision'],**kw)))
 def distance(x,y):return min(abs(gx-x)+abs(y-g) for g in goals)
 def connected(board):
  seen={'0,0'}; todo=list(seen)
  while todo:
   k=todo.pop(); x,y=map(int,k.split(','))
   if board[k].endswith('!'):continue
   for side,dx,dy,opp in DIR:
    n=f'{x+dx},{y+dy}'
    if side in board[k] and n in board and opp in board[n] and n not in seen:seen.add(n);todo.append(n)
  return seen
 # Infer tendencies exclusively from public actions, never hidden roles.
 suspicion={p['id']:0.0 for p in players}
 for e in v.get('events',[]):
  actor=e.get('actor'); target=e.get('id'); kind=e.get('kind')
  if actor not in suspicion:continue
  if kind=='break' and target!=actor:suspicion[actor]+=1.2
  elif kind=='repair' and target!=actor:suspicion[actor]-=.8
  elif kind=='rock':suspicion[actor]+=.5
  elif kind=='road':suspicion[actor]-=.25
 suspicion={k:max(-3,min(3,x)) for k,x in suspicion.items()}
 def repair_score(p):
  if p['id']==me:return 14 if len(p['tools'])==1 else 8
  ally=(-suspicion[p['id']] if good else suspicion[p['id']])
  return (7 if len(p['tools'])==1 else 2)+ally*1.5 if good else 1+ally*1.5
 def break_score(p):
  enemy=(suspicion[p['id']] if good else -suspicion[p['id']])
  return (2 if good else 8)+enemy*2-(5 if p['tools'] else 0)
 for i,c in enumerate(v['hand']):
  add(0,i,mode='discard')
  if set(c)<=set('NESW!') and not next(p for p in players if p['id']==me)['tools']:
   for x in range(-5,max(10,gx+2)):
    for y in range(-5,6):
     k=f'{x},{y}'
     if k in b or (x==gx and y in (-2,0,2)):continue
     for rot in (False,True):
      t=c.translate(str.maketrans('NESW','SWNE')) if rot else c; linked=False; valid=True; exits=0
      for s,dx,dy,o in DIR:
       n=f'{x+dx},{y+dy}'
       if n in b:
        if (s in t)!=(o in b[n]):valid=False;break
        if s in t and n in reach and not b[n].endswith('!'):linked=True
       elif s in t:exits+=1
      if valid and linked:
       progress=gx-min(abs(gx-x)+abs(y-g) for g in goals)
       score=(4+progress*.65+exits if not t.endswith('!') else -2) if good else (7+progress*.6 if t.endswith('!') else 2-progress*.4)
       if difficulty=='hard':
        frontier=[distance(x+dx,y+dy) for side,dx,dy,opp in DIR if side in t and f'{x+dx},{y+dy}' not in b]
        best=min(frontier,default=99)
        if good:score+= (12 if best==0 and not t.endswith('!') else 0) + (3 if best<distance(x,y) and not t.endswith('!') else 0)
        else:
         score-= (30 if best==0 and not t.endswith('!') else 0)
         # Early harmless cooperation, without opening a known or possible gold goal.
         if len(v.get('events',[]))<len(players)*2 and not t.endswith('!') and best>=3:score+=3
       add(score,i,cell=k,rotate=rot)
  elif c.startswith('repair_'):
   for p in players:
    for tool in c.split('_')[1:]:
     if tool in p['tools']:add(repair_score(p) if difficulty=='hard' else (10 if p['id']==me else 5 if good else 1),i,target=p['id'],tool=tool)
  elif c.startswith('break_'):
   for p in players:
    if p['id']!=me and c[6:] not in p['tools']:add(break_score(p) if difficulty=='hard' else (2 if good else 8),i,target=p['id'])
  elif c=='map':
   for y in goals:
    if y not in v['revealed'] and not any(t.startswith(known[y].split('：')[0]) for t in v['peek']):add(6 if good else 4,i,cell=f'{gx},{y}')
  elif c=='rock':
   for k,t in b.items():
    if k=='0,0' or k in tuple(f'{gx},{y}' for y in (-2,0,2)):continue
    x,y=map(int,k.split(','));score=9 if good and t.endswith('!') else -1 if good else 6+x*.3
    if difficulty=='hard':
     after=connected({a:z for a,z in b.items() if a!=k}); lost=len(reach-after)
     score+=(-3 if good else 3)*max(0,lost-1)
    add(score,i,cell=k)
 if not opts:raise ValueError("empty hand")
 if difficulty=="easy":
  # Choose a card first, so a road with many legal cells does not drown out action cards.
  groups={}
  for score, action in opts:groups.setdefault(action['index'],[]).append(action)
  return random.choice(random.choice(list(groups.values())))
 return max(opts,key=lambda a:a[0])[1]
