import json,secrets,time
from pathlib import Path
P=Path(__file__).parent
N=json.loads((P/'nodes.json').read_text()); E=json.loads((P/'edges.json').read_text()); A=json.loads((P/'alleys.json').read_text()); IDS={n['id'] for n in N}; R={}; Y=['29E','34S','40S','101S','118E','130S','139W']; RED=['3','21','27','65','84','147','149','158']; G={i:set() for i in IDS}
for a,b in E:G[a].add(b);G[b].add(a)
def reach(at,street,block=()):
 seen={at}; q=[at]; out=set()
 for u in q:
  for v in G[u]-seen-set(block):
   seen.add(v)
   if v.isdigit()==street:out.add(v)
   else:q.append(v)
 return out
def legal(r,i,mode):
 g=r['g']; p=r['p']; ph=g['phase']; j=g.get('jack'); h=g.get('hide')
 if ph=='setup':return set(RED)-set(g['targets'])-set(g['used'])-{h} if h else {x for x in IDS if x.isdigit()}
 if ph=='deploy':return set(Y)-set(p)
 if ph=='crime':return set(g['targets'][:1])
 if ph=='jack':
  if g.get('mid') and mode!='coach':return set()
  if mode=='alley':return set(A[j]) if g['alleys'] else set()
  if mode=='coach':return reach(g.get('mid') or j,True)-{j} if g['coaches'] and g['turn']<=13 else set()
  return reach(j,True,p) if not g.get('mid') else set()
 if i in g['done'] or not 0<=i<5:return set()
 if ph=='move':
  b=p[:i]+p[i+1:]; one=reach(p[i],False,b);return (one|set().union(*(reach(x,False,b) for x in one)))-{p[i]}
 if ph=='action' and mode in ('search','arrest'):return reach(p[i],True)-set(g['checked'].get(str(i),[]))
 return set()
def act(d):
 a=d['action'][3:]; now=time.time()
 for c in list(R):
  if now-R[c]['last']>7200:del R[c]
 if a=='create':
  c=secrets.token_hex(3).upper(); t=secrets.token_urlsafe(24);R[c]={'members':{t:str(d.get('name','傑克'))[:20]},'g':None,'p':[],'last':now};return {'code':c,'token':t}
 c=str(d.get('code','')).upper();r=R[c];r['last']=now; m=r['members'];t=d.get('token')
 if a=='join':
  if r['g'] or len(m)>=6:raise ValueError('房間已開始或已滿')
  t=secrets.token_urlsafe(24);m[t]=str(d.get('name','警探'))[:20];return {'code':c,'token':t}
 if t not in m:raise ValueError('無效玩家憑證')
 role=list(m).index(t);g=r['g'];i=int(d.get('i',0));mode=d.get('mode','walk');
 if a=='start':
  if role or g or len(m)<2:raise ValueError('需房主及至少兩人')
  r['g']=g=dict(phase='setup',night=1,turn=0,hide=None,jack=None,targets=[],used=[],trail=[],done=[],checked={},coaches=3,alleys=2,mid=None,crime=None,clues=[],note='',result='')
 if g:
  ph=g['phase']; jack=ph in ('setup','crime','jack','nightEnd'); allowed=(role==0)==jack and ph!='end'; owned=list(range(5)) if len(m)==2 else [x for x in range(5) if x%(len(m)-1)==role-1];
  if a in ('click','pass','next'):
   if not allowed or (ph in ('move','action') and i not in owned):raise ValueError('非你的回合或警探')
   x=str(d.get('id','')); L=legal(r,i,mode)
   if a=='next' and ph=='nightEnd':g.update(phase='setup',night=g['night']+1,turn=0,jack=None,targets=[],trail=[],done=[],checked={},coaches=2,alleys=1,mid=None,crime=None,clues=[],note='',result='');r['p']=[]
   elif a=='pass' and ph in ('move','action') and i not in g['done']:g['done'].append(i)
   elif a=='click' and x in L:
    if ph=='setup':
     if not g['hide']:g['hide']=x
     else:
      g['targets'].append(x)
      if len(g['targets'])==2:g['phase']='deploy';r['p']=[]
    elif ph=='deploy':
     r['p'].append(x)
     if len(r['p'])==5:g['phase']='crime'
    elif ph=='crime':g.update(jack=x,crime=x,trail=[x],phase='jack');g['used'].append(x)
    elif ph=='jack':
     if mode=='coach' and not g['mid']:g['mid']=x
     else:
      if mode=='coach':g['trail'].append(g['mid']);g['coaches']-=1
      if mode=='alley':g['alleys']-=1
      g.update(jack=x,mid=None,turn=g['turn']+(2 if mode=='coach' else 1),phase='move',done=[]);g['trail'].append(x)
      if x==g['hide'] and mode=='walk':g.update(phase='nightEnd' if g['night']<4 else 'end',result='傑克勝利')
    elif ph=='move':r['p'][i]=x;g['done'].append(i)
    elif ph=='action':
     if mode=='arrest':
      if x==g['jack']:g.update(phase='end',result='警方勝利：逮捕成功')
      else:g['note']='逮捕失敗 '+x;g['done'].append(i)
     elif mode=='search':
      g['checked'].setdefault(str(i),[]).append(x);g['note']=('找到線索 ' if x in g['trail'] else '沒有線索 ')+x
      if x in g['trail']:g['clues'].append(x);g['done'].append(i)
      elif not legal(r,i,mode):g['done'].append(i)
     else:raise ValueError('選擇搜查或逮捕')
   else:raise ValueError('不合法操作')
   if len(g['done'])==5 and g['phase'] in ('move','action'):
    g['phase']='action' if g['phase']=='move' else ('end' if g['turn']>=15 else 'jack');g['done']=[];g['checked']={}
    if g['phase']=='end':g['result']='警方勝利：超時'
  ph=g['phase'];allowed=((role==0)==(ph in ('setup','crime','jack','nightEnd'))) and ph!='end'; view={k:v for k,v in g.items() if role==0 or k not in ('hide','jack','trail','targets','used','mid','coaches','alleys')};return dict(players=list(m.values()),role=role,g=view,p=r['p'],legal=sorted(legal(r,i,mode)) if allowed and (ph not in ('move','action') or i in owned) and ph!='nightEnd' else [],owned=owned)
 return dict(players=list(m.values()),role=role,g=None,p=[],legal=[])
