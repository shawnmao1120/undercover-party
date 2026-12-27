"""Original volcanic expedition Alpha. Uses PARTY WORLD authenticated room seats."""
import random, secrets
import copy, hashlib, json, re, threading
from functools import wraps

# Shared per-room serialisation for HTTP handlers and the background tick.
_ROOM_LOCKS=tuple(threading.RLock() for _ in range(128))
def room_guard(fn):
 @wraps(fn)
 def guarded(r,*args,**kwargs):
  with _ROOM_LOCKS[(id(r)>>4)%len(_ROOM_LOCKS)]:
   return fn(r,*args,**kwargs)
 return guarded

SYNC_VERSION=12
BUILD_VERSION="1.2-final"

def room_now(r,now):
 # Server timestamps captured before acquiring a room lock can arrive out of order.
 # Keep authoritative deadlines and event starts monotonic within this room.
 now=max(now,r.get("_volcano_now",now));r["_volcano_now"]=now
 return now
REQUEST_ID=re.compile(r"[A-Za-z0-9_-]{8,80}\Z")
# Retain successful AND rejected actions throughout the entire match.
# A single seat cannot evict other players' acknowledgement history. A normal
# 10-round expedition uses far fewer than 512 user mutations per seat.
RECEIPT_LIMIT_PER_SEAT=512

NODES=[[-4, 4], [-2, 3], [0, 4], [2, 3], [4, 4], [-4, 1], [-2, 0], [0, 1], [2, 0], [4, 1], [-3, -2], [-1, -2], [1, -2], [3, -2], [0, -4], [-5, 2.7], [-4.6, -1.7], [-2.5, -3.5], [2.5, -3.5], [4.6, -1.7], [5, 2.7], [-3.0, 3.5], [-1.0, 3.5], [1.0, 3.5], [3.0, 3.5], [-4.0, 2.5], [-2.0, 1.5], [0.0, 2.5], [2.0, 1.5], [4.0, 2.5], [-3.0, 0.5], [-1.0, 0.5], [1.0, 0.5], [3.0, 0.5], [-3.5, -0.5], [-1.5, -1.0], [1.5, -1.0], [3.5, -0.5], [-2.0, -2.0], [-0.5, -3.0], [0.5, -3.0], [2.0, -2.0], [-4.5, 3.35], [-4.5, 1.85], [-4.3, -0.35], [-3.8, -1.85], [-2.75, -2.75], [-1.25, -3.75], [1.25, -3.75], [2.75, -2.75], [3.8, -1.85], [4.3, -0.35], [4.5, 1.85], [4.5, 3.35], [-3.0, 2.0], [-1.0, 2.0], [1.0, 2.0], [3.0, 2.0], [-2.5, -0.75], [2.5, -0.75], [-5.85, 4.1], [5.85, 4.1], [-5.9, -2.65], [5.9, -2.65]]
EDGES=[(0, 21), (21, 1), (1, 22), (22, 2), (2, 23), (23, 3), (3, 24), (24, 4), (0, 25), (25, 5), (1, 26), (26, 6), (2, 27), (27, 7), (3, 28), (28, 8), (4, 29), (29, 9), (5, 30), (30, 6), (6, 31), (31, 7), (7, 32), (32, 8), (8, 33), (33, 9), (5, 34), (34, 10), (6, 35), (35, 11), (8, 36), (36, 12), (9, 37), (37, 13), (10, 38), (38, 11), (11, 39), (39, 14), (14, 40), (40, 12), (12, 41), (41, 13), (6, 10), (0, 42), (42, 15), (15, 43), (43, 5), (5, 44), (44, 16), (16, 45), (45, 10), (10, 46), (46, 17), (17, 47), (47, 14), (14, 48), (48, 18), (18, 49), (49, 13), (13, 50), (50, 19), (19, 51), (51, 9), (9, 52), (52, 20), (20, 53), (53, 4), (54, 21), (54, 30), (55, 22), (55, 31), (56, 23), (56, 32), (57, 24), (57, 33), (58, 30), (58, 38), (59, 33), (59, 41), (0, 60), (60, 15), (4, 61), (61, 20), (16, 62), (62, 17), (19, 63), (63, 18), (11, 17), (12, 18), (5, 16), (9, 19)]
DOCKS=(0,4)
CAVES=((6, 10), (11, 17), (12, 18), (5, 16), (9, 19))
BRIDGES=((11, 39), (39, 14), (14, 40), (40, 12), (0, 60), (4, 61))
LAVA_EDGES=((5, 30), (30, 6), (6, 31), (31, 7), (7, 32), (32, 8), (8, 33), (33, 9))
VALUES={n:3 if n==14 else 2 if n in (10,11,12,13,17,18,21,22,25,26,28,29) else 1 for n in range(len(NODES))}
GOAL=12
MAX_ROUNDS=10
BASE_STEPS=5
MAP_VERSION='terraces-2cards'
INTERACTION_MS={'collect':1100,'bank':1500,'altar':1400,'wind':1200,'card':1150,'ability':1250}
CARDS={'sprint':'衝刺','shield':'閃避','trap':'陷阱'}
ROLES={'scout':'斥候','appraiser':'鑑寶師','guard':'護衛','engineer':'工程師'}
DIFFICULTIES={'easy':'探險','normal':'標準','hard':'極限'}
RELICS={'altar':'古代祭壇','wind':'風之機關'}
def danger(round):return 1 if round<=3 else 2 if round<=7 else 3
def level(g,round):return max(1,min(3,danger(round)+{'easy':-1,'normal':0,'hard':1}[g.get('difficulty','normal')]))
def layout(g,rng=random):
 # Equal early resources on both coasts; inland remains randomly selected.
 pool=[n for n in range(len(NODES)) if n not in DOCKS and n!=14]
 dp=[routes(g,d) for d in DOCKS]
 coastal=[[],[]];inland=[[],[]]
 for n in pool:
  ds=[len(p[n]) for p in dp]
  group=coastal if min(ds)<=3 else inland
  side=0 if ds[0]<ds[1] else 1 if ds[1]<ds[0] else rng.randrange(2)
  group[side].append(n)
 for group in coastal+inland:rng.shuffle(group)
 g['treasures']={14:2};g['values']={14:3};chosen=[]
 # Guarantee the first two resource sites at equal access bands on both
 # shores. A crowded starting shore receives two additional 2-point sites.
 # The inland reward distribution and fixed summit core remain independent.
 extra=rng.randrange(2)
 population=[sum(pos==dock for pos in g.get('pos',{}).values()) for dock in DOCKS]
 for side in range(2):
  coast=coastal[side]
  first=next(n for n in coast if len(dp[side][n])==1);coast.remove(first)
  second=next(n for n in coast if len(dp[side][n])==2);coast.remove(second)
  near=[first,second]
  if population[side]>1:
   extra_sites=[n for n in coast if len(dp[side][n])<=2][:2]
   for n in extra_sites:coast.remove(n)
  else:extra_sites=[]
  for j,n in enumerate(near+coast[:4]):
   chosen.append(n);g['treasures'][n]=2 if j==0 else 1;g['values'][n]=2 if j==1 else 1
  for n in extra_sites:
   chosen.append(n);g['treasures'][n]=1;g['values'][n]=2
  for j,n in enumerate(inland[side][:7]):
   chosen.append(n);g['treasures'][n]=2 if j==0 else 1;g['values'][n]=2 if j<3+(side==extra) else 1
 rest=[n for n in pool if n not in chosen]
 # Place one altar and one wind mechanism on each side, if possible.
 for side in range(2):
  local=[n for n in rest if len(dp[side][n])<=len(dp[1-side][n])]
  rng.shuffle(local);pick=local[:2]
  if len(pick)<2:pick+=( [n for n in rest if n not in pick])[:2-len(pick)]
  if side==0:g['relics']={}
  for n,kind in zip(pick,('altar','wind')):
   g['relics'][str(n)]=kind;rest.remove(n)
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
 return (g['steps']<=BASE_STEPS if role=='scout' else bool(g['inventory'][i]) and g['inventory'][i][-1]<4 if role=='appraiser' else (not g['shield'][i] and g['steps']<=BASE_STEPS) if role=='guard' else g['steps']<=BASE_STEPS)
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
def room_host(r):
 return next((q for q in r['players'] if not q.get('bot')),None)
