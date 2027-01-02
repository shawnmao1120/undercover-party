import avatars377a
import space_wolves_bridge
import space_wolves_remake_beta1_bridge
import sgs_bridge
import tide_bridge
import moon_bridge
import nightwatch_bridge
import ember_bridge
import volcano
import deepsea_bridge
import werewolf_room
import career, static125, request380
import timebomb_room
import ra_bridge, ra_room
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
import whitechapel, cardgames
import ranked, chessnet, avalon, chat, soup, bots, localbots, social, notice119, profile120, lifecycle121, storage121
import json,random,secrets,threading,time,os,gzip
os.chdir(os.path.dirname(os.path.abspath(__file__)))
SEATS={'avalon':(5,10),'soup':(2,12),'undercover':(3,12)}
rooms={}; visitors={}; lock=threading.Lock()
INSTANCE121=secrets.token_hex(12)

def drop_room121(code,r):
 rooms.pop(code,None)
 if r.get("game")=="whitechapel":whitechapel.R.pop("PW"+code,None)
 if r.get("game")=="ra":ra_bridge.schedule_retire377(r.get("ra_sessions"))

def health121():
 def engine(bridge):
  child=bridge.proc
  if time.monotonic()<bridge.retry_at:return "recovering"
  if child is None:return "idle"
  return "running" if child.poll() is None else "recovering"
 return {"version":"V3.8.0","core":"online","sgs":engine(sgs_bridge),"ra":engine(ra_bridge),"database":storage121.status(),"waitGrace":lifecycle121.WAIT_GRACE,"serverNow":int(time.time())}
# Live presence remains separate from recent departures (no chat access for offline entries).
recent_offline115={}
PRESENCE_TIMEOUT115=30
OFFLINE_RETAIN115=120
def expire_presence115(now):
 for vid,profile in list(visitors.items()):
  age=now-profile['seen']
  if age>PRESENCE_TIMEOUT115:
   del visitors[vid]
   if profile.get('name') and age<=PRESENCE_TIMEOUT115+OFFLINE_RETAIN115:
    profile.setdefault('public_id',social.uid(vid))
    recent_offline115[vid]=profile.copy();recent_offline115[vid].pop('_notice_online119',None)
 for vid,profile in list(recent_offline115.items()):
  if now-profile['seen']>PRESENCE_TIMEOUT115+OFFLINE_RETAIN115:del recent_offline115[vid]
 # Keep the transient roster bounded on the free server.
 if len(recent_offline115)>150:
  for vid in sorted(recent_offline115,key=lambda vid:recent_offline115[vid]['seen'])[:-150]:
   del recent_offline115[vid]
def offline_roster115():
 return [dict(id=p['public_id'],self=False,name=p['name'],avatar=p['avatar'],status='離線',presence='offline',room=None,join=None,inviteEnabled=False)
         for p in sorted(recent_offline115.values(),key=lambda p:p['seen'],reverse=True)]

# Short-lived entry receipts. Only the original random attempt ID and visitor can recover its seat.
entry_receipts112={}
def entry_key112(d):
 attempt=d.get('entryId');visitor=d.get('visitor')
 if not career.valid(visitor) or not isinstance(attempt,str) or len(attempt)!=32 or any(c not in '0123456789abcdef' for c in attempt):return None
 return visitor,attempt
def prune_entries112(now):
 for k,v in list(entry_receipts112.items()):
  if now-v[2]>600:del entry_receipts112[k]
 while len(entry_receipts112)>4096:del entry_receipts112[next(iter(entry_receipts112))]

