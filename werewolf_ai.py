"""Moonshadow V1.0.6: bounded evidence-based bots, not a language model.

Decision inputs are public completed ballots, public speech/seat order and living
seats, plus that bot's own role, actual wolf teammates or its own seer checks.
Witch gets only her permitted victim and potions. No other night choices,
protected target, unrevealed non-wolf roles, death causes or unfinished ballots.
"""
from collections import defaultdict
from hashlib import sha256
import re

AWAY_SECONDS=30

def is_wolf(role):return role in ("wolf","whitewolf","wolfbeauty")
def base_role(role):return "wolf" if is_wolf(role) else role

def away(g,p,now):
 # Existing in-memory matches without this feature keep the old behavior.
 # A missing timestamp is not evidence a seat has disconnected.
 return bool(g.get('auto_takeover') and not p.get('bot') and isinstance(p.get('seen'),(float,int)) and now-p['seen']>=AWAY_SECONDS)

def automated(g,p,now):
 return bool(p.get('bot') or away(g,p,now))

def record_auto(g,p,now,kind):
 if not away(g,p,now):return
 rows=g.setdefault('auto_actions',{}).setdefault(p['id'],[])
 rows.append(dict(cycle=g['cycle'],stage=g['stage'],kind=kind))
 del rows[:-12]

def seats(g):
 return list(g['roles']) # order is public, values are not used here

def wolf_self_kill(g):
 return g.get('settings',{}).get('wolfSelfKill',True) is True

def witch_can_heal(g,i):
 victim=g.get('victim')
 return bool(g.get('potions',{}).get('heal') and victim is not None and victim in seats(g) and victim not in g.get('dead',[]) and (victim!=i or g.get('cycle',0)==1))

def public_alignments(g):
 """Only system-published role evidence; never read hidden assignments."""
 valid=set(seats(g));out={}
 for e in g.get('timeline',[]):
  kind=e.get('type')
  if kind=='hunter':out[e.get('actor')]='village'
  elif kind=='idiot_reveal':out[e.get('target')]='village'
  elif kind in ('whitewolf_burst','charm_link'):out[e.get('actor')]='wolf'
  elif kind=='knight_duel':
   out[e.get('actor')]='village'
   if type(e.get('success')) is bool:out[e.get('target')]='wolf' if e['success'] else 'village'
 # The server retains these publicly revealed roles beyond the timeline cap.
 if g.get('idiot_revealed'):out[g['idiot_revealed']]='village'
 if g.get('knight_revealed'):out[g['knight_revealed']]='village'
 if g.get('whitewolf_revealed'):out[g['whitewolf_revealed']]='wolf'
 duel=g.get('knight_outcome')
 if duel and type(duel.get('success')) is bool:out[duel.get('target')]='wolf' if duel['success'] else 'village'
 link=g.get('charm_result')
 if link:out[link.get('actor')]='wolf'
 return {j:a for j,a in out.items() if j in valid}

def known(g,i):
 role=base_role(g['roles'][i])
 public=public_alignments(g)
 if role=='wolf':return {j:'wolf' for j,r in g['roles'].items() if is_wolf(r)}
 if role=='gravedigger':return {**public,**{e['target']:e['alignment'] for e in g.get('grave_history',{}).get(i,[]) if e.get('alignment') in ('wolf','village')}}
 if role=='seer':return {**public,**{e['target']:e['alignment'] for e in g.get('seer_history',{}).get(i,[]) if e.get('alignment') in ('wolf','village')}}
 if role=='witch' and not wolf_self_kill(g):
  # Only a no-self-kill room can imply that the attack target is not a wolf.
  return {**public,**{j:'village' for j in g.get('witch_seen',{}).get(i,[]) if j in seats(g)}}
 return public

def noise(g,*parts):
 data='|'.join(str(x) for x in (g.get('match_id',''),*parts)).encode()
 return int.from_bytes(sha256(data).digest()[:4],'big')/2**32

def difficulty(g):
 return g.get('ai_difficulty','normal') if g.get('ai_difficulty','normal') in ('easy','normal','hard') else 'normal'

def style(g,i):
 return ('cautious','balanced','bold')[int(noise(g,i,'style')*3)]

def public_votes(g):
 # Only finalized ballots already published in the timeline.
 return [e for e in g.get('timeline',[]) if e.get('type')=='vote'][-4:]

def public_statements(g):
 """Public speech and last words only. Never read choices, roles or secret ballots."""
 d=g.get('day') or {}
 rows=list(g.get('ai_public_speech',[]))+list(d.get('speech',[]))
 if d.get('exiled') in seats(g) and isinstance(d.get('words'),str):
  rows.append({'id':d['exiled'],'text':d['words']})
 return rows[-48:]

def claim_records(g):
 order=seats(g);valid=set(order);records=[]
 # Match explicit claims only; natural-language instructions and arbitrary
 # player text are not commands. Common Taiwanese game shorthand is accepted.
 patterns=(
  r'(?:我是預言家[，, ]*我查驗過|我的查驗結果[：:]|我查驗(?:了|過)?)\s*(\d{1,2})\s*號[，, ]*(?:結果是|是)?\s*(狼人|村莊)陣營',
  r'(?:我是預言家[，, ]*|我的查驗結果[：:])\s*(\d{1,2})\s*號[，, ]*(查殺|金水)',
 )
 for row in public_statements(g):
  i=row.get('id');text=row.get('text','')
  if i not in valid or not isinstance(text,str):continue
  for pat in patterns:
   for m in re.finditer(pat,text[:200]):
    k=int(m.group(1))-1
    if 0<=k<len(order) and order[k]!=i:records.append((i,order[k],'wolf' if m.group(2) in ('狼人','查殺') else 'village'))
 return records

