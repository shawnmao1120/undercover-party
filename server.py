from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import avalon, chat
import json,random,secrets,threading,time,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rooms={}; visitors={}; lock=threading.Lock()
bank=json.load(open('questions.json',encoding='utf-8')); avatars=['😀','😎','🐱','🐶','🦊','🐼','🐸','🐵','🐯','🐰','👻','🤖']; words=[['奶茶','咖啡'],['火鍋','燒烤'],['貓咪','狗狗'],['手機','平板'],['海洋','湖泊'],['軍人','警察'],['蛋糕','麵包'],['電影','電視劇'],['捷運','火車'],['西瓜','哈密瓜']]
def finish(r):
 a=[p for p in r['players'] if p['alive']]; bad=sum(p['role']!='平民' for p in a)
 if not bad:r['phase']='end';r['message']='平民獲勝！'
 elif bad>=len(a)-bad:r['phase']='end';r['message']='臥底陣營獲勝！'
 else:r['round']=r.get('round',1)+1;r['phase']='speak';r['turn']=0;r['votes']={};r['deadline']=time.time()+r['seconds']
 if r['phase']=='end':
  for p in r['players']:
   p['games']+=1; p['wins']+=int((p['role']=='平民')==(not bad))
def advance(r, text='', reason='完成'):
 speaker=[p for p in r['players'] if p['alive']][r['turn']]
 r.setdefault('history',[]).append(dict(round=r.get('round',1),name=speaker['name'],text=text,reason=reason))
 r['turn']+=1
 if r['turn']>=sum(p['alive'] for p in r['players']):r['phase']='vote';r['votes']={};r['targets']=[p['id'] for p in r['players'] if p['alive']]
 else:r['deadline']=time.time()+r['seconds']
