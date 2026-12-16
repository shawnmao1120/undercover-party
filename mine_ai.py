"""Bot decisions use only the same private/public view available to a human."""
import random
DIR=[('N',0,-1,'S'),('E',1,0,'W'),('S',0,1,'N'),('W',-1,0,'E')]
def choose(v):
 me=v['me']; good=v['role']=='good'; b=v['board']; players=v['players']; opts=[]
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
 for i,c in enumerate(v['hand']):
  add(0,i,mode='discard')
  if set(c)<=set('NESW!') and not next(p for p in players if p['id']==me)['tools']:
   for x in range(-5,10):
    for y in range(-5,6):
     k=f'{x},{y}'
     if k in b or (x==8 and y in (-2,0,2)):continue
     for rot in (False,True):
      t=c.translate(str.maketrans('NESW','SWNE')) if rot else c; linked=False; valid=True; exits=0
      for s,dx,dy,o in DIR:
       n=f'{x+dx},{y+dy}'
       if n in b:
        if (s in t)!=(o in b[n]):valid=False;break
        if s in t and n in reach and not b[n].endswith('!'):linked=True
       elif s in t:exits+=1
      if valid and linked:
       progress=8-min(abs(8-x)+abs(y-g) for g in goals)
       score=(4+progress*.65+exits if not t.endswith('!') else -2) if good else (7+progress*.6 if t.endswith('!') else 2-progress*.4)
       add(score,i,cell=k,rotate=rot)
  elif c.startswith('repair_'):
   for p in players:
    for tool in c.split('_')[1:]:
     if tool in p['tools']:add(10 if p['id']==me else 5 if good else 1,i,target=p['id'],tool=tool)
  elif c.startswith('break_'):
   for p in players:
    if p['id']!=me and c[6:] not in p['tools']:add(2 if good else 8,i,target=p['id'])
  elif c=='map':
   for y in goals:
    if y not in v['revealed'] and not any(t.startswith(known[y].split('：')[0]) for t in v['peek']):add(6 if good else 4,i,cell=f'8,{y}')
  elif c=='rock':
   for k,t in b.items():
    if k=='0,0' or k in ('8,-2','8,0','8,2'):continue
    x,y=map(int,k.split(','));add(9 if good and t.endswith('!') else -1 if good else 6+x*.3,i,cell=k)
 return max(opts,key=lambda a:a[0])[1]
