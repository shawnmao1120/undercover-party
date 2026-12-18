"""Optional guest profile card. Private by default; independent of career visibility."""
GAMES=frozenset(('sgs','avalon','whitechapel','undercover','soup','cats','mine','ra','timebomb','gomoku','go','xiangqi','chess','reversi'))
VISIBILITY=frozenset(('private','friends','all'))
DEFAULT={'bio':'','favorite':'','visibility':'private','revision':0}

def ensure(c):
    c.execute("""CREATE TABLE IF NOT EXISTS profile_cards378 (
        owner TEXT PRIMARY KEY, bio TEXT NOT NULL, favorite TEXT NOT NULL,
        visibility TEXT NOT NULL CHECK(visibility IN ('private','friends','all')),
        revision INTEGER NOT NULL CHECK(revision>=1))""")

def read(c, owner):
    ensure(c)
    r=c.execute('SELECT bio,favorite,visibility,revision FROM profile_cards378 WHERE owner=?',(owner,)).fetchone()
    return dict(zip(DEFAULT,r)) if r else DEFAULT.copy()

def validate(data):
    if not isinstance(data,dict) or set(data)!=set(DEFAULT):
        raise ValueError('名片欄位不完整')
    bio,fav,visibility,rev=(data[k] for k in DEFAULT)
    if (not isinstance(bio,str) or len(bio)>80 or
        any(ord(ch)<32 and ch!='\n' or 0x7f<=ord(ch)<=0x9f or 0xd800<=ord(ch)<=0xdfff for ch in bio)):
        raise ValueError('自我介紹最多 80 字，請勿輸入控制字元')
    if not isinstance(fav,str) or (fav and fav not in GAMES):
        raise ValueError('請選擇有效的桌遊')
    if not isinstance(visibility,str) or visibility not in VISIBILITY:
        raise ValueError('無效的名片可見範圍')
    if type(rev) is not int or not 0<=rev<=2**53-1:
        raise ValueError('名片版本不正確，請重新讀取')
    return {'bio':bio.strip(),'favorite':fav,'visibility':visibility,'revision':rev}

def save(c,owner,data):
    new=validate(data);old=read(c,owner)
    # Retry the same already committed settings safely, including after a lost response.
    if all(new[k]==old[k] for k in ('bio','favorite','visibility')):
        return {'status':'saved','publicId':owner,'card':old}
    if new['revision']!=old['revision']:
        return {'status':'conflict','publicId':owner,'card':old}
    revision=old['revision']+1
    c.execute('INSERT INTO profile_cards378 VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET bio=excluded.bio,favorite=excluded.favorite,visibility=excluded.visibility,revision=excluded.revision',(owner,new['bio'],new['favorite'],new['visibility'],revision))
    new['revision']=revision
    return {'status':'saved','publicId':owner,'card':new}

def shared(c,owner,friend):
    d=read(c,owner)
    if d['visibility']=='all' or friend and d['visibility']=='friends':
        # No visibility, private identifier, revision, or history in peer responses.
        return {'bio':d['bio'],'favorite':d['favorite']}
    return None