bank=json.load(open('questions.json',encoding='utf-8')); avatars=avatars377a.VALUES; words=[['奶茶','咖啡'],['火鍋','燒烤'],['貓咪','狗狗'],['手機','平板'],['海洋','湖泊'],['軍人','警察'],['蛋糕','麵包'],['電影','電視劇'],['捷運','火車'],['西瓜','哈密瓜']]
# Only the waiting room host may read or replace unpublished questions.
def setup15(r,p,a,d,host):
 game=r['game']
 if game not in ('soup','undercover'):return {}
 if a=='save_setup' and (not host or r['phase']!='lobby'):raise ValueError('僅等待房房主可以修改設定')
 if r['phase']!='lobby':return {}
 uid=r['players'][0]['id']
 if r.get('_owner15')!=uid:
  r.pop('_prefs15',None);r['_owner15']=uid
 uc=game=='undercover'
 defaults=dict(category='全部',difficulty='全部',seconds=30 if uc else 600)
 defaults.update(dict(mode='fair',undercover=1,white=False,matches=10,rest=30,vote_seconds=30,custom='') if uc else dict(mode='pick',master=uid,question='',answer=''))
 prefs=r.get('_prefs15',defaults)
 ids=[q['id'] for q in r['players']]
 if not uc and prefs['master'] not in ids:prefs['master']=uid
 if a=='save_setup':
  raw=d.get('options')
  if not isinstance(raw,dict):raise ValueError('請確認遊戲設定')
  opt={k:raw.get(k,v) for k,v in defaults.items()}
  if any(type(opt[k])!=type(v) for k,v in defaults.items()):raise ValueError('請確認欄位格式')
  def check(k,lo,hi):
   if not lo<=opt[k]<=hi:raise ValueError(f'數值需介於 {lo} 到 {hi}')
  if uc:
   check('undercover',1,5);check('matches',1,20);check('rest',10,60);check('vote_seconds',15,90);check('seconds',10,120)
   if opt['mode'] not in ('fair','fixed','random','opening'):raise ValueError('無效的發言順序')
   if 2*(opt['undercover']+opt['white'])>=r['capacity']:raise ValueError('平民必須多於臥底和白板的總人數，請提高房間上限或減少特殊角色')
   pairs=[]
   for line in opt['custom'].splitlines():
    if not line.strip():continue
    words=[x.strip() for x in line.split('/')]
    if len(words)!=2 or not all(words) or words[0]==words[1]:raise ValueError('每行請填兩個不同的詞語，用 / 分隔')
    pairs.append(words)
   opt['custom']='\n'.join('/'.join(pair) for pair in pairs)
   pool=pairs or [x['pair'] for x in bank if opt['category'] in ('全部',x['category']) and opt['difficulty'] in ('全部',x['difficulty'])]
   count=len({tuple(sorted(x)) for x in pool if sorted(x) not in r['used']})
   if count<opt['matches']:raise ValueError(f'目前可用 {count} 組不重複詞語，請減少局數或更換題庫')
  else:
   check('seconds',60,3600)
   if opt['mode'] not in ('pick','random','rotate') or opt['master'] not in ids:raise ValueError('請重新選擇主持人')
   q=opt['question']=opt['question'].strip();ans=opt['answer']=opt['answer'].strip()
   if q or ans:
    if not q or not ans or len(q)>500 or len(ans)>1500:raise ValueError('請填寫湯面與湯底，最多各 500 和 1500 字')
    opt.update(master=uid,mode='pick')
   elif not any(opt['category'] in ('全部',x[0]) and opt['difficulty'] in ('全部',x[1]) and x[2] not in r['used'] for x in soup.BANK):raise ValueError('此分類與難度沒有可用題目，請改選其他組合')
  if opt.get('question') or opt.get('custom'):opt.update(category='全部',difficulty='全部')
  prefs=r['_prefs15']=opt
 if a=='start' and d.get('fromSetup') is True:d.update(prefs)
 public={k:v for k,v in prefs.items() if k not in ('question','answer','custom')}
 public['customized']=bool(prefs.get('question') or prefs.get('custom'))
 if host:public.update(prefs)
 return public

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
 if r.get('game')=='volcano':volcano.tick(r,now);return
 if r.get('game')=='werewolf':werewolf_room.tick(r,now);return
 if r.get("phase")=="lobby":return # No waiting-room AI/timer work.
 if r.get('game') in ('whitechapel','ra','timebomb')+cardgames.GAMES:return
 if r.get('game') in chessnet.GAMES:chessnet.tick(r,now);return
 for q in r['players']:
  if q.get('bot'):q['seen']=now
 if r.get('game')=='soup':soup.update(r,now);localbots.soup_tick(r,now);return
 if r.get('game')=='avalon':bots.tick(r,now);return
 localbots.undercover_tick(r,now,advance,settle)
 if r['phase']!='lobby' and r['players'] and now-r['players'][0]['seen']>=60:
  q=next((q for q in r['players'] if not q.get('bot') and now-q['seen']<30),None)
  if q:r['players'].remove(q);r['players'].insert(0,q)
 if r['phase']=='speak' and now>=r['deadline']:advance(r,reason='超時')
 elif r['phase']=='vote' and now>=r['deadline']:settle(r)
 elif r['phase']=='rest' and (now>=r['deadline'] or all(p['ready'] for p in r['players'])):begin(r)
def reset_room(r,message):
 if r.get('soup'):r['_lastSoup15']=r['soup']['master']
 for k in list(r):
  if k not in ('players','name','password','last','game','used','seconds','capacity','avOptions','_prefs15','_owner15','_lastSoup15','boardOptions','ch_host'):r.pop(k)
 r.update(phase='lobby',message=message,votes={},turn=0,deadline=0,targets=[])
 for q in r['players']:q.update(role='',word='',alive=True,ready=False)
