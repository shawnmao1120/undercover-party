# Server-authoritative basic rules, matching V3.0.2.
GAMES=('gomoku','go','xiangqi','chess','reversi')
D=[(x,y) for x in (-1,0,1) for y in (-1,0,1) if x or y]; O=[(x,y) for x,y in D if not x or not y]
def sign(x):return (x>0)-(x<0)
def start(r,d):
 k=r['game'];w=15 if k=='gomoku' else int(d.get('size',9)) if k=='go' else 9 if k=='xiangqi' else 8
 if k=='go' and w not in (9,13,19):raise ValueError('棋盤尺寸錯誤')
 h=10 if k=='xiangqi' else w;b=[0]*(w*h)
 if k=='reversi':b[27]=b[36]=-1;b[28]=b[35]=1
 if k=='chess':b[:8]=[-x for x in [4,2,3,5,6,3,2,4]];b[8:16]=[-1]*8;b[48:56]=[1]*8;b[56:]=[4,2,3,5,6,3,2,4]
 if k=='xiangqi':
  row=[4,2,3,5,6,5,3,2,4];b[:9]=[-x for x in row];b[81:]=row
  for i in (19,25,27,29,31,33,35):b[i]=-7 if i<27 else -1
  for i in (64,70,54,56,58,60,62):b[i]=7 if i>62 else 1
 r.update(phase='playing',board=b,w=w,h=h,turn=1,history=[],passes=0,result='',lastmove=-1,request=None,rev=r.get('rev',0)+1)
