"""Original volcanic expedition Alpha. Uses PARTY WORLD authenticated room seats."""
import random, secrets
NODES=[(-4,4),(-2,3),(0,4),(2,3),(4,4),(-4,1),(-2,0),(0,1),(2,0),(4,1),(-3,-2),(-1,-2),(1,-2),(3,-2),(0,-4),(-5,2.7),(-4.6,-1.7),(-2.5,-3.5),(2.5,-3.5),(4.6,-1.7),(5,2.7)]
EDGES=[(0,1),(1,2),(2,3),(3,4),(0,5),(1,6),(2,7),(3,8),(4,9),(5,6),(6,7),(7,8),(8,9),(5,10),(6,11),(8,12),(9,13),(10,11),(11,14),(14,12),(12,13)]
DOCKS=(0,4)
CAVE=(6,10)
EDGES.append(CAVE)
EDGES.extend([(0,15),(15,5),(5,16),(16,10),(10,17),(17,14),(14,18),(18,13),(13,19),(19,9),(9,20),(20,4)])
BRIDGES=((11,14),(12,14))
LAVA_EDGES=((6,7),(7,8),(8,9),(5,6))
VALUES={n:3 if n==14 else 2 if n in (10,11,12,13,17,18) else 1 for n in range(len(NODES))}
GOAL=12
CARDS={'sprint':'衝刺','shield':'閃避','trap':'陷阱'}
ROLES={'scout':'斥候','appraiser':'鑑寶師','guard':'護衛','engineer':'工程師'}
DIFFICULTIES={'easy':'探險','normal':'標準','hard':'極限'}
RELICS={'altar':'古代祭壇','wind':'風之機關'}
def danger(round):return 1 if round<=2 else 2 if round<=5 else 3
def level(g,round):return max(1,min(3,danger(round)+{'easy':-1,'normal':0,'hard':1}[g.get('difficulty','normal')]))
def layout(g,rng=random):
 # Preserve the exact bundle distribution and total treasure value; only locations change.
 pool=[n for n in range(len(NODES)) if n not in DOCKS and n!=14]
 bundles=[(2 if n in (11,12) else 1,VALUES[n]) for n in TREASURE if n!=14]
 rng.shuffle(pool);rng.shuffle(bundles)
 g['treasures']={14:2};g['values']={14:3}
 for n,(count,value) in zip(pool,bundles):g['treasures'][n]=count;g['values'][n]=value
 g['relics']={str(n):kind for n,kind in zip(pool[len(bundles):],RELICS)}
def worth(g,n):return (g['dropped'].get(n) or [g['values'].get(n,0) if g['treasures'].get(n,0) else 0])[0]
def routes(g,n):
 result={n:[]};queue=[n]
 for u in queue:
  for v in legal(g,u):
   if v not in result:result[v]=result[u]+[v];queue.append(v)
 return result
def available(g,n):return bool(g['dropped'].get(n) or g['treasures'].get(n,0))
def can_ability(g,i):
 if g['ability_used'][i]:return False
 role=g['roles'][i];n=g['pos'][i]
 return (g['steps']<=3 if role=='scout' else bool(g['inventory'][i]) and g['inventory'][i][-1]<4 if role=='appraiser' else (not g['shield'][i] and g['steps']<=3) if role=='guard' else g['steps']<=3)
