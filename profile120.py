import avatars377a
"""Guest profile privacy rules. No credential, private history, or room identifiers shared."""
from contextlib import closing
import social, notice119, profile378, achievement3710, cosmetic3711

DEFAULT={'friendRequests':'all','privateMessages':'all','roomInvites':'all','statsVisibility':'private'}
OPTIONS={'friendRequests':{'all','none'},'privateMessages':{'all','friends','none'},'roomInvites':{'all','friends','none'},'statsVisibility':{'private','friends','all'}}

def ensure(c):
 c.execute('CREATE TABLE IF NOT EXISTS profile120 (owner TEXT PRIMARY KEY, friend_requests TEXT NOT NULL, private_messages TEXT NOT NULL, room_invites TEXT NOT NULL, stats_visibility TEXT NOT NULL)')

def read(c,owner):
 ensure(c)
 row=c.execute('SELECT friend_requests,private_messages,room_invites,stats_visibility FROM profile120 WHERE owner=?',(owner,)).fetchone()
 return dict(zip(DEFAULT,row)) if row else DEFAULT.copy()

def allowed(c,owner,actor,kind):
 mode=read(c,owner)[kind]
 if mode=='all':return True
 if mode=='friends':
  link=social.own_link(c,owner,actor)
  return bool(link and link[1]=='accepted')
 return False

def contact_policy(owner,actor,kind):
 # The authenticated sender and recipient are already resolved by the caller.
 with closing(social.connect()) as c:
  return allowed(c,owner,actor,kind)

def aggregate(c,v):
 row=c.execute("""SELECT count(*),coalesce(sum(game!='soup' AND outcome='win'),0),
 coalesce(sum(game!='soup' AND outcome IN ('win','loss','draw')),0),
 coalesce(sum(game='soup' AND outcome='solved'),0) FROM results WHERE visitor=?""",(v,)).fetchone()
 games,wins,competitive,solved=row
 return {'games':games,'wins':wins,'competitive':competitive,'solved':solved}

def own(c,me):
 blocked=[{'id':i,'name':n or '已封鎖玩家'} for i,n in c.execute('SELECT b.target,p.name FROM social_blocks b LEFT JOIN social_profiles p ON p.id=b.target WHERE b.owner=? ORDER BY p.name,b.target',(me,))]
 return {'publicId':me,'identity':'guest','settings':read(c,me),'blocked':blocked}

def act(a,d,visitors,blocks,now,active=False):
 v=d.get('visitor');p=visitors.get(v) if isinstance(v,str) else None
 if not social.valid(v) or not p or not p.get('name'):raise ValueError('請先設定暱稱並連線')
 if active:raise ValueError('請於遊戲結束後管理個人資料')
 me=p['public_id'];social.register(v,p,now)
 with closing(social.connect()) as c,c:
  if a=='profile_cosmetics':return cosmetic3711.snapshot(c,me,v)
  if a=='profile_cosmetics_save':return cosmetic3711.save(c,me,v,d.get('settings'))
  if a=='profile_achievements':return achievement3710.snapshot(c,me,v)
  if a=='profile_title_save':return achievement3710.save(c,me,v,d.get('settings'))
  if a=='profile_get':return own(c,me)
  if a=='profile_card_settings':return {'publicId':me,'card':profile378.read(c,me)}
  if a=='profile_card_save':return profile378.save(c,me,d.get('card'))
  if a=='profile_save':
   settings=d.get('settings')
   if not isinstance(settings,dict) or set(settings)!=set(DEFAULT) or any(not isinstance(settings[k],str) or settings[k] not in OPTIONS[k] for k in DEFAULT):raise ValueError('無效隱私設定')
   ensure(c);c.execute('INSERT INTO profile120 VALUES (?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET friend_requests=excluded.friend_requests,private_messages=excluded.private_messages,room_invites=excluded.room_invites,stats_visibility=excluded.stats_visibility',(me,*(settings[k] for k in DEFAULT)))
   return own(c,me)
  target=d.get('target')
  if not isinstance(target,str) or not notice119.valid_id(target) or target==me:raise ValueError('請選擇其他玩家')
  if a=='profile_unblock':
   c.execute('DELETE FROM social_blocks WHERE owner=? AND target=?',(me,target))
   blocks.setdefault(me,set()).discard(target)
   return own(c,me)
  if a!='profile_card':raise ValueError('未知個人資料操作')
  if social.is_blocked(c,me,target,blocks):raise ValueError('目前無法查看此玩家名片')
  q=c.execute('SELECT visitor,name,avatar FROM social_profiles WHERE id=?',(target,)).fetchone()
  if not q:raise ValueError('目前無法查看此玩家名片')
  peer,name,avatar=q
  link=social.own_link(c,me,target);friend=bool(link and link[1]=='accepted')
  live=visitors.get(peer)
  if not (live and live.get('name')) and not friend and not (link and link[1]=='pending' and now-link[2]<social.REQUEST_TTL) and not social.has_played(c,v,peer,now):raise ValueError('目前無法查看此玩家名片')
  prefs=read(c,target);share=prefs['statsVisibility']=='all' or prefs['statsVisibility']=='friends' and friend
  return {'id':target,'name':name,'avatar':avatars377a.normalize(avatar),'friend':friend,'online':bool(live and live.get('name')),'stats':aggregate(c,peer) if share else None,'card':profile378.shared(c,target,friend),'title':achievement3710.shared(c,target,peer,friend),'cosmetics':cosmetic3711.shared(c,target,peer,friend)}
