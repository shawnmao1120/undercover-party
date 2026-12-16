import sgs_bridge
import career
import timebomb_room
import ra_bridge, ra_room
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import whitechapel, cardgames
import ranked, chessnet, avalon, chat, soup, bots, localbots
import json,random,secrets,threading,time,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rooms={}; visitors={}; lock=threading.Lock()
bank=json.load(open('questions.json',encoding='utf-8')); avatars=['😀','😎','🐱','🐶','🦊','🐼','🐸','🐵','🐯','🐰','👻','🤖']+[f'turtle{i}' for i in range(1,13)]+[f'a{i}f{j}' for i in range(120) for j in range(8)]; words=[['奶茶','咖啡'],['火鍋','燒烤'],['貓咪','狗狗'],['手機','平板'],['海洋','湖泊'],['軍人','警察'],['蛋糕','麵包'],['電影','電視劇'],['捷運','火車'],['西瓜','哈密瓜']]
def speakers(r):
 return [next(p for p in r['players'] if p['id']==i) for i in r['order']]
def new_round(r):
 ids=[p['id'] for p in r['players'] if p['alive']]; mode=r['config']['mode']
 if mode=='opening': ids=[i for i in r['opening'] if i in ids]
 elif mode in ('random','fair'):
  random.shuffle(ids)
  if mode=='fair' and len(ids)>1 and ids[0]==r.get('last_first'):ids[0],ids[1]=ids[1],ids[0]
 r.update(order=ids,last_first=ids[0],phase='speak',turn=0,votes={},deadline=time.time()+r['seconds'],retry=0)
def begin(r):
 c=r['config']; recent={w for pair in r['used'][-3:] for w in pair}; choices=[x for x in r['pool'] if not recent.intersection(x)] or r['pool']; pair=list(random.choice(choices));r['pool'].remove(pair)
 random.shuffle(pair); n=len(r['players']);u=c['u'];w=c['w'];roles=['臥底']*u+['白板']*w+['平民']*(n-u-w);random.shuffle(roles)
 for q,role in zip(r['players'],roles):q.update(role=role,word='' if role=='白板' else pair[role=='臥底'].strip(),alive=True,correct_game=0,ready=False)
 r['used'].append(sorted(pair));opening=[q['id'] for q in r['players']];random.shuffle(opening)
 r.update(match=r.get('match',0)+1,round=1,history=[],ballots=[],vote_results=[],opening=opening,message='第一輪發言');new_round(r)
def finish(r):
 a=[p for p in r['players'] if p['alive']];bad=sum(p['role']!='平民' for p in a)
 if bad and bad<len(a)-bad:
  r['round']+=1;new_round(r);return
 r['message']='平民獲勝！' if not bad else '臥底陣營獲勝！'
 career.record("undercover",r["players"],["win" if (q["role"]=="平民")== (not bad) else "loss" for q in r["players"]])
 for p in r['players']:
  win=(p['role']=='平民')==(not bad);p['games']+=1;p['wins']+=int(win)
  pts=( {'平民':3,'臥底':5,'白板':7}[p['role']] if win else 0)+p['correct_game']+int(win and p['role']=='平民' and p['alive'])
  p['score']+=pts;p['last_score']=pts;p['correct']+=p['correct_game'];p['role_wins'][p['role']]+=int(win);p['survived']+=int(p['alive']);p['wronged']+=int(p['role']=='平民' and not p['alive']);p['ready']=False
 r['phase']='end' if r['match']>=r['config']['matches'] else 'rest';r['deadline']=time.time()+r['config']['rest']
 if r['phase']=='end':
  r['awards']={label:[p['name'] for p in r['players'] if key(p)==max(map(key,r['players']))] for label,key in [('推理之王',lambda p:p['score']),('最強臥底',lambda p:p['role_wins']['臥底']),('神級白板',lambda p:p['role_wins']['白板']),('神準投票王',lambda p:p['correct']),('生存大師',lambda p:p['survived']),('冤枉大師',lambda p:p['wronged'])]}
def vote_start(r):
 r.update(phase='vote',votes={},targets=[p['id'] for p in r['players'] if p['alive']],deadline=time.time()+r['config']['vote_seconds'],vote_id=r.get('vote_id',0)+1)
