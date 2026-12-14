import chessnet as c
for p in (2,3,4,5):
 r={'game':'chess','players':[{'games':0,'wins':0} for _ in range(2)]};c.start(r,{})
 r['board']=[0]*64;r['board'][60]=6;r['board'][7]=-6;r['board'][8]=1
 c.move(r,[8,0],p);assert r['board'][0]==p
r={'game':'chess','players':[{'games':0,'wins':0} for _ in range(2)]};c.start(r,{})
try:c.move(r,[52,44],6)
except ValueError:pass
else:raise AssertionError('invalid promotion accepted')
print('5 promotion scenarios passed')