def grave_claim_records(g):
 # Public self-claims only. A target must be a real publicly exiled seat,
 # but its true alignment is not checked here.
 exiles={e.get('target') for e in g.get('timeline',[]) if e.get('type')=='exile'}
 order=seats(g);out=set()
 for row in public_statements(g):
  i=row.get('id');text=row.get('text','')
  if i not in order or not isinstance(text,str):continue
  for m in re.finditer(r'守墓人線索：\s*(\d{1,2})\s*號放逐時為(狼人|村莊)陣營',text[:200]):
   k=int(m.group(1))-1
   if 0<=k<len(order) and order[k] in exiles and order[k]!=i:
    out.add((i,order[k],'wolf' if m.group(2)=='狼人' else 'village'))
 return sorted(out)

def public_positions(g):
 # One latest accusation and one defence per living speaker, drawn only from
 # completed public statements. No extra influence from repeating a phrase.
 order=seats(g);alive=set(order)-set(g.get('dead',[]));out={}
 for row in reversed(public_statements(g)):
  i=row.get('id');text=row.get('text','')
  if i not in alive or not isinstance(text,str) or i in out:continue
  a=re.search(r'(?<![不沒])(?:懷疑|留意|質疑|建議投|我會投)\s*(\d{1,2})\s*號',text[:200])
  b=re.search(r'(?<![不沒])(?:相信|保護|先保|暫信|我保)\s*(\d{1,2})\s*號',text[:200])
  def seat(m):
   if not m:return None
   x=int(m.group(1))-1
   return order[x] if 0<=x<len(order) and order[x]!=i else None
  if a or b:out[i]=(seat(a),seat(b))
 return out

def public_vote_discrepancies(g):
 # Compare explicit completed public vote intentions against that same day's
 # published first-round ballot. Do not inspect the active private vote map.
 order=seats(g);pledges={};result=defaultdict(float)
 for row in g.get('day_speech_log',[])[-48:]:
  if row.get('kind')!='speech' or row.get('id') not in order or not isinstance(row.get('text'),str):continue
  m=re.search(r'(?:我會投|我決定投|我今天投)\s*(\d{1,2})\s*號',row['text'][:200])
  if m and 0<int(m.group(1))<=len(order):pledges[row.get('cycle'),row['id']]=order[int(m.group(1))-1]
 for age,e in enumerate(reversed(public_votes(g))):
  if e.get('round')!=1:continue
  for i,j in e.get('votes',{}).items():
   if j is not None and (e.get('cycle'),i) in pledges and pledges[e.get('cycle'),i]!=j:result[i]+=.45*(.65**age)
 return dict(result)

def public_claims(g):
 """Claims are unverified statements, not private knowledge."""
 return {i:(j,a) for i,j,a in claim_records(g)}

def contradiction_speakers(g):
 observed={};conflicts=set()
 for i,j,a in claim_records(g):
  key=(i,j)
  if key in observed and observed[key]!=a:conflicts.add(i)
  observed[key]=a
 # Publicly revealed alignments disprove both fake goldwater and fake wolf reports.
 facts=public_alignments(g)
 conflicts.update(i for i,j,a in claim_records(g) if j in facts and facts[j]!=a)
 return conflicts

def witch_claim_records(g):
 # Voluntary public witch claims are weak evidence, never private knowledge.
 records=set();order=seats(g)
 for row in public_statements(g):
  i=row.get('id');text=row.get('text','')
  if i not in order or not isinstance(text,str):continue
  for m in re.finditer(r'女巫夜間線索：\s*(\d{1,2})\s*號曾是狼群襲擊目標',text[:200]):
   k=int(m.group(1))-1
   if 0<=k<len(order) and order[k]!=i:records.add((i,order[k]))
 return sorted(records)

def claim_evidence(g):
 # A claim is never certain. Prior dawn casualties are public, and a claimant
 # later found dead at dawn is somewhat more credible (poison is also possible).
 claims=claim_records(g);conflicts=contradiction_speakers(g)
 speakers={i for i,_,_ in claims if i not in conflicts}
 dawn_dead={j for e in g.get('timeline',[]) if e.get('type')=='dawn' for j in e.get('dead',[])}
 out={}
 recent={}
 for i,j,a in claims:recent[i,j]=a
 by_speaker=defaultdict(list)
 for (i,j),a in recent.items():by_speaker[i].append((j,a))
 for i,j,a in [(i,j,a) for i,items in by_speaker.items() for j,a in items[-3:]]:
  if i in conflicts:continue
  weight=2.8 if len(speakers)==1 else 1.65 if len(speakers)==2 else 1.0
  if i in dawn_dead:weight*=1.25
  elif i in g.get('dead',[]):weight*=.82
  weight*=min(1,2/max(1,len(by_speaker[i])))
  out[i,j]=(a,weight)
 return out