class H(SimpleHTTPRequestHandler):
 def do_GET(self):
  if self.path.split('?')[0] not in ('/','/index.html'):self.send_error(404);return
  self.path='/index.html';super().do_GET()
 def do_HEAD(self):
  if self.path.split('?')[0] not in ('/','/index.html'):self.send_error(404);return
  self.path='/index.html';super().do_HEAD()
 def do_POST(self):
  try:
   d=json.loads(self.rfile.read(int(self.headers['Content-Length']))); a=d['action']; token=d.get('token'); code=d.get('code')
   with lock:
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
    if a.startswith('chat_'):
     out=chat.act(a,d,rooms,visitors,now)
     self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if a=="list":
     out={"online":len(visitors),"rooms":[{"code":k,"name":v["name"],"private":bool(v["password"]),"host":v["players"][0]["name"],"count":len(v["players"]),"phase":v["phase"],"game":v.get("game","undercover")} for k,v in rooms.items() if v["players"]]}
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
     if not str(d.get('name','')).strip():raise ValueError('請輸入暱稱')
     password=str(d.get('password',''))[:64] if d.get('private') else ''
     if d.get('private') and not password:raise ValueError('請設定私人房密碼')
     code=str(random.randint(100000,999999))
     while code in rooms:code=str(random.randint(100000,999999))
     rooms[code]={'players':[],'phase':'lobby','message':'等待玩家加入','votes':{},'turn':0,'deadline':0,'seconds':30,'targets':[],'used':[],'name':str(d.get('roomName','')).strip()[:40] or '歡樂派對房','password':password,'last':now,'game':'avalon' if d.get('game')=='avalon' else 'undercover'}
    r=rooms.get(code)
    if not r:raise ValueError('找不到房間')
    if a=='join' and not secrets.compare_digest(str(d.get('password','')).encode(),r['password'].encode()):raise ValueError('房間密碼錯誤')
    if a in ('create','join'):
     if r['phase']!='lobby' or len(r['players'])>=(10 if r.get('game')=='avalon' else 12):raise ValueError('房間已滿或遊戲已開始')
     name=str(d.get('name','')).strip()[:20]
     if not name:raise ValueError('請輸入暱稱')
     token=secrets.token_urlsafe(24);r['players'].append({'id':secrets.token_hex(5),'token':token,'name':name,'alive':True,'role':'','word':'','avatar':d.get('avatar') if d.get('avatar') in avatars else avatars[0],'wins':0,'games':0,'seen':time.time(),'visitor':visitor})
    p=next((p for p in r['players'] if p['token']==token),None)
    if not p:raise ValueError('請重新加入')
    p['visitor']=visitor;host=p is r['players'][0];p['seen']=time.time();r['last']=now
    if a=='leave':
     if r['phase'] not in ('lobby','end'):raise ValueError('遊戲進行中，請等待結算再離開')
     r['players'].remove(p)
     if not r['players']:del rooms[code]
     self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"left":true}');return
    if a=='kick':
     if not host or r['phase'] not in ('lobby','end'):raise ValueError('只能在大廳或結算踢除玩家')
     r['players']=[q for q in r['players'] if q is p or q['id']!=d.get('target')]
    if r.get('game')=='avalon':
     d['code']=code;out=avalon.act(r,p,a,d,host);self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode());return
    if r['phase']=='speak' and time.time()>=r['deadline']:advance(r,reason='超時')
    if a=='start':
     if not host or r['phase'] not in ('lobby','end'):raise ValueError('無法開始')
     n=len(r['players']); u=int(d.get('undercover',1)); w=int(bool(d.get('white')))
     if n<3 or u<1 or u+w>=n-u-w:raise ValueError('平民必須多於特殊角色，至少三人')
     pairs=[x.split('/') for x in d.get('custom','').splitlines() if x.count('/')==1 and all(y.strip() for y in x.split('/'))]; pool=pairs or [x['pair'] for x in bank if d.get('category','全部') in ('全部',x['category']) and d.get('difficulty','全部') in ('全部',x['difficulty'])]; available=[x for x in pool if sorted(x) not in r['used']];
     if not available:raise ValueError('此題庫已用完，請切換分類或難度，或建立新房間')
     pair=random.choice(available);r['used'].append(sorted(pair));random.shuffle(pair);roles=['臥底']*u+['白板']*w+['平民']*(n-u-w);random.shuffle(roles)
     for q,role in zip(r['players'],roles):q.update(role=role,word='' if role=='白板' else pair[role=='臥底'].strip(),alive=True)
     r.update(phase='speak',turn=0,round=1,history=[],seconds=max(10,min(120,int(d.get('seconds',30)))),message='第一輪發言',votes={});r['deadline']=time.time()+r['seconds']
    if a=='next':
     if r['phase']!='speak' or p is not [q for q in r['players'] if q['alive']][r['turn']]:raise ValueError('只有當前發言者可以結束發言')
     if d.get('round')!=r.get('round') or d.get('turn')!=r['turn']:raise ValueError('發言已切換')
     advance(r,str(d.get('text','')).strip()[:500])
    if a=='vote' and r['phase']=='vote' and p['alive'] and p['id'] not in r['votes']:
     target=d.get('target')
     if target not in r['targets'] or target==p['id']:raise ValueError('不能投給自己或無效玩家')
     r['votes'][p['id']]=target
     if len(r['votes'])==sum(q['alive'] for q in r['players']):
      counts={t:list(r['votes'].values()).count(t) for t in r['targets']}; top=[t for t in counts if counts[t]==max(counts.values())]
      if len(top)>1:r['message']='平票！重新投票';r['votes']={};r['targets']=[q['id'] for q in r['players'] if q['alive']]
      else:
       q=next(q for q in r['players'] if q['id']==top[0]);q['alive']=False;r['message']=q['name']+' 出局，身分：'+q['role'];finish(r)
    out={k:v for k,v in r.items() if k not in ('players','votes','used','password','last')};out.update(code=code,token=token,host=host,me=p['id'],word=p['word'],voted=p['id'] in r['votes'],voteCount=len(r['votes']),players=[{k:v for k,v in q.items() if k not in ('token','word','role','seen','visitor')}|{'online':time.time()-q['seen']<12}|({'role':q['role'],'word':q['word']} if r['phase']=='end' else {}) for q in r['players']]); self.send_response(200)
  except Exception as e:out={'error':str(e)};self.send_response(400)
  self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode())
def tick():
 while True:
  time.sleep(.25)
  with lock:
   for r in rooms.values():
    if r.get('game')!='avalon' and r['phase']=='speak' and time.time()>=r['deadline']:advance(r,reason='超時')
if __name__=='__main__':
 threading.Thread(target=tick,daemon=True).start()
 ThreadingHTTPServer(('0.0.0.0',int(os.environ.get('PORT','8000'))),H).serve_forever()
