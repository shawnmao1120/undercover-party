import random,time,json
MAPS=json.load(open('whitechapel_maps.json',encoding='utf8'))
def update(r,now):
 if r['phase']!='investigate':return
 w=r['wc']; mystery=next((p for p in r['players'] if p['id']==w['mystery']),None)
 if not mystery or now-mystery['seen']>=120:finish(r,'警探');return
 if now-mystery['seen']>=30:
  if not w.get('paused'):w['paused']=now
  return
 if w.get('paused'):r['deadline']+=now-w.pop('paused')
 if now>=r['deadline']:advance(r,now)
def advance(r,now):
 w=r['wc'];w['history'].append({'night':w['night'],'round':w['round'],'clues':list(w['clues']),'pieces':list(w['pieces'])});w['done']=[]
 if w['round']>=w['limit']:
  if w['night']>=w['nights']: finish(r,'神秘人');return
  w['night']+=1;w['round']=1;w['secret']=random.randrange(1,w['size']+1);w['clues']=[]
 else:w['round']+=1
 r['deadline']=now+w['seconds']
def finish(r,winner):
 w=r['wc'];w['winner']=winner;r['phase']='end';r['message']=winner+'獲勝'
 for p in r['players']:
  if p.get('spectator'):continue
  p['games']+=1;p['wins']+=int((p['id']==w['mystery'])==(winner=='神秘人'))
 w['awards']={q['name']:('暗夜之王' if q['id']==w['mystery'] else '神探') for q in r['players'] if not q.get('spectator') and ((q['id']==w['mystery'])==(winner=='神秘人'))}
def act(r,p,a,d,host):
 now=time.time();update(r,now)
 if a=='start':
  if not host or r['phase'] not in ('lobby','end'):raise ValueError('無法開始')
  ps=[q for q in r['players'] if not q.get('spectator')]
  if not 2<=len(ps)<=6:raise ValueError('需要2至6人')
  size=int(d.get('size',195));size=size if size in (60,120,195) else 195
  difficulty=d.get('difficulty','classic');limit={'easy':12,'classic':15,'expert':15}.get(difficulty,15)
  r['wc']=dict(size=size,nights=max(1,min(4,int(d.get('nights',4)))),seconds=max(30,min(120,int(d.get('seconds',60)))),limit=limit,night=1,round=1,mystery=random.choice(ps)['id'],secret=random.randrange(1,size+1),clues=[],done=[],marks={},private={},history=[],chat=[],winner='',difficulty=difficulty,pieces=[1,2,3,4,5],awards={})
  r['phase']='investigate';r['deadline']=now+r['wc']['seconds'];r['message']='虛構棋盤線索調查'
 w=r.get('wc'); detective=bool(w and p['id']!=w['mystery'] and not p.get('spectator'))
 if a.startswith('wc_') and r['phase']=='investigate':
  if not detective:raise ValueError('僅警探可操作')
  node=int(d.get('node',1));
  if not 1<=node<=w['size']:raise ValueError('無效節點')
  if a=='wc_move':
   if p['id'] in w['done']:raise ValueError('本輪已操作')
   piece=int(d.get('piece',0))
   if not 0<=piece<5:raise ValueError('無效棋子')
   detectives=[q for q in r['players'] if q['id']!=w['mystery'] and not q.get('spectator') and now-q['seen']<30]
   if detectives and detectives[piece%len(detectives)]['id']!=p['id']:raise ValueError('非你的棋子')
   w['pieces'][piece]=node
   w['done'].append(p['id'])
   if all(q['id'] in w['done'] for q in detectives):advance(r,now)
  elif a=='wc_mark':
   marks=w['private'].setdefault(p['id'],{}) if d.get('private') else w['marks'];key=str(node);marks.pop(key) if key in marks else marks.update({key:p['name']})
  elif a=='wc_chat':
   msg=str(d.get('text','')).strip()[:300]
   if msg:w['chat'].append({'name':p['name'],'text':msg});w['chat']=w['chat'][-100:]
  elif a in ('wc_clue','wc_guess','wc_pass'):
   if p['id'] in w['done']:raise ValueError('本輪已操作')
   if a=='wc_guess' and node==w['secret']:finish(r,'警探')
   elif a=='wc_clue':w['clues'].append({'node':node,'result':('相同區段' if (node-1)//10==(w['secret']-1)//10 else '不同區段') if w['difficulty']=='easy' else ('相同奇偶' if node%2==w['secret']%2 else '不同奇偶') if w['difficulty']=='classic' else ('相同尾數' if node%10==w['secret']%10 else '不同尾數')})
   w['done'].append(p['id'])
   if r['phase']=='investigate' and all(q['id'] in w['done'] for q in r['players'] if q['id']!=w['mystery'] and not q.get('spectator')):advance(r,now)
 out=dict(game='whitechapel',phase=r['phase'],name=r['name'],message=r['message'],deadline=r['deadline'],host=host,me=p['id'],players=[{k:q[k] for k in ('id','name','avatar','wins','games')}|{'online':now-q['seen']<30,'spectator':q.get('spectator',False)} for q in r['players']])
 if w:
  out['wc']={k:v for k,v in w.items() if k not in ('secret','mystery','private','chat','marks','clues','history')};out['wc'].update(role='警探' if detective else '觀戰' if p.get('spectator') else '神秘人',map=MAPS[str(w['size'])],clues=w['clues'] if detective or r['phase']=='end' else [],marks=w['marks'] if detective else {},private=w['private'].get(p['id'],{}),chat=w['chat'] if detective else [],history=w['history'] if r['phase']=='end' else [])
  if p['id']==w['mystery'] or r['phase']=='end':out['wc']['secret']=w['secret']
 return out
