import random
import career
rng=random.SystemRandom()
def deal(g,pool,n):
 rng.shuffle(pool); k=len(pool)//n; g.update(hands=[pool[i*k:(i+1)*k] for i in range(n)],seen=[False]*n,phase='inspect')
def act(r,p,a,d,host,code,now):
 ps=r['players']; i=ps.index(p); n=len(ps); g=r.get('tb')
 def require(ok,msg):
  if not ok: raise ValueError(msg)
 def reset():
  r.pop('tb',None);r['phase']='lobby'
  for q in ps:q['ready']=False;q.pop('tb_away',None)
 if a=='close_room':
  require(host,'僅房主可關閉');ps.clear();return {'left':True}
 if a=='leave':
  if r['phase']=='playing':
   p['tb_away']=True;p['seen']=0;return {'left':True}
  reset();ps.remove(p);return {'left':True}
 if a in ('restart_game','end_game'):
  require(host,'僅房主可重設');reset()
 elif a=='tb_ready':
  require(r['phase']=='lobby','遊戲已開始');p['ready']=not p['ready']
 elif a=='tb_capacity':
  c=int(d.get('capacity',0));require(host and r['phase']=='lobby' and max(4,n)<=c<=8,'無法更改人數');r['capacity']=c
 elif a=='kick':
  require(host and r['phase']=='lobby','無法踢除');ps[:]=[q for q in ps if q is p or q['id']!=d.get('target')]
 elif a=='start':
  require(host and r['phase']=='lobby' and n==r['capacity'] and 4<=n<=8 and all(q is p or q['ready'] for q in ps),'需滿員且其他玩家準備完成');h,m={4:(3,2),5:(3,2),6:(4,2),7:(5,3),8:(5,3)}[n];roles=list('H'*h+'M'*m);rng.shuffle(roles);g=dict(roles=roles[:n],round=1,turn=rng.randrange(n),cuts=0,found=0,winner=None,events=[],rev=0);deal(g,list('D'*n+'S'*(4*n-1)+'B'),n);r['tb']=g;r['phase']='playing'
 elif a in ('tb_inspect','tb_cut'):
  require(g is not None and d.get('rev')==g['rev'],'狀態已更新，請重試')
  if a=='tb_inspect':
   require(g['phase']=='inspect' and not g['seen'][i],'無法確認');rng.shuffle(g['hands'][i]);g['seen'][i]=True
   if all(g['seen']):g['phase']='cut'
  else:
   j,k=d.get('target'),d.get('index');require(g['phase']=='cut' and i==g['turn'] and type(j)==int and type(k)==int and 0<=j<n and j!=i and 0<=k<len(g['hands'][j]),'非法剪線');t=g['hands'][j].pop(k);g['cuts']+=1;g['turn']=j;g['found']+=t=='D';g['events'].append(dict(id=len(g['events'])+1,**{'from':i,'to':j},card=t,round=g['round']))
   if t=='B':g['winner']='M'
   elif g['found']==n:g['winner']='H'
   elif g['cuts']==n:
    if g['round']==4:g['winner']='M'
    else:g['round']+=1;g['cuts']=0;deal(g,sum(g['hands'],[]),n)
   if g['winner']:
    career.record('timebomb',ps,['win' if role==g['winner'] else 'loss' for role in g['roles']]);g['phase']='end';r['phase']='end'
  g['rev']+=1
 elif a not in ('state','create','join'):raise ValueError('未知操作')
 p.pop('tb_away',None)
 out=dict(code=code,token=p['token'],game='timebomb',name=r['name'],phase=r['phase'],host=host,me=p['id'],capacity=r['capacity'],players=[{k:q[k] for k in ('id','name','avatar','ready')}|{'online':not q.get('tb_away') and now-q.get('seen',now)<30} for q in ps])
 g=r.get('tb')
 if g:
  out['tb']={k:g[k] for k in ('phase','round','turn','cuts','found','winner','events','rev')};out['tb'].update(me=ps.index(p),role=g['roles'][ps.index(p)],counts=list(map(len,g['hands'])),seen=g['seen'][ps.index(p)],ready=sum(g['seen']),private=sorted(g['hands'][ps.index(p)]) if g['phase']=='inspect' and not g['seen'][ps.index(p)] else [],roles=g['roles'] if g['winner'] else None)
 return out