class H(SimpleHTTPRequestHandler):
 timeout=20
 def send_json_rc13(self,status,payload):
  # Do not attempt a second response on a disconnected socket.
  try:
   self.send_response(status)
   self.send_header('Content-Type','application/json; charset=utf-8')
   # Public room/roster snapshots only: no compression of private state or credentials.
   if getattr(self,'public_list376',False) and status==200:
    self.send_header('Vary','Accept-Encoding')
    if len(payload)>=1024 and static125.accepts_gzip(self.headers.get('Accept-Encoding')):
     compressed=gzip.compress(payload,compresslevel=1,mtime=0)
     if len(compressed)<len(payload):
      payload=compressed
      self.send_header('Content-Encoding','gzip')
   self.send_header('Content-Length',str(len(payload)))
   self.end_headers()
   self.wfile.write(payload)
  except (OSError,TimeoutError):pass
 def end_headers(self):
  self.send_header("Cache-Control",getattr(self,"static_cache376","public, no-cache") if getattr(self,"static_cache125",False) else "no-store")
  self.send_header("X-Content-Type-Options","nosniff")
  self.send_header("X-Party-Instance",INSTANCE121)
  if self.path.split("?")[0]=="/sgs/api" and sgs_bridge.generation121:self.send_header("X-Party-Sgs-Instance",sgs_bridge.generation121)
  super().end_headers()
 def health_response_rc1(self,head=False):
  body=json.dumps(health121(),ensure_ascii=False).encode()
  self.send_response(200);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers()
  if not head:self.wfile.write(body)
 def do_GET(self):
  self.static_cache125=False;self.static_cache376="public, no-cache";self.public_list376=False
  route=self.path.split('?')[0]
  if space_wolves_remake_beta1_bridge.proxy(self,route):return
  if space_wolves_bridge.proxy(self,route):return
  if moon_bridge.proxy(self,route):return
  if nightwatch_bridge.proxy(self,route):return
  if tide_bridge.proxy(self,route):return
  if route=='/ember-keep':
   self.send_response(308);self.send_header('Location','/ember-keep/');self.send_header('Content-Length','0');self.end_headers();return
  if route=='/healthz':
   self.health_response_rc1();return
  if static125.serve(self,route):return
  if route=='/announcements122.json':
   self.path=route;super().do_GET();return
  self.send_error(404)
 def do_HEAD(self):
  self.static_cache125=False;self.static_cache376="public, no-cache";self.public_list376=False
  route=self.path.split('?')[0]
  if space_wolves_remake_beta1_bridge.proxy(self,route):return
  if space_wolves_bridge.proxy(self,route):return
  if route=='/healthz':
   self.health_response_rc1(head=True);return
  if static125.serve(self,route,head=True):return
  if route=='/announcements122.json':
   self.path=route;super().do_HEAD();return
  self.send_error(404)
 def do_POST(self):
  self.static_cache125=False;self.static_cache376="public, no-cache";self.public_list376=False
  route=self.path.split('?')[0]
  if space_wolves_remake_beta1_bridge.proxy(self,route):return
  if space_wolves_bridge.proxy(self,route):return
  if route=='/party-world/tide/api' and self.headers.get('Sec-Fetch-Site')=='cross-site':
   self.close_connection=True;self.send_json_rc13(400,b'{"error":"Invalid Tide origin"}');return
  if moon_bridge.proxy(self,route):return
  if nightwatch_bridge.proxy(self,route):return
  if tide_bridge.proxy(self,route):return
  if route=='/deepsea/api':
   try:
    if self.headers.get('Sec-Fetch-Site')=='cross-site':raise request380.BadRequest('來源無效')
    d=request380.read(self,4096,'op')
    out=deepsea_bridge.act(d);status=400 if 'error' in out else 200
   except request380.BadRequest as exc:
    self.close_connection=True;out={'error':str(exc)};status=400
   except (TimeoutError,ConnectionError):self.close_connection=True;return
   except RuntimeError as exc:out={'error':str(exc),'code':'server'};status=503
   self.send_json_rc13(status,json.dumps(out,ensure_ascii=False).encode());return
  if route=='/ember-keep/api':
   try:
    if self.headers.get('Sec-Fetch-Site')=='cross-site':raise request380.BadRequest('來源無效')
    d=request380.read(self,6000,'op')
    out=ember_bridge.act(d);status=400 if 'error' in out else 200
   except request380.BadRequest as exc:
    self.close_connection=True;out={'error':str(exc)};status=400
   except (TimeoutError,ConnectionError):self.close_connection=True;return
   except RuntimeError as exc:out={'error':str(exc)};status=503
   self.send_json_rc13(status,json.dumps(out,ensure_ascii=False).encode());return
  if route not in ('/api','/sgs/api','/ra-api'):
   self.close_connection=True
   self.send_json_rc13(404,json.dumps({'error':'未知的 API 路徑'},ensure_ascii=False).encode());return
  try:
   d=request380.read(self,65536 if route=='/api' else 8192,'op' if route=='/ra-api' else 'action')
  except request380.BadRequest as exc:
   self.close_connection=True
   self.send_json_rc13(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode());return
  except (TimeoutError,ConnectionError):
   self.close_connection=True;return
  if route=='/sgs/api':
   try:
    out=sgs_bridge.act(d);status=400 if 'error' in out else 200
    self.public_list376=d.get('action')=='list'
   except RuntimeError as exc: out={'error':str(exc)};status=503
   except (ValueError,TypeError): out={'error':'三國殺請求格式錯誤，請重新整理頁面。'};status=400
   except (TimeoutError,ConnectionError):return
   except Exception as exc:
    print('[SGS] HTTP failure:',type(exc).__name__,flush=True)
    out={'error':'三國殺連線異常，請查看 Render Logs。'};status=500
   self.send_json_rc13(status,json.dumps(out,ensure_ascii=False).encode());return
  if route=='/ra-api':
   try:
    out=ra_bridge.act(d); status=400 if 'error' in out else 200
   except RuntimeError as e:out={'error':str(e)};status=503
   except (TimeoutError,ConnectionError):return
   except Exception as e:out={'error':str(e)};status=400
   self.send_json_rc13(status,json.dumps(out,ensure_ascii=False).encode());return
  try:
   a=d['action'];token=d.get('token');code=d.get('code')
   self.public_list376=a=='list'
   if code is not None and not isinstance(code,str):raise ValueError('無效房號')
   if token is not None and not isinstance(token,str):raise ValueError('無效房間憑證')
   payload=self.core_result_rc13(d,a,token,code)
   status=200
  except lifecycle121.RoomGone as e:payload=json.dumps({'error':str(e),'roomStatus121':e.reason},ensure_ascii=False).encode();status=400
  except RuntimeError as e:payload=json.dumps({'error':str(e)},ensure_ascii=False).encode();status=503
  except (TimeoutError,ConnectionError):return
  except Exception as e:payload=json.dumps({'error':str(e)},ensure_ascii=False).encode();status=400
  self.send_json_rc13(status,payload)
 def core_result_rc13(self,d,a,token,code):
  # Capture a consistent response under the room lock, then let the network
  # write independently. A stalled or disconnected client cannot hold up
  # game ticks and other rooms while the response is being transmitted.
  # Career reads do not hold the live-room lock. The private visitor ID is the existing guest credential.
  if a in ('career','career_history','career_analysis'):
   v=d.get('visitor')
   if a=='career':out=career.read(v)
   elif a=='career_history':out=career.history(v,d.get('game','all'),d.get('outcome','all'),d.get('period','all'),d.get('page',1),d.get('mode','all'))
   else:out=career.analysis124(v,d.get('game','all'),d.get('period','30'),d.get('mode','all'))
   return json.dumps(out,ensure_ascii=False).encode()
  with lock:
   if a.startswith("wc_"):
    out=whitechapel.act(d);return json.dumps(out,ensure_ascii=False).encode()
   now=time.time()
   expire_presence115(now)
   visitor=d.get("visitor")
   if isinstance(visitor,str) and 16<=len(visitor)<=80:
    profile=visitors.setdefault(visitor,recent_offline115.pop(visitor,None) or {'name':'','avatar':avatars[0]})
    profile['seen']=now
    if 'public_id' not in profile:profile['public_id']=social.uid(visitor)
    if a=='list':
     profile['name']=str(d.get('name','')).strip()[:20]
     profile['avatar']=avatars377a.normalize(d.get('avatar'))
     if type(d.get('inviteEnabled')) is bool:profile['inviteEnabled']=d['inviteEnabled']
     if type(d.get('notifyOnline119')) is bool:profile['notifyOnline119']=d['notifyOnline119']
     if social.valid(visitor) and profile.get('name'):
      try:
       social.register(visitor,profile,now)
       if not profile.get('_social_blocks_loaded'):
        saved_blocks=social.blocked_for(profile['public_id'])
        if saved_blocks:chat.blocks.setdefault(profile['public_id'],set()).update(saved_blocks)
        profile['_social_blocks_loaded']=True
       if not profile.get('_notice_online119'):
        recipients={q['public_id'] for other,q in visitors.items() if other!=visitor and q.get('name') and q.get('public_id') and q.get('notifyOnline119',True) and now-q['seen']<=PRESENCE_TIMEOUT115}
        notice119.safe_online(profile['public_id'],profile['name'],recipients,now)
        profile['_notice_online119']=True
      except Exception as e:print('Social profile unavailable:',type(e).__name__,flush=True)
   lifecycle121.prune(rooms,now,drop_room121)
   if a.startswith('rank_'):
    raise ValueError('排位競技已停止開放')
   if a.startswith('profile_'):
    active=any(rr.get('phase') not in ('lobby','end') and any(q.get('visitor')==visitor and not q.get('bot') for q in rr['players']) for rr in (*rooms.values(),*sgs_bridge.presence.values()))
    out=profile120.act(a,d,visitors,chat.blocks,now,active)
    return json.dumps(out,ensure_ascii=False).encode()
   if a.startswith('notice_'):
    profile=visitors.get(visitor) if isinstance(visitor,str) else None
    if not social.valid(visitor) or not profile or not profile.get('name'):raise ValueError('請先在大廳設定暱稱')
    active=any(rr.get('phase') not in ('lobby','end') and any(q.get('visitor')==visitor and not q.get('bot') for q in rr['players']) for rr in (*rooms.values(),*sgs_bridge.presence.values()))
    out=notice119.act(a,d,profile['public_id'],now,active,chat.blocks)
    return json.dumps(out,ensure_ascii=False).encode()
   if a.startswith('social_'):
    active=any(rr.get('phase') not in ('lobby','end') and any(q.get('visitor')==visitor and not q.get('bot') and not q.get('spectator') for q in rr['players']) for rr in (*rooms.values(),*sgs_bridge.presence.values()))
    out=social.act(a,d,visitors,now,chat.blocks,active)
    return json.dumps(out,ensure_ascii=False).encode()
   if a.startswith('chat_'):
    out=chat.act(a,d,rooms,visitors,now,sgs_bridge.presence)
    return json.dumps(out,ensure_ascii=False).encode()
   if a=="list":
    out={"online":len(visitors),"rooms":[{"code":k,"name":v["name"],"private":bool(v["password"]),"host": (volcano.room_host(v) or v["players"][0])["name"] if v.get("game")=="volcano" else v["players"][0]["name"],"count":len(v["players"]),"capacity":v.get("capacity",10 if v.get("game")=="avalon" else 12),"phase":v["phase"],"game":v.get("game","undercover"),"roomId117":v.setdefault("room_id117",secrets.token_hex(12)),**({"seatCapacity":2,"seatCount":min(2,len(v["players"])),"spectators":max(0,len(v["players"])-2),"spectatorCapacity":10} if v.get("game") in chessnet.GAMES else {})} for k,v in rooms.items() if v["players"] and not v.get('ranked')]}
    roster=[]
    # Keep the original first-room ordering and precedence (main room over SGS).
    main_seats125={};sgs_seats125={}
    for rc,rr in sgs_bridge.presence.items():
     for pp in rr['players']:
      pv=pp.get('visitor')
      if isinstance(pv,str) and pv in visitors and pv not in sgs_seats125:sgs_seats125[pv]=(rc,rr,pp)
    for rc,rr in rooms.items():
     for pp in rr['players']:
      pv=pp.get('visitor')
      if isinstance(pv,str) and pv in visitors and pv not in main_seats125 and now-pp['seen']<30:main_seats125[pv]=(rc,rr,pp)
    for vid,profile in visitors.items():
     item={'id':profile.setdefault('public_id',social.uid(vid)),'self':vid==visitor,'name':profile['name'] or '匿名訪客','avatar':profile['avatar'],'status':'大廳中','room':None,'join':None,'inviteEnabled':profile.get('inviteEnabled',True)}
     if vid in sgs_seats125:
      rc,rr,pp=sgs_seats125[vid]
      item.update(game='sgs',name=pp['name'],avatar=pp.get('avatar') or profile['avatar'],status={'lobby':'等待中','end':'結算中'}.get(rr['phase'],'遊戲中'),room='私人房' if rr['password'] else rr['name'],join=rc if not rr['password'] and rr['phase']=='lobby' and rr['count']<rr['capacity'] else None)
     if vid in main_seats125:
      rc,rr,pp=main_seats125[vid]
      item.update(game=rr['game'],name=pp['name'],avatar=pp['avatar'],status={'lobby':'等待中','end':'結算中'}.get(rr['phase'],'遊戲中'),room='私人房' if rr['password'] else rr['name'],join=rc if chat.can_join(rr) else None)
     item['presence']='playing' if item['status'] in ('遊戲中','結算中') else 'online'
     roster.append(item)
    out['roster']=roster
    out['offlineRoster']=offline_roster115()
    return json.dumps(out,ensure_ascii=False).encode()
   entry_key=None
   if a in ('create','join','resume_entry'):
    entry_key=entry_key112(d)
    if a=='resume_entry' and not entry_key:raise ValueError('無效連線紀錄')
    if entry_key:
     prune_entries112(now)
     receipt=entry_receipts112.get(entry_key)
     if receipt:
      code,token,_=receipt
      old=rooms.get(code)
      if not old or not any(q.get('token')==token and not q.get('bot') for q in old['players']):raise lifecycle121.RoomGone('找不到房間',lifecycle121.reason(code,token,now))
      a='state'
     elif a=='resume_entry':
      return b'{"entryNotFound":true}'
   if a=='create':
    if d.get('game','undercover') not in ('undercover','avalon','soup','whitechapel','ra','timebomb','volcano','werewolf')+chessnet.GAMES+cardgames.GAMES:raise ValueError('遊戲不存在')
    if not str(d.get('name','')).strip():raise ValueError('請輸入暱稱')
    password=str(d.get('password',''))[:64] if d.get('private') else ''
    if d.get('private') and not password:raise ValueError('請設定私人房密碼')
    code=str(random.randint(100000,999999))
    while code in rooms:code=str(random.randint(100000,999999))
    rooms[code]={'players':[],'phase':'lobby','message':'等待玩家加入','votes':{},'turn':0,'deadline':0,'seconds':30,'targets':[],'used':[],'name':str(d.get('roomName','')).strip()[:40] or '歡樂派對房','password':password,'last':now,'room_id117':secrets.token_hex(12),'game':d.get('game') if d.get('game') in ('avalon','soup','whitechapel','ra','timebomb','volcano','werewolf')+chessnet.GAMES+cardgames.GAMES else 'undercover'}
   r=rooms.get(code)
   if a=='create' and r and r['game'] in SEATS:
    lo,hi=SEATS[r['game']]
    cap=d.get('seatLimit',hi)
    if type(cap) is not int or not lo<=cap<=hi:
     del rooms[code]
     raise ValueError('人數上限不合法')
    r['capacity']=cap
   if a=='create' and r and r['game']=='whitechapel':r.update(capacity=max(2,min(6,int(d.get('capacity',6)))),wc_mode='one' if d.get('gameMode')=='one' else 'four',assignment=d.get('assignment','random'))
   if a=='create' and r and r['game'] in cardgames.GAMES:
    lo,hi=cardgames.LIMIT[r['game']];r['capacity']=max(lo,min(hi,int(d.get('capacity',hi))))
   if a=='create' and r and r['game']=='ra':r['capacity']=max(2,min(5,int(d.get('capacity',5))))
   if a=='create' and r and r['game']=='werewolf':
    cap=d.get('capacity',8)
    if type(cap) is not int or not 6<=cap<=12:
     del rooms[code];raise ValueError('人數上限不合法')
    r['capacity']=cap
   if a=='create' and r and r['game']=='volcano':
    cap=d.get('capacity',4)
    if type(cap) is not int or not 2<=cap<=4:
     del rooms[code];raise ValueError('人數上限不合法')
    r['capacity']=cap
   if a=='create' and r and r['game']=='timebomb':r['capacity']=max(4,min(8,int(d.get('capacity',8))))
   if not r:raise lifecycle121.RoomGone('找不到房間',lifecycle121.reason(code,token,now))
   if a=='join':
    if d.get('game') and d['game']!=r['game']:raise ValueError('房號與所選遊戲不符，請確認遊戲類型')
    if d.get('roomId117') is not None and d['roomId117']!=r.setdefault('room_id117',secrets.token_hex(12)):raise ValueError('房間已變更，請重新選擇房間')
    if d.get('joinMode117')=='seat' and (r['phase']!='lobby' or len(r['players'])>=chat.cap(r)):raise ValueError('房間已滿或遊戲已開始，請重新選擇房間')
    if d.get('joinMode117')=='spectate' and (r['game'] not in chessnet.GAMES or not 2<=len(r['players'])<12):raise ValueError('觀戰名額已變更，請重新選擇房間')
   if a=='join' and not secrets.compare_digest(str(d.get('password','')).encode(),r['password'].encode()):raise ValueError('房間密碼錯誤')
   if a=='join' and r.get('game')=='mine':
    old=next((q for q in r['players'] if q['token']==token),None)
    if old:a='state'
    elif career.valid(visitor) and any(q.get('visitor')==visitor for q in r['players']):raise ValueError('已有座位，請使用原瀏覽器重新連線')
   if a=='join' and r.get('game')=='timebomb' and career.valid(visitor):
    old=next((q for q in r['players'] if q.get('visitor')==visitor and (q.get('tb_away') or now-q['seen']>=30)),None)
    if old:token=old['token'];a='state'
   if a=='join' and social.valid(visitor):
    old=next((q for q in r['players'] if not q.get('bot') and q.get('visitor')==visitor),None)
    if old:
     if token and secrets.compare_digest(old['token'],token):a='state'
     else:raise ValueError('已有座位，請使用原瀏覽器重新連線')
   if a in ('create','join'):
    spectator=False
    if r.get('game') in chessnet.GAMES:
     spectator=len(r['players'])>=2
     if len(r['players'])>=12:raise ValueError('房間已滿')
    elif r['phase']!='lobby' or len(r['players'])>=r.get('capacity',10 if r['game']=='avalon' else 12):raise ValueError('房間已滿或遊戲已開始')
    name=str(d.get('name','')).strip()[:20]
    if not name:raise ValueError('請輸入暱稱')
    token=secrets.token_urlsafe(24);r['players'].append({'id':secrets.token_hex(5),'token':token,'name':name,'alive':True,'role':'','word':'','avatar':avatars377a.normalize(d.get('avatar')),'wins':0,'games':0,'seen':time.time(),'visitor':visitor,'spectator':spectator,'ready':False})
    if entry_key:
     entry_receipts112[entry_key]=(code,token,now)
     while len(entry_receipts112)>4096:del entry_receipts112[next(iter(entry_receipts112))]
   p=next((p for p in r['players'] if p['token']==token),None)
   if not p or p.get('bot'):raise lifecycle121.RoomGone('請重新加入',lifecycle121.reason(code,token,now))
   if a=='start' and r['phase']=='lobby' and any(q is not p and not q.get('bot') and not q.get('spectator') and now-q.get('seen',0)>=30 for q in r['players']):raise ValueError('仍有玩家離線，請等待重新連線或移除離線座位')
   if r.get('game') in chessnet.GAMES:chessnet.tick(r,now)
   if a in ('leave','close_room','end_game','restart_game','kick','transfer','transfer_host') and 'actionContext123' in d and d['actionContext123']!=lifecycle121.action_context123(r):raise ValueError('房間狀態已變更，請重新確認操作')
   host=p['id']==r.get('ch_host',r['players'][0]['id']);p['seen']=time.time();r['last']=now
   if a=='close_room' and r['phase']=='lobby' and not r.get('ranked'):
    if not host:raise ValueError('只有房主可以管理房間')
    lifecycle121.remember(code,r['players'],'room_dissolved',now)
    drop_room121(code,r);return b'{"left":true}'
   if r.get('ranked') and a in ('close_room','end_game','restart_game','start','ch_swap','ch_ready'):raise ValueError('排位不允許此操作')
   if r.get('ranked') and a=='leave' and r['phase']=='playing':
    r['escape']=p['uid'];chessnet.finish(r,-1 if r['players'][0] is p else 1)
    p['seen']=0;return b'{"left":true}'
   if r.get('game')=='werewolf':
    out=werewolf_room.act(r,p,a,d,host,code,now)
    if not out.get('left'):lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game')=='volcano':
    out=volcano.act(r,p,a,d,host,code,now)
    if not out.get('left'):lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game')=='timebomb':
    closing_players=list(r['players']) if a=='close_room' else []
    out=timebomb_room.act(r,p,a,d,host,code,now)
    if closing_players and out.get('left') and not r['players']:lifecycle121.remember(code,closing_players,'room_dissolved',now)
    out['private']=bool(r['password']);lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game')=='ra':
    closing_players=list(r['players']) if a=='close_room' else []
    out=ra_room.act(r,p,a,d,host,code,now)
    if closing_players and out.get('left') and not r['players']:lifecycle121.remember(code,closing_players,'room_dissolved',now)
    out['private']=bool(r['password']);lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game') in cardgames.GAMES:
    out=cardgames.act(r,p,a,d,host,code,now)
    out['private']=bool(r['password']);lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game')=='whitechapel':
    closing_players=list(r['players']) if a=='close_room' else []
    out=whitechapel.party_act(r,p,a,d,host,code,now);
    if closing_players and out.get('left') and not r['players']:lifecycle121.remember(code,closing_players,'room_dissolved',now)
    out['private']=bool(r['password']);lifecycle121.decorate(r,out,now)
    if not r['players']:rooms.pop(code,None)
    return json.dumps(out,ensure_ascii=False).encode()
   if a in ('close_room','end_game','restart_game'):
    if not host:raise ValueError('只有房主可以管理房間')
    if a=='close_room':
     lifecycle121.remember(code,r['players'],'room_dissolved',now)
     del rooms[code];return b'{"left":true}'
    reset_room(r,'房主提前結束遊戲' if a=='end_game' else '房主重置遊戲，請重新開始')
   if a=='leave' and r.get('ranked'):
    return b'{"left":true}'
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
    return b'{"left":true}'
   if r.get('game') in chessnet.GAMES:
    out=chessnet.act(r,p,a,d,host);out.update(private=bool(r['password']),code=code,token=token);lifecycle121.decorate(r,out,now);return json.dumps(out,ensure_ascii=False).encode()
   if a=='seat_limit':
    if not host or r['phase']!='lobby' or r['game'] not in SEATS:raise ValueError('僅等待房的房主可修改人數')
    lo,hi=SEATS[r['game']]
    cap=d.get('capacity')
    if type(cap) is not int or not max(lo,len(r['players']))<=cap<=hi:raise ValueError('請確認人數上限與現有玩家數')
    if r['game']=='undercover' and '_prefs15' in r:
     o=r['_prefs15']
     if cap<2*(o['undercover']+o['white'])+1:raise ValueError('請先在遊戲設定減少特殊角色')
    r['capacity']=cap
   if a in ('bot_add','bot_fill'):
    if r['game'] not in ('avalon','soup','undercover'):raise ValueError('此房間不支援電腦')
    bots.manage(r,a,d,host,now)
   if a=='kick':
    if not host or r['phase'] not in ('lobby','end'):raise ValueError('只能在大廳或結算踢除玩家')
    r['players']=[q for q in r['players'] if q is p or q['id']!=d.get('target')]
   opts15=setup15(r,p,a,d,host)
   if r.get('game')=='soup':
    out=soup.act(r,p,a,d,host);out.update(setup15=opts15 if r['phase']=='lobby' else {},capacity=r.get('capacity',12),private=bool(r['password']),code=code,token=token);lifecycle121.decorate(r,out,now);return json.dumps(out,ensure_ascii=False).encode()
   if r.get('game')=='avalon':
    d['code']=code;out=avalon.act(r,p,a,d,host);out['capacity']=r.get('capacity',10);out['private']=bool(r['password']);lifecycle121.decorate(r,out,now);return json.dumps(out,ensure_ascii=False).encode()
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
   out={k:v for k,v in r.items() if k not in ('players','votes','used','password','last','pool','ballots','_bot_next','chat_id','room_id117','_prefs15','_owner15','_waiting121')};out.update(setup15=opts15 if r['phase']=='lobby' else {},private=bool(r['password']),code=code,token=token,host=host,me=p['id'],word=p['word'],voted=p['id'] in r['votes'],voteCount=len(r['votes']),players=[{k:v for k,v in q.items() if k not in ('token','word','role','seen','visitor')}|{'online':time.time()-q['seen']<12}|({'role':q['role'],'word':q['word']} if r['phase'] in ('end','rest') else {}) for q in r['players']]); 
   out['vote_status']=[dict(id=q['id'],name=q['name'],voted=q['id'] in r['votes'],online=time.time()-q['seen']<12) for q in r['players'] if q['alive']] if r['phase']=='vote' else []
   lifecycle121.decorate(r,out,now);return json.dumps(out,ensure_ascii=False).encode()

