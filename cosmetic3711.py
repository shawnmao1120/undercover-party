"""Name-card appearances derived from the existing authoritative achievements."""
import json
import achievement3710 as ach

THEMES=(
 ('ocean','海洋王國',''),('pearl','珍珠銀光',''),('coral','珊瑚秘境',''),
 ('voyage','啟航星海','first'),('jade','翡翠海域','explorer'),
 ('mystic','深海謎境','puzzle'),('royal','皇家金殿','regular'),
 ('legend','深海傳奇','all_games'),
)
BY_ID={t[0]:t for t in THEMES}
DEFAULT={'theme':'ocean','badges':[],'visibility':'private','revision':0}
def ensure(c):
    c.execute("""CREATE TABLE IF NOT EXISTS cosmetics3711 (
        owner TEXT PRIMARY KEY, theme TEXT NOT NULL, badges TEXT NOT NULL,
        visibility TEXT NOT NULL CHECK(visibility IN ('private','friends','all')),
        revision INTEGER NOT NULL CHECK(revision>=1))""")
def read(c,owner):
    ensure(c)
    row=c.execute('SELECT theme,badges,visibility,revision FROM cosmetics3711 WHERE owner=?',(owner,)).fetchone()
    if not row:return dict(DEFAULT,badges=[])
    try: badges=json.loads(row[1])
    except (ValueError,TypeError):badges=[]
    return dict(theme=row[0],badges=badges if isinstance(badges,list) else [],visibility=row[2],revision=row[3])
def unlocked(theme,counts):
    return theme in BY_ID and (not BY_ID[theme][2] or ach.qualified(BY_ID[theme][2],counts))
def effective(setting,counts):
    return dict(setting,theme=setting['theme'] if unlocked(setting['theme'],counts) else 'ocean',
        badges=list(dict.fromkeys(b for b in setting['badges'] if isinstance(b,str) and ach.qualified(b,counts)))[:3])
def badges(counts):
    return [dict(id=code,label=title,tier=tier,requirement=desc,unlocked=ach.qualified(code,counts))
            for code,title,desc,_,_,tier,_ in ach.CATALOG]
def snapshot(c,owner,visitor,counts=None,settings=None):
    counts=ach.counters(c,visitor) if counts is None else counts
    settings=read(c,owner) if settings is None else settings
    return dict(publicId=owner,settings=effective(settings,counts),
         themes=[dict(id=code,label=label,requirement=ach.BY_ID[req][2] if req else '免費使用',
                      unlocked=unlocked(code,counts)) for code,label,req in THEMES],
         badges=badges(counts))
def save(c,owner,visitor,data):
    if not isinstance(data,dict) or set(data)!=set(DEFAULT):raise ValueError('名片裝飾格式不完整')
    theme,selected,visibility,rev=(data[k] for k in DEFAULT)
    if not isinstance(theme,str) or theme not in BY_ID:raise ValueError('無效名片主題')
    if not isinstance(selected,list) or len(selected)>3 or any(not isinstance(b,str) or b not in ach.BY_ID for b in selected) or len(set(selected))!=len(selected):
        raise ValueError('最多配戴三枚不同的成就徽章')
    if not isinstance(visibility,str) or visibility not in ach.VISIBILITY:raise ValueError('無效裝飾可見範圍')
    if type(rev) is not int or not 0<=rev<2**53-1:raise ValueError('裝飾版本無效')
    counts=ach.counters(c,visitor)
    if not unlocked(theme,counts) or any(not ach.qualified(b,counts) for b in selected):raise ValueError('尚未解鎖此裝飾')
    old=read(c,owner)
    if all(data[k]==old[k] for k in ('theme','badges','visibility')):
        return dict(status='saved',**snapshot(c,owner,visitor,counts,old))
    if old['revision']!=rev:return dict(status='conflict',**snapshot(c,owner,visitor,counts,old))
    new=dict(data,revision=rev+1)
    c.execute('INSERT INTO cosmetics3711 VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET theme=excluded.theme,badges=excluded.badges,visibility=excluded.visibility,revision=excluded.revision',
              (owner,theme,json.dumps(selected),visibility,rev+1))
    return dict(status='saved',**snapshot(c,owner,visitor,counts,new))
def shared(c,owner,visitor,friend):
    s=read(c,owner)
    if not (s['visibility']=='all' or s['visibility']=='friends' and friend):return None
    if s['theme']=='ocean' and not s['badges']:return None
    s=effective(s,ach.counters(c,visitor))
    return dict(theme=s['theme'],badges=[dict(id=b,label=ach.BY_ID[b][1],tier=ach.BY_ID[b][5]) for b in s['badges']])