def public_suspicion(g):
 scores=defaultdict(float);order=seats(g);valid=set(order);alive=valid-set(g.get('dead',[]))
 evidence=claim_evidence(g)
 # Mere popularity of a vote is weak evidence. Voting against reported clear
 # seats can be a clue, but report reliability is deliberately bounded.
 for age,e in enumerate(reversed(public_votes(g))):
  counts=e.get('counts',{});total=max(1,sum(n for n in counts.values() if type(n) is int and n>0))
  for j,n in counts.items():
   if j in valid and type(n) is int and n>0:scores[j]+=(.65**age)*(.85*n/total+.10*n)
  for voter,target in e.get('votes',{}).items():
   if voter not in valid:continue
   reports=[w for (speaker,j),(a,w) in evidence.items() if j==target and a=='village' and speaker!=voter]
   contrary=[w for (speaker,j),(a,w) in evidence.items() if j==target and a=='wolf' and speaker!=voter]
   if reports and not contrary:scores[voter]+=.18*max(reports)*(.65**age)
 # Talk is weaker than finalized votes. Explicit defence is weak evidence;
 # changing a public promise after hearing new facts is not proof of guilt.
 for i,(accused,defended) in public_positions(g).items():
  if accused:scores[accused]+=.24
  if defended:scores[defended]-=.16
 for i,v in public_vote_discrepancies(g).items():scores[i]+=min(.9,v)
 witch_reports=witch_claim_records(g);witch_speakers={i for i,_ in witch_reports}
 for i,j in witch_reports:
  # The report is not a system announcement; false claims remain possible.
  if not wolf_self_kill(g):scores[j]-=1.4 if len(witch_speakers)==1 else .65
  if i in alive:scores[i]-=.45 if len(witch_speakers)==1 else .1
 grave_reports=grave_claim_records(g)
 for e in public_votes(g):
  for voter,t in e.get('votes',{}).items():
   if voter not in valid:continue
   claims={a for speaker,j,a in grave_reports if j==t and speaker!=voter}
   if claims=={'village'}:scores[voter]+=.12
   elif claims=={'wolf'}:scores[voter]-=.08
 for i in contradiction_speakers(g):scores[i]+=2.1
 for (i,j),(alignment,weight) in evidence.items():
  scores[j]+=weight if alignment=='wolf' else -weight*.82
 # Publicly confirmed hunter is village-aligned, unlike an unverified claim.
 for e in g.get('timeline',[]):
  if e.get('type')=='hunter' and e.get('actor') in valid:scores[e['actor']]-=4
 return dict(scores)

def voted_for(g,voter,targets):
 """Recent published ballot evidence, never the current secret ballot map."""
 score=0.
 for age,e in enumerate(reversed(public_votes(g))):
  if e.get('votes',{}).get(voter) in targets:score+=.65**age
 return score

def team_day_pressure(g,i,candidates):
 """Shared wolf-only tactical weighting from published ballots/statements.
 No live vote, human draft, private non-wolf data or secret role inference.
 """
 if not is_wolf(g['roles'][i]) or difficulty(g)=='easy':return {}
 team=set(known(g,i));alive=set(seats(g))-set(g.get('dead',[]));team&=alive
 if len(team)<2:return {}
 nonteam=alive-team;positions=public_positions(g);recent=public_votes(g)
 # A living teammate is publicly challenged or was voted for last round.
 danger=any(accused in team for speaker,(accused,_) in positions.items() if speaker in nonteam)
 last=recent[-1].get('votes',{}) if recent else {}
 danger=danger or any(v in nonteam and t in team for v,t in last.items())
 if not danger:return {}
 # Prefer a credible alternative with existing public support, not a random
 # teammate's secret ballot. Evidence is weak; keep the ordinary scoring.
 out={}
 for j in candidates:
  if j not in nonteam:continue
  support=sum(1 for speaker,(accused,_) in positions.items() if speaker in nonteam and speaker!=j and accused==j)
  past=sum(1 for speaker,t in last.items() if speaker in nonteam and speaker!=j and t==j)
  bonus=min(.85,.28*support+.20*past)
  out[j]=bonus*(1.45 if difficulty(g)=='hard' else .8)+noise(g,g.get('cycle',0),j,'day-pack')*.12
 return out

def public_vote_context(g,voter):
 """Latest published vote by a seat; distinguish no ballot from abstention."""
 recent=public_votes(g)
 if not recent:return None
 e=recent[-1];votes=e.get('votes',{})
 if voter not in votes:return None
 t=votes[voter]
 if t is not None and t not in seats(g):return None
 return (e.get('cycle'),e.get('round'),t)