EVENTS={'calm':'一般噴發','quake':'地震・吊橋崩塌','lava':'岩漿流・道路封閉','double':'連續噴發','ash':'火山灰風暴','spring':'地熱暖流'}
def edge(a,b):return tuple(sorted((a,b)))
def blocked(g,a,b):return list(edge(a,b)) in g.get('blocked',[])
def legal(g,n):return [j for j in adjacent(n) if not blocked(g,n,j)]
def event_for_round(g,rng=random):
 # At most one closed route; the graph remains connected.
 tier=level(g,g['round']-1);g['eruption_danger']=tier
 kind=rng.choice((('calm','calm','quake','spring'),('calm','quake','lava','double','ash','spring'),('quake','lava','double','double','ash','ash'))[tier-1])
 g['hazard']=kind
 g['blocked']=[list(edge(*rng.choice(BRIDGES if kind=='quake' else LAVA_EDGES)))] if kind in ('quake','lava') else []
 g['wave']=1;g['pending_wave']=kind=='double';g['round_modifier']={'ash':-1,'spring':1}.get(kind,0)
 note(g,EVENTS[kind]+('：路線將封閉至下一輪噴發。' if g['blocked'] else '：下一輪全員行動力 −1。' if kind=='ash' else '：下一輪全員行動力 ＋1。' if kind=='spring' else '！'))
 return kind
TREASURE=(2,5,6,7,8,9,10,11,12,13,14,16,17,18,19)
def reset(r):
 r['phase']='lobby';r.pop('volcano',None)
 for p in r['players']:p['ready']=bool(p.get('bot'))
def begin(r,now,choose=False):
 ids=[p['id'] for p in r['players']]
 r['volcano']=dict(rev=0,round=1,turn=0,steps=3,pos={x:DOCKS[i%2] for i,x in enumerate(ids)},bag=dict.fromkeys(ids,0),score=dict.fromkeys(ids,0),treasures={n:(2 if n in (11,12,14) else 1) for n in TREASURE},log=['探險隊抵達火山島。'],event=None,last_eruption=None,lock_until=0,winners=[],deadline=now+60,next=now+1.2)
 g=r['volcano'];g.update(inventory={i:[] for i in ids},bag_value=dict.fromkeys(ids,0),values={n:VALUES[n] for n in TREASURE},cards={i:dict.fromkeys(CARDS,1) for i in ids},shield=dict.fromkeys(ids,False),traps={},blocked=[],hazard='calm',wave=1,pending_wave=False,goal=GOAL)
 roles=list(ROLES);random.shuffle(roles)
 g.update(roles=dict(zip(ids,roles)),ability_used=dict.fromkeys(ids,False),dropped={},stun=dict.fromkeys(ids,0),eruption_danger=1,difficulty='normal',round_modifier=0)
 layout(g)
 g.update(match_id=secrets.token_hex(8), hits=dict.fromkeys(ids,0), lost_value=dict.fromkeys(ids,0), collected=dict.fromkeys(ids,0), bank_runs=dict.fromkeys(ids,0), finish_reason=None)
 if choose:
  g['roles']={};g['selecting']=True;g['select_deadline']=now+35;g['log']=['請選擇探險家職業。']
  finish_selection(r,g,now)
 r['phase']='playing'
def finish_selection(r,g,now,force=False):
 if not g.get('selecting'):return
 humans=[p for p in r['players'] if not p.get('bot')]
 if not force and any(p['id'] not in g['roles'] for p in humans):return
 remaining=[role for role in ROLES if role not in g['roles'].values()];random.shuffle(remaining)
 for p in r['players']:
  if p['id'] not in g['roles']:g['roles'][p['id']]=remaining.pop()
 g['selecting']=False;g['eruption_danger']=level(g,1);g['deadline']=now+60;g['next']=now+1.2;g['rev']+=1;note(g,'探險隊抵達火山島！難度：'+DIFFICULTIES[g['difficulty']])
def note(g,msg):
 g['log']=(g['log']+[msg])[-30:]
def adjacent(n):
 return [b if a==n else a for a,b in EDGES if n in (a,b)]
# A bounded, server-authoritative rolling sphere on the same heightfield as the client.
# Values are in island world units; the graph is used only for legal pawn landing.
import math
BUMPER_ROCKS=[(-1.85,-2.85,.39),(1.88,-2.85,.39),(-3.05,-.65,.42),(3.05,-.65,.42),(.06,.02,.40),(-1.05,2.05,.35),(1.05,2.05,.35)]
DT=.04
BALL_R=.27
def elevation(x,y):
 d=math.hypot(x*.98,y*.9);edge=max(0,1-d/6.9);v=math.hypot(x*.9,(y+3.5)*.98)
 return max(.08,edge*.85+2.8*max(0,1-v/4.8)+.12*math.sin(x*2)*math.cos(y*2)-.7*max(0,1-v/.95))
