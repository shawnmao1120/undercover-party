from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import json,random,secrets,threading,time,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rooms={}; lock=threading.Lock()
words=[['奶茶','咖啡'],['火鍋','燒烤'],['貓咪','狗狗'],['手機','平板'],['海洋','湖泊'],['軍人','警察'],['蛋糕','麵包'],['電影','電視劇'],['捷運','火車'],['西瓜','哈密瓜']]
def finish(r):
 a=[p for p in r['players'] if p['alive']]; bad=sum(p['role']!='平民' for p in a)
 if not bad:r['phase']='end';r['message']='平民獲勝！'
 elif bad>=len(a)-bad:r['phase']='end';r['message']='臥底陣營獲勝！'
 else:r['phase']='speak';r['turn']=0;r['votes']={};r['deadline']=time.time()+r['seconds']
def advance(r):
 r['turn']+=1
 if r['turn']>=sum(p['alive'] for p in r['players']):r['phase']='vote';r['votes']={};r['targets']=[p['id'] for p in r['players'] if p['alive']]
 else:r['deadline']=time.time()+r['seconds']
class H(SimpleHTTPRequestHandler):
 def do_POST(self):
  try:
   d=json.loads(self.rfile.read(int(self.headers['Content-Length']))); a=d['action']; token=d.get('token'); code=d.get('code')
   with lock:
    if a=='create':
     code=str(random.randint(100000,999999))
     while code in rooms:code=str(random.randint(100000,999999))
     rooms[code]={'players':[],'phase':'lobby','message':'等待玩家加入','votes':{},'turn':0,'deadline':0,'seconds':30,'targets':[]}
    r=rooms.get(code)
    if not r:raise ValueError('找不到房間')
    if a in ('create','join'):
     if r['phase']!='lobby' or len(r['players'])>=12:raise ValueError('房間已滿或遊戲已開始')
     name=str(d.get('name','')).strip()[:20]
     if not name:raise ValueError('請輸入暱稱')
     token=secrets.token_urlsafe(24);r['players'].append({'id':secrets.token_hex(5),'token':token,'name':name,'alive':True,'role':'','word':''})
    p=next((p for p in r['players'] if p['token']==token),None)
    if not p:raise ValueError('請重新加入')
    host=p is r['players'][0]
    if r['phase']=='speak' and time.time()>=r['deadline']:advance(r)
    if a=='start':
     if not host or r['phase'] not in ('lobby','end'):raise ValueError('無法開始')
     n=len(r['players']); u=int(d.get('undercover',1)); w=int(bool(d.get('white')))
     if n<3 or u<1 or u+w>=n-u-w:raise ValueError('平民必須多於特殊角色，至少三人')
     pairs=[x.split('/') for x in d.get('custom','').splitlines() if x.count('/')==1 and all(y.strip() for y in x.split('/'))]; pair=random.choice(pairs or words);roles=['臥底']*u+['白板']*w+['平民']*(n-u-w);random.shuffle(roles)
     for q,role in zip(r['players'],roles):q.update(role=role,word='' if role=='白板' else pair[role=='臥底'].strip(),alive=True)
     r.update(phase='speak',turn=0,seconds=max(10,min(120,int(d.get('seconds',30)))),message='第一輪發言',votes={});r['deadline']=time.time()+r['seconds']
    if a=='next' and r['phase']=='speak':
     if host or p is [q for q in r['players'] if q['alive']][r['turn']]:advance(r)
    if a=='vote' and r['phase']=='vote' and p['alive'] and p['id'] not in r['votes']:
     target=d.get('target')
     if target not in r['targets'] or target==p['id']:raise ValueError('不能投給自己或無效玩家')
     r['votes'][p['id']]=target
     if len(r['votes'])==sum(q['alive'] for q in r['players']):
      counts={t:list(r['votes'].values()).count(t) for t in r['targets']}; top=[t for t in counts if counts[t]==max(counts.values())]
      if len(top)>1:r['message']='平票！重新投票';r['votes']={};r['targets']=[q['id'] for q in r['players'] if q['alive']]
      else:
       q=next(q for q in r['players'] if q['id']==top[0]);q['alive']=False;r['message']=q['name']+' 出局，身分：'+q['role'];finish(r)
    out={k:v for k,v in r.items() if k not in ('players','votes')};out.update(code=code,token=token,host=host,me=p['id'],word=p['word'],voted=p['id'] in r['votes'],voteCount=len(r['votes']),players=[{k:v for k,v in q.items() if k not in ('token','word','role')}|({'role':q['role'],'word':q['word']} if r['phase']=='end' else {}) for q in r['players']]); self.send_response(200)
  except Exception as e:out={'error':str(e)};self.send_response(400)
  self.send_header('Content-Type','application/json; charset=utf-8');self.end_headers();self.wfile.write(json.dumps(out,ensure_ascii=False).encode())
import os
ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8000'))), H).serve_forever()