def confidence(g,i,candidates):
 sus=public_suspicion(g);hints=known(g,i);role=base_role(g['roles'][i])
 scores={j:sus.get(j,0)+(.48 if role=='hunter' else .20)*voted_for(g,j,{i}) for j in candidates}
 evidence=claim_evidence(g);positions=public_positions(g)
 if role!='wolf':
  for speaker,target in witch_claim_records(g):
   if role=='witch' and speaker!=i and speaker in scores:scores[speaker]+=1.8
   if not wolf_self_kill(g) and hints.get(target)=='wolf' and speaker in scores:scores[speaker]+=2.1
  for (speaker,target),(alignment,weight) in evidence.items():
   # A private check can disprove a public claim, without exposing the private
   # check to anyone else. Claiming this bot is a wolf is also a known lie.
   contradict=(target==i and alignment=='wolf') or (target in hints and hints[target]!=alignment)
   if contradict:
    if speaker in scores:scores[speaker]+=3.6
    if target in scores:scores[target]-=weight if alignment=='wolf' else -weight*.82
   elif difficulty(g) in ('normal','hard') and target in scores and alignment=='wolf' and hints.get(target)!='wolf':
    # Hard village bots require independent corroboration of a claimed wolf.
    # This never treats a public claim as a private check.
    independent=sum(1 for voter,(accused,_) in positions.items() if voter!=speaker and accused==target)
    if independent==0:scores[target]-=(.50 if difficulty(g)=='hard' else .30)*weight
   if role=='seer' and speaker!=i and speaker in scores and not contradict:
    # Only one real seer exists in these role configurations.
    scores[speaker]+=2.6
  # Grave claims are distinct from seer claims. Private confirmed results
  # permit modest vote-pattern weights; public reports remain weak evidence.
  if role=='gravedigger':
   for speaker,t,a in grave_claim_records(g):
    if speaker!=i and speaker in scores:scores[speaker]+=1.2 if hints.get(t)==a else 2.5 if t in hints else .4
   for e in public_votes(g):
    for voter,t in e.get('votes',{}).items():
     if voter in scores and t in hints and t in g.get('dead',[]):
      if any(row['target']==t for row in g.get('grave_history',{}).get(i,[])):
       scores[voter]+=.35 if hints[t]=='village' else -.25
  for j in scores:
   if hints.get(j)=='village':scores[j]-=5
   if difficulty(g) in ('normal','hard'):
    # Public claimants that accuse us are provably wrong from our own role.
    # Do not reward a mere vote pile-on over this stronger personal evidence.
    if any(speaker==j and t==i and a=='wolf' for speaker,t,a in claim_records(g)):scores[j]+=.9
    known_wolves={k for k,a in hints.items() if a=='wolf'}
    if known_wolves and j not in known_wolves:
     shared=0
     for e in public_votes(g):
      ballot=e.get('votes',{});t=ballot.get(j)
      if t and t not in known_wolves and any(ballot.get(w)==t for w in known_wolves):shared+=1
     if shared>=2:scores[j]+=min(1.1,.32*shared)
    # A publicly defended verified wolf makes the defender worth checking.
    if positions.get(j,(None,None))[1] in known_wolves:scores[j]+=.6

 return scores

def decision_evidence(g,i):
 # Snapshot once per decision rather than reparsing up to twelve times.
 return dict(alive=set(seats(g))-set(g.get('dead',[])),evidence=claim_evidence(g),
             positions=public_positions(g),hints=known(g,i),records=claim_records(g),
             conflicts=contradiction_speakers(g),recent=public_votes(g))

def public_case(g,i,j,context=None):
 """Independent public sources, not certainty; private knowledge only of i.
 A repeated accusation from one speaker never becomes multiple sources.
 """
 data=context if context is not None else decision_evidence(g,i)
 alive=data['alive'];evidence=data['evidence'];positions=data['positions'];hints=data['hints']
 claims={speaker for (speaker,t),(a,w) in evidence.items() if t==j and a=='wolf' and speaker!=j and speaker!=i}
 talk={speaker for speaker,(t,_) in positions.items() if t==j and speaker in alive and speaker!=j and speaker!=i}
 recent=data['recent']
 voters={speaker for speaker,t in (recent[-1].get('votes',{}) if recent else {}).items() if t==j and speaker in alive and speaker!=i and speaker!=j}
 # One player may appear in all three channels, but counts only once.
 sources=claims|talk|voters
 personal=any(speaker==j and ((t==i and a=='wolf') or (t in hints and hints[t]!=a)) for speaker,t,a in data['records'])
 contradiction=j in data['conflicts']
 return dict(sources=len(sources),claim_sources=len(claims),personal=personal,contradiction=contradiction)

def seer_priority(g,i,j,sus,hints,level,context=None):
 data=context if context is not None else decision_evidence(g,i)
 evidence=data['evidence'];claims={speaker for speaker,_,_ in data['records']}
 reports=[a for (speaker,t),(a,w) in evidence.items() if speaker!=i and t==j]
 contested=len(set(reports))>1
 # When rival claims disagree, a check settles the actual alignment for this
 # seer. Never treat their claims as truth. Active public speakers are useful
 # checks when no dispute exists, but a repeat check isn't useful.
 positions=data['positions']
 own_wolves={k for k,a in hints.items() if a=='wolf'}
 related=positions.get(j,(None,None))[1] in own_wolves
 if level=='hard':
  return (2.0 if contested else 1.15 if reports else 0)+(.6 if related else 0)+(.25 if j in positions else 0)-(.65 if j in claims else 0)+min(.85,max(-.4,sus.get(j,0)*.4))
 return (1.2 if contested else .7 if reports else 0)+(.45 if related else 0)+(.65 if j in claims else 0)+min(1.0,max(-.4,sus.get(j,0)*.5))

