import json,secrets,time,random,hashlib,uuid,career
from pathlib import Path
P=Path(__file__).parent
N=json.loads((P/'nodes.json').read_text()); E=json.loads((P/'edges.json').read_text()); A=json.loads((P/'alleys.json').read_text()); IDS={n['id'] for n in N}; R={}; Y=['29E','34S','40S','101S','118E','130S','139W']; RED=['3','21','27','65','84','147','149','158']; G={i:set() for i in IDS}
for a,b in E:G[a].add(b);G[b].add(a)
def reach(at,street,block=()):
 seen={at}; q=[at]; out=set()
 for u in q:
  for v in G[u]-seen-set(block):
   seen.add(v)
   if v.isdigit()==street:out.add(v)
   else:q.append(v)
 return out
POLICE_PHASES=('deploy','move','action')
DETECTIVE_COLORS=('藍','綠','紫','橙','紅')
def police_index(r):
 g=r['g'];ph=g['phase']
 if ph=='deploy':return len(r['p']) if len(r['p'])<5 else None
 if ph in ('move','action'):return next((i for i in range(5) if i not in g['done']),None)
 return None
def detective_owner(r,i):
 return r['order'][1+i%(len(r['order'])-1)]
def police_turn_key(r):
 i=police_index(r);g=r['g']
 if i is None:return None
 return ':'.join(map(str,(g['night'],g['turn'],g['phase'],i,len(g.get('checked',{}).get(str(i),[])))))
def turn_allowed(r,role,token):
 ph=r['g']['phase']
 if ph in POLICE_PHASES:
  i=police_index(r)
  return i is not None and detective_owner(r,i)==token
 return role==0 and ph in ('setup','crime','jack','nightEnd')
def legal(r,i,mode):
 g=r['g']; p=r['p']; ph=g['phase']; j=g.get('jack'); h=g.get('hide')
 if ph=='setup':return set(RED)-set(g['targets'])-set(g['used'])-{h} if h else {x for x in IDS if x.isdigit()}
 if ph=='deploy':return set(Y)-set(p)
 if ph=='crime':return set(g['targets'][:1])
 if ph=='jack':
  if g.get('mid') and mode!='coach':return set()
  if mode=='alley':return set(A[j]) if g['alleys'] else set()
  if mode=='coach':return reach(g.get('mid') or j,True)-{j} if g['coaches'] and g['turn']<=13 else set()
  return reach(j,True,p) if not g.get('mid') else set()
 if i in g['done'] or not 0<=i<5:return set()
 if ph=='move':
  b=p[:i]+p[i+1:]; one=reach(p[i],False,b);return (one|set().union(*(reach(x,False,b) for x in one)))-{p[i]}
 if ph=='action' and mode in ('search','arrest'):return reach(p[i],True)-set(g['checked'].get(str(i),[]))
 return set()
def save_career(r):
 g=r.get('g')
 if not g or g.get('phase')!='end' or not r.get('_career') or r.get('_careerSaved'):return
 try:
  roster=r['_career'];jack_win=g['result']=='傑克勝利'
  career.record('whitechapel',roster,['win' if (q['role']=='jack')==jack_win else 'loss' for q in roster],match=r['_careerMatch'],roles=[q['role'] for q in roster])
  r['_careerSaved']=True
 except Exception as exc:print('[WC career]',type(exc).__name__,flush=True)
def prune377(now,party_rooms=None):
 for c,r in list(R.items()):
  if c.startswith('PW'):
   # Parent room controls its lifetime; never prune a live integrated game
   # on the basis of a legacy engine timestamp.
   if party_rooms is not None and (c[2:] not in party_rooms or party_rooms[c[2:]].get('game')!='whitechapel'):R.pop(c,None)
  elif now-r['last']>7200:R.pop(c,None)

