import os,sqlite3,time,uuid,re
from contextlib import closing
DB=os.environ.get('PARTY_CAREER_DB',os.path.join(os.path.dirname(__file__),'career.sqlite3'))
def connect():
 os.makedirs(os.path.dirname(os.path.abspath(DB)),exist_ok=True)
 c=sqlite3.connect(DB,timeout=10)
 c.execute('CREATE TABLE IF NOT EXISTS results (match TEXT, visitor TEXT, game TEXT, outcome TEXT, ts INTEGER, PRIMARY KEY(match,visitor))')
 c.execute('CREATE TABLE IF NOT EXISTS sgs_roles (match TEXT, visitor TEXT, role TEXT, outcome TEXT, PRIMARY KEY(match,visitor))')
 c.execute('CREATE TABLE IF NOT EXISTS sgs_modes (match TEXT, visitor TEXT, mode TEXT, PRIMARY KEY(match,visitor))')
 return c
def valid(v):return isinstance(v,str) and bool(re.fullmatch(r'[a-fA-F0-9-]{36}',v))
def record(game,players,outcomes,match=None):
 match=match or uuid.uuid4().hex
 with closing(connect()) as c, c:
  c.executemany('INSERT OR IGNORE INTO results VALUES (?,?,?,?,?)',[(match,p['visitor'],game,o,int(time.time())) for p,o in zip(players,outcomes) if not p.get('bot') and not p.get('spectator') and valid(p.get('visitor'))])
def read(v):
 if not valid(v):raise ValueError('無效玩家識別')
 with closing(connect()) as c, c:
  rows=c.execute('SELECT game,count(*),sum(outcome=\'win\'),sum(outcome=\'draw\') FROM results WHERE visitor=? GROUP BY game',(v,)).fetchall()
  history=c.execute('SELECT game,outcome,ts FROM results WHERE visitor=? ORDER BY ts DESC,rowid DESC LIMIT 30',(v,)).fetchall()
  roles=c.execute("SELECT role,count(*),sum(outcome='win'),sum(outcome='draw') FROM sgs_roles WHERE visitor=? GROUP BY role",(v,)).fetchall()
  modes=c.execute("SELECT COALESCE(m.mode,'legacy'),count(*),sum(r.outcome='win'),sum(r.outcome='draw') FROM results r LEFT JOIN sgs_modes m ON r.match=m.match AND r.visitor=m.visitor WHERE r.visitor=? AND r.game='sgs' GROUP BY COALESCE(m.mode,'legacy')",(v,)).fetchall()
 return {'sgsModes':{m:dict(games=n,wins=w,draws=d,losses=n-w-d) for m,n,w,d in modes},'sgsRoles':{r:dict(games=n,wins=w,draws=d,losses=n-w-d) for r,n,w,d in roles},'games':{g:dict(games=n,wins=w,draws=d,losses=n-w-d) for g,n,w,d in rows},'history':[dict(game=g,outcome=o,ts=t) for g,o,t in history]}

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