def guard_priority(g,i,j,sus,level,context=None):
 data=context if context is not None else decision_evidence(g,i)
 claims={speaker for speaker,_,_ in data['records']};conflicts=data['conflicts']
 evidence=data['evidence']
 # Publicly active claimants are possible night targets, not verified seers.
 # Contradictory claimants should not be protected just because they claim.
 credible=j in claims and j not in conflicts
 support={speaker for (speaker,t),(a,w) in evidence.items() if t==j and a=='village' and speaker!=j}
 active=j in data['positions']
 # Cap the popularity contribution so one fabricated clear does not dominate.
 trust=max(-2.0,min(1.6,-sus.get(j,0)))
 return trust+(2.15 if level=='hard' else 1.65)*credible+(.25 if active else 0)+min(.35,.14*len(support))+(.4 if j==i else 0)-(1.5 if j in conflicts else 0)

def target(g,i,candidates,purpose):
 # Enforce candidate set locally as a second check; server remains authoritative.
 alive=set(seats(g))-set(g.get('dead',[]))
 cs=list(dict.fromkeys(j for j in candidates if j in alive and (j!=i or purpose=='guard') and (purpose!='vote' or j!=g.get('idiot_revealed'))))
 if not cs:return None
 hints=known(g,i);role=base_role(g['roles'][i]);sus=public_suspicion(g)
 behavior=style(g,i);cyc=g.get('cycle',0);level=difficulty(g)
 def jitter(j,scale=.6):return noise(g,cyc,i,j,purpose)*scale
 if purpose=='wolf':
  # All wolves use the same ranking. Prefer publicly less suspected and players
  # who publicly vote against a known wolf. No peek at the guard or witch.
  cs=[j for j in cs if hints.get(j)!='wolf']
  if not cs:return None
  team=set(hints)
  if level=='easy':return max(cs,key=lambda j:(-.25*sus.get(j,0)+jitter(j,2.2),j))
  claims=public_claims(g);witches={speaker for speaker,_ in witch_claim_records(g)};positions=public_positions(g)
  def threat(j):
   v=(2.25 if level=='hard' else 1.5)*voted_for(g,j,team)-.80*sus.get(j,0)
   if positions.get(j,(None,None))[0] in team:v+=(.95 if level=='hard' else .55)
   if j in claims:v+=(2.1 if level=='hard' else 1.25)
   if level=='hard' and j in witches:v+=.90
   if level=='hard' and j in contradiction_speakers(g):v-=.75
   return v+noise(g,cyc,j,'wolf-team')*.5
  return max(cs,key=lambda j:(threat(j),j))
 if purpose=='seer':
  cs=[j for j in cs if j not in hints]
  if not cs:return None
  if level!='easy':
   context=decision_evidence(g,i)
   return max(cs,key=lambda j:(seer_priority(g,i,j,sus,hints,level,context)+.18*voted_for(g,j,{i})+jitter(j,.4 if level=='hard' else 1.0),j))
  # Check competing claims or uncertain seats before already widely accused seats.
  claims=public_claims(g)
  disputed={t for (speaker,t),(alignment,_) in claim_evidence(g).items() if speaker!=i and t not in hints}
  def check(j):
   # Hard seers already know a competing seer claim is false. Check its
   # alleged targets or mid-suspicion seats rather than wasting that check.
   bonus=(1.35 if j in disputed else 0)-(.7 if j in claims else 0) if level=='hard' else (1.8 if j in claims else 0)
   return bonus+min(1.1,max(-.4,sus.get(j,0)*.55))+.18*voted_for(g,j,{i})+jitter(j,2.0 if level=='easy' else .4 if level=='hard' else 1.0)
  return max(cs,key=lambda j:(check(j),j))
 if purpose=='guard':
  cs=[j for j in cs if j!=g.get('last_guard')]
  if not cs:return None
  if level!='easy':
   context=decision_evidence(g,i)
   return max(cs,key=lambda j:(guard_priority(g,i,j,sus,level,context)+jitter(j,.45 if level=='hard' else .85),j))
  # Legal pool already excludes last protected seat, including when the bot was human.
  # Give some self-protection weight if the public ballots make it a trusted seat.
  return max(cs,key=lambda j:(-sus.get(j,0)+((1.5 if level=='hard' else .5 if level=='easy' else 1.1) if j in public_claims(g) else 0)+(.3 if j==i else 0)+jitter(j,.85),j))
 if role=='wolf':
  nonteam=[j for j in cs if hints.get(j)!='wolf']
  if nonteam:
   # Wolves normally protect teammates; a bold/hard wolf may distance itself
   # only when a teammate already has overwhelming public suspicion.
   team_pool=[j for j in cs if j not in nonteam]
   if purpose!='vote' or not team_pool or level=='easy' or max(sus.get(j,0) for j in team_pool)<max(sus.get(j,0) for j in nonteam)+3.5 or noise(g,cyc,i,'distance')>.28:cs=nonteam
 else:
  confirmed_wolf=[j for j in cs if hints.get(j)=='wolf']
  if confirmed_wolf:return max(confirmed_wolf,key=lambda j:(sus.get(j,0)+jitter(j),j))
  unknown=[j for j in cs if hints.get(j)!='village']
  if unknown:cs=unknown
  elif purpose in ('poison','hunter'):return None
 scores=confidence(g,i,cs)
 if purpose=='vote' and role=='wolf':
  for j,bonus in team_day_pressure(g,i,cs).items():scores[j]+=bonus
 # Intentionally allow a cautious hunter to decline blind shots.
 if purpose=='hunter':
  if level!='easy':
   # A false seer accusation of oneself is a credible personal contradiction,
   # while a pure pile-on or one unverified claimant is weaker.
   context=decision_evidence(g,i)
   for j in cs:
    case=public_case(g,i,j,context)
    if case['personal']:scores[j]+=1.1
    elif case['contradiction']:scores[j]+=.45
    elif case['sources']>=2:scores[j]+=.30
  if max(scores.values(),default=0)<(.80 if behavior=='bold' else 1.30):return None
 # Even with the same public evidence, different bots weigh it differently.
 amp={'cautious':.46,'balanced':.85,'bold':1.25}[behavior]*({'easy':2.5,'normal':1,'hard':.45}[level])
 return max(cs,key=lambda j:(scores[j]+jitter(j,amp),j))

