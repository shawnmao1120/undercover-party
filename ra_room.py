import ra_bridge

def act(r,p,a,d,host,code,now):
 def engine(op,**kw):
  out=ra_bridge.act(dict(op=op,**kw))
  if out.get('error'): raise ValueError(out['error'])
  return out
 def reset():
  ra_bridge.schedule_retire377(r.pop('ra_sessions',None));r['phase']='lobby'
  for q in r['players']:q['ready']=False
 if a=='close_room':
  if not host:raise ValueError('只有房主可以管理房間')
  ra_bridge.schedule_retire377(r.pop('ra_sessions',None));r['players'].clear();return {'left':True}
 if a=='leave':
  if r['phase']!='lobby':reset()
  r['players'].remove(p);return {'left':True}
 if a in ('end_game','restart_game'):
  if not host:raise ValueError('只有房主可以管理房間')
  reset()
 if a=='ra_capacity':
  if not host or r['phase']!='lobby':raise ValueError('只有等待室房主可以修改人數')
  n=d.get('capacity')
  if type(n) is not int or not 2<=n<=5:raise ValueError('人數必須為2至5人')
  if n<len(r['players']):raise ValueError('不能低於目前房間人數')
  if n!=r['capacity']:
   r['capacity']=n
   for q in r['players']:q['ready']=False
 if a=='ra_ready':
  if r['phase']!='lobby':raise ValueError('遊戲已開始')
  p['ready']=not p['ready']
 if a=='kick':
  if not host or r['phase']!='lobby':raise ValueError('無法踢除玩家')
  r['players'][:]=[q for q in r['players'] if q is p or q['id']!=d.get('target')]
 if a=='start':
  if not host or r['phase']!='lobby' or len(r['players'])!=r['capacity'] or not all(q['ready'] or q is p for q in r['players']):raise ValueError('需滿員且其他玩家準備完成')
  sessions={}; ec=None
  try:
   for q in r['players']:
    out=engine('create' if ec is None else 'join',code=ec,n=r['capacity'],name=q['name'],visitor=q.get('visitor'));ec=out['code'];sessions[q['id']]={'code':ec,'token':out['token']}
   engine('start',**sessions[p['id']])
  except Exception:
   ra_bridge.schedule_retire377(sessions)
   raise
  r['ra_sessions']=sessions;r['phase']='playing';r.pop('ra_recovery_notice',None)
 if a=='ra_state' or a=='ra_act':
  if not r.get('ra_sessions'):raise ValueError('遊戲尚未開始')
  try:out=engine('state' if a=='ra_state' else 'act',**r['ra_sessions'][p['id']],**({k:d.get(k) for k in ('fn','args','rev')} if a=='ra_act' else {}))
  except ValueError as e:
   if str(e)=='房間不存在':
    reset()
    r['ra_recovery_notice']='遊戲服務已重啟，無法保留原對局；已返回等待室'
    raise ValueError(r['ra_recovery_notice']) from None
   raise
  if out.get('state',{}).get('phase')=='done':r['phase']='end'
  return out
 return dict(code=code,token=p['token'],game='ra',name=r['name'],phase=r['phase'],host=host,me=p['id'],capacity=r['capacity'],private=bool(r['password']),players=[{k:q[k] for k in ('id','name','avatar','ready')} for q in r['players']],message=r.get('ra_recovery_notice','等待玩家加入'),recovery_notice=r.get('ra_recovery_notice'))
