import os,sqlite3,time,uuid,re,datetime
from contextlib import closing
DB=os.environ.get('PARTY_CAREER_DB',os.path.join(os.path.dirname(__file__),'career.sqlite3'))
GAMES=('sgs','avalon','whitechapel','undercover','soup','cats','mine','mine_ai','ra','timebomb','gomoku','go','xiangqi','chess','reversi','werewolf')
OUTCOMES=('win','loss','draw','solved','unsolved')
def connect():
 os.makedirs(os.path.dirname(os.path.abspath(DB)),exist_ok=True)
 c=sqlite3.connect(DB,timeout=10)
 c.execute('CREATE TABLE IF NOT EXISTS results (match TEXT, visitor TEXT, game TEXT, outcome TEXT, ts INTEGER, PRIMARY KEY(match,visitor))')
 c.execute('CREATE TABLE IF NOT EXISTS sgs_roles (match TEXT, visitor TEXT, role TEXT, outcome TEXT, PRIMARY KEY(match,visitor))')
 c.execute('CREATE TABLE IF NOT EXISTS sgs_modes (match TEXT, visitor TEXT, mode TEXT, PRIMARY KEY(match,visitor))')
 c.execute('CREATE TABLE IF NOT EXISTS career_details (match TEXT, visitor TEXT, mode TEXT, role TEXT, PRIMARY KEY(match,visitor))')
 c.execute('CREATE INDEX IF NOT EXISTS career_visitor_ts ON results(visitor,ts DESC)')
 return c
def valid(v):return isinstance(v,str) and bool(re.fullmatch(r'[a-fA-F0-9-]{36}',v))
def record(game,players,outcomes,match=None,roles=None,mode=None):
 match=match or uuid.uuid4().hex
 players=list(players)
 mode=mode or ('mixed' if game=='mine_ai' or any(p.get('bot') for p in players) else 'human')
 with closing(connect()) as c, c:
  for i,(p,o) in enumerate(zip(players,outcomes)):
   if p.get('bot') or p.get('spectator') or not valid(p.get('visitor')) or o not in OUTCOMES:continue
   v=p['visitor']
   cur=c.execute('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?)',(match,v,game,o,int(time.time())))
   if cur.rowcount:c.execute('INSERT OR IGNORE INTO career_details VALUES (?,?,?,?)',(match,v,mode,roles[i] if roles and i<len(roles) else ''))
JOIN=""" FROM results r LEFT JOIN career_details d ON r.match=d.match AND r.visitor=d.visitor
 LEFT JOIN sgs_modes sm ON r.match=sm.match AND r.visitor=sm.visitor
 LEFT JOIN sgs_roles sr ON r.match=sr.match AND r.visitor=sr.visitor """
MODE="COALESCE(d.mode,sm.mode,CASE WHEN r.game='mine_ai' THEN 'mixed' WHEN r.game='mine' THEN 'human' ELSE 'legacy' END)"
ROLE="COALESCE(NULLIF(d.role,''),sr.role,'')"
AGG="count(*),sum(r.outcome='win'),sum(r.outcome='loss'),sum(r.outcome='draw'),sum(r.outcome='solved'),sum(r.outcome='unsolved')"
def stats(vals):return dict(zip(('games','wins','losses','draws','solved','unsolved'),vals))
# Normalise uncertain historical modes without guessing which opponents participated.
MODES124=('human','mixed','legacy')
MODE124="CASE WHEN ("+MODE+") IN ('human','mixed') THEN ("+MODE+") ELSE 'legacy' END"
TAIPEI124=datetime.timezone(datetime.timedelta(hours=8))

def _days124(period,now=None):
 if period not in ('7','30','90'):raise ValueError('日期範圍無效')
 today=datetime.datetime.fromtimestamp(time.time() if now is None else now,TAIPEI124).date()
 first=today-datetime.timedelta(days=int(period)-1)
 def midnight(day):return int(datetime.datetime.combine(day,datetime.time(),TAIPEI124).timestamp())
 return first,today,midnight(first),midnight(today+datetime.timedelta(days=1))

def _filters124(v,game,outcome,period,mode,now=None):
 if game not in ('all',*GAMES) or outcome not in ('all',*OUTCOMES) or period not in ('all','7','30','90') or mode not in ('all',*MODES124):raise ValueError('無效的戰績篩選')
 where=' WHERE r.visitor=?';args=[v]
 if game=='mine':where+=" AND r.game IN ('mine','mine_ai')"
 elif game!='all':where+=' AND r.game=?';args.append(game)
 if outcome!='all':where+=' AND r.outcome=?';args.append(outcome)
 if period!='all':
  _,_,start,end=_days124(period,now)
  where+=' AND r.ts>=? AND r.ts<?';args.extend([start,end])
 if mode!='all':where+=' AND '+MODE124+'=?';args.append(mode)
 return where,args