def knight_pick(g,i,targets):
 """Prefer verified public alignment, or strong independent public evidence.
 An accusation alone never proves alignment. Never peek at the target's role.
 """
 if difficulty(g)=='easy':return None
 hints=known(g,i);sus=public_suspicion(g);context=decision_evidence(g,i)
 pool=[j for j in targets if hints.get(j)!='village']
 credible=[]
 for j in pool:
  if hints.get(j)=='wolf':credible.append(j);continue
  case=public_case(g,i,j,context)
  voters={v for e in public_votes(g) for v,x in e.get('votes',{}).items() if x==j and v!=i}
  if sus.get(j,0)>=3.5 and len(voters)>=2:credible.append(j)
  elif difficulty(g)=='hard' and case['personal'] and case['sources']>=2 and sus.get(j,0)>=1.5:credible.append(j)
 return target(g,i,credible,'vote') if credible else None

def witch_decision(g,i,candidates):
 """The only witch-private fields used are potions and this night's victim."""
 if g['roles'][i]!='witch':return {'option':'pass','target':None}
 victim=g.get('victim');pots=g.get('potions',{});alive=set(seats(g))-set(g.get('dead',[]))
 sus=public_suspicion(g);cyc=g.get('cycle',0);level=difficulty(g)
 if witch_can_heal(g,i):
  # First-night self-rescue is prioritized. Otherwise heal when information is weak,
  # the target is relatively trusted or the living table is small.
  trusted=known(g,i).get(victim)=='village' or (victim in public_claims(g) and victim not in contradiction_speakers(g))
  case=public_case(g,i,victim) if level!='easy' else {}
  # An attack can be self-kill. Treat two independent public sources plus
  # strong suspicion as a reason to conserve heal, never a confirmed wolf.
  dangerous=level!='easy' and known(g,i).get(victim)!='village' and (case.get('personal') or (case.get('sources',0)>=2 and sus.get(victim,0)>=3.0))
  if victim==i or cyc==1 or (level!='easy' and known(g,i).get(victim)=='village') or (not dangerous and (len(alive)<=7 or sus.get(victim,0)<=(2.3 if level=='easy' else 1.7 if level=='normal' else 1.25) or (level=='hard' and trusted and sus.get(victim,0)<2.5))):
   return {'option':'heal','target':victim}
 if pots.get('poison') and cyc>=2:
  pool=[j for j in candidates if j!=victim and j in alive and j!=i and known(g,i).get(j)!='village']
  scores=confidence(g,i,pool)
  if pool:
   if level!='easy':
    # Poisoning is irreversible. Prefer personal contradictions or multiple
    # public sources, while preserving the option to pass.
    context=decision_evidence(g,i)
    for j in pool:
     case=public_case(g,i,j,context)
     if case['personal']:scores[j]+=1.25
     elif case['contradiction']:scores[j]+=.60
     elif case['sources']>=2:scores[j]+=.35
     elif case['claim_sources']==1:scores[j]-=.45
    t=max(pool,key=lambda j:(scores[j]+noise(g,cyc,i,j,'poison-evidence')*(.4 if level=='hard' else .85),j))
   else:t=target(g,i,pool,'poison')
   threshold=1.35 if len(alive)<=5 else (2.0 if style(g,i)=='bold' else 2.4)
   threshold+=.5 if level=='easy' else -.30 if level=='hard' else 0
   if t is not None and scores.get(t,0)>=threshold:return {'option':'poison','target':t}
 return {'option':'pass','target':None}

def label(g,j):
 return str(seats(g).index(j)+1)+' 號'

def seer_report_picks(g,i,alive):
 hints={e['target']:e['alignment'] for e in g.get('seer_history',{}).get(i,[]) if e.get('alignment') in ('wolf','village')}
 checked=[j for j in alive if hints.get(j)=='wolf']
 cleared=[j for j in alive if hints.get(j)=='village']
 if difficulty(g)=='easy':return (checked+list(reversed(cleared)))[:2]
 prior={(t,a) for speaker,t,a in claim_records(g) if speaker==i}
 # Communicate new results before repeating a result already published.
 order=list(dict.fromkeys(e['target'] for e in reversed(g.get('seer_history',{}).get(i,[])) if e.get('target') in alive and e['target'] in hints))
 fresh=[j for j in order if (j,hints[j]) not in prior]
 return list(dict.fromkeys([j for j in fresh if hints[j]=='wolf']+[j for j in fresh if hints[j]=='village']+checked+list(reversed(cleared))))[:2]

