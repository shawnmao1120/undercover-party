import random,secrets
import avalon
LEVELS=('簡單','普通','困難','專家')
def manage(r,a,d,host,now):
 if not host or r['phase'] not in ('lobby','end'):raise ValueError('僅房主可在等待或結算時設定電腦')
 level=d.get('level','普通')
 if level not in LEVELS:raise ValueError('無效難度')
 count=int(d.get('count',1))
 if not 0<=count<=12:raise ValueError('無效數量')
 limit=r.get('capacity',10 if r['game']=='avalon' else 12)
 if a=='bot_add' and d.get('fillTo') in ('capacity','minimum'):
  goal=limit if d['fillTo']=='capacity' else {'soup':2,'undercover':3,'avalon':5}[r['game']]
  if d['fillTo']=='minimum' and r['game']=='undercover':
   o=r.get('_prefs15',{});goal=2*(o.get('undercover',1)+int(o.get('white',False)))+1
  count=max(0,goal-len(r['players']))
 if a=='bot_fill':count=max(0,min(limit,2 if r['game']=='soup' else 5)-len(r['players']))
 if len(r['players'])+count>limit:raise ValueError('房間已滿')
 for _ in range(count):
  names={p['name'] for p in r['players']};i=next(i for i in range(1,30) if f'電腦玩家 {i}' not in names)
  r['players'].append(dict(id=secrets.token_hex(5),token=secrets.token_urlsafe(24),name=f'電腦玩家 {i}',avatar=f'pw{random.randrange(60)}f{random.randrange(8)}',bot=True,level=level,role='',word='',alive=True,wins=0,games=0,seen=now))
def decide(v,level):
 # Only the same view returned to a human player is used.
 me=v['me']; ids=[p['id'] for p in v['players']]; known=set(v['knownIds']); good=v['good']; role=v['role']; phase=v['phase']; skill=LEVELS.index(level)
 allies=known if not good else set(); enemies=known if role=='梅林' else set()
 if phase=='lake' and v['lakeHolder']==me:
  return 'lake_check',{'target':random.choice([i for i in ids if i not in v['lakeUsed']])}
 if phase=='team' and v['leader']==me:
  others=[i for i in ids if i!=me];random.shuffle(others)
  if skill:others.sort(key=lambda i: (i in enemies, i not in allies))
  return 'team',{'team':[me]+others[:v['needed']-1]}
 if phase=='approve' and not v['voted']:
  yes=random.random()<.65
  if skill:
   if good:yes=not bool(enemies.intersection(v['team'])) and (me in v['team'] or random.random()<.65)
   else:yes=bool((allies|{me}).intersection(v['team']))
   if v['rejects']==4:yes=good
  return 'approve',{'yes':yes}
 if phase=='mission' and me in v['team'] and not v['missionVoted']:
  return 'mission',{'yes':good or random.random()<(.35 if skill==0 else .15)}
 if phase=='assassin' and role=='刺客':
  candidates=[i for i in ids if i!=me and (not skill or i not in allies)]
  return 'assassin',{'target':random.choice(candidates)}
def tick(r,now):
 if r['phase'] not in ('team','approve','mission','assassin','lake'):return
 if now<r.get('_bot_next',0):return
 for p in r['players']:
  if not p.get('bot'):continue
  v=avalon.act(r,p,'state',{},False); move=decide(v,p['level'])
  if move:
   avalon.act(r,p,move[0],move[1],False);r['_bot_next']=now+random.uniform(1,2.5);return