def settle(r):
 for i in r['targets']:r['votes'].setdefault(i,None)
 r['ballots'].append(dict(round=r['round'],votes=dict(r['votes'])))
 counts={t:list(r['votes'].values()).count(t) for t in r['targets']};m=max(counts.values());top=[t for t in counts if counts[t]==m]
 names={p['id']:p['name'] for p in r['players']}
 reason=('全員未投票，本輪無人淘汰' if not m else ('、'.join(names[t] for t in top)+' 各獲 '+str(m)+' 票，並列最高票'+('；再次平票，本輪無人淘汰' if r['retry'] else '；進入重新投票') if len(top)>1 else names[top[0]]+' 獲 '+str(m)+' 票，最高票出局'))
 r.setdefault('vote_results',[]).append(dict(round=r['round'],retry=r['retry'],counts=[dict(name=names[t],count=c) for t,c in counts.items()],abstained=[names[i] for i,v in r['votes'].items() if v is None],reason=reason))
 if m and len(top)>1 and not r['retry']:
  r['retry']=1;r['message']='平票！限時重新投票';vote_start(r);return
 if m and len(top)==1:
  q=next(q for q in r['players'] if q['id']==top[0]);q['alive']=False;r['message']=q['name']+' 出局，身分：'+q['role']
  for p in r['players']:
   target=r['votes'].get(p['id']);p['correct_game']+=int(p['role']=='平民' and any(x['id']==target and x['role']!='平民' for x in r['players']))
  finish(r)
 else:r['message']='本輪無人淘汰';r['round']+=1;new_round(r)
def advance(r,text='',reason='完成'):
 speaker=speakers(r)[r['turn']];r['history'].append(dict(round=r['round'],name=speaker['name'],text=text,reason=reason));r['turn']+=1
 if r['turn']>=len(r['order']):vote_start(r)
 else:r['deadline']=time.time()+r['seconds']
def update(r,now):
 if r.get('game') in ('whitechapel','ra','timebomb')+cardgames.GAMES:return
 if r.get('game') in chessnet.GAMES:chessnet.tick(r,now);return
 for q in r['players']:
  if q.get('bot'):q['seen']=now
 if r.get('game')=='soup':soup.update(r,now);localbots.soup_tick(r,now);return
 if r.get('game')=='avalon':bots.tick(r,now);return
 localbots.undercover_tick(r,now,advance,settle)
 if r['players'] and now-r['players'][0]['seen']>=60:
  q=next((q for q in r['players'] if not q.get('bot') and now-q['seen']<30),None)
  if q:r['players'].remove(q);r['players'].insert(0,q)
 if r['phase']=='speak' and now>=r['deadline']:advance(r,reason='超時')
 elif r['phase']=='vote' and now>=r['deadline']:settle(r)
 elif r['phase']=='rest' and (now>=r['deadline'] or all(p['ready'] for p in r['players'])):begin(r)
def reset_room(r,message):
 for k in list(r):
  if k not in ('players','name','password','last','game','used','seconds'):r.pop(k)
 r.update(phase='lobby',message=message,votes={},turn=0,deadline=0,targets=[])
 for q in r['players']:q.update(role='',word='',alive=True,ready=False)