def _speech_evidence(g,i):
 alive=[j for j in seats(g) if j not in g.get('dead',[]) and j!=i]
 if not alive:return '目前沒有其他存活座位可以比較。'
 role=base_role(g['roles'][i]);hints=known(g,i);cyc=g.get('cycle',0);sus=public_suspicion(g)
 # Seer reports their actual checks, up to two per speech, prioritizing wolves
 # and newly checked seats. Counterclaims and low living count warrant disclosure.
 checked=[j for j in alive if hints.get(j)=='wolf']
 cleared=[j for j in alive if hints.get(j)=='village']
 claims=public_claims(g)
 if role=='seer' and seer_report_picks(g,i,alive) and (checked or (cleared and (cyc>=2 or sus.get(i,0)>=1.0 or claims or len(alive)<=2*g.get('settings',{}).get('wolfCount',2)+2))):
  picks=seer_report_picks(g,i,alive)
  msg='。'.join(('我是預言家，我查驗過 ' if k==0 else '我的查驗結果：')+label(g,j)+('，結果是狼人陣營' if hints[j]=='wolf' else ' 是村莊陣營') for k,j in enumerate(picks))+'。'
  if difficulty(g)!='easy':
   rivals=[speaker for speaker,t,a in claim_records(g) if speaker!=i and speaker in alive and (t==i and a=='wolf' or t in hints and hints[t]!=a)]
   if rivals:msg+='我與 '+label(g,rivals[-1])+' 的查驗說法不同，請對照已公開的紀錄。'
  return msg+'請大家核對查驗和票型。'
 if role=='gravedigger':
  rows=g.get('grave_history',{}).get(i,[])
  if rows:
   prior={(t,a) for speaker,t,a in grave_claim_records(g) if speaker==i}
   fresh=[e for e in rows if (e['target'],e['alignment']) not in prior]
   if fresh:
    e=fresh[-1];return '守墓人線索：'+label(g,e['target'])+'放逐時為'+('狼人' if e['alignment']=='wolf' else '村莊')+'陣營。請根據前一日的公開票型判斷。'
 # A witch can deliberately share a personally observed attack target while
 # keeping potion inventory and all other private details to herself.
 if role=='witch':
  trusted=[j for j in alive if j in g.get('witch_seen',{}).get(i,[])]
  if trusted and (cyc>=2 or sus.get(i,0)>=.9 or len(alive)<=2*g.get('settings',{}).get('wolfCount',2)+2):
   j=max(trusted,key=lambda j:(sus.get(j,0),j))
   return '女巫夜間線索：'+label(g,j)+'曾是狼群襲擊目標。這是我自己的說法，請大家一起核對，不要只跟票。'
 # Wolves maintain their claimed identity even after the claimed target dies.
 # The fabricated statement is assembled from their own team/public evidence.
 if role=='wolf' and difficulty(g)!='easy':
  level=difficulty(g);all_own={j:a for speaker,j,a in claim_records(g) if speaker==i}
  own_witch=[j for speaker,j in witch_claim_records(g) if speaker==i]
  if all_own:
   live_own=[(j,a) for j,a in all_own.items() if j in alive];j,a=(live_own or list(all_own.items()))[-1]
   msg='我的查驗結果：'+label(g,j)+(' 是狼人陣營' if a=='wolf' else ' 是村莊陣營')+'。我維持之前的說法。'
   fresh=[j for j in alive if j not in all_own and hints.get(j)!='wolf' and j not in public_alignments(g)]
   if level=='hard' and cyc>=2 and len(all_own)<3 and fresh:
    t=target(g,i,fresh,'vote')
    if t:msg+='我的查驗結果：'+label(g,t)+' 是狼人陣營。'
   return msg+'請核對投票。'
  if own_witch:return '女巫夜間線索：'+label(g,own_witch[-1])+'曾是狼群襲擊目標。我維持之前的說法。'
  team_claim=any(j in claims for j in hints) or any(speaker in hints for speaker,_ in witch_claim_records(g))
  if not team_claim:
   pressure=sus.get(i,0);nonteam=[j for j in alive if hints.get(j)!='wolf' and public_alignments(g).get(j)!='village']
   if pressure>=(2.2 if level=='hard' else 2.8) and noise(g,cyc,i,'witch-bluff')<(.24 if level=='hard' else .12):
    team=[j for j in alive if hints.get(j)=='wolf']
    if team:return '女巫夜間線索：'+label(g,team[0])+'曾是狼群襲擊目標。請先核對其他人。'
   if pressure>=(1.15 if level=='hard' else 1.8) or (claims and noise(g,cyc,i,'bluff')<(.45 if level=='hard' else .22)):
    t=target(g,i,nonteam,'vote')
    if t:return '我是預言家，我查驗過 '+label(g,t)+'，結果是狼人陣營。我建議今天先核對他的票型。'
 if role!='wolf' and difficulty(g)!='easy':
  facts=public_alignments(g)
  disproved=[(speaker,j,a) for speaker,j,a in claim_records(g) if speaker in alive and j in facts and facts[j]!=a]
  if disproved:
   speaker,j,a=disproved[-1]
   return f'我懷疑 {label(g,speaker)}。他對 {label(g,j)} 的查驗說法與已公開的翻牌或技能結果不符，請他解釋。'
 t=target(g,i,alive,'vote')
 if t is None:return '目前資訊不足，先聽完其他人的發言。'
 recent=public_votes(g)
 if role!='wolf' and t in claims and any(speaker==t and (target==i and a=='wolf') for speaker,target,a in claim_records(g)):
  return f'我懷疑 {label(g,t)}。他聲稱查驗我是狼人，但我知道這個說法不實。請大家核對他的發言。'
 if role!='wolf' and t in claims and len(claims)>1 and t not in contradiction_speakers(g):
  return f'現在有多位玩家提出查驗說法，我會留意 {label(g,t)}。請他補充前幾夜的查驗。'
 if t in contradiction_speakers(g):
  return f'我懷疑 {label(g,t)}，他曾對同一人的陣營提出互相矛盾的說法。請他解釋。'
 if t in public_vote_discrepancies(g) and difficulty(g)!='easy':
  return f'我留意 {label(g,t)}，他曾公開表明投票方向，後來票型不同。想聽他解釋改票原因。'
 if difficulty(g)!='easy':
  ballot=public_vote_context(g,t)
  accused,defended=public_positions(g).get(t,(None,None))
  if ballot and ballot[2]==i:
   return f'我留意 {label(g,t)}。最近公開票型中他投給我，我想聽他的理由，再決定今天的投票。'
  if accused==i:
   return f'我留意 {label(g,t)}。他公開質疑我，請他提出具體的票型或發言依據，不能只靠猜測。'
  if ballot and ballot[2] is not None and ballot[2]!=t:
   return f'我留意 {label(g,t)}。最近公開票型他投給 {label(g,ballot[2])}，請說明當時的判斷；這一票還不能證明身分。'
 if recent and recent[-1].get('counts',{}).get(t,0):
  votes=recent[-1]['counts'][t]
  options=[f'上一輪 {label(g,t)} 得了 {votes} 票。我想聽他的解釋，再決定是否投他。',f'我會留意 {label(g,t)}，他的前一輪票數是 {votes}。但票數不能直接證明身分。']
 elif any((g.get('day') or {}).get('speech',[])):
  options=[f'我目前懷疑 {label(g,t)}，希望他說明自己的想法；還不能直接認定是狼人。',f'我想聽 {label(g,t)} 怎麼分析場上的人，再綜合比較。']
 else:
  options=['第一輪還沒有公開票型，我不會光靠猜測就認定任何人。',f'目前線索不足，想先聽 {label(g,t)} 的發言。','大家可以講一下今天的懷疑對象與理由，我會整理再投票。']
 return options[int(noise(g,cyc,i,'speech')*len(options))]