def reset_ready(r):
 for q in r['players']:q['ready']=bool(q.get('bot'))
def reset(r):
 r.pop('_volcano_receipts',None)
 r['phase']='lobby';r.pop('volcano',None)
 # Explicitly departed seats only survive as AI in the current match.
 r['players'][:]=[q for q in r['players'] if not q.get('takeover')]
 host=room_host(r)
 if host is not None:
  r['players'].remove(host);r['players'].insert(0,host)
 reset_ready(r)
def begin(r,now,choose=False):
 now=room_now(r,now)
 r.pop('_volcano_receipts',None)
 ids=[p['id'] for p in r['players']]
 # Starting harbor allocation and first player are independent lotteries.
 # Keep the actual room seat order/addressing intact.
 harbor_ids=ids[:];random.shuffle(harbor_ids);offset=random.randrange(2)
 first=random.randrange(len(ids))
 r['volcano']=dict(rev=0,round=1,turn=first,initial_start=first,round_start=first,round_done=0,goal_pending=False,goal_trigger=None,steps=BASE_STEPS,pos={x:DOCKS[(i+offset)%2] for i,x in enumerate(harbor_ids)},bag=dict.fromkeys(ids,0),score=dict.fromkeys(ids,0),treasures={},log=['探險隊抵達火山島。'],event=None,last_eruption=None,lock_until=0,last_move=None,move_until=0,last_interaction=None,interaction_until=0,winners=[],deadline=now+60,next=now+1.2)
 g=r['volcano'];g.update(inventory={i:[] for i in ids},bag_value=dict.fromkeys(ids,0),values={},cards={i:dict.fromkeys(CARDS,1) for i in ids},shield=dict.fromkeys(ids,False),guard_protection=dict.fromkeys(ids,False),traps={},blocked=[],hazard='calm',wave=1,pending_wave=False,goal=GOAL)
 roles=list(ROLES);random.shuffle(roles)
 g.update(roles=dict(zip(ids,roles)),ability_used=dict.fromkeys(ids,False),dropped={},stun=dict.fromkeys(ids,0),eruption_danger=1,difficulty='normal',round_modifier=0)
 layout(g)
 g.update(map_version=MAP_VERSION,max_rounds=MAX_ROUNDS,base_steps=BASE_STEPS,match_id=secrets.token_hex(8), hits=dict.fromkeys(ids,0), lost_value=dict.fromkeys(ids,0), collected=dict.fromkeys(ids,0), bank_runs=dict.fromkeys(ids,0), finish_reason=None)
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
  if p['id'] not in g['roles']:
   g['roles'][p['id']]=remaining.pop()
   if force and not p.get('bot'):note(g,p['name']+' 選角時間到，自動分配【'+ROLES[g['roles'][p['id']]]+'】。')
 g['selecting']=False;g['eruption_danger']=level(g,1);g['deadline']=now+60;g['next']=now+1.2;g['rev']+=1;note(g,'探險隊抵達火山島！難度：'+DIFFICULTIES[g['difficulty']]);note(g,'本輪先手：'+r['players'][g['turn']]['name']+'。每輪輪替先手。')
def note(g,msg):
 g['log']=(g['log']+[msg])[-30:]
def adjacent(n):
 return [b if a==n else a for a,b in EDGES if n in (a,b)]
# A bounded, server-authoritative rolling sphere on the same heightfield as the client.
# Values are in island world units; the graph is used only for legal pawn landing.
import math
BUMPER_ROCKS=[[-1.85, -2.85, 0.39], [1.88, -2.85, 0.39], [0.06, 0.02, 0.4], [-3.5, -3, 0.25], [3.6, -3, 0.25], [-0.55, 2.15, 0.23], [0.55, 2.15, 0.23], [-4.8, -0.25, 0.25], [4.8, -0.25, 0.25], [0, 5.0, 0.32], [-0.1, -2.7, 0.22], [-2.5, 4.7, 0.27], [2.7, 4.6, 0.27]]
DT=.04
BALL_R=.27
IGNITION_MS=650
HIT_RECOVERY_MS=1100
ROLL_RECOVERY_MS=1000
def smoothstep(a,b,x):
 t=max(0.,min(1.,(x-a)/(b-a)))
 return t*t*(3-2*t)
def elevation(x,y):
 # Shared original terraced heightfield: coastline, forest benches,
 # basalt shelves and crater rim. Smooth shoulders keep ball motion stable.
 d=math.hypot(x*.98,y*.9)
 v=math.hypot(x*.88,(y+3.5)*.98)
 base=.10+.48*max(0,1-d/7.8)
 coast=.64*(1-smoothstep(4.9,6.3,v))
 forest=1.02*(1-smoothstep(3.15,4.55,v))
 summit=1.44*(1-smoothstep(1.25,2.75,v))
 crown=.62*max(0,1-v/3.5)
 crater=.49*max(0,1-v/.85)
 return max(.08,base+coast+forest+summit+crown-crater+.045*math.sin(x*2)*math.cos(y*2))