def shore_radius(a):return 6.18+.22*math.sin(3*a+.5)+.19*math.cos(5*a-1)+.10*math.sin(9*a)
def landing(node,vx,vy,g):
 x,y=NODES[node];choices=legal(g,node)
 # Momentum chooses the most aligned neighbor; downhill breaks ties.
 def rank(n):
  a,b=NODES[n];dx,dy=a-x,b-y;dist=math.hypot(dx,dy)
  return (dx*vx+dy*vy)/(dist*max(.001,math.hypot(vx,vy)))+.2*(elevation(x,y)-elevation(a,b)), -n
 return max(choices,key=rank)
def roll(g,player_ids,seed):
 rng=random.Random(seed);ang=rng.uniform(-math.pi*.18,math.pi*1.18);x,y=NODES[14]
 tier=g.get("eruption_danger",1);speed=rng.uniform(3.0,4.1)+.35*(tier-1);vx,vy=math.cos(ang)*speed,math.sin(ang)*speed
 positions=dict(g['pos']);hit_ids=set();hits=[];bounces=[];samples=[];last_rock={}
 def record():
  samples.append([round(t*1000),round(x,3),round(y,3),round(elevation(x,y)+BALL_R,3)])
 def knock(pid,vx,vy,at,chain=False):
  if pid in hit_ids:return
  hit_ids.add(pid);n=positions[pid]
  if g.get('shield',{}).get(pid):
   hits.append(dict(id=pid,origin=n,dest=n,lost=0,at=at,chain=chain,shield=True));return
  dest=landing(n,vx,vy,g);positions[pid]=dest
  lost=min(1,g['bag'][pid]);hits.append(dict(id=pid,origin=n,dest=dest,lost=lost,at=at,chain=chain))
  # A displaced pawn can bump another pawn at the landing node. Each pawn hit at most once.
  dx=NODES[dest][0]-NODES[n][0];dy=NODES[dest][1]-NODES[n][1]
  for other in player_ids:
   if other not in hit_ids and positions[other]==dest:knock(other,dx,dy,at+180,True)
 t=0.;record()
 for frame in range(1,116):
  t=frame*DT
  gx=(elevation(x+.05,y)-elevation(x-.05,y))/.10;gy=(elevation(x,y+.05)-elevation(x,y-.05))/.10
  vx=(vx-5.2*gx*DT)*.989;vy=(vy-5.2*gy*DT)*.989
  speed=math.hypot(vx,vy)
  cap=5.7+.35*(tier-1)
  if speed>cap:vx*=cap/speed;vy*=cap/speed
  x+=vx*DT;y+=vy*DT
  for j,(rx,ry,rr) in enumerate(BUMPER_ROCKS):
   dx,dy=x-rx,y-ry;dist=math.hypot(dx,dy);radius=rr+BALL_R
   if dist<radius:
    if dist<1e-6:dx,dy=1.,0.;dist=1.
    nx,ny=dx/dist,dy/dist;dot=vx*nx+vy*ny
    x=rx+nx*(radius+.006);y=ry+ny*(radius+.006)
    if dot<0:
     vx-=1.65*dot*nx;vy-=1.65*dot*ny
     if t-last_rock.get(j,-99)>.15:bounces.append(dict(at=round(t*1000),x=round(x,3),y=round(y,3),rock=j));last_rock[j]=t
  for pid in player_ids:
   if pid in hit_ids:continue
   px,py=NODES[positions[pid]]
   if math.hypot(x-px,y-py)<.69:
    knock(pid,vx,vy,round(t*1000));vx*=.83;vy*=.83
  if frame%2==0:record()
  angle=math.atan2(y*.9,x)
  if math.hypot(x,y*.9)>shore_radius(angle)+.12 or (t>1.1 and math.hypot(vx,vy)<.19):
   if frame%2:record()
   break
 if samples[-1][0]!=round(t*1000):record()
 duration=max(samples[-1][0]+1450,max((h['at']+1250 for h in hits),default=0))
 return dict(samples=samples,hits=hits,bounces=bounces,duration=duration)
