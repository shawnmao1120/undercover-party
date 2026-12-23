"""Alpha 4: server-authoritative recurring day speech, ballots and exile."""
from collections import Counter
import secrets
import werewolf_ai as ai
import werewolf_history as history
RNG = secrets.SystemRandom()
DAWN_SECONDS=7
SPEECH_SECONDS=30
BOT_SECONDS=3
VOTE_SECONDS=30
RESULT_SECONDS=5
WORDS_SECONDS=25

def living(g):
 return [i for i in g['roles'] if i not in g['dead']]

def voters(g):
 return [i for i in living(g) if i!=g.get('idiot_revealed')]

def vote_targets(g):
 # A revealed Fool remains alive and may speak, but cannot be voted out again.
 return voters(g)

def stage(g,name,now,seconds):
 g.update(stage=name,deadline=now+seconds if seconds else 0,stage_duration=seconds,rev=g['rev']+1)

def start(g,now):
 # Archive only actually public speech, bounded across cycles. Never archive ballots or private actions.
 g['ai_public_speech']=ai.public_statements(g)[-36:]
 g.update(day={'queue':[],'speaker':None,'speech':[], 'ballots':{},'round':0,'candidates':[],'results':[],'exiled':None,'words':None})
 stage(g,'dawn',now,DAWN_SECONDS)

def next_speaker(g,ps,now):
 d=g['day']
 if not d['queue']:
  begin_vote(g,ps,now,1,living(g));return
 d['speaker']=d['queue'].pop(0)
 bot=next(p for p in ps if p['id']==d['speaker']).get('bot')
 stage(g,'discussion',now,BOT_SECONDS if bot else g.get('settings',{}).get('speechSeconds',SPEECH_SECONDS))

def remember_speech(g,i,text,kind='speech'):
 # Only completed public statements enter the bounded archive. Drafts and night chat never enter.
 log=g.setdefault('day_speech_log',[])
 log.append({'cycle':g['cycle'],'id':i,'kind':kind,'text':text});del log[:-48]

def speak(g,ps,now,text):
 d=g['day'];d['speech'].append({'id':d['speaker'],'text':text});remember_speech(g,d['speaker'],text)
 next_speaker(g,ps,now)

def begin_vote(g,ps,now,round_no,candidates):
 d=g['day'];d.update(speaker=None,round=round_no,candidates=[i for i in candidates if i in vote_targets(g)],ballots={})
 for p in ps:
  i=p['id']
  if p.get('bot') and i in voters(g):
   options=[x for x in d['candidates'] if x!=i]
   d['ballots'][i]=ai.target(g,i,options,'vote')
 stage(g,'vote',now,g.get('settings',{}).get('voteSeconds',VOTE_SECONDS))

def count_votes(g,now):
 d=g['day'];votes={i:d['ballots'].get(i) for i in voters(g)}
 tally=Counter(t for t in votes.values() if t is not None)
 top=[i for i,n in tally.items() if n==max(tally.values())] if tally else []
 history.add(g,'vote',round=d['round'],counts=dict(tally),votes=dict(votes),top=list(top))
 d['results'].append({'round':d['round'],'votes':votes,'counts':dict(tally),'top':top})
 stage(g,'vote_result',now,RESULT_SECONDS)

def burst_targets(g,i):
 if g['stage'] not in ('discussion','vote') or g['roles'].get(i)!='whitewolf' or i not in g['confirmed'] or i not in living(g):return []
 return [j for j in living(g) if j!=i]

def burst(g,i,t,now,automatic=False):
 if (not automatic and (now>=g['deadline'] or i not in g['revealed'])) or not isinstance(t,str) or t not in burst_targets(g,i):raise ValueError('目前無法自爆或目標無效')
 d=g['day']
 g['dead'].extend([i,t]);g['death_causes'].update({i:'whitewolf_burst',t:'whitewolf_target'})
 g['whitewolf_revealed']=i
 d.update(burst={'actor':i,'target':t},speaker=None,queue=[],ballots={},candidates=[])
 history.add(g,'whitewolf_burst',actor=i,target=t)
 stage(g,'whitewolf_burst',now,5)