def act(d):
 a=d['action'][3:]; now=time.time()
 prune377(now)
 if a=='list':
  return {'rooms':[dict(code=c,name=r['name'],count=len(r['members']),capacity=r['capacity'],mode=r['mode'],locked=r['privacy']=='password') for c,r in R.items() if not r['g'] and r['privacy']!='private']}
 if a=='create':
  c=secrets.token_hex(3).upper(); t=secrets.token_urlsafe(24);R[c]={'members':{t:str(d.get('name','傑克'))[:20]},'g':None,'p':[],'last':now,'host':t,'name':str(d.get('roomName') or '白教堂血案同樂房')[:40],'capacity':max(2,min(6,int(d.get('capacity',6)))),'privacy':d.get('privacy') if d.get('privacy') in ('public','private','password') else 'public','password':hashlib.sha256(str(d.get('password','')).encode()).hexdigest(),'mode':'one' if d.get('gameMode')=='one' else 'four','assignment':d.get('assignment') if d.get('assignment') in ('random','host','free') else 'random','ready':{t:True},'choice':{},'chat':[],'order':None};return {'code':c,'token':t}
 c=str(d.get('code','')).upper();r=R[c];m=r['members'];t=d.get('token')
 if a=='join':
  if r['g'] or len(m)>=r['capacity']:raise ValueError('房間已開始或已滿')
  if r['privacy']=='password' and not secrets.compare_digest(r['password'],hashlib.sha256(str(d.get('password','')).encode()).hexdigest()):raise ValueError('密碼錯誤')
  t=secrets.token_urlsafe(24);r['ready'][t]=False;m[t]=str(d.get('name','警探'))[:20];r['last']=now;return {'code':c,'token':t}
 if t not in m:raise ValueError('無效玩家憑證')
 r['last']=now
 if a=='chat':
  msg=str(d.get('message','')).strip()[:300]
  if msg:r['chat'].append({'name':m[t],'message':msg});r['chat']=r['chat'][-60:]
 if a in ('ready','choose','kick','transfer','leave'):
  if r['g']:raise ValueError('遊戲已開始')
  target=list(m)[int(d.get('target',0))] if a in ('kick','transfer') else t
  if a in ('kick','transfer') and t!=r['host']:raise ValueError('僅房主可管理')
  if a=='ready':r['ready'][t]=bool(d.get('ready'))
  if a=='choose':
   if r['assignment']=='random' or (r['assignment']=='host' and t!=r['host']):raise ValueError('無權選角')
   target=list(m)[int(d.get('target',list(m).index(t)))] if r['assignment']=='host' else t
   r['choice'][target]=d.get('choice')=='jack'
  if a=='transfer':r['host']=target
  if a in ('kick','leave'):
   if a=='kick' and target==r['host']:raise ValueError('不能踢除房主')
   del m[target];r['ready'].pop(target,None);r['choice'].pop(target,None)
   if not m:del R[c]
   elif target==r['host']:r['host']=next(iter(m))
   if target==t:return {'left':True}
 if a=='restart':
  if t!=r['host'] or not r['g'] or r['g']['phase']!='end':raise ValueError('僅房主可在結束後重開')
  r.update(g=None,p=[],order=None,events=[],ready={k:k==r['host'] for k in m},choice={})
 order=r['order'] or list(m)
 role=order.index(t);g=r['g'];i=int(d.get('i',0));mode=d.get('mode','walk');
 if a=='start':
  if t!=r['host'] or g or len(m)<2 or not all(r['ready'].values()):raise ValueError('需房主及至少兩人')
  candidates=[k for k in m if r['choice'].get(k)]
  jack=random.choice(candidates or list(m));r['order']=[jack]+[k for k in m if k!=jack];role=r['order'].index(t)
  r['g']=g=dict(phase='setup',night=1,turn=0,hide=None,jack=None,targets=[],used=[],trail=[],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None)
 if g:
  ph=g['phase'];
  # Match the ordinary-movement fallback in legal(), including stale client modes.
  if ph=='jack' and mode not in ('walk','coach','alley'):mode='walk'
  allowed=turn_allowed(r,role,t); owned=[x for x in range(5) if detective_owner(r,x)==t]; current=police_index(r);
  if a in ('click','pass','next'):
   if d.get('policeTurn') is not None and d['policeTurn']!=police_turn_key(r):raise ValueError('警探順序已更新，請重新同步')
   if not allowed or (ph in POLICE_PHASES and i!=current):raise ValueError('尚未輪到此警探，請等待順序')
   x=str(d.get('id','')); L=legal(r,i,mode)
   if a=='next' and ph=='nightEnd':g.update(phase='setup',night=g['night']+1,turn=0,jack=None,targets=[],trail=[],done=[],checked={},coaches=2,alleys=1,mid=None,crime=None,clues=[],note='',result='',lastSpecialMove=None);r['p']=[]
   elif a=='pass' and ph in ('move','action') and i not in g['done']:g['done'].append(i)
   elif a=='click' and x in L:
    if ph=='setup':
     if not g['hide']:g['hide']=x
     else:
      g['targets'].append(x)
      if len(g['targets'])==2:g['phase']='deploy';r['p']=[]
    elif ph=='deploy':
     r['p'].append(x)
     if len(r['p'])==5:g['phase']='crime'
    elif ph=='crime':g.update(jack=x,crime=x,trail=[x],phase='jack');g['used'].append(x)
    elif ph=='jack':
     if mode=='coach' and not g['mid']:g['mid']=x
     else:
      if mode=='coach':g['trail'].append(g['mid']);g['coaches']-=1
      if mode=='alley':g['alleys']-=1
      g.update(jack=x,mid=None,lastSpecialMove=mode if mode in ('coach','alley') else None,turn=g['turn']+(2 if mode=='coach' else 1),phase='move',done=[]);g['trail'].append(x)
      if x==g['hide'] and mode=='walk':g.update(phase='nightEnd' if g['night']<4 and r['mode']=='four' else 'end',result='傑克勝利')
    elif ph=='move':r['p'][i]=x;g['done'].append(i)
    elif ph=='action':
     if mode=='arrest':
      if x==g['jack']:g.update(phase='end',result='警方勝利：逮捕成功')
      else:g['note']='逮捕失敗 '+x;g['done'].append(i)
     elif mode=='search':
      g['checked'].setdefault(str(i),[]).append(x);g['note']=('找到線索 ' if x in g['trail'] else '沒有線索 ')+x
      if x in g['trail']:g['clues'].append(x);g['done'].append(i)
      elif not legal(r,i,mode):g['done'].append(i)
     else:raise ValueError('選擇搜查或逮捕')
   else:raise ValueError('不合法操作')
   logs=r.setdefault('events',[])
   if ph=='setup': message='完成一項秘密設定'
   elif ph=='jack':
    if g['phase']=='jack':message='正在進行秘密移動'
    elif mode=='coach':message='使用了馬車！'
    elif mode=='alley':message='使用了小巷！'
    else:message='完成秘密移動'
   elif ph=='deploy': message='部署警探至 '+x
   elif ph=='crime': message='案發地點 '+x
   elif a=='next': message='開始下一夜'
   elif a=='pass': message='警探 '+str(i+1)+' 略過行動'
   elif ph=='move': message='警探 '+str(i+1)+' 移動至 '+x
   else: message='警探 '+str(i+1)+'：'+(g['result'] if g['phase']=='end' else g['note'])
   logs.append(dict(name=m[t],message=message,time=now))
   if len(g['done'])==5 and g['phase'] in ('move','action'):
    g['phase']='action' if g['phase']=='move' else ('end' if g['turn']>=15 else 'jack');g['done']=[];g['checked']={}
    if g['phase']=='end':g['result']='警方勝利：超時'
   if g['phase']!=ph:
    logs.append(dict(name='系統',message='進入 '+{'setup':'秘密設定','deploy':'警方部署','crime':'案發階段','jack':'傑克移動','move':'警方移動','action':'警方調查','nightEnd':'本夜結束','end':'遊戲結束'}[g['phase']],time=now))
    if g['phase'] in ('nightEnd','end'):
     outcome=('第 '+str(g['night'])+' 夜結束：'+g['result']+'，等待下一夜') if g['phase']=='nightEnd' else ('本局結束：'+g['result'])
     logs.append(dict(name='系統',message=outcome,time=now))
   r['events']=logs[-150:]
  save_career(r)
  ph=g['phase'];allowed=turn_allowed(r,role,t);current=police_index(r); view={k:v for k,v in g.items() if role==0 or k not in ('hide','jack','trail','targets','used','mid','coaches','alleys')}
  # Only the completed match exposes the two final board markers. Intermediate
  # night transitions and private route history retain the existing visibility.
  if ph=='end':view['resultReveal']={'hide':g.get('hide'),'position':g.get('jack')}
  order=r['order']
  actor=order[0] if ph in ('setup','crime','jack','nightEnd') else (detective_owner(r,current) if current is not None else None)
  detectives=[dict(name=m[detective_owner(r,x)],color=DETECTIVE_COLORS[x],done=x<len(r['p']) if ph=='deploy' else x in g['done'],active=x==current) for x in range(5)]
  # Reads return choices for the authoritative current detective, not the
  # stale client dropdown. Mutations must still match its exact index.
  choice_index=current if current is not None else i
  return dict(events=r.get('events',[]),
   roster=[dict(slot=list(m).index(k),role='傑克' if k==order[0] else '警探',active=k==actor) for k in m],
   turnInfo=dict(active=allowed,actors=[m[actor]] if actor is not None else [],detectives=detectives,currentDetective=current,policeTurn=police_turn_key(r)),
   players=list(m.values()),role=role,g=view,p=r['p'],legal=sorted(legal(r,choice_index,mode)) if allowed and ph!='nightEnd' else [],owned=owned,room=dict(host=t==r['host'],chat=r['chat']))
 return dict(players=list(m.values()),role=role,g=None,p=[],legal=[],room=dict(name=r['name'],capacity=r['capacity'],mode=r['mode'],assignment=r['assignment'],host=t==r['host'],me=list(m).index(t),members=[dict(name=m[k],ready=r['ready'][k],host=k==r['host'],choice=r['choice'].get(k,False)) for k in m],chat=r['chat']))