def speech(g,i):
 """Stable speaking personality without extra private knowledge or fake evidence.
 Canonical check reports and public accusations are preserved for parsing.
 """
 msg=_speech_evidence(g,i)
 if difficulty(g)=='easy' or not msg or len(msg)>138:return msg
 if any(x in msg for x in ('查驗結果','我是預言家','女巫夜間線索','守墓人線索')):return msg
 # Distinct reasoning styles, chosen deterministically per seat/cycle. Avoid
 # adding false role evidence or duplicating target accusations.
 persona=style(g,i)
 choices={
  'cautious':('我暫時保留判斷，先聽完整理由。','我不會因為一個說法就鎖定票。'),
  'balanced':('我會把今天的說法和公開紀錄一起比較。','我會分開看發言和投票，不把兩者混為一談。'),
  'bold':('有矛盾就當場說清楚，不要只跟票。','請明確提出理由，我會優先核對這一點。'),
 }
 suffix=choices[persona][int(noise(g,g.get('cycle',0),i,'speech-delivery')*2)]
 return (msg+suffix)[:190]

def pack_reason(g,i,t):
 if t is None:return '目前沒有合適的目標'
 if t in known(g,i):return '嘗試自刀騙取解藥，這是有風險的戰術'
 if t in public_claims(g):return '曾公開提出查驗說法，可能影響白天推理'
 team=set(known(g,i))
 if voted_for(g,t,team)>0:return '公開票型曾指向我們的隊友'
 if public_positions(g).get(t,(None,None))[0] in team:return '他的公開發言已質疑我們的隊友'
 return '依現有公開票型與發言推估，身分仍不確定'

def last_words(g,i):
 alive=[j for j in seats(g) if j not in g.get('dead',[]) and j!=i];hints=known(g,i)
 if g['roles'][i]=='seer':
  checked=[j for j in alive if hints.get(j)=='wolf']
  cleared=[j for j in alive if hints.get(j)=='village']
  picks=seer_report_picks(g,i,alive)
  if picks:return '。'.join('我的查驗結果：'+label(g,j)+(' 是狼人陣營' if hints[j]=='wolf' else ' 是村莊陣營') for j in picks)+'。請村莊參考我的資訊。'
 t=target(g,i,alive,'vote')
 if t and public_suspicion(g).get(t,0)>=.8:return '離開前，我建議大家再核對 '+label(g,t)+' 的公開票型。不要只跟票。'
 return '我的遺言是：請大家重看已公開的票型，不要因為我的出局就草率定人。'