def housekeep_rc14(now):
 # Transient credentials and stale online entries must expire even when
 # nobody creates or joins a new room. Never remove an active seat here
 # except through the existing idle-room lifecycle policy.
 expire_presence115(now)
 prune_entries112(now)
 lifecycle121.prune_retired(now)
 lifecycle121.prune(rooms,now,drop_room121)
def housekeep377(now):
 # Called with room lock; all operations are in-memory and nonblocking.
 chat.prune_transient377(now)
 whitechapel.prune377(now,rooms)

def bridge_worker377(stop=None):
 # Node I/O must not hold the Python room lock or game timer loop.
 while True:
  if stop is not None:
   if stop.wait(2):return
  else:time.sleep(2)
  try:werewolf_room.history.flush_pending(time.time())
  except Exception as exc:print('[werewolf career retry]',type(exc).__name__,flush=True)
  for engine in (ra_bridge,sgs_bridge):
   try:engine.maintenance377()
   except Exception as exc:print('[maintenance]',type(exc).__name__,flush=True)

def tick(stop=None):
 last_sweep=last_trim=0
 while not (stop is not None and stop.is_set()):
  if stop is not None:
   if stop.wait(.25):break
  else:time.sleep(.25)
  with lock:
   now=time.time()
   if now-last_sweep>=2:
    housekeep_rc14(now);last_sweep=now
   if now-last_trim>=30:
    housekeep377(now);last_trim=now
   for r in list(rooms.values()):
    try:update(r,time.time())
    except Exception as e:print("tick error",e,flush=True)
if __name__=='__main__':
 threading.Thread(target=tick,daemon=True).start()
 threading.Thread(target=bridge_worker377,daemon=True).start()
 space_wolves_bridge.listener_class(ThreadingHTTPServer)(('0.0.0.0',int(os.environ.get('PORT','8000'))),H).serve_forever()
