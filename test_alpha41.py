import chessnet as c
assert c.insufficient([6,-6]+[0]*62)
assert c.insufficient([6,-6,2]+[0]*61)
assert not c.insufficient([6,-6,4]+[0]*61)
assert not c.insufficient([6,-6,2,-2]+[0]*60)
r={'game':'reversi','players':[{'games':0,'wins':0},{'games':0,'wins':0}]};c.start(r,{})
# Only black can move at index 2, then full board ends.
r['board']=[1,-1,0]+[1]*61;c.move(r,[2]);assert r['phase']=='end' and r['result']=='先手獲勝'
# Black move leaves white with no moves but black still has one.
r={'game':'reversi','players':[{'games':0,'wins':0},{'games':0,'wins':0}]};c.start(r,{})
r['board']=[1,-1,0,1,-1,0]+[1]*58;c.move(r,[2]);assert r['phase']=='playing' and r['turn']==1;c.move(r,[5]);assert r['phase']=='end'
print('6 assertions scenarios passed')