def erupt(r,g,now):
 ids=[p['id'] for p in r['players']];result=roll(g,ids,secrets.randbits(64))
 for h in result['hits']:
  i=h['id'];p=next(p for p in r['players'] if p['id']==i)
  if h.get('shield'):
   g['shield'][i]=False;note(g,p['name']+' 使用閃避抵擋撞擊！');continue
  g['pos'][i]=h['dest'];g['bag'][i]-=h['lost'];g.setdefault('hits',dict.fromkeys(ids,0))[i]+=1
  if h['lost']:
   inv=g['inventory'][i];value=inv.pop();g['bag_value'][i]-=value;h['value']=value
   g['dropped'].setdefault(h['origin'],[]).append(value);g.setdefault('lost_value',dict.fromkeys(ids,0))[i]+=value
  target=str(h['dest']);owner=g['traps'].get(target)
  if owner is not None and owner!=i:
   del g['traps'][target];h['trap']=True
   if r['players'][g['turn']]['id']==i:g['steps']=max(0,g['steps']-1)
   else:g['stun'][i]=1
   note(g,p['name']+' 撞入陷阱，下次行動少1步！')
  note(g,p['name']+(' 被連鎖撞飛！' if h['chain'] else ' 被火球撞飛！')+(' 遺失1件寶藏。' if h['lost'] else ''))
 if result['bounces']:note(g,'熔岩球撞擊岩石，改變了滾動方向。')
 note(g,'火山噴發！熔岩球沿地勢自由滾動。')
 event=dict(kind='eruption',rev=g['rev']+1,started=now,hazard=g['hazard'],wave=g['wave'],danger=g['eruption_danger'],edge=g['blocked'][0] if g['blocked'] else None,**result)
 g['event']=event;g['last_eruption']=event;g['lock_until']=now+result['duration']/1000
