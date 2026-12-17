import career
import random, uuid
GOOD={'梅林','派西維爾','忠臣'}
SIZES={5:[2,3,2,3,3],6:[2,3,4,3,4],7:[2,3,3,4,4],8:[3,4,4,5,5],9:[3,4,4,5,5],10:[3,4,4,5,5]}
LANCES={"善良藍斯洛特","邪惡藍斯洛特"}
def is_good(q):return q.get("good",q["role"] in GOOD)
def role_config(n,basic=False,lancelot=False):
 b={5:2,6:2,7:3,8:3,9:3,10:4}[n]
 evil=['刺客','莫甘娜']+(['莫德雷德'] if b>=3 else [])+(['奧伯倫'] if b==4 else [])
 if basic:evil=['刺客']+['邪惡爪牙']*(b-1)
 roles=['梅林','派西維爾']+['忠臣']*(n-b-2)+evil
 if lancelot:
  if n<7:raise ValueError('藍斯洛特需7–10人')
  roles[roles.index('忠臣')]='善良藍斯洛特';roles[roles.index('邪惡爪牙' if basic else '莫德雷德')]='邪惡藍斯洛特'
 return roles

def act(r,p,a,d,host):
 ps=r['players']; ids=[q['id'] for q in ps]; me=p['id']; n=len(ps)
 def end(g,msg):
  r.update(phase='end',message=msg)
  career.record('avalon',ps,['win' if is_good(q)==g else 'loss' for q in ps])
  for q in ps:q['games']+=1;q['wins']+=int(is_good(q)==g)
 options=r.setdefault('avOptions',dict(basic=False,lake=False,lancelot=False))
 if r['phase']=='lobby' and n<7:options['lancelot']=False
 if a=='av_option':
  if not host or r['phase']!='lobby':raise ValueError('僅房主可在等待時調整角色')
  key=d.get('option')
  if key not in options or type(d.get('enabled')) is not bool:raise ValueError('無效的角色設定')
  if key=='lancelot' and d['enabled'] and n<7:raise ValueError('藍斯洛特需要至少 7 人')
  options[key]=d['enabled']
 if a=='start':
  if d.get('useRoomOptions') is True:d={**d,**options}
  if not host or r['phase'] not in ('lobby','end') or n not in SIZES:raise ValueError('需房主及5～10人')
  lance=d.get('lancelot') is True;lake=d.get('lake') is True
  roles=role_config(n,d.get('basic',False),lance);random.shuffle(roles)
  for q,role in zip(ps,roles):q.update(role=role,word='',alive=True,good=role in GOOD or role=='善良藍斯洛特')
  r.update(phase='team',leader=random.randrange(n),results=[],rejects=0,team=[],ballots={},mission={},lastBallots={},approvalHistory=[],roundId=uuid.uuid4().hex,message='隊長選擇任務成員')
  deck=[True,False,False];random.shuffle(deck)
  r.update(lancelot=lance,lake=lake,fateDeck=deck,fateHistory=[],lakeHolder=ids[(r['leader']-1)%n] if lake else None,lakeUsed=[ids[(r['leader']-1)%n]] if lake else [],lakeHistory=[],lakePrivate={})
 elif a=='team':
  if r['phase']!='team' or me!=ids[r['leader']]:raise ValueError('只有隊長可組隊')
  team=d.get('team',[])
  if not isinstance(team,list) or len(set(team))!=SIZES[n][len(r['results'])] or len(team)!=len(set(team)) or not set(team)<=set(ids):raise ValueError('任務人數不符')
  r.update(team=team,phase='approve',ballots={},message='全員投票')
 elif a=='approve':
  if r['phase']!='approve' or me in r['ballots'] or type(d.get('yes')) is not bool:raise ValueError('無效投票')
  r['ballots'][me]=d['yes']
  if len(r['ballots'])==n:
   r['lastBallots']=r['ballots'].copy()
   r.setdefault('approvalHistory',[]).append(dict(round=len(r['results'])+1,team=list(r['team']),votes=r['lastBallots'].copy(),passed=sum(r['ballots'].values())>n/2,rejects=0 if sum(r['ballots'].values())>n/2 else r['rejects']+1))
   if sum(r['ballots'].values())>n/2:r.update(phase='mission',mission={},rejects=0,message='任務成員秘密投票')
   else:
    r['rejects']+=1;r['leader']=(r['leader']+1)%n
    if r['rejects']==5:end(False,'連續五次否決，邪惡獲勝')
    else:r.update(phase='team',team=[],message='組隊遭否決，下一位隊長')
 elif a=='mission':
  if r['phase']!='mission' or me not in r['team'] or me in r['mission'] or type(d.get('yes')) is not bool or (is_good(p) and not d['yes']):raise ValueError('無效任務票')
  r['mission'][me]=d['yes']
  if len(r['mission'])==len(r['team']):
   fails=list(r['mission'].values()).count(False); success=fails<(2 if n>=7 and len(r['results'])==3 else 1);r['results'].append({'success':success,'fails':fails,'team':list(r['team'])});r['leader']=(r['leader']+1)%n
   if sum(x['success'] for x in r['results'])==3:r.update(phase='assassin',message='刺客選擇梅林')
   elif sum(not x['success'] for x in r['results'])==3:end(False,'三次任務失敗，邪惡獲勝')
   else:
    r.update(phase='team',team=[],message='下一次任務')
    if r.get('lake') and len(r['results']) in (2,3,4):r.update(phase='lake',message='湖中女神查驗陣營')
    else:advance_fate(r)
 elif a=='lake_check':
  target=d.get('target')
  if r['phase']!='lake' or me!=r.get('lakeHolder') or target not in ids or target in r['lakeUsed']:raise ValueError('無效查驗')
  record=dict(round=len(r['results']),holder=me,target=target)
  r['lakeHistory'].append(record);r['lakePrivate'].setdefault(me,[]).append(dict(record,good=is_good(next(q for q in ps if q['id']==target))))
  r['lakeUsed'].append(target);r.update(lakeHolder=target,phase='team',message='下一次任務');advance_fate(r)
 elif a=='assassin':
  if r['phase']!='assassin' or p['role']!='刺客' or d.get('target') not in ids or d['target']==me:raise ValueError('無效刺殺')
  hit=next(q for q in ps if q['id']==d['target'])['role']=='梅林';end(not hit,'刺殺成功，邪惡獲勝' if hit else '刺殺失敗，正義獲勝')
 role=p['role']; visible=[]
 if r['phase'] in ('team','approve','mission','assassin','lake'):
  if role=='梅林':visible=[q for q in ps if not is_good(q) and q['role'] not in LANCES|{'莫德雷德'}]
  elif role=='派西維爾':visible=[q for q in ps if q['role'] in {'梅林','莫甘娜'}]
  elif role and not is_good(p) and role!='奧伯倫':visible=[q for q in ps if q is not p and not is_good(q) and q['role'] not in LANCES|{'奧伯倫'}]
 known=[q['name'] for q in visible]
 known_ids=[q['id'] for q in visible]
 preview=role_config(n,options['basic'],options['lancelot']) if r['phase']=='lobby' and n in SIZES else []
 return dict(avOptions=dict(options),avPreview=preview,code=d.get('code'),token=p['token'],game='avalon',name=r['name'],phase=r['phase'],message=r['message'],host=host,me=me,role=role,known=known,knownIds=known_ids,rolePreview={mode:role_config(n,mode=='basic') for mode in ('basic','full')} if n in SIZES else {},good=is_good(p),lancelot=r.get("lancelot",False),lake=r.get("lake",False),lakeHolder=r.get("lakeHolder"),lakeUsed=r.get("lakeUsed",[]),lakeHistory=r.get("lakeHistory",[]),lakePrivate=r.get("lakePrivate",{}).get(me,[]),fateHistory=r.get("fateHistory",[]),leader=ids[r.get('leader',0)%n],results=r.get('results',[]),rejects=r.get('rejects',0),team=r.get('team',[]),needed=SIZES[n][min(4,len(r.get('results',[])))] if n in SIZES else 0,voted=me in r.get('ballots',{}),missionVoted=me in r.get('mission',{}),voteCount=len(r.get('ballots',{})),missionCount=len(r.get('mission',{})),lastBallots=r.get('lastBallots',{}),approvalHistory=r.get('approvalHistory',[]),roundId=r.get('roundId',''),votedIds=list(r.get('ballots',{})) if r['phase']=='approve' else [],players=[dict(id=q['id'],name=q['name'],avatar=q['avatar'],wins=q['wins'],games=q['games'],bot=q.get('bot',False),level=q.get('level',''),role=q['role'] if r['phase']=='end' else '',finalGood=is_good(q) if r['phase']=='end' else None) for q in ps])

def advance_fate(r):
 if r.get('lancelot') and len(r['results']) in (2,3,4):
  swap=r['fateDeck'].pop();r['fateHistory'].append(dict(round=len(r['results'])+1,swap=swap))
  if swap:
   for q in r['players']:
    if q['role'] in LANCES:q['good']=not is_good(q)