def _history(c,v,game='all',outcome='all',period='all',page=1,size=20,mode='all'):
 where,args=_filters124(v,game,outcome,period,mode)
 if not c.in_transaction:c.execute('BEGIN')
 total=c.execute('SELECT count(*)'+JOIN+where,args).fetchone()[0]
 pages=max(1,(total+size-1)//size)
 try:page=max(1,min(pages,int(page)))
 except (ValueError,TypeError,OverflowError):raise ValueError('頁碼無效')
 rows=c.execute('SELECT r.game,r.outcome,r.ts,'+MODE124+','+ROLE+JOIN+where+' ORDER BY r.ts DESC,r.rowid DESC LIMIT ? OFFSET ?',args+[size,(page-1)*size]).fetchall()
 return dict(history=[dict(game=g,outcome=o,ts=t,mode=m,role=r) for g,o,t,m,r in rows],total=total,pages=pages,page=page)

def history(v,game='all',outcome='all',period='all',page=1,mode='all'):
 if not valid(v):raise ValueError('無效玩家識別')
 with closing(connect()) as c,c:return _history(c,v,game,outcome,period,page,mode=mode)

def analysis124(v,game='all',period='30',mode='all',now=None):
 """One private, bounded SQL aggregation. All buckets use the same Taipei calendar range."""
 if not valid(v):raise ValueError('無效玩家識別')
 now=time.time() if now is None else now
 first,last,start,end=_days124(period,now)
 where,args=_filters124(v,game,'all',period,mode,now)
 # Restrict analysis to recorded platform games / known outcomes.
 gamelist=','.join('?' for _ in GAMES);outcomes=','.join('?' for _ in OUTCOMES)
 where+=' AND r.game IN ('+gamelist+') AND r.outcome IN ('+outcomes+')';args.extend((*GAMES,*OUTCOMES))
 gamekey="CASE WHEN r.game='mine_ai' THEN 'mine' ELSE r.game END"
 daykey='CAST((r.ts+28800)/86400 AS INTEGER)'
 with closing(connect()) as c,c:
  rows=c.execute('SELECT '+daykey+','+gamekey+','+MODE124+',r.outcome,count(*)'+JOIN+where+' GROUP BY 1,2,3,4',args).fetchall()
 def empty():return stats((0,0,0,0,0,0))
 def bump(obj,outcome,n):
  obj['games']+=n;obj[{'win':'wins','loss':'losses','draw':'draws','solved':'solved','unsolved':'unsolved'}[outcome]]+=n
 total=empty();competitive=empty();puzzle=empty();games={};modes={m:empty() for m in MODES124}
 ndays=int(period);span=7 if ndays==90 else 1
 buckets=[]
 for i in range(0,ndays,span):
  a=first+datetime.timedelta(days=i);b=min(last,a+datetime.timedelta(days=span-1))
  buckets.append(dict(start=a.isoformat(),end=b.isoformat(),stats=empty()))
 active=set();base=(start+28800)//86400
 for day,g,m,outcome,n in rows:
  offset=day-base
  if not 0<=offset<ndays:continue
  active.add(day);bump(total,outcome,n);bump(puzzle if g=='soup' else competitive,outcome,n)
  bump(games.setdefault(g,empty()),outcome,n);bump(modes[m],outcome,n);bump(buckets[offset//span]['stats'],outcome,n)
 return dict(period=period,game=game,mode=mode,start=first.isoformat(),end=last.isoformat(),timezone='Asia/Taipei',total=total,competitive=competitive,puzzle=puzzle,activeDays=len(active),games=games,modes=modes,buckets=buckets)

def read(v):
 if not valid(v):raise ValueError('無效玩家識別')
 with closing(connect()) as c,c:
  c.execute('BEGIN')
  rows=c.execute('SELECT r.game,'+AGG+' FROM results r WHERE r.visitor=? GROUP BY r.game',(v,)).fetchall()
  modes=c.execute('SELECT r.game,'+MODE+','+AGG+JOIN+' WHERE r.visitor=? GROUP BY r.game,'+MODE,(v,)).fetchall()
  roles=c.execute('SELECT r.game,'+ROLE+','+AGG+JOIN+' WHERE r.visitor=? AND '+ROLE+"!='' GROUP BY r.game,"+ROLE,(v,)).fetchall()
  _,_,start,end=_days124('30')
  recent=c.execute('SELECT count(*) FROM results WHERE visitor=? AND ts>=? AND ts<?',(v,start,end)).fetchone()[0]
  oldhist=_history(c,v,size=30)['history']
 ms={};rs={}
 for g,m,*vals in modes:ms.setdefault(g,{})[m]=stats(vals)
 for g,r,*vals in roles:rs.setdefault(g,{})[r]=stats(vals)
 return dict(games={g:stats(vals) for g,*vals in rows},history=oldhist,modeStats=ms,roleStats=rs,sgsModes=ms.get('sgs',{}),sgsRoles=rs.get('sgs',{}),last30=recent)

def record_sgs(event):
 match=event['match']; players=event['players']; seen=set()
 with closing(connect()) as c, c:
  for p in players:
   v=p.get('visitor'); role=p.get('role'); outcome=p.get('outcome')
   if not valid(v) or v in seen or role not in ('主公','忠臣','反賊','內奸') or outcome not in ('win','loss','draw'):continue
   seen.add(v)
   cur=c.execute('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?)',(match,v,'sgs',outcome,int(time.time())))
   if not cur.rowcount:continue
   if event.get('mode') in ('human','mixed'):
    c.execute('INSERT OR IGNORE INTO sgs_modes VALUES (?,?,?)',(match,v,event['mode']))
   c.execute('INSERT OR IGNORE INTO sgs_roles VALUES (?,?,?,?)',(match,v,role,outcome))