def step(r,p,a,d,now):
 g=r['volcano'];i=p['id'];n=g['pos'][i]
 if a=='volcano_move':
  target=d.get('target')
  if type(target) is not int or target not in legal(g,n) or g['steps']<=0:raise ValueError('只能移動到相鄰路線，且需剩餘步數')
  g['pos'][i]=target;g['steps']-=1;g['event']=dict(kind='move',id=i,origin=n,dest=target,rev=g['rev']+1)
  note(g,p['name']+' 移動。')
  owner=g['traps'].get(str(target))
  if owner is not None and owner!=i:
   del g['traps'][str(target)];g['steps']=max(0,g['steps']-1);g['event']['trap']=True;note(g,p['name']+' 踩中陷阱，額外消耗1步！')
 elif a=='volcano_collect':
  if g['steps']<=0 or not available(g,n):raise ValueError('此處沒有寶藏或步數不足')
  if g['dropped'].get(n):
   value=g['dropped'][n].pop(0)
   if not g['dropped'][n]:del g['dropped'][n]
  else:value=g['values'][n];g['treasures'][n]-=1
  g['collected'][i]+=1;g['bag'][i]+=1;g['inventory'][i].append(value);g['bag_value'][i]+=value;g['steps']-=1;g['event']=dict(kind='collect',id=i,value=value,rev=g['rev']+1);note(g,p['name']+' 收集寶藏（'+str(value)+'分）。')
 elif a=='volcano_bank':
  if n not in DOCKS or not g['bag'][i]:raise ValueError('請帶寶藏返回港口')
  value=g['bag_value'][i];g['bank_runs'][i]+=1;g['score'][i]+=value;g['bag'][i]=0;g['bag_value'][i]=0;g['inventory'][i]=[];g['event']=dict(kind='bank',id=i,value=value,rev=g['rev']+1);note(g,p['name']+' 安全存放 '+str(value)+' 分寶藏。')
 elif a=='volcano_card':
  card=d.get('card')
  if not isinstance(card,str) or not g['cards'][i].get(card):raise ValueError('此行動卡已使用或不存在')
  if card=='sprint':
   if g['steps']>3:raise ValueError('目前步數過多')
   g['steps']+=2
  elif card=='shield':
   if g['shield'][i]:raise ValueError('閃避已生效')
   g['shield'][i]=True
  elif card=='trap':
   if n in DOCKS or str(n) in g['traps']:raise ValueError('港口或已有陷阱的位置不能設置')
   g['traps'][str(n)]=i
  g['cards'][i][card]-=1;g['event']=dict(kind='card',card=card,id=i,node=n,rev=g['rev']+1);note(g,p['name']+' 使用【'+CARDS[card]+'】。')
 elif a=='volcano_relic':
  kind=g['relics'].get(str(n))
  if not kind or g['steps']<=0:raise ValueError('此處沒有可用機關或步數不足')
  del g['relics'][str(n)];g['steps']-=1
  if kind=='altar':g['collected'][i]+=1;g['inventory'][i].append(2);g['bag'][i]+=1;g['bag_value'][i]+=2
  else:g['steps']+=2
  g['event']=dict(kind='relic',relic=kind,id=i,node=n,rev=g['rev']+1);note(g,p['name']+' 啟動【'+RELICS[kind]+'】！')
 elif a=='volcano_ability':
  if not can_ability(g,i):raise ValueError('能力已用完或未符合條件')
  role=g['roles'][i]
  if role=='scout':g['steps']+=2
  elif role=='appraiser':g['inventory'][i][-1]+=1;g['bag_value'][i]+=1
  elif role=='guard':g['shield'][i]=True;g['steps']+=1
  else:
   g['blocked']=[e for e in g['blocked'] if n not in e];g['steps']+=1
  g['ability_used'][i]=True;g['event']=dict(kind='ability',role=role,id=i,node=n,rev=g['rev']+1);note(g,p['name']+' 發動【'+ROLES[role]+'】！')
 elif a=='volcano_end':
  g['turn']+=1;g['steps']=3+g.get('round_modifier',0);g['event']=None
  if g['turn']>=len(r['players']):
   g['turn']=0;g['round']+=1;event_for_round(g);g['steps']=3+g['round_modifier']
   if g['round']>8:g['pending_wave']=False
   erupt(r,g,now)
  upcoming=r['players'][g['turn']]['id'];g['steps']=max(0,g['steps']-g['stun'][upcoming]);g['stun'][upcoming]=0
  g['deadline']=max(now,g.get('lock_until',0))+60;g['next']=now+1.2
 else:raise ValueError('無效操作')
 if g.get('event') and g['event']['kind']!='eruption':g['event']['started']=now
 g['rev']+=1;g['next']=max(now+1.0,g.get('lock_until',0)+.25)
 if max(g['score'].values())>=GOAL or g['round']>8:
  g['finish_reason']='goal' if max(g['score'].values())>=GOAL else 'round_limit'
  g['winners']=[k for k,v in g['score'].items() if v==max(g['score'].values())];r['phase']='end';note(g,'探險結束！')
