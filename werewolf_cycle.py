"""Alpha 5: multi-round controller, hunter reaction and faction outcome."""
import secrets
import werewolf_ai as ai
import werewolf_history as history
RNG=secrets.SystemRandom()
HUNTER_SECONDS=25
MAX_CYCLES=20

def living(g):
 return [i for i in g['roles'] if i not in g['dead']]

def finish(g,now,winner,reason):
 history.add(g,'finished',winner=winner,reason=reason)
 g.update(stage='finished',deadline=0,finished_at=now,winner=winner,reason=reason,rev=g['rev']+1)

def check(g,now):
 alive=living(g);wolves=sum(ai.is_wolf(g['roles'][i]) for i in alive)
 if not wolves:finish(g,now,'village','所有狼人已出局');return True
 if wolves>=len(alive)-wolves:finish(g,now,'wolf','狼人數量已達其他存活玩家數量');return True
 return False

def mark(g,ids,cause):
 for i in ids:
  if i not in g['dead']:
   g['dead'].append(i);g['death_causes'][i]=cause

def resolve_charm(g):
 # Trigger exactly once, only when the beauty actually dies. A healed or protected
 # beauty does not trigger. Preserve an already dead target's original cause.
 if g.get('charm_result') or not g.get('active_charm'):return None
 actor=next((i for i in g['dead'] if g['roles'].get(i)=='wolfbeauty'),None)
 target=g['active_charm']
 if actor is None:return None
 g['active_charm']=None
 if target not in living(g):return None
 mark(g,[target],'charm')
 result=dict(actor=actor,target=target,cycle=g['cycle'],stage=g['stage'])
 g['charm_result']=result;history.add(g,'charm_link',actor=actor,target=target);g['rev']+=1
 return target

def hunter_or_continue(g,ps,now,origin):
 h=next((i for i in g['dead'] if g['roles'][i]=='hunter' and not g['hunter_used'] and g['death_causes'].get(i)!='poison'),None)
 if h and living(g):
  g.update(stage='hunter',deadline=now+HUNTER_SECONDS,hunter=h,hunter_origin=origin,rev=g['rev']+1)
  if next(p for p in ps if p['id']==h).get('bot'):
   # AI uses an ordinary public target pool, not other players' secret roles.
   g['deadline']=now+3
  return True
 return False

def hunter_act(g,i,target,now):
 if g['stage']!='hunter' or g['hunter']!=i or g['hunter_used']:raise ValueError('目前無法發動獵人技能')
 if target is not None and (not isinstance(target,str) or target not in living(g)):raise ValueError('無效反擊目標')
 g['hunter_used']=True
 if target:mark(g,[target],'hunter')
 g['hunter_result']={'hunter':i,'target':target}
 history.add(g,'hunter',actor=i,target=target)
 g.update(stage='hunter_result',deadline=now+5,rev=g['rev']+1)

def hunter_tick(g,ps,now):
 if g['stage']=='hunter' and now>=g['deadline']:
  h=g['hunter'];p=next(p for p in ps if p['id']==h);bot=ai.automated(g,p,now);ai.record_auto(g,p,now,'hunter')
  hunter_act(g,h,ai.target(g,h,living(g),'hunter') if bot and living(g) else None,now)

def view(g,i):
 if g['stage']=='hunter':
  return {'actor':g['hunter'],'canAct':i==g['hunter'],'eligible':living(g) if i==g['hunter'] else []}
 if g['stage']=='hunter_result':return {'result':g['hunter_result']}
 return {}