def move_profile(a,b):
 dh=elevation(*NODES[b])-elevation(*NODES[a])
 if edge(a,b) in {edge(*e) for e in CAVES}:kind='cave'
 elif edge(a,b) in {edge(*e) for e in BRIDGES}:kind='bridge'
 elif abs(dh)>.75:kind='stairs_up' if dh>0 else 'stairs_down'
 elif abs(dh)>.22:kind='slope_up' if dh>0 else 'slope_down'
 else:kind='trail'
 return kind,{'cave':1100,'bridge':1050,'stairs_up':1200,'stairs_down':1100,'slope_up':1000,'slope_down':950,'trail':820}[kind]
def shore_radius(a):return 7.18+.22*math.sin(3*a+.5)+.19*math.cos(5*a-1)+.10*math.sin(9*a)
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
 def knock(pid,vx,vy,at,chain=False,visual_at=None):
  visual_at=at if visual_at is None else visual_at
  if pid in hit_ids:return
  hit_ids.add(pid);n=positions[pid]
  if g.get('shield',{}).get(pid):
   hits.append(dict(id=pid,origin=n,dest=n,lost=0,at=at,visual_at=visual_at,chain=chain,shield=True));return
  dest=landing(n,vx,vy,g);positions[pid]=dest
  lost=min(1,g['bag'][pid]);hits.append(dict(id=pid,origin=n,dest=dest,lost=lost,at=at,visual_at=visual_at,chain=chain))
  # A displaced pawn can bump another pawn at the landing node. Each pawn hit at most once.
  dx=NODES[dest][0]-NODES[n][0];dy=NODES[dest][1]-NODES[n][1]
  for other in player_ids:
   if other not in hit_ids and positions[other]==dest:knock(other,dx,dy,at+180,True,visual_at+650)
 t=0.;stop='settled';record()
 for frame in range(1,151):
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
   if math.hypot(x-px,y-py)<.52:
    knock(pid,vx,vy,round(t*1000));vx*=.83;vy*=.83
  if frame%2==0:record()
  angle=math.atan2(y*.9,x)
  coast=math.hypot(x,y*.9)>shore_radius(angle)+.12
  if coast or (t>1.1 and math.hypot(vx,vy)<.19):
   stop='water' if coast else 'settled'
   if frame%2:record()
   break
 if samples[-1][0]!=round(t*1000):record()
 duration=IGNITION_MS+max(samples[-1][0]+ROLL_RECOVERY_MS,max((h['visual_at']+HIT_RECOVERY_MS for h in hits),default=0))
 return dict(samples=samples,hits=hits,bounces=bounces,duration=duration,ignition_ms=IGNITION_MS,stop=stop)