def party_act(r,p,a,d,host,code,now):
 t=p['token']; players=r['players']; key='PW'+code
 engine=R.get(key)
 if a=='leave' or a=='close_room':
  if a=='close_room' and not host:raise ValueError('僅房主可關閉')
  if a=='close_room':players.clear()
  else:players.remove(p)
  R.pop(key,None);r['phase']='lobby'
  for q in players:q['ready']=False
  return {'left':True}
 if a in ('end_game','restart_game'):
  if not host:raise ValueError('僅房主可重置')
  R.pop(key,None);engine=None;r['phase']='lobby'
  for q in players:q['ready']=False
 if engine and not engine['g']:
  R.pop(key,None);engine=None;r['phase']='lobby'
  for q in players:q['ready']=False
 if a=='room_settings':
  if not host or r['phase']!='lobby':raise ValueError('僅房主可在等待大廳修改設定')
  cap=int(d.get('capacity',r['capacity']))
  if not 2<=cap<=6 or cap<len(players):raise ValueError('人數上限須為2至6且不得低於現有人數')
  mode=d.get('gameMode',r['wc_mode']); assignment=d.get('assignment',r['assignment'])
  if mode not in ('one','four') or assignment not in ('random','host','free'):raise ValueError('無效設定')
  name=str(d.get('roomName',r['name'])).strip()[:40]
  if not name:raise ValueError('請輸入房名')
  password=r['password']
  if d.get('privacy')=='public':password=''
  elif d.get('privacy')=='private':
   password=str(d.get('password',''))[:64] or password
   if not password:raise ValueError('請設定密碼')
  changed=(cap,mode,assignment)!=(r['capacity'],r['wc_mode'],r['assignment'])
  r.update(capacity=cap,wc_mode=mode,assignment=assignment,name=name,password=password)
  if changed:
   for q in players:q['ready']=False;q.pop('wc_choice',None)
 if a in ('ready','kick','transfer','choose','start'):
  if r['phase']!='lobby':raise ValueError('遊戲已開始')
  if a=='ready':p['ready']=bool(d.get('ready'))
  if a in ('kick','transfer'):
   if not host:raise ValueError('僅房主可管理')
   q=next((q for q in players if q['id']==d.get('target') and q is not p),None)
   if not q:raise ValueError('無效玩家')
   if a=='kick':players.remove(q)
   else:players.remove(q);players.insert(0,q)
  if a=='choose':
   assignment=r.get('assignment')
   if assignment=='random' or (assignment=='host' and not host):raise ValueError('無權選角')
   q=next((q for q in players if q['id']==d.get('target')),p) if assignment=='host' else p
   q['wc_choice']=bool(d.get('choice'))
  if a=='start':
   if not host or len(players)<2 or not all(q['ready'] or q is p for q in players):raise ValueError('至少兩人且全員準備')
   engine=R[key]={'members':{q['token']:q['name'] for q in players},'g':None,'p':[],'last':now,'host':t,'name':r['name'],'capacity':r['capacity'],'privacy':'private','password':'','mode':r['wc_mode'],'assignment':r['assignment'],'ready':{q['token']:True for q in players},'choice':{q['token']:q.get('wc_choice',False) for q in players},'chat':[],'order':None}
   act({'action':'wc_start','code':key,'token':t});r['phase']='playing'
   engine['_careerMatch']=uuid.uuid4().hex;engine['_career']=[dict(visitor=q.get('visitor'),bot=q.get('bot',False),spectator=q.get('spectator',False),role='jack' if q['token']==engine['order'][0] else 'police') for q in players]
 if engine and engine['g'] and engine['g']['phase']=='end':save_career(engine);r['phase']='end'
 return dict(code=code,token=t,game='whitechapel',phase=r['phase'],name=r['name'],private=bool(r['password']),capacity=r['capacity'],mode=r['wc_mode'],assignment=r['assignment'],host=players[0] is p,me=p['id'],players=[dict(id=q['id'],name=q['name'],avatar=q['avatar'],ready=q['ready'] or q is players[0],choice=q.get('wc_choice',False),online=now-q['seen']<30) for q in players],wcCode=key if engine else None)
