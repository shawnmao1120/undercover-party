import os,sqlite3,time,uuid,re
DB=os.environ.get('PARTY_CAREER_DB',os.path.join(os.path.dirname(__file__),'career.sqlite3'))
def connect():
 os.makedirs(os.path.dirname(os.path.abspath(DB)),exist_ok=True)
 c=sqlite3.connect(DB,timeout=10)
 c.execute('CREATE TABLE IF NOT EXISTS results (match TEXT, visitor TEXT, game TEXT, outcome TEXT, ts INTEGER, PRIMARY KEY(match,visitor))')
 return c
def valid(v):return isinstance(v,str) and bool(re.fullmatch(r'[a-fA-F0-9-]{36}',v))
def record(game,players,outcomes):
 match=uuid.uuid4().hex
 with connect() as c:
  c.executemany('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?)',[(match,p['visitor'],game,o,int(time.time())) for p,o in zip(players,outcomes) if not p.get('bot') and not p.get('spectator') and valid(p.get('visitor'))])
def read(v):
 if not valid(v):raise ValueError('無效玩家識別')
 with connect() as c:
  rows=c.execute('SELECT game,count(*),sum(outcome=\'win\'),sum(outcome=\'draw\') FROM results WHERE visitor=? GROUP BY game',(v,)).fetchall()
  history=c.execute('SELECT game,outcome,ts FROM results WHERE visitor=? ORDER BY ts DESC,rowid DESC LIMIT 30',(v,)).fetchall()
 return {'games':{g:dict(games=n,wins=w,draws=d,losses=n-w-d) for g,n,w,d in rows},'history':[dict(game=g,outcome=o,ts=t) for g,o,t in history]}