def erupt(r,g,now):
 ids=[p['id'] for p in r['players']];result=roll(g,ids,secrets.randbits(64))
 for h in result['hits']:
  i=h['id'];p=next(p for p in r['players'] if p['id']==i)
  if h.get('shield'):
   g['shield'][i]=False;g.get('guard_protection',{}).pop(i,None);note(g,p['name']+' 使用閃避抵擋撞擊！');continue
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
  mode,duration=move_profile(n,target)
  g['pos'][i]=target;g['steps']-=1;g['event']=dict(kind='move',id=i,origin=n,dest=target,rev=g['rev']+1,mode=mode,duration=duration,started=now)
  g['last_move']=g['event'];g['move_until']=now+duration/1000
  note(g,p['name']+' 移動。')
  owner=g['traps'].get(str(target))
  if owner is not None and owner!=i:
   del g['traps'][str(target)];g['steps']=max(0,g['steps']-1);g['event']['trap']=True;note(g,p['name']+' 踩中陷阱，額外消耗1步！')
 elif a=='volcano_collect':
  if g['steps']<=0 or not available(g,n):raise ValueError('此處沒有寶藏或步數不足')
  source='dropped' if g['dropped'].get(n) else 'treasure'
  if source=='dropped':
   value=g['dropped'][n].pop(0)
   if not g['dropped'][n]:del g['dropped'][n]
  else:value=g['values'][n];g['treasures'][n]-=1
  g['collected'][i]+=1;g['bag'][i]+=1;g['inventory'][i].append(value);g['bag_value'][i]+=value;g['steps']-=1;g['event']=dict(kind='collect',id=i,node=n,value=value,source=source,bag_value=g['bag_value'][i],rev=g['rev']+1);note(g,p['name']+' 收集寶藏（'+str(value)+'分）。')
 elif a=='volcano_bank':
  if n not in DOCKS or not g['bag'][i]:raise ValueError('請帶寶藏返回港口')
  value=g['bag_value'][i];items=g['bag'][i];bank_values=list(g['inventory'][i]);g['bank_runs'][i]+=1;g['score'][i]+=value;g['bag'][i]=0;g['bag_value'][i]=0;g['inventory'][i]=[];g['event']=dict(kind='bank',id=i,node=n,value=value,items=items,values=bank_values,score=g['score'][i],rev=g['rev']+1);note(g,p['name']+' 安全存放 '+str(value)+' 分寶藏。')
 elif a=='volcano_card':
  card=d.get('card')
  if not isinstance(card,str) or not g['cards'][i].get(card):raise ValueError('此行動卡已使用或不存在')
  if card=='sprint':
   if g['steps']>BASE_STEPS:raise ValueError('目前步數過多')
   g['steps']+=2
  elif card=='shield':
   if g['shield'][i]:raise ValueError('閃避已生效')
   g['shield'][i]=True
  elif card=='trap':
   if n in DOCKS or str(n) in g['traps']:raise ValueError('港口或已有陷阱的位置不能設置')
   g['traps'][str(n)]=i
  g['cards'][i][card]-=1;g['event']=dict(kind='card',card=card,id=i,node=n,steps_delta=2 if card=='sprint' else 0,remaining=g['cards'][i][card],rev=g['rev']+1);note(g,p['name']+' 使用【'+CARDS[card]+'】。')
 elif a=='volcano_relic':
  kind=g['relics'].get(str(n))
  if not kind or g['steps']<=0:raise ValueError('此處沒有可用機關或步數不足')
  del g['relics'][str(n)];g['steps']-=1
  if kind=='altar':g['collected'][i]+=1;g['inventory'][i].append(2);g['bag'][i]+=1;g['bag_value'][i]+=2
  else:g['steps']+=2
  g['event']=dict(kind='relic',relic=kind,id=i,node=n,value=2 if kind=='altar' else 0,steps_delta=1 if kind=='wind' else -1,bag_value=g['bag_value'][i],rev=g['rev']+1);note(g,p['name']+' 啟動【'+RELICS[kind]+'】！')
 elif a=='volcano_ability':
  if not can_ability(g,i):raise ValueError('能力已用完或未符合條件')
  role=g['roles'][i];repaired=sum(n in e for e in g['blocked']) if role=='engineer' else 0
  disarmed=[key for key,owner in g['traps'].items() if owner!=i and int(key) in [n]+adjacent(n)] if role=='engineer' else []
  delta=2 if role=='scout' or (role=='engineer' and (repaired or disarmed)) else 0 if role=='appraiser' else 1
  if role=='scout':g['steps']+=2
  elif role=='appraiser':g['inventory'][i][-1]+=1;g['bag_value'][i]+=1
  elif role=='guard':g['shield'][i]=True;g.setdefault('guard_protection',{})[i]=True;g['steps']+=1
  else:
   g['blocked']=[e for e in g['blocked'] if n not in e]
   for key in disarmed:del g['traps'][key]
   g['steps']+=delta
  g['ability_used'][i]=True;g['event']=dict(kind='ability',role=role,id=i,node=n,steps_delta=delta,disarmed=len(disarmed),value=g['inventory'][i][-1] if role=='appraiser' else 0,repaired=repaired,rev=g['rev']+1);note(g,p['name']+' 發動【'+ROLES[role]+'】！')
 elif a=='volcano_end':
  count=len(r['players']);start=g.get('round_start',0)
  done=g.get('round_done',(g['turn']-start)%count)+1
  g['event']=None
  if done>=count and (g.get('goal_pending') or max(g['score'].values())>=g.get('goal',GOAL)):
   # A threshold reached during this round grants every seat the same number
   # of turns. No extra eruption after the final player's completed turn.
   g['round_done']=count;g['steps']=0;finish_match(r,g,'goal')
  else:
   g['steps']=BASE_STEPS+g.get('round_modifier',0)
   if done>=count:
    g['round_done']=0;g['round_start']=(start+1)%count;g['turn']=g['round_start']
    g['round']+=1;event_for_round(g);g['steps']=BASE_STEPS+g['round_modifier']
    if g['round']>MAX_ROUNDS:g['pending_wave']=False
    else:note(g,'下一輪先手：'+r['players'][g['turn']]['name']+'。')
    erupt(r,g,now)
   else:
    g['round_done']=done;g['turn']=(g['turn']+1)%count
   upcoming=r['players'][g['turn']]['id'];g['steps']=max(0,g['steps']-g['stun'][upcoming]);g['stun'][upcoming]=0
   g['deadline']=max(now,g.get('lock_until',0))+60;g['next']=now+1.2
 else:raise ValueError('無效操作')
 if g.get('event') and g['event']['kind']!='eruption':g['event']['started']=now
 e=g.get('event')
 if e and e['kind'] in ('collect','bank','relic','card','ability'):
  e['duration']=INTERACTION_MS[e.get('relic',e['kind'])]
  g['last_interaction']=e
  g['interaction_until']=now+e['duration']/1000
 g['rev']+=1;g['next']=max(now+1.0,g.get('lock_until',0)+.25,g.get('move_until',0)+.15,g.get('interaction_until',0)+.15)
 if r['phase']=='playing':
  if max(g['score'].values())>=g.get('goal',GOAL) and not g.get('goal_pending'):
   g['goal_pending']=True;g['goal_trigger']=i
   note(g,p['name']+' 達成目標！本輪為最終輪；所有玩家完成後結算。')
  if g['round']>MAX_ROUNDS:finish_match(r,g,'round_limit')
def finish_match(r,g,reason):
 g['finish_reason']=reason
 g['winners']=[k for k,v in g['score'].items() if v==max(g['score'].values())]
 r['phase']='end';note(g,'探險結束！')
@room_guard
def tick(r,now):
 if r['phase'] not in ('playing','end') or not r.get('volcano') or not r['players']:return
 now=room_now(r,now)
 g=r['volcano']
 if g.get('selecting'):
  if now>=g['select_deadline']:finish_selection(r,g,now,True)
  return
 p=r['players'][g['turn']];i=p['id'];n=g['pos'][i]
 if now<max(g.get('lock_until',0),g.get('move_until',0),g.get('interaction_until',0)):return
 if r['phase']=='playing' and g.get('pending_wave'):
  g['pending_wave']=False;g['wave']=2;erupt(r,g,now);g['rev']+=1;g['deadline']=g['lock_until']+60;g['next']=g['lock_until']+.25;return
 if g.get('last_eruption') and now>=g.get('lock_until',0):
  g['shield']={i:bool(g.get('guard_protection',{}).get(i) and protected) for i,protected in g['shield'].items()}
  g['last_eruption']=None
  if g.get('event',{} ) and g['event'].get('kind')=='eruption':g['event']=None
  g['rev']+=1
 if r['phase']=='end':return
 if now>=g['deadline']:
  note(g,p['name']+' 行動時間到，自動結束回合。');step(r,p,'volcano_end',{},now);return
 if not p.get('bot') or now<g['next']:return
 a,d=bot_action(r,g,p)
 step(r,p,a,d,now)

# Alpha 7: bounded public-information turn search. No future eruption seed,
# private forecast, hidden advantage or extra action points. Replan after each
# authoritative action. Rules, animation durations and multiplayer API unchanged.
from dataclasses import dataclass, replace
from functools import lru_cache
from collections import deque
import heapq

