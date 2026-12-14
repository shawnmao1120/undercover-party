import tempfile,os,time
with tempfile.TemporaryDirectory() as t:
 os.environ['RANK_DB']=t+'/test.db'
 import ranked,chessnet
 rooms={};now=time.time();a=ranked.action('rank_register',{'username':'Alice','password':'password123'},rooms,now);b=ranked.action('rank_register',{'username':'Bobby','password':'password456'},rooms,now)
 for g in chessnet.GAMES:
  aa=a|{'game':g};bb=b|{'game':g};assert ranked.action('rank_queue',aa,rooms,now)['waiting'];m=ranked.action('rank_queue',bb,rooms,now);r=rooms[m['code']];assert ranked.action('rank_queue',aa,rooms,now)['code']==m['code'];chessnet.finish(r,1);chessnet.finish(r,1);assert r['rankResult'][0]['delta']==25;assert r['rankResult'][1]['delta']==0
 assert ranked.rank(100)['rank']=='銀牌';assert ranked.rank(399)['rank']=='白金';assert ranked.rank(600)['rank']=='璀璨';assert ranked.rank(599)['points']==199
 assert ranked.action('rank_profile',a,rooms,now)['scores']['gomoku']['games']==1
 print('5 game matchmaking and idempotent settlement, 4 rank boundaries, persistence passed')