class H(SimpleHTTPRequestHandler):
 def end_headers(self):
  self.send_header("Cache-Control","no-store")
  super().end_headers()
 def do_GET(self):
  route=self.path.split('?')[0]
  if route in ('/sgs/','/sgs/index.html','/sgs/practice.html','/sgs/art.js'):
   self.path='/sgs/index.html' if route=='/sgs/' else route;super().do_GET();return
  if not (route in {'/cardart/'+x+'.jpg' for x in ('bomb','defuse','attack','skip','peek','shuffle','cat','favor','break','repair','rock','map')}) and self.path.split('?')[0] not in ('/','/index.html','/chess.js','/whitechapel.html','/whitechapel.js','/cardgames.html','/ra.html','/timebomb_practice.html'):self.send_error(404);return
  self.path=self.path.split('?')[0] if self.path.split('?')[0]!='/' else '/index.html';super().do_GET()
 def do_HEAD(self):
  route=self.path.split('?')[0]
  if route in ('/sgs/','/sgs/index.html','/sgs/practice.html','/sgs/art.js'):
   self.path='/sgs/index.html' if route=='/sgs/' else route;super().do_HEAD();return
  if not (route in {'/cardart/'+x+'.jpg' for x in ('bomb','defuse','attack','skip','peek','shuffle','cat','favor','break','repair','rock','map')}) and self.path.split('?')[0] not in ('/','/index.html','/chess.js','/whitechapel.html','/whitechapel.js','/cardgames.html','/ra.html','/timebomb_practice.html'):self.send_error(404);return
  self.path=self.path.split('?')[0] if self.path.split('?')[0]!='/' else '/index.html';super().do_HEAD()
 def do_POST(self):
  if self.path.split('?')[0]=='/sgs/api':
   try:
    n=int(self.headers['Content-Length'])
    if not 0<n<=8192: raise ValueError('Invalid request size')
    d=json.loads(self.rfile.read(n))
    if not isinstance(d,dict): raise ValueError('Invalid request')
    out=sgs_bridge.act(d);self.send_response(400 if 'error' in out else 200)
   except Exception: out={'error':'三國殺請求失敗'};self.send_response(400)
   self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
  if self.path.split('?')[0].startswith('/sgs/'):
   self.send_error(404);return
  if self.path.split('?')[0]=='/ra-api':
   try:
    n=int(self.headers['Content-Length'])
    if not 0<n<=8192: raise ValueError('Invalid request size')
    out=ra_bridge.act(json.loads(self.rfile.read(n))); self.send_response(400 if 'error' in out else 200)
   except Exception as e: out={'error':str(e)};self.send_response(400)
   self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
  try:
   d=json.loads(self.rfile.read(int(self.headers['Content-Length']))); a=d['action']; token=d.get('token'); code=d.get('code')
   with lock:
    if a.startswith("wc_"):
     out=whitechapel.act(d);self.send_response(200);self.send_header("Content-Type","application/json");self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a=='career':
     out=career.read(d.get('visitor'));self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(out).encode());return
    now=time.time()
    for k in list(visitors):
     if now-visitors[k]["seen"]>30:del visitors[k]
    visitor=d.get("visitor")
    if isinstance(visitor,str) and 16<=len(visitor)<=80:
     profile=visitors.setdefault(visitor,{'name':'','avatar':avatars[0]})
     profile['seen']=now
     if a=='list':
      profile['name']=str(d.get('name','')).strip()[:20]
      profile['avatar']=d.get('avatar') if d.get('avatar') in avatars else avatars[0]
    for k in list(rooms):
     if now-rooms[k].get("last",now)>1800:del rooms[k]
    if a.startswith('rank_'):
     raise ValueError('排位競技已停止開放')
    if a.startswith('chat_'):
     out=chat.act(a,d,rooms,visitors,now)
     self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a=="list":
     out={"online":len(visitors),"rooms":[{"code":k,"name":v["name"],"private":bool(v["password"]),"host":v["players"][0]["name"],"count":len(v["players"]),"capacity":v.get("capacity",10 if v.get("game")=="avalon" else 12),"phase":v["phase"],"game":v.get("game","undercover")} for k,v in rooms.items() if v["players"] and not v.get('ranked')]}
     roster=[]
     for vid,profile in visitors.items():
      item={'id':profile.setdefault('public_id',secrets.token_hex(12)),'self':vid==visitor,'name':profile['name'] or '匿名訪客','avatar':profile['avatar'],'status':'大廳中','room':None,'join':None}
      for rc,rr in rooms.items():
       pp=next((q for q in rr['players'] if q.get('visitor')==vid and now-q['seen']<30),None)
       if pp:
        item.update(name=pp['name'],avatar=pp['avatar'],status={'lobby':'等待中','end':'結算中'}.get(rr['phase'],'遊戲中'),room='私人房' if rr['password'] else rr['name'],join=rc if not rr['password'] and rr['phase']=='lobby' and len(rr['players'])<(10 if rr.get('game')=='avalon' else 12) else None)
        break
      roster.append(item)
     out['roster']=roster
     self.send_response(200);self.send_header("Content-Type","application/json; charset=utf-8");self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a=='create':
     if d.get('game','undercover') not in ('undercover','avalon','soup','whitechapel','ra','timebomb')+chessnet.GAMES+cardgames.GAMES:raise ValueError('遊戲不存在')
     if not str(d.get('name','')).strip():raise ValueError('請輸入暱稱')
     password=str(d.get('password',''))[:64] if d.get('private') else ''
     if d.get('private') and not password:raise ValueError('請設定私人房密碼')
     code=str(random.randint(100000,999999))
     while code in rooms:code=str(random.randint(100000,999999))
     rooms[code]={'players':[],'phase':'lobby','message':'等待玩家加入','votes':{},'turn':0,'deadline':0,'seconds':30,'targets':[],'used':[],'name':str(d.get('roomName','')).strip()[:40] or '歡樂派對房','password':password,'last':now,'game':d.get('game') if d.get('game') in ('avalon','soup','whitechapel','ra','timebomb')+chessnet.GAMES+cardgames.GAMES else 'undercover'}
    r=rooms.get(code)
    if a=='create' and r and r['game']=='whitechapel':r.update(capacity=max(2,min(6,int(d.get('capacity',6)))),wc_mode='one' if d.get('gameMode')=='one' else 'four',assignment=d.get('assignment','random'))
    if a=='create' and r and r['game'] in cardgames.GAMES:
     lo,hi=cardgames.LIMIT[r['game']];r['capacity']=max(lo,min(hi,int(d.get('capacity',hi))))
    if a=='create' and r and r['game']=='ra':r['capacity']=max(2,min(5,int(d.get('capacity',5))))
    if a=='create' and r and r['game']=='timebomb':r['capacity']=max(4,min(8,int(d.get('capacity',8))))
    if not r:raise ValueError('找不到房間')
    if a=='join' and not secrets.compare_digest(str(d.get('password','')).encode(),r['password'].encode()):raise ValueError('房間密碼錯誤')
    if a=='join' and r.get('game')=='mine':
     old=next((q for q in r['players'] if q['token']==token),None)
     if old:a='state'
     elif career.valid(visitor) and any(q.get('visitor')==visitor for q in r['players']):raise ValueError('已有座位，請使用原瀏覽器重新連線')
    if a=='join' and r.get('game')=='timebomb' and career.valid(visitor):
     old=next((q for q in r['players'] if q.get('visitor')==visitor and (q.get('tb_away') or now-q['seen']>=30)),None)
     if old:token=old['token'];a='state'
    if a in ('create','join'):
     spectator=False
     if r.get('game') in chessnet.GAMES:
      spectator=len(r['players'])>=2
      if len(r['players'])>=12:raise ValueError('房間已滿')
     elif r['phase']!='lobby' or len(r['players'])>=(r.get('capacity',6) if r.get('game') in ('whitechapel','ra','timebomb')+cardgames.GAMES else 10 if r.get('game')=='avalon' else 12):raise ValueError('房間已滿或遊戲已開始')
     name=str(d.get('name','')).strip()[:20]
     if not name:raise ValueError('請輸入暱稱')
     token=secrets.token_urlsafe(24);r['players'].append({'id':secrets.token_hex(5),'token':token,'name':name,'alive':True,'role':'','word':'','avatar':d.get('avatar') if d.get('avatar') in avatars else avatars[0],'wins':0,'games':0,'seen':time.time(),'visitor':visitor,'spectator':spectator,'ready':False})
    p=next((p for p in r['players'] if p['token']==token),None)
    if not p or p.get('bot'):raise ValueError('請重新加入')
    if r.get('game') in chessnet.GAMES:chessnet.tick(r,now)
    host=p['id']==r.get('ch_host',r['players'][0]['id']);p['seen']=time.time();r['last']=now
    if r.get('ranked') and a in ('close_room','end_game','restart_game','start','ch_swap','ch_ready'):raise ValueError('排位不允許此操作')
    if r.get('ranked') and a=='leave' and r['phase']=='playing':
     r['escape']=p['uid'];chessnet.finish(r,-1 if r['players'][0] is p else 1)
     p['seen']=0;self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"left":true}');return
    if r.get('game')=='timebomb':
     out=timebomb_room.act(r,p,a,d,host,code,now)
     if not r['players']:rooms.pop(code,None)
     self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if r.get('game')=='ra':
     out=ra_room.act(r,p,a,d,host,code,now)
     if not r['players']:rooms.pop(code,None)
     self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if r.get('game') in cardgames.GAMES:
     out=cardgames.act(r,p,a,d,host,code,now)
     if not r['players']:rooms.pop(code,None)
     self.send_response(200)
     if r.get('game')=='mine':self.send_header('Cache-Control','no-store')
     self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if r.get('game')=='whitechapel':
     out=whitechapel.party_act(r,p,a,d,host,code,now);
     if not r['players']:rooms.pop(code,None)
     self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a in ('close_room','end_game','restart_game'):
     if not host:raise ValueError('只有房主可以管理房間')
     if a=='close_room':
      del rooms[code];self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"left":true}');return
     reset_room(r,'房主提前結束遊戲' if a=='end_game' else '房主重置遊戲，請重新開始')
    if a=='leave' and r.get('ranked'):
     self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"left":true}');return
    if a=='leave':
     if r.get('game') in chessnet.GAMES and not p.get('spectator'):
      r['phase']='lobby';r['board']=[];r['rev']=r.get('rev',0)+1
      for q in r['players']:q['ready']=False
     elif r['phase'] not in ('lobby','end') and not p.get('spectator'):reset_room(r,p['name']+' 離開，本局取消，不計勝負')
     r['players'].remove(p)
     if not any(not q.get('bot') for q in r['players']):del rooms[code]
     elif r['players'][0].get('spectator') or r['players'][0].get('bot'):
      q=next((q for q in r['players'] if not q.get('spectator') and not q.get('bot')),None)
      if q:r['players'].remove(q);r['players'].insert(0,q)
     if r.get('game') in chessnet.GAMES:
      if r['players'] and r.get('ch_host')==p['id']:r['ch_host']=r['players'][0]['id']
      for i,q in enumerate(r['players']):q['spectator']=i>=2
     self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"left":true}');return
    if r.get('game') in chessnet.GAMES:
     out=chessnet.act(r,p,a,d,host);out.update(code=code,token=token);self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a in ('bot_add','bot_fill'):bots.manage(r,a,d,host,now)
    if a=='kick':
     if not host or r['phase'] not in ('lobby','end'):raise ValueError('只能在大廳或結算踢除玩家')
     r['players']=[q for q in r['players'] if q is p or q['id']!=d.get('target')]
    if r.get('game')=='soup':
     out=soup.act(r,p,a,d,host);out.update(code=code,token=token);self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if r.get('game')=='avalon':
     d['code']=code;out=avalon.act(r,p,a,d,host);self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    update(r,now)
    if a=='start':
     if not host or r['phase'] not in ('lobby','end'):raise ValueError('無法開始')
     n=len(r['players']); u=int(d.get('undercover',1)); w=int(bool(d.get('white')))
     if n<3 or u<1 or u+w>=n-u-w:raise ValueError('平民必須多於特殊角色，至少三人')
     pairs=[x.split('/') for x in d.get('custom','').splitlines() if x.count('/')==1 and all(y.strip() for y in x.split('/'))]; pool=pairs or [x['pair'] for x in bank if d.get('category','全部') in ('全部',x['category']) and d.get('difficulty','全部') in ('全部',x['difficulty'])]; available=[x for x in pool if sorted(x) not in r['used']];
     if not available:raise ValueError('此題庫已用完，請切換分類或難度，或建立新房間')
     matches=max(1,min(20,int(d.get('matches',10))))
     unique={tuple(sorted(x)):x for x in available};available=list(unique.values())
     if len(available)<matches:raise ValueError('不重複題目不足，請增加題庫或減少局數')
     mode=d.get('mode','fair');mode=mode if mode in ('fixed','opening','random','fair') else 'fair'
     r.update(config=dict(u=u,w=w,matches=matches,rest=max(10,min(60,int(d.get('rest',30)))),vote_seconds=max(15,min(90,int(d.get('vote_seconds',30)))),mode=mode),pool=available,match=0,seconds=max(10,min(120,int(d.get('seconds',30)))),awards={})
     for q in r['players']:q.update(score=0,wins=0,games=0,correct=0,role_wins={'平民':0,'臥底':0,'白板':0},survived=0,wronged=0)
     begin(r)
    if a=='ready' and r['phase']=='rest':p['ready']=True;update(r,now)
    if a=='next':
     if r['phase']!='speak' or p is not speakers(r)[r['turn']]:raise ValueError('只有當前發言者可以結束發言')
     if d.get('match')!=r.get('match') or d.get('round')!=r.get('round') or d.get('turn')!=r['turn']:raise ValueError('發言已切換')
     advance(r,str(d.get('text','')).strip()[:500])
    if a=='vote' and r['phase']=='vote' and p['alive'] and p['id'] not in r['votes']:
     if d.get('vote_id')!=r.get('vote_id'):raise ValueError('投票已切換')
     target=d.get('target')
     if target not in r['targets'] or target==p['id']:raise ValueError('不能投給自己或無效玩家')
     r['votes'][p['id']]=target
     if len(r['votes'])==len(r['targets']):settle(r)
    out={k:v for k,v in r.items() if k not in ('players','votes','used','password','last','pool','ballots','_bot_next')};out.update(code=code,token=token,host=host,me=p['id'],word=p['word'],voted=p['id'] in r['votes'],voteCount=len(r['votes']),players=[{k:v for k,v in q.items() if k not in ('token','word','role','seen','visitor')}|{'online':time.time()-q['seen']<12}|({'role':q['role'],'word':q['word']} if r['phase'] in ('end','rest') else {}) for q in r['players']]); 
    out['vote_status']=[dict(id=q['id'],name=q['name'],voted=q['id'] in r['votes'],online=time.time()-q['seen']<12) for q in r['players'] if q['alive']] if r['phase']=='vote' else []
    self.send_response(200)
  except Exception as e:out={'error':str(e)};self.send_response(400)
  self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode())
def tick():
 while True:
  time.sleep(.25)
  with lock:
   for r in rooms.values():
    try:update(r,time.time())
    except Exception as e:print("tick error",e,flush=True)
if __name__=='__main__':
 threading.Thread(target=tick,daemon=True).start()
 ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('PORT','8000'))),H).serve_forever()