def bot_burst(g,ps,now):
 # Only public evidence and own team are used. Do not sacrifice the last wolf.
 if g['stage']!='discussion' or now<g['deadline']:return False
 i=g['day'].get('speaker')
 if not i or not burst_targets(g,i):return False
 p=next(p for p in ps if p['id']==i)
 if not ai.automated(g,p,now):return False
 team=set(ai.known(g,i)) & set(living(g));targets=[j for j in burst_targets(g,i) if j not in team]
 if len(team)<2 or not targets or ai.difficulty(g)=='easy':return False
 sus=ai.public_suspicion(g)
 if sus.get(i,0)<2.5:return False
 t=ai.target(g,i,targets,'wolf')
 if not t:return False
 # At the speech deadline, automation owns the action; give burst its own result timer.
 ai.record_auto(g,p,now,'whitewolf_burst')
 burst(g,i,t,now,automatic=True)
 return g['stage']=='whitewolf_burst'

def duel_targets(g,i):
 if g['stage']!='discussion' or g.get('knight_revealed') or g['day'].get('speaker')!=i or g['roles'].get(i)!='knight' or i not in g['confirmed'] or i not in living(g):return []
 return [j for j in living(g) if j!=i]

def duel(g,i,t,now,automatic=False):
 if (not automatic and (now>=g['deadline'] or i not in g['revealed'])) or not isinstance(t,str) or t not in duel_targets(g,i):raise ValueError('目前無法決鬥或目標無效')
 d=g['day'];success=ai.is_wolf(g['roles'][t]);dead=t if success else i
 g['dead'].append(dead);g['death_causes'][dead]='knight_duel' if success else 'knight_failed'
 g['knight_revealed']=i
 result=dict(actor=i,target=t,success=success,dead=dead)
 g['knight_outcome']=result;d['duel']=result;d['speaker']=None
 d['queue']=[] if success else [j for j in d['queue'] if j in living(g)]
 history.add(g,'knight_duel',**result)
 stage(g,'knight_result',now,5)

def bot_duel(g,ps,now):
 i=g['day'].get('speaker');targets=duel_targets(g,i) if i else []
 if not targets or ai.difficulty(g)=='easy':return False
 p=next(p for p in ps if p['id']==i)
 if not ai.automated(g,p,now):return False
 t=ai.knight_pick(g,i,targets)
 if not t:return False
 ai.record_auto(g,p,now,'knight_duel');duel(g,i,t,now,automatic=True);return True

def tick(g,ps,now):
 if not g.get('day'):return
 d=g['day'];s=g['stage']
 if s=='day_end' or now<g['deadline'] and not (s=='vote' and len(d['ballots'])==len(voters(g))):return
 if s=='dawn':
  d['queue']=living(g);next_speaker(g,ps,now)
 elif s=='discussion':
  if bot_burst(g,ps,now) or bot_duel(g,ps,now):return
  p=next(p for p in ps if p['id']==d['speaker']);bot=ai.automated(g,p,now)
  ai.record_auto(g,p,now,'speech')
  speak(g,ps,now,('（暫離代打）' if ai.away(g,p,now) else '')+ai.speech(g,d['speaker']) if bot else '（發言時間結束）')
 elif s=='vote':
  for p in ps:
   i=p['id']
   if ai.automated(g,p,now) and i in voters(g) and i not in d['ballots']:
    d['ballots'][i]=ai.target(g,i,[x for x in d['candidates'] if x!=i],'vote');ai.record_auto(g,p,now,'vote')
  count_votes(g,now)
 elif s=='vote_result':
  top=d['results'][-1]['top']
  if len(top)==1:
   target=top[0]
   if g['roles'].get(target)=='idiot' and not g.get('idiot_revealed'):
    g['idiot_revealed']=target;d['pardoned']=target
    history.add(g,'idiot_reveal',target=target);stage(g,'idiot_reveal',now,5)
   else:
    d['exiled']=target;g['dead'].append(target);g['death_causes'][target]='exile';history.add(g,'exile',target=target);stage(g,'exile',now,4)
  elif len(top)>1 and d['round']==1:begin_vote(g,ps,now,2,top)
  else:stage(g,'day_end',now,0)
 elif s=='knight_result':
  if d['duel']['success']:stage(g,'day_end',now,0)
  else:next_speaker(g,ps,now)
 elif s in ('idiot_reveal','whitewolf_burst'):stage(g,'day_end',now,0)
 elif s=='exile':
  bot=next(p for p in ps if p['id']==d['exiled']).get('bot')
  stage(g,'last_words',now,BOT_SECONDS if bot else WORDS_SECONDS)
 elif s=='last_words':
  p=next(p for p in ps if p['id']==d['exiled']);bot=ai.automated(g,p,now);ai.record_auto(g,p,now,'words');d['words']=(('（暫離代打）' if ai.away(g,p,now) else '')+ai.last_words(g,d['exiled'])) if bot else '（遺言時間結束）';remember_speech(g,d['exiled'],d['words'],'words');stage(g,'day_end',now,0)