# Same sampled tile risk estimates displayed to human players (percent).
_AI_RISK = ((3, 2, 1, 2, 4, 4, 5, 0, 8, 9, 0, 12, 18, 0, 100, 5, 0, 8, 8, 0, 6, 1, 1, 1, 4, 4, 2, 0, 5, 7, 8, 2, 2, 9, 1, 8, 11, 5, 4, 24, 30, 9, 4, 5, 1, 0, 0, 22, 24, 0, 0, 1, 8, 6, 4, 2, 1, 6, 7, 12, 2, 6, 0, 0), (3, 2, 0, 2, 5, 6, 6, 0, 7, 5, 0, 13, 14, 0, 100, 5, 0, 11, 6, 0, 4, 2, 0, 0, 5, 4, 3, 0, 6, 5, 8, 2, 3, 4, 2, 8, 10, 3, 5, 26, 24, 4, 4, 6, 1, 0, 0, 29, 25, 0, 0, 0, 5, 5, 3, 1, 1, 5, 9, 7, 3, 3, 0, 0), (3, 2, 1, 4, 5, 8, 6, 0, 10, 4, 0, 16, 16, 0, 100, 7, 0, 9, 8, 0, 3, 1, 1, 1, 8, 5, 3, 0, 8, 6, 10, 2, 2, 5, 3, 11, 12, 2, 7, 26, 27, 4, 4, 8, 1, 0, 0, 25, 24, 0, 0, 1, 4, 5, 3, 1, 1, 8, 12, 5, 5, 3, 0, 0))

# Lower budgets deliberately make beginner opponents less forward-looking.
_AI_STYLES = {
 'easy':   (9, 8, .55, .66, .43),
 'normal': (13, 15, .95, .82, .46),
 'hard':   (17, 26, 1.20, .90, .50),
}
_AI_ACTIONS = ('volcano_move','volcano_collect','volcano_bank','volcano_relic','volcano_card','volcano_ability')

@dataclass(frozen=True, slots=True)
class _AIState:
 node:int
 steps:int
 cargo:tuple
 banked:int
 taken:tuple
 used_relics:int
 sprint:bool
 ability:bool
 shield:bool
 blocked:tuple
 cleared:int

@lru_cache(maxsize=32)
def _ai_graph(blocked_edges):
 closed=set(blocked_edges)
 adj=[[] for _ in NODES]
 for a,b in EDGES:
  if edge(a,b) not in closed:
   adj[a].append(b);adj[b].append(a)
 adj=tuple(tuple(sorted(row)) for row in adj)
 distances=[]
 for start in range(len(NODES)):
  dist=[99]*len(NODES);dist[start]=0;q=deque([start])
  while q:
   n=q.popleft()
   for t in adj[n]:
    if dist[t]==99:dist[t]=dist[n]+1;q.append(t)
  distances.append(tuple(dist))
 return adj,tuple(distances)