def tick(r,now):
 if r['phase']!='playing':return
 g=r['volcano']
 if g.get('selecting'):
  if now>=g['select_deadline']:finish_selection(r,g,now,True)
  return
 p=r['players'][g['turn']];i=p['id'];n=g['pos'][i]
 if now<g.get('lock_until',0):return
 if g.get('pending_wave'):
  g['pending_wave']=False;g['wave']=2;erupt(r,g,now);g['rev']+=1;g['deadline']=g['lock_until']+60;g['next']=g['lock_until']+.25;return
 if g.get('last_eruption') and now>=g.get('lock_until',0):
  g['shield']=dict.fromkeys(g['shield'],False)
  g['last_eruption']=None
  if g.get('event',{} ) and g['event'].get('kind')=='eruption':g['event']=None
 if now>=g['deadline']:step(r,p,'volcano_end',{},now);return
 if not p.get('bot') or now<g['next']:return
 role=g['roles'][i]
 if can_ability(g,i) and ((role=='scout' and g['steps']==0) or role=='appraiser' or (role=='guard' and g['bag_value'][i]>=2 and n not in DOCKS) or (role=='engineer' and (any(n in e for e in g['blocked']) or (g['steps']==0 and (n not in DOCKS or not g['bag'][i]))))):a,d='volcano_ability',{}
 elif n in DOCKS and g['bag'][i]:a,d='volcano_bank',{}
 elif g['cards'][i]['shield'] and not g['shield'][i] and n not in DOCKS and g['bag_value'][i]>=2:a,d='volcano_card',{'card':'shield'}
 elif g['steps']==0 and g['cards'][i]['sprint']:a,d='volcano_card',{'card':'sprint'}
 elif g['steps']<=0:a,d='volcano_end',{}
 elif str(n) in g['relics'] and (g['relics'][str(n)]=='wind' or g['bag'][i]<2):a,d='volcano_relic',{}
 elif available(g,n) and g['bag'][i]<2 and (g['bag_value'][i]<4 and (g['round']<8 or not g['bag'][i])):a,d='volcano_collect',{}
 else:
  path=routes(g,n);dock=min(DOCKS,key=lambda d:len(path[d]));home=len(path[dock])
  resources=[t for t in path if t!=n and (available(g,t) or str(t) in g['relics'])]
  retreat=g['bag'][i]>0 and (g['bag'][i]>=2 or g['bag_value'][i]>=4 or g['round']>=8 or (g['round']>=6 and home>=g['steps']) or g['score'][i]+g['bag_value'][i]>=GOAL)
  if retreat or not resources:target=dock
  else:
   dock_paths=[routes(g,d) for d in DOCKS]
   def rank(t):
    value=max(worth(g,t),2 if str(t) in g['relics'] else 0)
    return (value*1.5-len(path[t])*1.2- .25*min(len(dp[t]) for dp in dock_paths),-len(path[t]),-t)
   target=max(resources,key=rank)
  route=path[target]
  a,d=('volcano_move',{'target':route[0]}) if route else ('volcano_end',{})
 step(r,p,a,d,now)