def at(r,x,y):return y*r['w']+x if 0<=x<r['w'] and 0<=y<r['h'] else -1
def near(r,i,dirs):return [j for x,y in dirs if (j:=at(r,i%r['w']+x,i//r['w']+y))>=0]
def group(r,b,i):
 g={i};q=[i];lib=set()
 for j in q:
  for k in near(r,j,O):
   if not b[k]:lib.add(k)
   elif b[k]==b[i] and k not in g:g.add(k);q.append(k)
 return g,lib
def flips(r,b,i,c):
 if b[i]:return []
 out=[];w=r['w']
 for dx,dy in D:
  x=i%w+dx;y=i//w+dy;line=[]
  while (j:=at(r,x,y))>=0 and b[j]==-c:line.append(j);x+=dx;y+=dy
  if j>=0 and b[j]==c:out+=line
 return out
def pseudo(r,b,i,j):
 p=b[i];c=sign(p);k=abs(p);w=r['w'];x=i%w;y=i//w;X=j%w;Y=j//w;dx=X-x;dy=Y-y;ax=abs(dx);ay=abs(dy)
 if not p or i==j or sign(b[j])==c:return False
 straight=not dx or not dy;diag=ax==ay;between=0
 if straight or diag:
  for n in range(1,max(ax,ay)):between+=bool(b[at(r,x+sign(dx)*n,y+sign(dy)*n)])
 if r['game']=='chess':
  return [False,dx==0 and not b[j] and (dy==-c or dy==-2*c and y==(6 if c==1 else 1) and not b[at(r,x,y-c)]) or ax==1 and dy==-c and sign(b[j])==-c,ax*ay==2,diag and not between,straight and not between,(straight or diag) and not between,max(ax,ay)==1][k]
 palace=3<=X<=5 and (Y>=7 if c==1 else Y<=2)
 if k==1:return dx==0 and dy==-c or ay==0 and ax==1 and (y<=4 if c==1 else y>=5)
 if k==2:return ax*ay==2 and not b[at(r,x+(sign(dx) if ax==2 else 0),y+(sign(dy) if ay==2 else 0))]
 if k==3:return ax==ay==2 and not b[at(r,x+dx//2,y+dy//2)] and (Y>=5 if c==1 else Y<=4)
 if k==4:return straight and not between
 if k==5:return palace and ax==ay==1
 if k==6:return palace and ax+ay==1 or dx==0 and b[j]==-c*6 and not between
 return straight and between==bool(b[j])
def check(r,b,c):
 return c*6 not in b or any(sign(p)==-c and pseudo(r,b,i,b.index(c*6)) for i,p in enumerate(b))
def legal(r,b,i,j,c):
 if sign(b[i])!=c or abs(b[j])==6 or not pseudo(r,b,i,j):return False
 a=b[:];a[j]=a[i];a[i]=0;return not check(r,a,c)
def finish(r,c):
 r.update(phase='end',result='和棋' if not c else ('先手' if c==1 else '後手')+'獲勝')
 for i,p in enumerate(r['players'][:2]):p['games']+=1;p['wins']+=int(c==(1 if i==0 else -1))
def move(r,m):
 b=r['board'];c=r['turn'];k=r['game'];a=b[:]
 if not isinstance(m,list) or any(type(i)!=int or not 0<=i<len(b) for i in m):raise ValueError('非法走法')
 if k in ('chess','xiangqi'):
  if len(m)!=2 or not legal(r,b,*m,c):raise ValueError('非法走法')
  i,j=m;a[j]=a[i];a[i]=0
  if k=='chess' and abs(a[j])==1 and (j<8 or j>=56):a[j]=c*5
 elif k=='go' and not m:pass
 else:
  if len(m)!=1 or b[m[0]]:raise ValueError('非法走法')
  i=m[0];a[i]=c
  if k=='reversi':
   f=flips(r,b,i,c)
   if not f:raise ValueError('非法走法')
   for j in f:a[j]=c
  if k=='go':
   for j in near(r,i,O):
    if a[j]==-c:
     g,l=group(r,a,j)
     if not l:
      for z in g:a[z]=0
   if not group(r,a,i)[1] or any(z['b']==a for z in r['history']):raise ValueError('禁入點或劫爭')
 r['history'].append(dict(b=b,t=c,passes=r['passes'],last=r['lastmove']));r.update(board=a,turn=-c,lastmove=m[-1] if m else -1,passes=0 if m else r['passes']+1,request=None)
 if k=='gomoku':
  for dx,dy in [(1,0),(0,1),(1,1),(1,-1)]:
   n=1
   for d in (-1,1):
    x=i%r['w']+dx*d;y=i//r['w']+dy*d
    while (j:=at(r,x,y))>=0 and a[j]==c:n+=1;x+=dx*d;y+=dy*d
   if n>=5:finish(r,c);return
  if all(a):finish(r,0)
 if k=='reversi' and not any(flips(r,a,i,-c) for i in range(len(a))):
  r['turn']=c
  if not any(flips(r,a,i,c) for i in range(len(a))):finish(r,sign(sum(a)))
 if k in ('chess','xiangqi') and not any(legal(r,a,i,j,-c) for i in range(len(a)) if sign(a[i])==-c for j in range(len(a))):finish(r,c if k=='xiangqi' or check(r,a,-c) else 0)
 if k=='go' and r['passes']==2:
  score={1:a.count(1),-1:a.count(-1)+6.5};seen=set()
  for i,p in enumerate(a):
   if p or i in seen:continue
   g,l=group(r,a,i);seen|=g;edges={a[j] for z in g for j in near(r,z,O) if a[j]}
   if len(edges)==1:score[edges.pop()]+=len(g)
  finish(r,sign(score[1]-score[-1]))
def act(r,p,a,d,host):
 seat=r['players'].index(p);c=1 if seat==0 else -1
 if a=='start':
  if not host or r['phase'] not in ('lobby','end') or len(r['players'])<2:raise ValueError('需要兩位玩家')
  start(r,d)
 elif a in ('ch_move','ch_resign','ch_request','ch_reply'):
  if seat>=2 or r['phase']!='playing':raise ValueError('不能操作棋局')
  if a=='ch_move':
   if r['turn']!=c or d.get('rev')!=r['rev']:raise ValueError('不是你的回合或棋局已更新')
   move(r,d.get('move'))
  elif a=='ch_resign':finish(r,-c)
  elif a=='ch_request':
   if d.get('type') not in ('undo','draw') or r['request']:raise ValueError('無法申請')
   r['request']={'type':d['type'],'by':p['id']}
  elif a=='ch_reply':
   req=r['request']
   if not req or req['by']==p['id']:raise ValueError('無法回覆')
   if d.get('accept'):
    if req['type']=='draw':finish(r,0)
    elif r['history']:
     z=r['history'].pop();r.update(board=z['b'],turn=z['t'],passes=z['passes'],lastmove=z['last'])
   r['request']=None
  r['rev']+=1
 return {k:r[k] for k in ('game','name','phase','board','w','h','turn','history','passes','result','lastmove','request','rev') if k in r}|{'me':p['id'],'host':host,'players':[{'id':q['id'],'name':q['name'],'wins':q['wins'],'games':q['games']} for q in r['players']]}