def _ai_pick(r,g,p):
 """Return one legal action plus diagnostics; never mutate the room."""
 i=p['id'];n=g['pos'][i];role=g['roles'][i];cards=g['cards'][i]
 mode=g.get('difficulty','normal')
 horizon,width,risk_weight,carry_weight,boost_cost=_AI_STYLES.get(mode,_AI_STYLES['normal'])
 last=g['round']>=MAX_ROUNDS or bool(g.get('goal_pending'))
 score=g['score'][i]
 # The next eruption tier is a public round/difficulty rule, not actual trajectory.
 tile_risk=_AI_RISK[level(g,g['round'])-1]
 blocked_edges=tuple(sorted(edge(*e) for e in g.get('blocked',[])))
 board,dist=_ai_graph(blocked_edges)
 loot=tuple(tuple(g['dropped'].get(k,[]))+tuple([g['values'].get(k,1)]*g['treasures'].get(k,0)) for k in range(len(NODES)))
 relic=tuple(g['relics'].get(str(k)) for k in range(len(NODES)))
 trapped=sum(1<<int(k) for k,owner in g['traps'].items() if owner!=i)
 rivals=[pid for pid in g['pos'] if pid!=i]
 opponent_nodes=[g['pos'][pid] for pid in rivals]
 # Opponents can win in the same round before a future deposit; public scores/cargo.
 threat=max((g['score'][pid]+(g['bag_value'][pid] if min(dist[g['pos'][pid]][d] for d in DOCKS)<=BASE_STEPS else 0) for pid in rivals),default=0)
 urgency=1+(0.17 if threat>=GOAL-2 else 0)+(0.12 if g['round']>=MAX_ROUNDS-2 else 0)
 init=_AIState(n,g['steps'],tuple(g['inventory'][i]),0,(),0,bool(cards['sprint']),not g['ability_used'][i],bool(g['shield'][i]),blocked_edges,0)
 # Bank before moving if home has already been reached, including free appraisal.
 if n in DOCKS and init.cargo:
  if role=='appraiser' and can_ability(g,i) and (mode!='easy' or init.cargo[-1]>=2 or last):
   return ('volcano_ability',{}),{'reason':'bank_appraisal','expanded':0}
  return ('volcano_bank',{}),{'reason':'bank_now','expanded':0}

 return_cache={};option_cache={}
 def home_costs(b,c):
  key=(b,c)
  if key in return_cache:return return_cache[key]
  adj,_=_ai_graph(b);cost=[99]*len(NODES);q=[]
  for d in DOCKS:cost[d]=0;heapq.heappush(q,(0,d))
  while q:
   val,u=heapq.heappop(q)
   if val!=cost[u]:continue
   # Reversed edge cost: landing on u, not the origin of the step.
   extra=bool((trapped & ~c)&(1<<u))
   for v in adj[u]:
    nv=val+1+extra
    if nv<cost[v]:cost[v]=nv;heapq.heappush(q,(nv,v))
  return_cache[key]=tuple(cost);return return_cache[key]

 def option(s):
  # Evaluate future positioning only using public stock still available in
  # the hypothetical state. Small bonus prevents idle turns far from all loot.
  k=(s.node,s.taken,s.used_relics,s.blocked)
  if k in option_cache:return option_cache[k]
  _,ds=_ai_graph(s.blocked);h=home_costs(s.blocked,0)
  out=0.
  for t in range(len(NODES)):
   a=s.taken.count(t)
   v=loot[t][a] if a<len(loot[t]) else 0
   if relic[t]=='altar' and not (s.used_relics&(1<<t)):v=max(v,2)
   if not v:continue
   d=ds[s.node][t]
   if d>=99:continue
   # Other explorers near the same treasure may claim it before next turn.
   contest=.80 if mode!='easy' and any(ds[x][t]<d for x in opponent_nodes) else 1.
   out=max(out,contest*v/(1+d+.22*h[t]))
  out=min(.46,.24*out)
  option_cache[k]=out
  return out

 def evaluate(s,depth,ranking=False):
  val=sum(s.cargo);home=home_costs(s.blocked,s.cleared)[s.node]
  # A threshold only initiates the final round, not instant victory.
  risk=tile_risk[s.node]/100
  # The extra modifier is conservative for crowded spaces and chain collisions.
  if s.node not in DOCKS and any(dist[s.node][t]<=1 for t in opponent_nodes):risk=min(1,risk+.06)
  protection=.28 if s.shield else 1
  exposure=risk*protection*risk_weight
  # Cash in hand counts much less than banked victory points. Last turn only
  # banked points count; rank keeps reachable final deposits in the beam.
  retained=0 if last else max(.04,carry_weight-.064*home-exposure*.62-(urgency-1)*.39)
  if g['round']==MAX_ROUNDS-1 and home>BASE_STEPS:retained*=.5
  total=s.banked*urgency+val*retained
  if not last and score<GOAL<=score+s.banked:total+=2.25
  if val and not last:total-=min(val,3)*.04*max(0,home-BASE_STEPS)
  if not last:
   total+=option(s)*(1 if not val else .25)
   total-=exposure*(.23+.16*(s.cargo[-1] if s.cargo else 0))
  # Reserve one-shot boosts for an actual benefit, especially early.
  cost_factor=.16 if last else .55 if g['round']>=8 else 1
  total-=boost_cost*cost_factor*(int(init.sprint and not s.sprint)+int(init.ability and not s.ability)*(.75 if role=='appraiser' else 1))
  total-=depth*.018
  if ranking:
   # Favor states which can still bank this turn and preserve useful actions.
   extra=(2 if s.sprint and s.steps<=BASE_STEPS else 0)+(2 if role=='scout' else 1 if role in ('guard','engineer') else 0) if s.ability and s.steps<=BASE_STEPS else (2 if s.sprint and s.steps<=BASE_STEPS else 0)
   if role=='guard' and s.shield and s.ability:extra=max(0,extra-1)
   if val and home<=s.steps+extra:
    total+=val*(1-retained)*(.76 if last else .62)
   total+=.105*min(s.steps,7)
   # Last-round visits with no cargo must be allowed to reach and harvest loot.
   if last and not val and s.steps>0:total+=option(s)*.75
  return total

 def extensions(s):
  # Bank is free of action points.
  if s.node in DOCKS and s.cargo:yield ('volcano_bank',{}),replace(s,banked=s.banked+sum(s.cargo),cargo=())
  if s.ability:
   if role=='appraiser' and s.cargo and s.cargo[-1]<4:
    yield ('volcano_ability',{}),replace(s,ability=False,cargo=s.cargo[:-1]+(s.cargo[-1]+1,))
   if s.steps<=BASE_STEPS and role!='appraiser' and not(role=='guard' and s.shield):
    updated=s.blocked;cleared=s.cleared;delta=2 if role=='scout' else 1
    if role=='engineer':
     updated=tuple(e for e in updated if s.node not in e)
     mask=sum(1<<x for x in [s.node]+adjacent(s.node))
     cleared|=trapped&mask
     if updated!=s.blocked or cleared!=s.cleared:delta=2
    yield ('volcano_ability',{}),replace(s,ability=False,steps=s.steps+delta,shield=s.shield or role=='guard',blocked=updated,cleared=cleared)
  if s.sprint and s.steps<=BASE_STEPS:
   yield ('volcano_card',{'card':'sprint'}),replace(s,sprint=False,steps=s.steps+2)
  if s.steps<=0:return
  k=s.node;a=s.taken.count(k)
  if a<len(loot[k]):
   yield ('volcano_collect',{}),replace(s,steps=s.steps-1,cargo=s.cargo+(loot[k][a],),taken=tuple(sorted(s.taken+(k,))))
  if relic[k] and not s.used_relics&(1<<k):
   wind=relic[k]=='wind'
   yield ('volcano_relic',{}),replace(s,steps=s.steps+(1 if wind else -1),cargo=s.cargo if wind else s.cargo+(2,),used_relics=s.used_relics|(1<<k))
  adj,_=_ai_graph(s.blocked)
  for v in adj[k]:
   hit=bool(trapped & ~s.cleared & (1<<v))
   yield ('volcano_move',{'target':v}),replace(s,node=v,steps=max(0,s.steps-1-hit),cleared=s.cleared|((1<<v) if hit else 0))

 # Bounded beam; evaluate ending at every node (not just at the horizon).
 # Exact hypothetical effects of collection, traps, blocking, role and boosts.
 # First action is all that is ever executed, using the existing step validator.
 best_value=evaluate(init,0);best_action=('volcano_end',{});best_state=init
 beam=[(init,None)];seen={init};expanded=0
 for depth in range(1,horizon+1):
  candidates=[]
  for s,first in beam:
   for a,ns in extensions(s):
    if ns in seen:continue
    seen.add(ns);expanded+=1
    first_action=first or a
    terminal=evaluate(ns,depth)
    if terminal>best_value+1e-9:
     best_value=terminal;best_action=first_action;best_state=ns
    candidates.append((evaluate(ns,depth,True),-len(candidates),ns,first_action))
  if not candidates:break
  beam=[(s,a) for _,__,s,a in heapq.nlargest(width,candidates,key=lambda x:(x[0],x[1]))]
 
 if best_action[0]=='volcano_end':
  # If a future deposit cannot be completed this turn, move toward port rather
  # than wait with cargo. This also guards against a pruned beam on a long route.
  if init.cargo and not last and init.steps>0:
   home=home_costs(init.blocked,0)
   paths=[v for v in board[n] if home[v]<home[n]]
   if paths and (sum(init.cargo)>=2 or g['round']>=8 or threat>=GOAL-2):
    v=min(paths,key=lambda v:(home[v]+bool(trapped&(1<<v)),tile_risk[v]*risk_weight,v))
    return ('volcano_move',{'target':v}),{'reason':'advance_to_port','expanded':expanded}
  if not last:
   pos_risk=tile_risk[n]+(7 if any(dist[n][t]<=1 for t in opponent_nodes) else 0)
   # Guard skill and shield card are kept for real exposure; never both at once.
   if init.cargo and not init.shield and n not in DOCKS and (pos_risk>=({'easy':21,'normal':13,'hard':10}.get(mode,13)) or sum(init.cargo)>=({'easy':5,'normal':4,'hard':3}.get(mode,4)) and pos_risk>=6):
    if role=='guard' and can_ability(g,i):return ('volcano_ability',{}),{'reason':'guard_exposure','expanded':expanded}
    if cards['shield']:return ('volcano_card',{'card':'shield'}),{'reason':'shield_exposure','expanded':expanded}
   # Plant a trap only on a plausible opponent route, never spend a movement
   # to plant it. The hard AI values contested treasure/return chokepoints.
   if cards['trap'] and n not in DOCKS and str(n) not in g['traps']:
    nearby=any(dist[n][t]<=1 for t in opponent_nodes)
    useful=False
    if mode!='easy':
     for pid in rivals:
      pos=g['pos'][pid];to=dist[pos][n]
      if pos==n or to>3:continue
      if g['bag_value'][pid] and any(dist[pos][d]==to+dist[n][d] for d in DOCKS):useful=True
      if available(g,n) and to<=2:useful=True
    if nearby or useful:return ('volcano_card',{'card':'trap'}),{'reason':'intercept_route','expanded':expanded}
 return best_action,{'reason':'planned_route' if best_action[0]!='volcano_end' else 'end_turn','expanded':expanded,'projected_deposit':best_state.banked}

