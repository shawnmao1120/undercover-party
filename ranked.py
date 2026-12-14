import os,sqlite3,secrets,hashlib,hmac,time,random
import chessnet
DB=os.environ.get('RANK_DB','ranked.sqlite3')
queue={}; matches={}
NAMES=['銅牌','銀牌','金牌','白金','鑽石','璀璨']; BASE=[0,100,200,300,400,600]
def rank(s):
 i=max(i for i,b in enumerate(BASE) if s>=b);return dict(rank=NAMES[i],tier=i,points=s-BASE[i],total=s,limit=100 if i<4 else 200 if i==4 else None)
def db():
 c=sqlite3.connect(DB);c.row_factory=sqlite3.Row;c.executescript('CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,salt TEXT,pw TEXT,token TEXT); CREATE TABLE IF NOT EXISTS scores(uid TEXT,game TEXT,rp INTEGER DEFAULT 0,wins INTEGER DEFAULT 0,games INTEGER DEFAULT 0,streak INTEGER DEFAULT 0,peak INTEGER DEFAULT 0,PRIMARY KEY(uid,game)); CREATE TABLE IF NOT EXISTS results(mid TEXT PRIMARY KEY,a TEXT,b TEXT,game TEXT,ts REAL);');return c
def digest(p,s):return hashlib.pbkdf2_hmac('sha256',p.encode(),bytes.fromhex(s),200000).hex()
def auth(c,d):
 t=d.get('rankToken');u=c.execute('SELECT id,name FROM users WHERE token=?',(hashlib.sha256(t.encode()).hexdigest(),)).fetchone() if isinstance(t,str) else None
 if not u:raise ValueError('請先登入排位帳號')
 return u

def stats(c,u,g):
 c.execute('INSERT OR IGNORE INTO scores(uid,game) VALUES(?,?)',(u,g));s=dict(c.execute('SELECT * FROM scores WHERE uid=? AND game=?',(u,g)).fetchone());return s|rank(s['rp'])
def settle(r,winner,escape=None):
 if not r.get('ranked'):return
 a,b=[p['uid'] for p in r['players'][:2]];g=r['game'];out=[]
 with db() as c:
  if not c.execute('INSERT OR IGNORE INTO results VALUES(?,?,?,?,?)',(r['mid'],a,b,g,time.time())).rowcount:return
  for i,u in enumerate((a,b)):
   s=stats(c,u,g);win=winner==(1 if i==0 else -1);st=s['streak']+1 if win else 0;delta=25+(10 if st>=5 else 5 if st>=3 else 0) if win else -35 if u==escape else -20 if winner else 0;rp=max(0,s['rp']+delta)
   c.execute('UPDATE scores SET rp=?,wins=wins+?,games=games+1,streak=?,peak=max(peak,?) WHERE uid=? AND game=?',(rp,int(win),st,rp,u,g));out.append(dict(before=rank(s['rp']),after=rank(rp),delta=rp-s['rp']))
 r['rankResult']=out

def action(a,d,rooms,now):
 with db() as c:
  if a in ('rank_register','rank_login'):
   n=str(d.get('username','')).strip();p=str(d.get('password',''));t=secrets.token_urlsafe(32);th=hashlib.sha256(t.encode()).hexdigest()
   if not 3<=len(n)<=20 or not 8<=len(p)<=128:raise ValueError('帳號3–20字，密碼8–128字')
   if a=='rank_register':
    salt=secrets.token_hex(16)
    try:c.execute('INSERT INTO users VALUES(?,?,?,?,?)',(secrets.token_hex(16),n,salt,digest(p,salt),th))
    except sqlite3.IntegrityError:raise ValueError('帳號已存在')
   else:
    u=c.execute('SELECT * FROM users WHERE name=?',(n,)).fetchone()
    if not u or not hmac.compare_digest(u['pw'],digest(p,u['salt'])):raise ValueError('帳號或密碼錯誤')
    c.execute('UPDATE users SET token=? WHERE id=?',(th,u['id']))
   return {'rankToken':t}
  u=auth(c,d);uid=u['id'];g=d.get('game','gomoku')
  if g not in chessnet.GAMES:raise ValueError('遊戲錯誤')
  if a=='rank_profile':return {'name':u['name'],'scores':{g:stats(c,uid,g) for g in chessnet.GAMES}}
  if a=='rank_board':return {'rows':[dict(name=x['name'],wins=x['wins'],games=x['games'])|rank(x['rp']) for x in c.execute('SELECT name,rp,wins,games FROM scores JOIN users ON uid=id WHERE game=? AND games>0 ORDER BY rp DESC,wins DESC LIMIT 50',(g,))]}
  if a=='rank_cancel':queue.pop(uid,None);return {'cancelled':True}
  if a!='rank_queue':raise ValueError('未知排位操作')
  if uid in matches:
   code,token=matches[uid];r=rooms.get(code)
   if r and r['phase']=='playing':return {'code':code,'token':token}
   matches.pop(uid,None)
  for k,v in list(queue.items()):
   if now-v['seen']>15:queue.pop(k,None)
  s=stats(c,uid,g);old=queue.get(uid,{});queue[uid]=dict(uid=uid,name=u['name'],game=g,rp=s['rp'],seen=now,joined=old.get('joined',now) if old.get('game')==g else now,visitor=d.get('visitor'))
  me=queue[uid];other=next((v for k,v in queue.items() if k!=uid and v['game']==g and abs(v['rp']-me['rp'])<=min(600,100+int(now-me['joined'])*10) and not c.execute('SELECT 1 FROM results WHERE game=? AND ts>? AND ((a=? AND b=?) OR (a=? AND b=?)) GROUP BY game HAVING count(*)>=3',(g,now-86400,uid,k,k,uid)).fetchone()),None)
  if not other:return {'waiting':True}
  code=str(random.randint(100000,999999))
  while code in rooms:code=str(random.randint(100000,999999))
  pair=[me,other];random.shuffle(pair);ps=[]
  for v in pair:
   p=dict(uid=v['uid'],id=secrets.token_hex(5),token=secrets.token_urlsafe(24),name=v['name'],visitor=v['visitor'],seen=now,ready=False,wins=0,games=0,avatar='😀',spectator=False);ps.append(p);matches[v['uid']]=(code,p['token']);queue.pop(v['uid'],None)
  r=dict(game=g,name='排位競技',password=secrets.token_urlsafe(24),players=ps,last=now,ranked=True,mid=secrets.token_hex(16),phase='lobby');chessnet.start(r,{'minutes':10,'size':9});rooms[code]=r
  return dict(zip(('code','token'),matches[uid]))
