"""Read-only achievement evaluation over authoritative, deduplicated career results.
Only the selected title and its visibility are stored; no client-supplied counters.
"""
import career

# id, title, description, metric, target, tier, category
CATALOG=(
 ('first','初航旅人','完成 1 場對局','games',1,'bronze','voyage'),
 ('sailor','海洋旅人','完成 10 場對局','games',10,'bronze','voyage'),
 ('regular','王國常客','完成 50 場對局','games',50,'silver','voyage'),
 ('legend','深海傳奇','完成 200 場對局','games',200,'gold','voyage'),
 ('first_win','勝利啟航','取得 1 場競技勝利','wins',1,'bronze','victory'),
 ('captain','凱旋船長','取得 10 場競技勝利','wins',10,'silver','victory'),
 ('champion','海洋常勝將軍','取得 50 場競技勝利','wins',50,'gold','victory'),
 ('explorer','珊瑚探索者','完成 3 種不同桌遊','variety',3,'bronze','explore'),
 ('adventurer','七海冒險家','完成 7 種不同桌遊','variety',7,'silver','explore'),
 ('all_games','王國全能旅人','完成王國 14 種不同桌遊','variety',14,'gold','explore'),
 ('puzzle','海龜解謎者','海龜湯解謎成功 5 次','solved',5,'bronze','puzzle'),
 ('sage','海龜智者','海龜湯解謎成功 20 次','solved',20,'gold','puzzle'),
 ('tablemate','同桌夥伴','完成 10 場有明確純真人紀錄的對局','human',10,'silver','social'),
 ('week','七日航跡','累計 7 個不同遊玩日期','days',7,'bronze','voyage'),
 ('month','深海長航者','累計 30 個不同遊玩日期','days',30,'gold','voyage'),
)
BY_ID={row[0]:row for row in CATALOG}
VISIBILITY={'private','friends','all'}
DEFAULT={'title':'','visibility':'private','revision':0}
METRICS=('games','wins','variety','solved','human','days')

def ensure(c):
    c.execute("""CREATE TABLE IF NOT EXISTS achievement_titles3710 (
        owner TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        visibility TEXT NOT NULL CHECK(visibility IN ('private','friends','all')),
        revision INTEGER NOT NULL CHECK(revision>=1)
    )""")

def counters(c,visitor):
    # Only valid platform games and outcomes. mine_ai is a mode of mine, never a 15th game.
    # Explicit recorded human mode only; historical records without the mode do not qualify.
    sql="""SELECT count(*),
      coalesce(sum(r.game!='soup' AND r.outcome='win'),0),
      count(DISTINCT CASE WHEN r.game='mine_ai' THEN 'mine' ELSE r.game END),
      coalesce(sum(r.game='soup' AND r.outcome='solved'),0),
      coalesce(sum(r.game!='mine_ai' AND coalesce(d.mode,sm.mode,'legacy')='human'),0),
      count(DISTINCT CAST((r.ts+28800)/86400 AS INTEGER))
    """+career.JOIN+""" WHERE r.visitor=? AND r.game IN ("""+','.join('?' for _ in career.GAMES)+""")
      AND ((r.game='soup' AND r.outcome IN ('solved','unsolved'))
           OR (r.game!='soup' AND r.outcome IN ('win','loss','draw')))
      AND typeof(r.ts)='integer' AND r.ts>=0"""
    return dict(zip(METRICS,c.execute(sql,(visitor,*career.GAMES)).fetchone()))

def qualified(code,counts):
    row=BY_ID.get(code)
    return bool(row and counts[row[3]]>=row[4])

def read_setting(c,owner):
    ensure(c)
    row=c.execute('SELECT title,visibility,revision FROM achievement_titles3710 WHERE owner=?',(owner,)).fetchone()
    return dict(zip(DEFAULT,row)) if row else DEFAULT.copy()

def snapshot(c,owner,visitor,counts=None,settings=None):
    counts=counters(c,visitor) if counts is None else counts
    settings=read_setting(c,owner) if settings is None else settings
    valid_title=settings['title'] if qualified(settings['title'],counts) else ''
    # Clamp progress at goal: raw metrics are not included in a peer response.
    achievements=[dict(id=code,title=title,description=description,progress=min(counts[metric],goal),
                       goal=goal,unlocked=counts[metric]>=goal,tier=tier,category=category)
                  for code,title,description,metric,goal,tier,category in CATALOG]
    return dict(publicId=owner,settings=dict(settings,title=valid_title),achievements=achievements,
                unlocked=sum(a['unlocked'] for a in achievements),total=len(achievements))

def save(c,owner,visitor,data):
    if not isinstance(data,dict) or set(data)!=set(DEFAULT):
        raise ValueError('稱號設定格式不完整')
    code,visibility,rev=(data[k] for k in DEFAULT)
    if not isinstance(code,str) or code and code not in BY_ID:
        raise ValueError('無效稱號')
    if not isinstance(visibility,str) or visibility not in VISIBILITY:
        raise ValueError('無效稱號可見範圍')
    if type(rev) is not int or not 0<=rev<=2**53-1:
        raise ValueError('稱號版本無效，請重新讀取')
    counts=counters(c,visitor)
    if code and not qualified(code,counts):
        raise ValueError('尚未解鎖這個稱號')
    old=read_setting(c,owner)
    if code==old['title'] and visibility==old['visibility']:
        return {'status':'saved',**snapshot(c,owner,visitor,counts,old)}
    if rev!=old['revision']:
        return {'status':'conflict',**snapshot(c,owner,visitor,counts,old)}
    new={'title':code,'visibility':visibility,'revision':rev+1}
    c.execute('INSERT INTO achievement_titles3710 VALUES (?,?,?,?) ON CONFLICT(owner) DO UPDATE SET title=excluded.title,visibility=excluded.visibility,revision=excluded.revision',(owner,code,visibility,rev+1))
    return {'status':'saved',**snapshot(c,owner,visitor,counts,new)}

def shared(c,owner,visitor,friend):
    # Only an equipped, still-earned title and its label; no other titles/progress/settings.
    settings=read_setting(c,owner)
    code=settings['title']
    visible=settings['visibility']=='all' or settings['visibility']=='friends' and friend
    if not code or not visible or code not in BY_ID:return None
    return BY_ID[code][1] if qualified(code,counters(c,visitor)) else None