def bot_action(r,g,p):
 # Integrate through existing tick/step. No new state fields or protocol changes.
 return _ai_pick(r,g,p)[0]


def _apply(r,p,a,d,host,code,now):
 ps=r['players']
 phase=r['phase']
 allowed=('create','join','state','ready','seat_limit','settings','bot_add','bot_fill','bot_remove','kick','transfer_host','start','leave','end_game','restart_game','volcano_move','volcano_collect','volcano_bank','volcano_end','volcano_card','volcano_ability','volcano_role','volcano_difficulty','volcano_relic')
 if a not in allowed:raise ValueError('不支援的操作')
 # Active turn order must remain fixed, including when the host leaves.
 host=room_host(r) is p
 if a=='leave':
  if phase!='lobby' and d.get('match_id') is not None and d['match_id']!=r['volcano']['match_id']:raise ValueError('對局已更新，請重新同步')
  if phase=='lobby':
   ps.remove(p)
   if room_host(r):
    q=room_host(r);ps.remove(q);ps.insert(0,q);reset_ready(r)
   else:ps.clear()
  else:
   # Keep score, location, role and turn index; invalidate the departing token.
   p.update(bot=True,takeover=True,ready=True,token=secrets.token_urlsafe(24))
   p.pop('visitor',None)
   if not room_host(r):ps.clear()
   else:
    g=r['volcano'];g['rev']+=1
    note(g,p['name']+' 離開房間，電腦接手本局。')
    if g.get('selecting'):finish_selection(r,g,now)
    elif phase=='playing' and ps[g['turn']] is p:g['next']=max(now+1,g.get('lock_until',0)+.25)
  return {'left':True}
 if a=='join' and phase=='lobby':reset_ready(r)
 if a in ('end_game','restart_game'):
  if not host:raise ValueError('只有房主可以管理遊戲')
  if phase!='lobby' and d.get('match_id') is not None and d['match_id']!=r['volcano']['match_id']:raise ValueError('對局已更新，請重新同步')
  g=r.get('volcano')
  # A retry after reset must not erase the next lobby's ready flags.
  if phase=='lobby' and d.get('match_id') is not None:pass
  elif a=='restart_game' and phase=='end' and g and now<max(g.get('lock_until',0),g.get('move_until',0),g.get('interaction_until',0)):
   raise ValueError('結算動畫進行中，請稍候')
  else:reset(r)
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
    if count:reset_ready(r)
   elif a in ('kick','bot_remove','transfer_host'):
    q=next((q for q in ps if q['id']==d.get('target') and q is not p),None)
    if not q or (a=='bot_remove' and not q.get('bot')) or (a=='transfer_host' and q.get('bot')):raise ValueError('無效座位')
    ps.remove(q)
    if a=='transfer_host':ps.insert(0,q)
    reset_ready(r)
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
  if now<g.get('move_until',0):raise ValueError('探險家移動中，請稍候')
  if now<g.get('interaction_until',0):raise ValueError('探險互動動畫進行中，請稍候')
  if now>=g['deadline']:raise ValueError('回合已逾時')
  step(r,p,a,d,now)
 # Opt-in compact heartbeat: only use an exact, current match/revision/phase.
 # The player list, time, phase and receipt always come from the server.
 # Keep old lobby and older clients on the full public snapshot.
 g=r.get('volcano')
 compact=(a=='state' and phase in ('playing','end') and g is not None
           and type(d.get('volcano_compact')) is int and d['volcano_compact']==1
           and d.get('known_match_id')==g['match_id']
           and type(d.get('known_rev')) is int and d['known_rev']==g['rev']
           and d.get('known_phase')==r['phase'])
 public_game=({k:g[k] for k in ('match_id','rev','map_version')} if compact else copy.deepcopy(g))
 return dict(game='volcano',serverNow=now,code=code,token=p['token'],name=r['name'],capacity=r['capacity'],phase=r['phase'],host=room_host(r) is p,hostId=room_host(r)['id'] if room_host(r) else None,me=p['id'],private=bool(r['password']),players=[dict(id=q['id'],name=q['name'],avatar=q.get('avatar',''),ready=bool(q.get('ready')),bot=bool(q.get('bot')),takeover=bool(q.get('takeover')),online=bool(q.get('bot') or now-q.get('seen',0)<30)) for q in ps],volcano=public_game,sync_version=SYNC_VERSION,volcano_build=BUILD_VERSION,volcano_unchanged=compact)







# Beta 4: replay-safe terminal receipts (success/rejection) survive the match.
# Every response uses the latest snapshot; a receipt never replays an old board.
def _receipt_ack(receipt,request_id,duplicate=False):
 status=receipt.get('status','accepted')
 result=dict(id=request_id,status='duplicate' if status=='accepted' and duplicate else status,
             match_id=receipt['match_id'],rev=receipt['rev'])
 if receipt.get('message'):result['message']=receipt['message']
 return result

def _receipt_key(p,rid):
 return str(p['id'])+':'+rid

def _fingerprint(a,d):
 return hashlib.sha256(json.dumps([a,d.get('match_id'),d.get('rev'),d.get('target'),d.get('card'),d.get('role'),d.get('difficulty')],ensure_ascii=False,sort_keys=True).encode()).hexdigest()

def _receipt_budget_full(r,p):
 prefix=str(p['id'])+':'
 return sum(k.startswith(prefix) for k in r.get('_volcano_receipts',{}))>=RECEIPT_LIMIT_PER_SEAT

def _receipt_conflict(rid,match,rev):
 return dict(id=rid,status='rejected',match_id=match,rev=rev,message='操作識別碼已被其他指令使用，請重新選擇')