def act(r,p,a,d,host,code,now):
 ps=r['players']
 # Apply a pending second wave before accepting any player action at the boundary.
 if r['phase']=='playing' and r['volcano'].get('last_eruption') and now>=r['volcano'].get('lock_until',0):tick(r,now)
 phase=r['phase']
 allowed=('create','join','state','ready','seat_limit','settings','bot_add','bot_fill','bot_remove','kick','transfer_host','start','leave','end_game','restart_game','volcano_move','volcano_collect','volcano_bank','volcano_end','volcano_card','volcano_ability','volcano_role','volcano_difficulty','volcano_relic')
 if a not in allowed:raise ValueError('不支援的操作')
 if a=='leave':
  if phase!='lobby':reset(r)
  ps.remove(p)
  if not any(not q.get('bot') for q in ps):ps.clear()
  elif ps[0].get('bot'):
   q=next(q for q in ps if not q.get('bot'));ps.remove(q);ps.insert(0,q)
  return {'left':True}
 if a in ('end_game','restart_game'):
  if not host:raise ValueError('只有房主可以管理遊戲')
  reset(r)
 elif a in ('ready','seat_limit','settings','bot_add','bot_fill','bot_remove','kick','transfer_host','start'):
  if phase!='lobby':raise ValueError('只能於等待房操作')
  if a=='ready':p['ready']=bool(d.get('ready'))
  else:
   if not host:raise ValueError('只有房主可以設定')
   if a=='start':
    if len(ps)<2 or any(q is not p and not q.get('bot') and not q.get('ready') for q in ps):raise ValueError('至少兩人且所有玩家準備後才可開始')
    begin(r,now,choose=True)
   elif a in ('settings','seat_limit'):
    cap=d.get('capacity',r['capacity'])
    if type(cap) is not int or not max(2,len(ps))<=cap<=4:raise ValueError('人數上限不合法')
    r['capacity']=cap
    if 'roomName' in d and str(d['roomName']).strip():r['name']=str(d['roomName']).strip()[:40]
    for q in ps:
     if q is not p and not q.get('bot'):q['ready']=False
   elif a in ('bot_add','bot_fill'):
    count=r['capacity']-len(ps) if a=='bot_fill' else min(1,r['capacity']-len(ps))
    for _ in range(count):
     ps.append(dict(id=secrets.token_hex(5),token=secrets.token_urlsafe(24),name='電腦 '+str(len(ps)),bot=True,ready=True,alive=True,avatar='',seen=now,wins=0,games=0,role='',word=''))
   elif a in ('kick','bot_remove','transfer_host'):
    q=next((q for q in ps if q['id']==d.get('target') and q is not p),None)
    if not q or (a=='bot_remove' and not q.get('bot')) or (a=='transfer_host' and q.get('bot')):raise ValueError('無效座位')
    ps.remove(q)
    if a=='transfer_host':ps.insert(0,q)
 elif a=='volcano_difficulty':
  if phase!='playing' or not host:raise ValueError('只有房主可在選角時調整難度')
  g=r['volcano'];mode=d.get('difficulty')
  if d.get('match_id')!=g.get('match_id'):raise ValueError('對局已更新，請重新同步')
  if not g.get('selecting') or g['roles'] or now>=g['select_deadline']:raise ValueError('難度已鎖定')
  if not isinstance(mode,str) or mode not in DIFFICULTIES:raise ValueError('不支援此難度')
  if mode!=g['difficulty']:
   g['difficulty']=mode;g['eruption_danger']=level(g,1);g['rev']+=1;note(g,'房主調整難度：'+DIFFICULTIES[mode])
 elif a=='volcano_role':
  if phase!='playing':raise ValueError('遊戲尚未開始')
  g=r['volcano'];role=d.get('role');i=p['id']
  if d.get('match_id')!=g.get('match_id'):raise ValueError('對局已更新，請重新同步')
  if not g.get('selecting'):raise ValueError('職業選擇已結束')
  if now>=g['select_deadline']:
   finish_selection(r,g,now,True);raise ValueError('選擇已逾時')
  if i in g['roles']:raise ValueError('你已選定職業')
  if not isinstance(role,str) or role not in ROLES or role in g['roles'].values():raise ValueError('此職業已被選擇或不存在')
  g['roles'][i]=role;g['rev']+=1;note(g,p['name']+' 選擇【'+ROLES[role]+'】。');finish_selection(r,g,now)
 elif a.startswith('volcano_'):
  if phase!='playing':raise ValueError('遊戲尚未開始或已結束')
  g=r['volcano']
  if g.get('selecting'):raise ValueError('請先完成職業選擇')
  if d.get('match_id')!=g.get('match_id'):raise ValueError('對局已更新，請重新同步')
  if ps[g['turn']] is not p or type(d.get('rev')) is not int or d['rev']!=g['rev']:raise ValueError('回合已更新，請重新選擇')
  if now<g.get('lock_until',0):raise ValueError('火山噴發中，請等待火球停止')
  if now>=g['deadline']:raise ValueError('回合已逾時')
  step(r,p,a,d,now)
 return dict(game='volcano',serverNow=now,code=code,token=p['token'],name=r['name'],capacity=r['capacity'],phase=r['phase'],host=ps[0] is p,me=p['id'],private=bool(r['password']),players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar',''),ready=bool(q.get('ready')),bot=bool(q.get('bot')),online=bool(q.get('bot') or now-q.get('seen',0)<30)) for q in ps],volcano=r.get('volcano'))