def act(g,ps,i,payload,now):
 d=g.get('day');s=g['stage']
 if not d or i not in g['confirmed'] or type(payload.get('cycle')) is not int or type(payload.get('round')) is not int or g['cycle']!=payload.get('cycle') or s!=payload.get('stage') or d['round']!=payload.get('round'):raise ValueError('白天階段已更新')
 kind=payload.get('kind')
 if kind=='knight_duel':
  duel(g,i,payload.get('target'),now);return
 if kind=='whitewolf_burst':
  burst(g,i,payload.get('target'),now);return
 if kind=='speech' and s=='discussion' and i==d['speaker'] and i in living(g):
  speak(g,ps,now,clean(payload));return
 if kind=='vote' and s=='vote' and i in voters(g) and i not in d['ballots']:
  if 'target' not in payload:raise ValueError('請明確選擇投票對象或棄票')
  t=payload.get('target')
  if t is not None and (not isinstance(t,str) or t==i or t not in d['candidates'] or t not in vote_targets(g)):raise ValueError('無效投票目標')
  d['ballots'][i]=t;g['rev']+=1;return
 if kind=='words' and s=='last_words' and i==d['exiled']:
  d['words']=clean(payload);remember_speech(g,i,d['words'],'words');stage(g,'day_end',now,0);return
 raise ValueError('目前無法執行此操作或已提交')

def clean(payload):
 t=payload.get('text','')
 if not isinstance(t,str) or len(t)>200:raise ValueError('發言最多 200 字')
 return t.strip() or '（略過發言）'

def view(g,i):
 if not g.get('day') or g['stage'] in ('night','witch','identity'):return {}
 d=g['day'];s=g['stage']
 order=([{'id':j,'status':'waiting'} for j in living(g)] if s=='dawn' else [{'id':e['id'],'status':'done'} for e in d['speech']]+([{'id':d['speaker'],'status':'speaking'}] if d['speaker'] else [])+[{'id':j,'status':'waiting'} for j in d['queue']])
 out=dict(speechOrder=order,speechLog=[dict(e) for e in g.get('day_speech_log',[])],dead=list(g['dead']),speaker=d['speaker'],speech=list(d['speech']),round=d['round'],candidates=[t for t in d['candidates'] if t!=i] if s=='vote' and i in voters(g) and i not in d['ballots'] else [],canVote=s=='vote' and i in voters(g) and i not in d['ballots'],acted=i in d['ballots'],submitted=len(d['ballots']),voters=len(voters(g)),voteLost=i==g.get('idiot_revealed'),pardoned=d.get('pardoned'),results=list(d['results']),exiled=d['exiled'],words=d['words'])



 out.update(canDuel=bool(duel_targets(g,i)),duelTargets=duel_targets(g,i),duel=d.get('duel'))
 out.update(canBurst=bool(burst_targets(g,i)),burstTargets=burst_targets(g,i),burst=d.get('burst'))
 # Only the caller's own submitted ballot may be shown before count_votes.
 if s=='vote' and i in d['ballots']:out['ownVote']=d['ballots'][i]
 return out