# Final: cancellation is an atomic terminal receipt, not a rollback. A delayed
# command with the same ID can never execute after its cancellation is committed.
_MUTATIONS=frozenset(('volcano_move','volcano_collect','volcano_bank','volcano_end','volcano_card','volcano_ability','volcano_role','volcano_difficulty','volcano_relic'))
def _cancel_pending(r,p,d,now):
 rid=d.get('pending_request_id');match=d.get('pending_match_id');action=d.get('pending_action')
 if (not isinstance(rid,str) or not REQUEST_ID.fullmatch(rid) or not isinstance(match,str)
     or not isinstance(action,str) or action not in _MUTATIONS or type(d.get('pending_rev')) is not int or d['pending_rev']<0):
  raise ValueError('待確認操作資料無效，請重新同步')
 context={k:d.get('pending_'+k) for k in ('match_id','rev','target','card','role','difficulty')}
 fingerprint=_fingerprint(action,context)
 g=r.get('volcano') or {}
 key=_receipt_key(p,rid)
 old=r.get('_volcano_receipts',{}).get(key)
 if old and old['match_id']==match:
  return _receipt_ack(old,rid,True) if old['fingerprint']==fingerprint else _receipt_conflict(rid,match,g.get('rev'))
 ack=_pending_status(r,p,{**d,'pending_check':1},now)
 if ack['status']!='unknown':return ack
 receipt=dict(fingerprint=fingerprint,match_id=match,rev=g['rev'],status='rejected',message='已取消尚未執行的操作')
 r.setdefault('_volcano_receipts',{})[key]=receipt
 return _receipt_ack(receipt,rid)

def _pending_status(r,p,d,now):
 rid=d.get('pending_request_id');match=d.get('pending_match_id')
 if not isinstance(rid,str) or not REQUEST_ID.fullmatch(rid):return None
 g=r.get('volcano') or {}
 old=r.get('_volcano_receipts',{}).get(_receipt_key(p,rid))
 if old and old['match_id']==match:
  if d.get('pending_check')==1:
   context={k:d.get('pending_'+k) for k in ('match_id','rev','target','card','role','difficulty')}
   if old['fingerprint']!=_fingerprint(d.get('pending_action'),context):return _receipt_conflict(rid,match,g.get('rev'))
  return _receipt_ack(old,rid,True)
 ack=dict(id=rid,match_id=match,status='unknown')
 # An unreceived action is retryable only in its original valid context.
 # Selection is exceptional: different free roles may be reserved concurrently
 # even when another player's choice advanced the board revision.
 rev=d.get('pending_rev');action=d.get('pending_action');role=d.get('pending_role')
 if 'pending_rev' not in d:return ack # old clients, no context supplied
 same=match==g.get('match_id') and r['phase']=='playing'
 if same and action=='volcano_role':
  possible=(type(rev) is int and 0<=rev<=g['rev'] and g.get('selecting')
            and now<g['select_deadline'] and p['id'] not in g['roles']
            and isinstance(role,str) and role in ROLES and role not in g['roles'].values())
 else:
  possible=same and type(rev) is int and rev==g.get('rev')
 if not possible:
  # No still-delayed request with these immutable parameters can now apply:
  # revisions never go backwards; a reserved role is never unreserved.
  ack.update(status='expired',message='上次操作未執行，對局狀態已更新')
 elif _receipt_budget_full(r,p):
  ack.update(status='rejected',message='本局此座位操作次數已達上限，請結束本局後重開')
 return ack

@room_guard
def act(r,p,a,d,host,code,now):
 if not any(q is p for q in r['players']) or p.get('bot') or ('token' in d and d['token']!=p.get('token')):
  raise ValueError('請重新加入房間')
 now=room_now(r,now)
 tracked=a!='volcano_cancel_pending' and a.startswith('volcano_') and 'request_id' in d
 rid=d.get('request_id') if tracked else None
 if tracked and (not isinstance(rid,str) or not REQUEST_ID.fullmatch(rid)):
  raise ValueError('操作識別碼不合法')
 receipts=r.get('_volcano_receipts',{})
 key=_receipt_key(p,rid) if tracked else None
 if tracked:
  fingerprint=_fingerprint(a,d)
  old=receipts.get(key)
  if old:
   tick(r,now)
   result=_apply(r,p,'state',{},host,code,now)
   result['action_ack']=(_receipt_conflict(rid,d.get('match_id'),(r.get('volcano') or {}).get('rev')) if old['fingerprint']!=fingerprint else _receipt_ack(old,rid,True))
   return result
 # Advance overdue turns and scheduled second waves before any new mutation.
 if r['phase'] in ('playing','end'):tick(r,now)
 if a=='volcano_cancel_pending':
  ack=_cancel_pending(r,p,d,now)
  result=_apply(r,p,'state',{},host,code,now)
  result['action_ack']=ack
  return result
 if not tracked:
  result=_apply(r,p,a,d,host,code,now)
  if a=='state':
   ack=_pending_status(r,p,d,now)
   if ack:result['action_ack']=ack
  return result
 g=r.get('volcano') or {}
 match=d.get('match_id')
 if match!=g.get('match_id') or not g:
  result=_apply(r,p,'state',{},host,code,now)
  result['action_ack']=dict(id=rid,status='expired',match_id=match,rev=None,message='對局已更新，請重新同步')
  return result
 # Once a seat's budget is full, refuse new IDs rather than evict a receipt.
 # Exact retries still work and other seats are unaffected.
 if _receipt_budget_full(r,p):
  result=_apply(r,p,'state',{},host,code,now)
  result['action_ack']=dict(id=rid,status='rejected',match_id=match,rev=g['rev'],message='本局此座位操作次數已達上限，請結束本局後重開')
  return result
 try:
  if a in ('volcano_role','volcano_difficulty'):
   rev=d.get('rev');current=g.get('rev')
   if type(rev) is not int or type(current) is not int or not (0<=rev<=current if a=='volcano_role' else rev==current):
    raise ValueError('選擇狀態已更新，請重新選擇')
  result=_apply(r,p,a,d,host,code,now)
  receipt=dict(fingerprint=fingerprint,match_id=match,rev=r['volcano']['rev'],status='accepted')
 except ValueError as exc:
  # Business-rule failures are terminal for this immutable request ID too.
  # A lost rejection cannot be turned into a later successful mutation.
  result=_apply(r,p,'state',{},host,code,now)
  receipt=dict(fingerprint=fingerprint,match_id=match,rev=(r.get('volcano') or {}).get('rev'),status='rejected',message=str(exc))
 r.setdefault('_volcano_receipts',{})[key]=receipt
 result['action_ack']=_receipt_ack(receipt,rid)
 return result
