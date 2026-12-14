import chessnet as c

def room(k):
 r={'game':k,'players':[{'games':0,'wins':0} for _ in range(2)]};c.start(r,{});return r
r=room('chess');
for m in [[52,36],[12,28],[62,45],[1,18],[61,34],[6,21],[60,62]]:c.move(r,m)
assert r['board'][62]==6 and r['board'][61]==4 and not r['board'][63]
r=room('chess')
for m in [[52,36],[8,16],[36,28],[11,27],[28,19]]:c.move(r,m)
assert r['board'][19]==1 and r['board'][27]==0
r=room('chess');assert not c.legal(r,r['board'],60,62,1)
r=room('gomoku')
for i in range(5):
 c.move(r,[i]);
 if i<4:c.move(r,[15+i])
assert r['phase']=='end'
r=room('go');c.move(r,[0]);c.move(r,[1]);c.move(r,[10]);c.move(r,[9]);assert not r['board'][0]
r=room('xiangqi');assert not c.legal(r,r['board'],82,64,1);c.move(r,[54,45]);assert r['board'][45]==1
r=room('reversi');c.move(r,[19]);assert r["board"][27]==1
print('7 rule scenarios passed')
